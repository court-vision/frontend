"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { FastForward, RotateCcw, SkipForward } from "lucide-react";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import { DeskDialog } from "@/components/desk/DeskDialog";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import dk from "@/components/desk/desk.module.css";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { countAtRisk, marketNote, stepHighlight, targetRow } from "@cv/core/lib/draft-board";
import { askAbout } from "@cv/core/lib/draft-dime";
import type { ComposerHandle } from "@/components/ai/Composer";
import { mockAdvanceToast, mockBlocker, mockMyTurnBlocker, needsSeatConfirm } from "@cv/core/lib/draft-mock";
import { keeperStatuses, lastPick, myRoster, samePlayer } from "@cv/core/lib/draft-roster";
import { buildTape, myUpcoming } from "@cv/core/lib/draft-tape";
import { followsEspnDraft, pickIsUndoable, undoBlocker } from "@cv/core/lib/draft-undo";
import { canDraftLabel, secondsOnClock, sendFailureMessage, type SyncState } from "@cv/core/lib/espn-draft/sync-state";
import { useDimeSeat } from "@cv/core/hooks/useDimeSeat";
import { sendToastId, type SendResult } from "@cv/core/hooks/useEspnDraftSync";
import { useVisibleRows } from "@cv/core/hooks/useBoardView";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import type { BoardSource, DraftBoardRow, DraftKeeper, DraftRecommendation, DraftSession } from "@cv/core/types/draft";
import { BoardTable, BoardToolbar } from "./Board";
import { Calls, Needs, Roster } from "./Rail";
import { DimeRail, useRoomDime } from "./DimeRail";
import { KeepersDialog, SeatDialog } from "./RoomDialogs";
import { PickTape } from "./Tape";
import { SyncPill } from "./SyncPill";
import { roomFacts, roomTitle, seatToCome } from "@cv/core/desks/draft/format";
import type { DeskRoom } from "./useLiveRoom";
import s from "./draft.module.css";
import { DRAFT_DESK } from "@cv/core/desks/desk/routes";

const SOURCES: BoardSource[] = ["espn", "cv", "my_team"];

export function RoomView({ model }: { model: DeskRoom }) {
  const { session, board } = model;
  if (model.status !== "ready" || !session) {
    return (
      <>
        <DeskBar desk="draft" demo={model.demo} />
        <RoomState model={model} />
      </>
    );
  }
  return (
    <SportProvider sport={session.sport}>
      <Room model={model} session={session} board={board} />
    </SportProvider>
  );
}

function RoomState({ model }: { model: DeskRoom }) {
  if (model.status === "loading") {
    return (
      <div className={dk.desk} aria-busy>
        <div className={s.ticker} />
        <div className={s.tape} />
        <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 18 }}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={dk.skel} style={{ opacity: 1 - i * 0.07 }} />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className={dk.empty}>
      <span className={dk.emptyTitle}>{model.status === "signed-out" ? "Sign in to open this draft room" : "This room could not be opened"}</span>
      <span style={{ maxWidth: 440, lineHeight: 1.5 }}>
        {model.status === "signed-out" ? "Draft rooms belong to your account. The demo runs a whole draft in your browser without one." : model.message}
      </span>
      <span style={{ display: "flex", gap: 10 }}>
        {model.status === "signed-out" ? (
          <Link href={`/sign-in?redirect_url=${DRAFT_DESK}`} className={`${dk.btn} ${dk.btnPrimary}`}>
            Sign in
          </Link>
        ) : (
          <>
            {model.demo ? null : (
              <button type="button" className={dk.btn} onClick={model.refetch}>
                Try again
              </button>
            )}
            <Link href={model.hrefs.lobby} className={dk.btn}>
              All rooms
            </Link>
          </>
        )}
        <Link href={`${DRAFT_DESK}?demo`} className={dk.btn}>
          Open the demo
        </Link>
      </span>
    </div>
  );
}

