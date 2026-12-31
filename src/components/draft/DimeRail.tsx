"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import type { ComposerHandle } from "@/components/ai/Composer";
import dk from "@/components/desk/desk.module.css";
import { ACCOUNT_DESK, AI_DESK } from "@cv/core/desks/desk/routes";
import { aiMessage } from "@cv/core/hooks/useAi";
import { useAskDimeDraft, useDimeDraftQuery, useSetDimeDraftSeat } from "@cv/core/hooks/useDimeDraft";
import type { DimeSeat } from "@cv/core/hooks/useDimeSeat";
import { draftKeys } from "@cv/core/hooks/useDrafts";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { usePhone } from "@/hooks/usePhone";
import { toApiError } from "@cv/core/lib/api-error";
import { prose } from "@cv/core/lib/ai-prose";
import {
  SEAT_ASKS,
  askWhy,
  dimePickFor,
  draftedIds,
  failedLine,
  holdsEspnSeat,
  noteForPick,
  pickOf,
  pickToAsk,
  recapFacts,
  roomSignature,
  seatBusy,
  seatPicks,
  seatReason,
  upToDate,
  type DimePick,
} from "@cv/core/lib/draft-dime";
import type { DimeDraftNote, DimeDraftNoteKind, DimeDraftRoom, DraftSession } from "@cv/core/types/draft";
import { DimeChat } from "./DimeChat";
import { shortName } from "@cv/core/desks/draft/format";
import type { RoomModel } from "@cv/core/desks/draft/model";
import s from "./draft.module.css";

const AUTOMATION_SETTINGS = `${ACCOUNT_DESK}?v=automation`;

// ---------------------------------------------------------------------------
// The room's side of Dime: the view, the writes, and the two things the room
// does on its own (asking for Dime's pick as the user's pick comes up, and
// reading the draft again when the seat changed it)
// ---------------------------------------------------------------------------

export interface RoomDime {
  room: DimeDraftRoom | null;
  /** The account switched Dime in draft rooms off: the rail says where to turn it back on, and nothing else. */
  switchedOff: boolean;
  /** The server drafts the user's seat of a mock: the room's own pick controls stand down. */
  drafting: boolean;
  /** Dime's pick for the user's next pick while it stands: the board highlights him. */
  pick: DimePick | null;
  ask: (kind: DimeDraftNoteKind) => void;
  asking: boolean;
  /** Dime is choosing the user's next pick, or the room is about to ask it. */
  choosing: boolean;
  setSeat: (on: boolean) => void;
  settingSeat: boolean;
  /** The user has asked for the seat back, and the server hasn't answered yet. */
  leaving: boolean;
  /** Reads this view from the server again; null when that failed. */
  readAgain: () => Promise<DimeDraftRoom | null>;
}