function Room({ model, session, board }: { model: DeskRoom; session: DraftSession; board: DeskRoom["board"] }) {
  const router = useRouter();
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const { highlightId, setHighlight, search, setSearch, boardSource, setBoardSource, toggleSort, setPositionFilter, onlyLikelyGone, setOnlyLikelyGone } =
    useDraftRoomStore(
      useShallow((st) => ({
        highlightId: st.highlightId,
        setHighlight: st.setHighlight,
        search: st.search,
        setSearch: st.setSearch,
        boardSource: st.boardSource,
        setBoardSource: st.setBoardSource,
        toggleSort: st.toggleSort,
        setPositionFilter: st.setPositionFilter,
        onlyLikelyGone: st.onlyLikelyGone,
        setOnlyLikelyGone: st.setOnlyLikelyGone,
      }))
    );
  const searchRef = useRef<HTMLInputElement>(null);
  const [seatOpen, setSeatOpen] = useState(false);
  const [keepersOpen, setKeepersOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [recordingKeepers, setRecordingKeepers] = useState(false);
  const inflight = useRef(false);

  const rows = useMemo(() => board?.rows ?? [], [board]);
  const meta = board?.meta ?? null;
  const visible = useVisibleRows(rows, meta);
  const active = targetRow(visible, highlightId);
  const activeId = active?.player_id ?? null;
  const sync = model.sync;
  const cats = meta?.value_kind === "cat_value";
  const mock = session.kind === "mock";
  const simBlocker = mockBlocker(session);
  const myTurnBlocker = mockMyTurnBlocker(session);
  const completed = session.status === "completed";
  // Dime in the room: its pick for the user's next pick, and the user's seat while Dime drafts it
  const dime = useRoomDime(model, session);
  const dimeSeat = dime.drafting ? "Dime has your seat: take it back first" : null;

  // A highlight from another room must never aim a keystroke here.
  useEffect(() => {
    setHighlight(null);
    setSearch("");
  }, [session.id, setHighlight, setSearch]);

  // ---- where the draft stands ----
  const tape = useMemo(() => buildTape(session), [session]);
  const upcoming = myUpcoming(tape, 2);
  const espnOnClock = sync?.state.onClock != null && sync.state.myTeamId != null && sync.state.onClock.teamId === sync.state.myTeamId;
  const onTheClock = sync?.state.onClock ? espnOnClock : session.picks_until_my_turn === 0 && session.status === "active";
  const keepers = useMemo(() => keeperStatuses(session.keepers, session.picks), [session]);
  const pendingKeepers = useMemo(() => keepers.filter((k) => !k.recorded && k.blocker === null), [keepers]);
  const keeperIds = useMemo(
    () => new Set(keepers.filter((k) => !k.recorded && k.keeper.player_id != null).map((k) => k.keeper.player_id as number)),
    [keepers]
  );
  const players = useMemo(() => myRoster(board?.roster ?? [], session.picks), [board, session.picks]);
  const openSlots = (meta?.lineup?.open ?? []).reduce((n, o) => n + o.count, 0);
  const atRisk = useMemo(() => countAtRisk(rows), [rows]);
  // Dime's pick on the board, and the line where the user's next pick lands (one identity
  // each until they move, for the memoized board)
  const dimeId = dime.pick?.playerId ?? null;
  const dimeFor = dime.pick?.forPick ?? null;
  const dimeReason = dime.pick?.reason ?? null;
  const boardDimePick = useMemo(
    () => (dimeId != null && dimeFor != null ? { playerId: dimeId, forPick: dimeFor, reason: dimeReason } : null),
    [dimeId, dimeFor, dimeReason]
  );
  const linePick = !completed && session.status === "active" ? session.my_next_pick : null;
  const lineAfter = session.picks_until_my_turn;
  const pickLine = useMemo(() => (linePick != null && lineAfter != null ? { after: lineAfter, pick: linePick } : null), [linePick, lineAfter]);

  // ---- the Draft Tap's write path ----
  const writeUi = !!sync && sync.configured && sync.state.connection !== "unconfigured" && sync.state.connection !== "unsupported";
  const espnDisabled = sync && !sync.canDraft.ok ? canDraftLabel(sync.canDraft.reason) : null;

  const isPendingKeeper = useCallback(
    (row: DraftBoardRow) => pendingKeepers.some((k) => samePlayer(k.keeper, { player_id: row.player_id, espn_player_id: row.espn_id, player_name: row.name })),
    [pendingKeepers]
  );

  // ---- writes ----
  const mark = useCallback(
    (row: DraftBoardRow, byMe: boolean) => {
      // Two quick keystrokes must not race two posts for "the lowest unused pick".
      if (inflight.current || model.picking) return;
      if (completed) {
        toast.message("This draft is complete");
        return;
      }
      if (dimeSeat) {
        toast.message(dimeSeat);
        return;
      }
      if (isPendingKeeper(row)) {
        toast.error(`${row.name} is one of your keepers — record him from the roster`);
        return;
      }
      if (byMe && row.cap_blocked) {
        toast.error(`${row.name} would break your ${row.primary_position ?? "position"} cap`);
        return;
      }
      inflight.current = true;
      model
        .pick({ player_id: row.player_id, espn_player_id: row.espn_id, player_name: row.name, by_me: byMe, source: "manual", overall_pick: null, bid: null })
        .then((pick) => toast.success(byMe ? `You drafted ${row.name} at ${pick.overall_pick}` : `${row.name} off the board at ${pick.overall_pick}`))
        .catch(() => undefined)
        .finally(() => {
          inflight.current = false;
        });
    },
    [model, completed, isPendingKeeper, dimeSeat]
  );

  /** One player to ESPN, with a toast that says how it goes. */
  const sendToEspn = useCallback(
    async (row: DraftBoardRow): Promise<SendResult> => {
      if (!sync || row.espn_id == null) return { outcome: "failed", reason: "no-espn-id", detail: null };
      const id = sendToastId(row.espn_id);
      toast.loading(`Sending ${row.name} to ESPN…`, { id });
      const result = await sync.draftPlayer(row);
      if (result.outcome === "echoed") toast.success(`ESPN has ${row.name}`, { id });
      else if (result.outcome === "refused") toast.error(canDraftLabel(result.reason), { id });
      else if (result.outcome === "timeout") toast.error(`No answer from ESPN for ${row.name} — check the ESPN tab`, { id });
      else toast.error(sendFailureMessage(result.reason, result.detail), { id });
      return result;
    },
    [sync]
  );

  const draftOnEspn = useCallback(
    async (row: DraftBoardRow) => {
      if (!sync) return;
      if (!sync.canDraft.ok) {
        toast.error(canDraftLabel(sync.canDraft.reason));
        return;
      }
      if (row.espn_id == null) {
        toast.error(`${row.name} has no ESPN id here — draft him in the ESPN tab`);
        return;
      }
      if (isPendingKeeper(row)) {
        toast.error(`${row.name} is one of your keepers — record him from the roster`);
        return;
      }
      if (row.cap_blocked) {
        toast.error(`${row.name} would break your ${row.primary_position ?? "position"} cap`);
        return;
      }
      await sendToEspn(row);
    },
    [sync, isPendingKeeper, sendToEspn]
  );

  // ---- Dime drafting the user's seat on ESPN: its pick goes the way the user's own does ----
  const keeperEspnIds = useMemo(
    () => new Set(pendingKeepers.length ? rows.filter(isPendingKeeper).flatMap((r) => (r.espn_id != null ? [r.espn_id] : [])) : []),
    [pendingKeepers, rows, isPendingKeeper]
  );
  const espnSeat = useDimeSeat({
    sync,
    session,
    board,
    room: dime.room,
    choosing: dime.choosing,
    leaving: dime.leaving,
    keepers: keeperEspnIds,
    readAgain: dime.readAgain,
    send: async (row, by) => {
      const result = await sendToEspn(row);
      if (by === "board" && result.outcome === "echoed") {
        toast.message(`Dime had nobody ready in time, so the board's top call went: ${row.name}`, { duration: 15_000 });
      }
      return result;
    },
    onStuck: () => toast.error("Dime couldn't make this pick. Pick in ESPN's room before the clock runs out", { duration: 30_000 }),
  });

  const rowFor = useCallback(
    (rec: DraftRecommendation) => {
      const row = rows.find((r) => r.player_id === rec.player_id);
      if (!row) toast.error(`${rec.name} is no longer on the board`);
      return row ?? null;
    },
    [rows]
  );

  const undoLast = useCallback(() => {
    const last = lastPick(session.picks);
    if (!last) {
      toast.message("Nothing to undo");
      return;
    }
    if (dimeSeat) {
      toast.message(dimeSeat);
      return;
    }
    // ⌘Z means "take back what just happened"; it never reaches for an earlier pick instead.
    const blocked = undoBlocker(session, last);
    if (blocked) {
      toast.message(blocked);
      return;
    }
    model
      .undo(last.overall_pick)
      .then(() => model.demo && toast.success(`Pick ${last.overall_pick} undone`))
      .catch(() => undefined);
  }, [session, model, dimeSeat]);

  const undoPick = useCallback(
    (overall: number) => {
      model
        .undo(overall)
        .then(() => model.demo && toast.success(`Pick ${overall} undone`))
        .catch(() => undefined);
    },
    [model]
  );
  const canUndo = useCallback(
    (overall: number) => {
      const pick = session.picks.find((p) => p.overall_pick === overall);
      return !!pick && pickIsUndoable(session, pick);
    },
    [session]
  );

  const runAdvance = useCallback(
    (until: "my_turn" | "end") => {
      if (model.advancing) return;
      model
        .advance(until)
        .then((result) => {
          const { title, description } = mockAdvanceToast(result);
          const notify = result.stopped_reason === "cap_blocked" || result.stopped_reason === "pool_exhausted" ? toast.message : toast.success;
          notify(title, { description });
        })
        .catch(() => undefined);
    },
    [model]
  );
  const simToMe = useCallback(() => {
    if (myTurnBlocker || dimeSeat) {
      toast.message(myTurnBlocker ?? dimeSeat);
      return;
    }
    runAdvance("my_turn");
  }, [myTurnBlocker, dimeSeat, runAdvance]);
  const simToEnd = useCallback(() => {
    if (needsSeatConfirm(session)) setConfirmEnd(true);
    else runAdvance("end");
  }, [session, runAdvance]);

  const togglePunt = useCallback(
    (key: string) => {
      const next = session.punts.includes(key) ? session.punts.filter((k) => k !== key) : [...session.punts, key];
      model.update({ punts: next }).catch(() => undefined);
    },
    [session.punts, model]
  );

  const saveSeat = useCallback(
    (slot: number | null) => {
      model
        .update({ my_slot: slot })
        .then(() => {
          setSeatOpen(false);
          toast.success(slot == null ? "Seat cleared" : `You are drafting from seat ${slot}`);
        })
        .catch(() => undefined);
    },
    [model]
  );

  const saveKeepers = useCallback(
    (list: DraftKeeper[]) => {
      model
        .update({ keepers: list })
        .then(() => {
          setKeepersOpen(false);
          toast.success(`${list.length} keeper${list.length === 1 ? "" : "s"} saved`);
        })
        .catch(() => undefined);
    },
    [model]
  );

  const recordKeepers = useCallback(async () => {
    setRecordingKeepers(true);
    let recorded = 0;
    try {
      for (const { keeper } of pendingKeepers) {
        if (keeper.overall_pick == null) continue;
        await model.pick({
          player_id: keeper.player_id ?? null,
          espn_player_id: keeper.espn_player_id ?? null,
          player_name: keeper.name ?? null,
          by_me: true,
          source: "keeper",
          overall_pick: keeper.overall_pick,
          bid: null,
        });
        recorded += 1;
      }
      toast.success(`${recorded} keeper${recorded === 1 ? "" : "s"} recorded`);
    } catch {
      // The model said why.
    } finally {
      setRecordingKeepers(false);
    }
  }, [pendingKeepers, model]);

  const linkRoom = useCallback(async () => {
    if (!sync?.unbound) return;
    const espnLeagueId = sync.unbound.espnLeagueId;
    try {
      await sync.linkRoom();
      toast.success(`Linked to ESPN room ${espnLeagueId}`);
    } catch (error) {
      const api = toApiError(error);
      const existing = (api.data as { existing_session_id?: number } | null)?.existing_session_id;
      if (api.code === "DRAFT_ROOM_ALREADY_LINKED" && existing) {
        toast.error(`ESPN room ${espnLeagueId} is already linked to Draft #${existing}`, {
          action: { label: "Open it", onClick: () => router.push(`${DRAFT_DESK}/${existing}`) },
        });
      } else {
        toast.error(userMessage(error));
      }
    }
  }, [sync, router]);

  // A league-pending room is here for exactly this: it links to the first
  // ESPN draft the tap shows it, unasked, and the INIT that follows adopts the
  // league. Once per room and league seen, so a refusal (another room has it) is
  // not retried on every render and the banner's own button still works. Keyed
  // by room too: navigating to another room keeps this component mounted.
  const autoLinked = useRef<string | null>(null);
  useEffect(() => {
    const target = sync?.unbound && !sync.unbound.dismissed ? sync.unbound.espnLeagueId : null;
    const key = `${session.id}:${target}`;
    if (!session.league_pending || target == null || autoLinked.current === key) return;
    autoLinked.current = key;
    void linkRoom();
  }, [session.id, session.league_pending, sync?.unbound, linkRoom]);

  // ---- keyboard ----
  const move = useCallback(
    (delta: 1 | -1) => setHighlight(stepHighlight(visible.map((r) => r.player_id), activeId, delta)),
    [visible, activeId, setHighlight]
  );
  const markActive = useCallback(
    (byMe: boolean) => {
      if (!active) return;
      mark(active, byMe);
      setSearch("");
      setHighlight(null);
    },
    [active, mark, setSearch, setHighlight]
  );
  const focusPlayer = useCallback(
    (playerId: number) => {
      const row = rows.find((r) => r.player_id === playerId);
      if (!row) return;
      if (!visible.some((r) => r.player_id === playerId)) {
        setSearch("");
        setPositionFilter("all");
        if (onlyLikelyGone && row.availability !== "gone") setOnlyLikelyGone(false);
      }
      setHighlight(playerId);
    },
    [rows, visible, setSearch, setPositionFilter, onlyLikelyGone, setOnlyLikelyGone, setHighlight]
  );

  // ---- Dime's chat: Ask Dime (a row's button, or A on the active row) and Ask why put a
  // question in its box, to send or change; nothing is sent until the user sends it
  const dimeBox = useRef<ComposerHandle>(null);
  const fillDimeBox = useLatestCallback((question: string) => dimeBox.current?.fill(question));
  const askDime = useLatestCallback((row: Pick<DraftBoardRow, "name">) => fillDimeBox(askAbout(row.name, session)));

  const dialogOpen = seatOpen || keepersOpen || confirmEnd;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialogOpen || e.defaultPrevented) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target === searchRef.current) return; // the search box has its own keys
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [data-radix-popper-content-wrapper]")) return;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoLast();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = target?.closest("button, a") != null;
      switch (e.key) {
        case "/":
          e.preventDefault();
          searchRef.current?.focus();
          break;
        case "j":
        case "ArrowDown":
          e.preventDefault();
          move(1);
          break;
        case "k":
        case "ArrowUp":
          e.preventDefault();
          move(-1);
          break;
        case "Enter":
          if (onButton) return;
          e.preventDefault();
          markActive(e.shiftKey);
          break;
        case "o":
          markActive(false);
          break;
        case "m":
          markActive(true);
          break;
        case "d":
          if (writeUi && active) void draftOnEspn(active);
          break;
        case "s":
          if (mock && !simBlocker) simToMe();
          break;
        case "f":
          if (cats) toggleSort("fit_rank");
          break;
        case "b":
          setBoardSource(SOURCES[(SOURCES.indexOf(boardSource) + 1) % SOURCES.length]);
          break;
        case "t":
          toggleTheme();
          break;
        case "r":
          if (completed) router.push(model.hrefs.recap);
          break;
        case "a":
          if (active && dime.room) {
            e.preventDefault();
            askDime(active);
          }
          break;
        case "Escape":
          setHighlight(null);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialogOpen, undoLast, move, markActive, writeUi, active, draftOnEspn, mock, simBlocker, simToMe, cats, toggleSort, setBoardSource, boardSource, toggleTheme, completed, router, model.hrefs.recap, setHighlight, dime.room, askDime]);

  const onSearchKey = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.altKey) {
          if (writeUi && active) void draftOnEspn(active);
          return;
        }
        markActive(e.shiftKey);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        move(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        move(-1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (search) setSearch("");
        else searchRef.current?.blur();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !search) {
        e.preventDefault();
        undoLast();
      }
    },
    [writeUi, active, draftOnEspn, markActive, move, search, setSearch, undoLast]
  );

  // ---- what the memoized toolbar and board are handed ----
  // `mark`, `draftOnEspn` and `onSearchKey` change identity on every render (the model and
  // the sync object are rebuilt each time), so these keep one identity and call the latest.
  // Without them every highlight and every sync frame re-rendered all ~600 rows.
  const onBoardMark = useLatestCallback(mark);
  const onBoardAsk = useLatestCallback((row: DraftBoardRow) => askDime(row));
  const onBoardEspn = useLatestCallback((row: DraftBoardRow) => void draftOnEspn(row));
  const onToolbarSearchKey = useLatestCallback(onSearchKey);
  const onToolbarSearch = useCallback(
    (v: string) => {
      setSearch(v);
      setHighlight(null);
    },
    [setSearch, setHighlight]
  );

  const nextRound = tape.find((c) => c.state === "now")?.round ?? null;
  const total = session.total_picks;
  const statusKeys: Array<[string, string]> = [
    ["/", "find"],
    ["j k", "move"],
    ["⏎", "taken"],
    ["⇧⏎", "mine"],
    ...(writeUi ? ([["D", "ESPN"]] as Array<[string, string]>) : []),
    ...(followsEspnDraft(session) ? [] : ([["⌘Z", "undo"]] as Array<[string, string]>)),
    ...(mock && !simBlocker ? ([["S", "sim to me"]] as Array<[string, string]>) : []),
    ["B", "board"],
    ...(cats ? ([["F", "fit"]] as Array<[string, string]>) : []),
    ...(dime.room ? ([["A", "ask Dime"]] as Array<[string, string]>) : []),
    ["T", "theme"],
  ];

  const boardFailed = model.boardError ? (
    <div className={dk.empty}>
      <span className={dk.emptyTitle}>The board could not be loaded</span>
      <span>{model.boardError}</span>
      <button type="button" className={dk.btn} onClick={model.refetch}>
        Try again
      </button>
    </div>
  ) : null;

  return (
    <>
      <DeskBar
        desk="draft"
        demo={model.demo}
        right={sync && sync.configured && sync.state.connection !== "unconfigured" ? <SyncPill sync={sync} onLink={() => void linkRoom()} /> : null}
      >
        <span style={{ fontWeight: 600 }}>{roomTitle(session)}</span>
        <span className={dk.sub}>{roomFacts(session)}</span>
      </DeskBar>

      <div className={s.ticker}>
        <div className={s.tick}>
          <span className={dk.label}>Pick</span>
          <span className={s.tickValue}>
            {completed ? session.pick_count : Math.min(session.next_overall_pick, total ?? Infinity)}
            <span className={s.tickSub}>
              {total ? `of ${total}` : ""}
              {!completed && nextRound ? ` · R${nextRound}` : ""}
            </span>
          </span>
        </div>
        <ClockTick
          session={session}
          onTheClock={onTheClock}
          upcoming={upcoming}
          espnClock={sync?.state.onClock ?? null}
          recapHref={model.hrefs.recap}
          seatComing={seatToCome(session) && sync?.state.reconciled !== "ok"}
          onSetSeat={() => setSeatOpen(true)}
        />
        <button type="button" className={`${s.tick} ${s.tickBtn}`} onClick={() => setSeatOpen(true)} title="Set or correct which seat is yours">
          <span className={dk.label}>Seat</span>
          <span className={s.tickValue}>
            {session.my_slot ?? "—"}
            <span className={s.tickSub}>{session.league_size ? `of ${session.league_size}` : ""}</span>
          </span>
        </button>
        <div className={s.tick}>
          <span className={dk.label}>Roster</span>
          <span className={s.tickValue}>
            {players.length}
            <span className={s.tickSub}>
              {session.rounds ? `of ${session.rounds}` : ""}
              {meta && players.length ? ` · ${openSlots} starter${openSlots === 1 ? "" : "s"} open` : ""}
            </span>
          </span>
        </div>
        {!completed && atRisk > 0 ? (
          <button type="button" className={`${s.tick} ${s.tickBtn}`} onClick={() => setOnlyLikelyGone(!onlyLikelyGone)} title="Players the market expects to be gone before your next pick — click to show only them">
            <span className={dk.label}>At risk</span>
            <span className={s.tickValue}>
              {atRisk}
              <span className={s.tickSub}>{upcoming[0] != null ? `gone before #${upcoming[0]}` : "likely gone"}</span>
            </span>
          </button>
        ) : null}
        <div className={s.tickActions}>
          {mock && !simBlocker ? (
            <>
              <button type="button" className={dk.btn} disabled={model.advancing || !!myTurnBlocker || !!dimeSeat} onClick={simToMe} title={myTurnBlocker ?? dimeSeat ?? "Run the other seats up to your next pick"}>
                <FastForward size={13} />
                {model.advancing ? "Simulating…" : "Sim to my pick"}
                <span className={`${dk.kbd} ${dk.wideOnly}`}>S</span>
              </button>
              <button type="button" className={dk.btn} disabled={model.advancing || !!dimeSeat} onClick={simToEnd} title={dimeSeat ?? "Run every remaining pick, yours included"}>
                <SkipForward size={13} />
                Sim to end
              </button>
            </>
          ) : null}
          {/* ESPN makes the picks in a room that follows its draft, and only its commissioner can undo one. ⌘Z still takes back one marked by hand */}
          {followsEspnDraft(session) ? null : (
            <button type="button" className={dk.btn} disabled={model.undoing || session.picks.length === 0 || !!dimeSeat} onClick={undoLast} title={dimeSeat ?? "Undo the last pick (⌘Z)"}>
              <RotateCcw size={13} />
              Undo
            </button>
          )}
          {completed ? (
            <Link href={model.hrefs.recap} className={`${dk.btn} ${dk.btnPrimary}`}>
              Recap <span className={`${dk.kbd} ${dk.wideOnly}`}>R</span>
            </Link>
          ) : null}
        </div>
      </div>

      <PickTape cells={tape} session={session} />

      {sync?.state.reset ? (
        <div className={s.banner}>
          <span className={dk.grow}>
            <strong>ESPN reset this draft.</strong> Sync is paused so nothing is deleted on its own. Start a new room for the new draft, or resume to go on in this one.
          </span>
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={sync.resume}>
            Resume sync
          </button>
        </div>
      ) : sync?.unbound && !sync.unbound.dismissed ? (
        <div className={`${s.banner} ${s.bannerWarn}`}>
          <span className={dk.grow}>
            {session.league_pending
              ? `Linking to ESPN draft ${sync.unbound.espnLeagueId}: the room takes that league's settings and adds your team.`
              : `An ESPN draft room is open (league ${sync.unbound.espnLeagueId}). Link this room to it and its picks arrive here.`}
          </span>
          <button type="button" className={`${dk.btn} ${dk.btnSmall} ${dk.btnPrimary}`} onClick={() => void linkRoom()}>
            Link
          </button>
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={sync.ignoreRoom}>
            Ignore
          </button>
        </div>
      ) : null}

      <div className={s.room}>
        <div className={s.main}>
          <BoardToolbar
            ref={searchRef}
            meta={meta}
            rows={rows}
            visibleCount={visible.length}
            search={search}
            onSearch={onToolbarSearch}
            onSearchKey={onToolbarSearchKey}
            atRisk={atRisk}
          />
          {boardFailed ?? (
            <BoardTable
              meta={meta}
              rows={rows}
              visible={visible}
              activeId={activeId}
              onActivate={setHighlight}
              keeperIds={keeperIds}
              loading={model.boardLoading}
              message={board?.message ?? ""}
              onMark={onBoardMark}
              onEspn={writeUi ? onBoardEspn : undefined}
              espnDisabled={espnDisabled}
              marking={model.picking || completed || dime.drafting}
              pendingEspnId={sync?.state.pending?.playerId ?? null}
              dimePick={boardDimePick}
              pickLine={pickLine}
              onAsk={dime.room ? onBoardAsk : undefined}
            />
          )}
        </div>
        <aside className={s.rail}>
          <p className={`${s.phoneNote} ${dk.phoneOnly}`}>
            The board needs a computer&apos;s width. On a phone the room keeps the calls, Dime and your roster.
          </p>
          {/* The calls come with the board, and a phone has no board to say it in. */}
          {boardFailed ? <div className={`${s.phoneNote} ${dk.phoneOnly}`}>{boardFailed}</div> : null}
          <Calls
            recommendations={board?.recommendations ?? []}
            rows={rows}
            onTheClock={onTheClock}
            nextPick={upcoming[0] ?? null}
            activeId={activeId}
            onFocus={focusPlayer}
            onTake={(rec) => {
              const row = rowFor(rec);
              if (row) mark(row, true);
            }}
            onEspn={
              writeUi
                ? (rec) => {
                    const row = rowFor(rec);
                    if (row) void draftOnEspn(row);
                  }
                : undefined
            }
            espnDisabled={espnDisabled}
            marking={model.picking || completed || dime.drafting}
            loading={model.boardLoading}
            dimeId={boardDimePick?.playerId ?? null}
          />
          <DimeRail dime={dime} espnSeat={espnSeat} canSend={writeUi} session={session} onFocus={focusPlayer} box={dimeBox} onAsk={fillDimeBox} />
          <Needs board={board} onPunt={completed ? null : togglePunt} saving={model.updating} />
          <Roster
            session={session}
            board={board}
            keepers={keepers}
            onEditKeepers={() => setKeepersOpen(true)}
            onRecordKeepers={() => void recordKeepers()}
            recordingKeepers={recordingKeepers || model.picking}
            onUndo={completed || dime.drafting ? null : undoPick}
            canUndo={canUndo}
          />
        </aside>
      </div>

      <DeskStatus keys={statusKeys}>
        {model.demo ? <span>Demo · sample pool from the dev database · nothing leaves your browser</span> : null}
        {!model.demo && marketNote(meta) ? <span>{marketNote(meta)}</span> : null}
      </DeskStatus>

      <SeatDialog session={session} open={seatOpen} onOpenChange={setSeatOpen} onSave={saveSeat} saving={model.updating} />
      <KeepersDialog
        session={session}
        rows={rows}
        open={keepersOpen}
        onOpenChange={setKeepersOpen}
        onSave={saveKeepers}
        saving={model.updating}
        onEditSeat={() => {
          setKeepersOpen(false);
          setSeatOpen(true);
        }}
      />
      <DeskDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="Simulate the rest of the draft?"
        description="Every remaining pick is made, yours included. Undo works pick by pick afterwards."
        footer={
          <button
            type="button"
            className={`${dk.btn} ${dk.btnPrimary}`}
            disabled={model.advancing}
            onClick={() => {
              setConfirmEnd(false);
              runAdvance("end");
            }}
          >
            Simulate to the end
          </button>
        }
      />
    </>
  );
}