export function useRoomDime(model: RoomModel, session: DraftSession): RoomDime {
  const query = useDimeDraftQuery(session.id, !model.demo);
  const askM = useAskDimeDraft(session.id);
  const seatM = useSetDimeDraftSeat(session.id);
  const room = query.data?.available ? query.data : null;
  const queryClient = useQueryClient();

  // A seat pick adds a pick: everything that reads the draft reads it
  // again, as after the room's own writes (the session, every board view, the recap, the lobby)
  const signature = roomSignature(room);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!signature) return;
    if (seen.current !== null && seen.current !== signature) {
      void queryClient.invalidateQueries({ queryKey: draftKeys.detail(session.id) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.board(session.id) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.recap(session.id) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    }
    seen.current = signature;
  }, [signature, session.id, queryClient]);

  // Whether Dime can hold the seat follows the room's seat, shape, link and state, and which picks
  // Dime made on ESPN follow the user's: read the view again when one of them changes (the view
  // doesn't poll while nothing runs). A change during the first read counts too, once that is in: ESPN's
  // room often gives this one its draft order in that very second
  const mine = holdsEspnSeat(room) ? session.picks.filter((p) => p.by_me && p.created_at !== null).length : 0;
  const seatShape = [session.my_slot, session.status, session.espn_league_id, session.pick_order.length, session.rounds, session.draft_type, mine].join(":");
  const shapeSeen = useRef<string | null>(null);
  const refetchView = useLatestCallback(() => void query.refetch());
  useEffect(() => {
    if (shapeSeen.current !== null && (shapeSeen.current === seatShape || !query.data)) return;
    if (shapeSeen.current !== null) refetchView();
    shapeSeen.current = seatShape;
  }, [seatShape, query.data, refetchView]);

  // `key`: the pick the room asked about on its own
  const [refused, setRefused] = useState<string | null>(null);
  const ask = useLatestCallback((kind: DimeDraftNoteKind, key?: string) => {
    askM.mutate(kind, {
      onError: (err) => {
        if (key) setRefused(key);
        // Asked on its own while another note started: nothing the user needs to hear
        if (key && toApiError(err).code === "AI_DRAFT_BUSY") return;
        toast.error(aiMessage(err, "Dime couldn't start that note"));
      },
    });
  });

  // Dime's pick: once per pick, when the user's pick is `lead` picks away or nearer, and again if
  // another seat drafts the player it chose first (a retake is its own key). An ask that is refused
  // is made once more while Dime holds the seat of an ESPN draft, since nobody is there to press for it
  const drafted = useMemo(() => draftedIds(session), [session]);
  const asked = useRef(new Map<string, number>());
  const espn = model.sync?.state;
  const onEspnClock = espn?.onClock != null && espn.onClock.teamId === espn.myTeamId;
  // Before the room has the picks ESPN made, the session's next pick may be one that is made already
  const current = !espn || upToDate(espn, model.sync?.queued ?? [], session);
  const due = current ? pickToAsk(room, session, drafted, onEspnClock) : null;
  // The note it replaces, for a retake: "-" when there is none yet
  const held = due != null ? (noteForPick(room?.notes ?? [], due)?.id ?? "-") : null;
  const dueKey = due != null ? `${session.id}:${due}:${held}` : null;
  const asks = holdsEspnSeat(room) ? SEAT_ASKS : 1;
  useEffect(() => {
    if (dueKey == null || askM.isPending) return;
    const times = asked.current.get(dueKey) ?? 0;
    if (times >= asks) return;
    asked.current.set(dueKey, times + 1);
    ask("pick", dueKey);
  }, [dueKey, asks, askM.isPending, ask]);
  const choosingNow = askM.isPending && askM.variables === "pick";
  const pick = useMemo(() => dimePickFor(room, session, drafted), [room, session, drafted]);
  const readAgain = useLatestCallback(async () => {
    const asked = Date.now();
    const read = await query.refetch();
    return read.isError || read.dataUpdatedAt < asked ? null : (read.data ?? null);
  });

  return {
    room,
    switchedOff: query.data?.switched_off === true,
    drafting: seatBusy(room),
    pick,
    ask: (kind) => ask(kind),
    asking: askM.isPending,
    choosing: choosingNow || room?.running != null || (dueKey != null && !(refused === dueKey && (asked.current.get(dueKey) ?? 0) >= asks)),
    setSeat: (on) =>
      seatM.mutate(on, {
        onSuccess: (view) =>
          toast.success(
            view.seat.espn
              ? on
                ? "Dime has your seat: its picks go to ESPN when you're on the clock"
                : "Your seat is yours again"
              : on
                ? "Dime has your seat: it drafts to the end"
                : "Dime hands your seat back after this pick"
          ),
        onError: (err) => toast.error(aiMessage(err, on ? "Dime couldn't take your seat" : "Couldn't take your seat back")),
      }),
    settingSeat: seatM.isPending,
    leaving: seatM.isPending && seatM.variables === false,
    readAgain,
  };
}

// ---------------------------------------------------------------------------
// The section
// ---------------------------------------------------------------------------

interface DimeRailProps {
  dime: RoomDime;
  /** Dime's hold on the seat of an ESPN draft, as this tab plays it. */
  espnSeat: DimeSeat;
  /** Whether this browser can send picks to ESPN at all (Chrome on a computer). */
  canSend: boolean;
  session: DraftSession;
  onFocus: (playerId: number) => void;
  /** The chat's box: the board's Ask Dime puts its question there. */
  box?: React.Ref<ComposerHandle>;
  /** Put a question in the chat's box (Ask why on Dime's pick). */
  onAsk: (question: string) => void;
}

export function DimeRail({ dime, espnSeat, canSend, session, onFocus: focusOnBoard, box, onAsk }: DimeRailProps) {
  // A phone has no board to show a player on, so his name is plain text there.
  const phone = usePhone();
  const onFocus = phone ? null : focusOnBoard;
  const room = dime.room;
  const drafted = useMemo(() => draftedIds(session), [session]);
  if (!room) return dime.switchedOff ? <SwitchedOff /> : null;

  const completed = session.status === "completed";
  const writing = room.running != null || dime.asking;
  const pickNote = completed || dime.drafting ? null : noteForPick(room.notes, session.my_next_pick);
  const choosing = pickNote?.state === "running" || (dime.choosing && dime.asking);
  const recapNote = room.notes.find((n) => n.kind === "recap") ?? null;
  const took = seatPicks(room.notes);
  const mock = session.kind === "mock";
  const seat = room.seat;
  const seatLine = seatReason(seat);

  return (
    <section className={s.section} aria-label="Dime">
      <div className={s.sectionHead}>
        <span className={dk.label}>Dime</span>
        <span className={dk.sub}>{dime.drafting ? "has your seat" : choosing ? "choosing…" : writing ? "writing…" : espnSeat.held ? "has your seat" : ""}</span>
      </div>

      <div className={`${s.sectionBody} ${s.dime}`}>
        {/* ---- the seat of an ESPN draft: Dime's picks go there from this browser ---- */}
        {seat.espn && !completed ? (
          <EspnSeat room={room} seat={espnSeat} canSend={canSend} snake={session.draft_type === "snake"} picks={took.length} busy={dime.settingSeat} onSeat={dime.setSeat} />
        ) : null}

        {/* ---- the seat (a mock following nothing) ---- */}
        {mock && !seat.espn && !completed ? (
          <div className={s.dimeBlock}>
            {seat.state !== "off" && seat.live ? (
              <>
                <div className={s.dimeHead}>
                  <span className={`${s.tag} ${s.tagAccent}`}>SEAT</span>
                  <span className={dk.sub}>
                    {seat.state === "stopping" ? "Handing your seat back after this pick" : `Dime is drafting your seat${took.length ? ` · ${took.length} pick${took.length === 1 ? "" : "s"} so far` : ""}`}
                  </span>
                </div>
                {seat.state === "drafting" ? (
                  <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={dime.settingSeat} onClick={() => dime.setSeat(false)}>
                    Take my seat back
                  </button>
                ) : null}
              </>
            ) : (
              <>
                {seatLine ? <span className={dk.sub}>{seatLine}.</span> : null}
                <button
                  type="button"
                  className={`${dk.btn} ${dk.btnSmall}`}
                  disabled={!room.can_seat || dime.settingSeat || writing}
                  title={room.can_seat ? "Dime drafts your seat to the end of the mock; the autopicker runs the others. Each pick is an AI desk turn." : room.seat_blocker ?? undefined}
                  onClick={() => dime.setSeat(true)}
                >
                  Let Dime draft my seat
                </button>
              </>
            )}
          </div>
        ) : null}

        {/* ---- Dime's pick for the coming pick (the board highlights him) ---- */}
        {!completed && !dime.drafting && session.my_next_pick != null ? (
          <PickLine
            note={pickNote}
            pick={dime.pick}
            nextPick={session.my_next_pick}
            lead={room.lead}
            picksAway={session.picks_until_my_turn}
            drafted={drafted}
            choosing={choosing}
            writing={writing}
            onAsk={() => dime.ask("pick")}
            onAskWhy={(p) => onAsk(askWhy(p))}
            onFocus={onFocus}
          />
        ) : null}

        {/* ---- what Dime took from the seat ---- */}
        {took.length > 0 ? (
          <div className={s.dimeBlock}>
            <span className={dk.label}>Dime&apos;s picks</span>
            {took.slice(-4).reverse().map((n) => (
              <SeatPick key={n.id} note={n} onFocus={onFocus} />
            ))}
          </div>
        ) : null}

        {/* ---- the recap ---- */}
        {completed ? (
          recapNote?.state === "running" ? (
            <Writing line="Dime is writing the recap…" />
          ) : recapNote?.state === "done" ? (
            <RecapNote note={recapNote} />
          ) : (
            <div className={s.dimeBlock}>
              {recapNote?.state === "failed" ? <span className={s.dimeFailed}>{failedLine(recapNote)}</span> : null}
              <span className={dk.sub}>Dime reads the recap: your grade, your reaches and steals, and what the league&apos;s seats did.</span>
              <button type="button" className={`${dk.btn} ${dk.btnSmall} ${dk.btnPrimary}`} disabled={writing} onClick={() => dime.ask("recap")}>
                Recap with Dime
              </button>
            </div>
          )
        ) : null}
      </div>

      {/* ---- the room's chat ---- */}
      <DimeChat key={session.id} ref={box} session={session} chatId={room.chat_id ?? null} />
    </section>
  );
}