function ClockTick({
  session,
  onTheClock,
  upcoming,
  espnClock,
  recapHref,
  seatComing,
  onSetSeat,
}: {
  session: DraftSession;
  onTheClock: boolean;
  upcoming: number[];
  /** ESPN's clock, when the tap reports one. */
  espnClock: SyncState["onClock"];
  recapHref: string;
  /** ESPN hasn't been asked for the seat yet. Once it has, an empty one is for the user to set. */
  seatComing: boolean;
  onSetSeat: () => void;
}) {
  // The countdown's 250 ms tick lives here, not in the room, so a tick re-renders this one
  // box. In the room it re-rendered the room and the whole board four times a second for the
  // length of a synced draft: 20 ms of main thread a tick on an M3 (a categories board), 78 ms
  // at 4x CPU throttle. Here it is under 2 ms.
  const counting = espnClock != null && session.status !== "completed" && session.my_slot != null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now()); // `now` stood still while nobody was on the clock
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [counting, espnClock]);
  const secondsLeft = espnClock ? secondsOnClock(espnClock, now) : null;

  if (session.status === "completed") {
    return (
      <Link href={recapHref} className={`${s.tick} ${s.tickBtn}`} style={{ textDecoration: "none" }}>
        <span className={dk.label}>Draft complete</span>
        <span className={s.tickValue}>
          Read the recap <span className={s.tickSub}>→</span>
        </span>
      </Link>
    );
  }
  if (seatComing) {
    return (
      <button type="button" className={`${s.tick} ${s.tickBtn}`} onClick={onSetSeat} title="Set it yourself instead">
        <span className={dk.label}>Your turn</span>
        <span className={s.tickValue}>
          Seat from ESPN <span className={s.tickSub}>once its draft room is open</span>
        </span>
      </button>
    );
  }
  if (session.my_slot == null) {
    return (
      <button type="button" className={`${s.tick} ${s.tickBtn}`} onClick={onSetSeat}>
        <span className={dk.label} style={{ color: "var(--warn)" }}>
          Your turn
        </span>
        <span className={s.tickValue}>
          Set your seat <span className={s.tickSub}>to see whose turn it is</span>
        </span>
      </button>
    );
  }
  const clock = secondsLeft != null ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : null;
  if (onTheClock) {
    return (
      <div className={`${s.tick} ${s.clockOn}`}>
        <span className={dk.label} style={{ color: "var(--accent)" }}>
          On the clock
        </span>
        <span className={s.tickValue}>
          <span className={s.clockDot} />
          You · #{session.next_overall_pick}
          {clock ? (
            <span className={`${s.tickSub} ${s.countdown}`} data-low={secondsLeft! <= 10}>
              {clock}
            </span>
          ) : upcoming[1] ? (
            <span className={s.tickSub}>then #{upcoming[1]}</span>
          ) : null}
        </span>
      </div>
    );
  }
  const until = session.picks_until_my_turn;
  return (
    <div className={s.tick}>
      <span className={dk.label}>Your turn</span>
      <span className={s.tickValue}>
        {until != null ? `in ${until}` : "—"}
        <span className={s.tickSub}>
          {session.my_next_pick != null ? `#${session.my_next_pick}` : "no picks left"}
          {upcoming[1] != null && upcoming[0] === session.my_next_pick ? ` · then #${upcoming[1]}` : ""}
          {clock ? ` · ESPN clock ${clock}` : ""}
        </span>
      </span>
    </div>
  );
}