/**
 * The user's seat in a room that follows an ESPN draft: hand it to Dime, or take it back. While Dime
 * holds it, a line says what it needs from this browser, or what stands in its way.
 */
function EspnSeat({
  room,
  seat,
  canSend,
  snake,
  picks,
  busy,
  onSeat,
}: {
  room: DimeDraftRoom;
  seat: DimeSeat;
  canSend: boolean;
  snake: boolean;
  picks: number;
  busy: boolean;
  onSeat: (on: boolean) => void;
}) {
  const held = holdsEspnSeat(room);
  if (!held && !snake) return null;
  if (!held && !canSend) {
    return (
      <div className={s.dimeBlock}>
        <span className={dk.sub}>Dime can draft your seat from Chrome on a computer, where the Draft Tap runs.</span>
      </div>
    );
  }
  if (!held) {
    return (
      <div className={s.dimeBlock}>
        <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={!room.can_seat || busy} onClick={() => onSeat(true)}>
          Let Dime draft my seat
        </button>
        <span className={dk.sub}>
          {room.can_seat ? "Its picks go to ESPN when you're on the clock, and can't be undone." : `${room.seat_blocker ?? "Dime can't draft here"}.`}
        </span>
      </div>
    );
  }
  return (
    <div className={s.dimeBlock}>
      <div className={s.dimeHead}>
        <span className={`${s.tag} ${s.tagAccent}`}>SEAT</span>
        <span className={dk.sub}>Dime is drafting your seat{picks ? ` · ${picks} pick${picks === 1 ? "" : "s"} so far` : ""}</span>
      </div>
      {!canSend ? (
        <span className={dk.sub}>Its picks go to ESPN from Chrome on your computer: keep this room and ESPN&apos;s open there.</span>
      ) : seat.trouble ? (
        <span className={s.dimeFailed}>{seat.trouble}.</span>
      ) : (
        <span className={dk.sub}>Keep this tab and ESPN&apos;s draft room open. You can still pick yourself.</span>
      )}
      <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={busy} onClick={() => onSeat(false)}>
        Take my seat back
      </button>
    </div>
  );
}

/**
 * Dime's pick in the rail: one line, since the board carries the highlight and the reason, and
 * Ask why to take it up in the chat. Before the pick is near it says when Dime picks, with a
 * button to ask now.
 */
function PickLine({
  note,
  pick,
  nextPick,
  lead,
  picksAway,
  drafted,
  choosing,
  writing,
  onAsk,
  onAskWhy,
  onFocus,
}: {
  note: DimeDraftNote | null;
  pick: DimePick | null;
  nextPick: number;
  lead: number;
  picksAway: number | null;
  drafted: ReadonlySet<number>;
  choosing: boolean;
  writing: boolean;
  onAsk: () => void;
  onAskWhy: (pick: DimePick) => void;
  onFocus: ((playerId: number) => void) | null;
}) {
  if (choosing) return <Writing line={`Dime is choosing your pick for #${nextPick}…`} />;
  if (pick) {
    return (
      <div className={s.dimeBlock}>
        <div className={s.dimeHead}>
          <span className={`${s.tag} ${s.tagAccent}`}>PICK #{pick.forPick}</span>
          {onFocus ? (
            <button type="button" className={s.dimeShow} onClick={() => onFocus(pick.playerId)} title="Show him on the board">
              {pick.name}
              {pick.position ? ` · ${pick.position}` : ""}
            </button>
          ) : (
            <span className={s.dimeShow}>
              {pick.name}
              {pick.position ? ` · ${pick.position}` : ""}
            </span>
          )}
          <span className={s.right}>
            <button type="button" className={s.dimeAskWhy} onClick={() => onAskWhy(pick)} title="Puts the question in Dime's chat, to send or change">
              Ask why
            </button>
          </span>
        </div>
      </div>
    );
  }
  const chosen = note ? pickOf(note) : null;
  if (chosen && drafted.has(chosen.playerId)) {
    return (
      <div className={s.dimeBlock}>
        <span className={dk.sub}>{chosen.name}, Dime&apos;s pick for #{nextPick}, was drafted first. The board&apos;s calls still stand.</span>
      </div>
    );
  }
  return (
    <div className={s.dimeBlock}>
      {note?.state === "failed" ? <span className={s.dimeFailed}>{failedLine(note)}</span> : null}
      {!note && picksAway != null && picksAway > lead ? (
        <span className={dk.sub}>Dime picks for you when #{nextPick} is {lead} picks away.</span>
      ) : null}
      <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={writing} onClick={onAsk} title="Dime chooses one player for this pick, with a line on why. It is an AI desk turn.">
        {note ? "Ask Dime again" : `Dime's pick for #${nextPick} now`}
      </button>
    </div>
  );
}

/** Dime in draft rooms is off for the account: one line saying where it comes back on. */
function SwitchedOff() {
  return (
    <section className={s.section} aria-label="Dime">
      <div className={s.sectionHead}>
        <span className={dk.label}>Dime</span>
        <span className={dk.sub}>off</span>
      </div>
      <div className={`${s.sectionBody} ${s.dime}`}>
        <p className={s.dimeEmpty}>
          Dime in draft rooms is off. Turn it on in{" "}
          <Link href={AUTOMATION_SETTINGS} className={s.dimeLink}>
            Account, AI and automation
          </Link>
          .
        </p>
      </div>
    </section>
  );
}

function Writing({ line }: { line: string }) {
  return (
    <div className={s.dimeBlock} aria-busy>
      <span className={dk.sub}>{line}</span>
      <span className={dk.skel} style={{ display: "block" }} />
    </div>
  );
}

function NoteLink({ conversationId }: { conversationId: number | null }) {
  if (conversationId == null) return null;
  return (
    <Link href={`${AI_DESK}?c=${conversationId}`} className={dk.link} title="Open Dime's conversation in the AI desk, to ask a follow-up">
      Follow up
    </Link>
  );
}

function Prose({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className={s.dimeText}>
      {prose(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>{b.spans.map((sp, j) => (sp.bold ? <strong key={j}>{sp.text}</strong> : <span key={j}>{sp.text}</span>))}</p>
        ) : (
          <ul key={i}>
            {b.items.map((item, j) => (
              <li key={j}>{item.map((sp, k) => (sp.bold ? <strong key={k}>{sp.text}</strong> : <span key={k}>{sp.text}</span>))}</li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}

function SeatPick({ note, onFocus }: { note: DimeDraftNote; onFocus: ((playerId: number) => void) | null }) {
  const t = note.took;
  if (!t) return null;
  const fact = (
    <>
      <span>#{t.overall_pick}</span>
      <span>{shortName(t.name)}</span>
      <span>{t.position ?? "—"}</span>
      <span>{t.round != null ? `R${t.round}` : ""}</span>
    </>
  );
  return (
    <div className={s.dimeTook}>
      {onFocus ? (
        <button type="button" className={s.dimeFact} onClick={() => onFocus(t.player_id)}>
          {fact}
        </button>
      ) : (
        <span className={s.dimeFact}>{fact}</span>
      )}
      {t.reason ? <span className={dk.sub}>{t.reason}</span> : null}
    </div>
  );
}

function RecapNote({ note }: { note: DimeDraftNote }) {
  const f = recapFacts(note);
  return (
    <div className={s.dimeBlock}>
      <div className={s.dimeHead}>
        <span className={s.tag}>RECAP</span>
        <span className={dk.sub}>
          {[f.grade ? `grade ${f.grade}` : null, f.place != null && f.seats ? `${f.place} of ${f.seats}` : null, f.byDime ? `${f.byDime} by Dime` : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className={s.right}>
          <NoteLink conversationId={note.conversation_id} />
        </span>
      </div>
      <Prose text={note.text} />
    </div>
  );
}
