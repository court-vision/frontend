"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DeskDialog } from "@/components/desk/DeskDialog";
import dk from "@/components/desk/desk.module.css";
import { importFailure, type ImportFailure } from "@cv/core/lib/draft-import";
import { DEMO_POOL } from "@cv/core/lib/draft-demo";
import { draftableSpots } from "@cv/core/lib/draft-roster";
import { DRAFT_SPORTS, draftSportOf, sportOf, type SportKey } from "@cv/core/lib/sports";
import { useTeamLeagueQuery } from "@cv/core/hooks/useTeams";
import type { DraftKind, DraftSession, DraftType, ScoringFormat } from "@cv/core/types/draft";
import { NO_TEAM, createFormStart, importFormStart, newRoomBody, roomInTheWay, seatFromEspn, type LobbyModel, type TeamChoice } from "@cv/core/desks/draft/model";
import s from "./draft.module.css";

/** Where the picks come from — the one choice that shapes everything else about a room. */
const SOURCES: Array<{ value: DraftKind; title: string; text: string; espnOnly?: boolean; noTeamOnly?: boolean }> = [
  {
    value: "live",
    title: "This league's ESPN draft",
    text: "Picks arrive from your league's ESPN draft room through the Draft Tap. The room is linked to that league from the start.",
    espnOnly: true,
  },
  {
    // A league joined minutes before its draft: no time to add the team first.
    value: "live",
    title: "An ESPN draft I'm joining now",
    text: "Start the room first. When the Draft Tap connects to the ESPN draft room, this room links to that league, reads its settings and adds your team to your account.",
    noTeamOnly: true,
  },
  {
    value: "mock",
    title: "A mock draft",
    text: "Court Vision plays the other seats, or join any ESPN mock lobby with these settings and the room follows it.",
  },
  {
    value: "manual",
    title: "I enter every pick",
    text: "Nothing connects to ESPN; you record picks as they happen.",
  },
];

/**
 * Start a room. Two questions decide its shape: whose settings it uses (a
 * team's league, or none) and where its picks come from. Everything the
 * provider told us is prefilled from the league, so the one thing asked is
 * which seat is yours, and not even that when the room follows an ESPN draft,
 * which says it.
 */
export function CreateRoomDialog({
  open,
  onOpenChange,
  model,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: LobbyModel;
  onCreated: (session: DraftSession) => void;
}) {
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState<number>(NO_TEAM);
  const [noLeague, setNoLeague] = useState<SportKey>("nba");
  const [kind, setKind] = useState<DraftKind>("mock");
  const [draftType, setDraftType] = useState<DraftType | "">("");
  const [seats, setSeats] = useState("10");
  const [rounds, setRounds] = useState("");
  const [slot, setSlot] = useState<number | null>(null);
  const [format, setFormat] = useState<ScoringFormat>("points");
  const [existing, setExisting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Fresh form each time it opens, on the selected team when it is one of
  // yours. Keyed on plain values, not on `model.teams`, which is a new list on
  // every lobby render: a reset then would wipe what the dialog is showing,
  // such as the link to the league's existing room.
  const { teamId: startTeam, kind: startKind } = createFormStart(model.teams, model.selectedTeamId);
  const startSport = draftSportOf(model.teams.find((t) => t.id === startTeam));
  useEffect(() => {
    if (!open) return;
    setName("");
    setTeamId(startTeam);
    setNoLeague(startSport);
    setKind(startKind);
    setDraftType("");
    setSeats("10");
    setRounds("");
    setSlot(null);
    setFormat("points");
    setExisting(null);
  }, [open, startTeam, startSport, startKind]);

  const team: TeamChoice | null = model.teams.find((t) => t.id === teamId) ?? null;
  const sport = sportOf(team ? team.sport : noLeague);
  const sources = SOURCES.filter((src) => (!src.espnOnly || team?.espn) && (!src.noTeamOnly || !team));
  useEffect(() => {
    if (!sources.some((src) => src.value === kind)) setKind("mock");
  }, [sources, kind]);

  // `draft_settings` lives on the league detail, not the team summary: fetched to size the seat picker.
  const league = useTeamLeagueQuery(team?.id ?? null);
  const leagueSeats = league.data?.draft_settings.pick_order?.length ?? 0;
  const leagueUnknown = team !== null && league.isPending;
  const ownSeats = useMemo(() => {
    if (team) return null;
    const n = Number(seats);
    return Number.isInteger(n) && n >= 2 && n <= (model.demo ? 16 : 30) ? n : null;
  }, [team, seats, model.demo]);
  const seatCount = leagueSeats > 0 ? leagueSeats : ownSeats ?? 0;
  useEffect(() => {
    setSlot((x) => (x != null && x > seatCount ? null : x));
  }, [seatCount]);
  const roundsValue = rounds === "" ? null : Math.max(1, Math.floor(Number(rounds)));
  // What a blank field means, as the backend fills it: the league's draftable
  // roster (starters plus bench) when it has synced one, else the sport's usual.
  const defaultRounds = (team ? draftableSpots(league.data?.roster_slots) : null) ?? sport.draft.rounds;
  const tooBig = model.demo && ownSeats != null && ownSeats * (roundsValue ?? defaultRounds) > DEMO_POOL;
  const espnSeat = seatFromEspn(kind);
  const slotRequired = leagueSeats > 0 && !espnSeat;
  const blocked = (slotRequired && slot == null) || leagueUnknown || (!team && ownSeats == null) || tooBig;

  const create = async () => {
    setBusy(true);
    setExisting(null);
    try {
      const session = await model.create(
        newRoomBody({ name, team, sport: model.demo ? undefined : sport.key, kind, draftType: draftType === "" ? null : draftType, seats: ownSeats, slot, rounds: roundsValue, format, demo: model.demo })
      );
      onCreated(session);
    } catch (error) {
      // One live room per league: point at the one that exists.
      const id = roomInTheWay(error);
      if (id != null) setExisting(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="New draft room"
      description={model.demo ? "A demo room drafts from a real snapshot of this season's pool, in your browser." : undefined}
      footer={
        <button type="button" className={`${dk.btn} ${dk.btnPrimary}`} disabled={blocked || busy || model.creating} onClick={() => void create()}>
          {busy ? "Opening…" : "Open room"}
        </button>
      }
    >
      <div className={s.field}>
        <span className={s.fieldLabel}>Name</span>
        <input className={dk.input} value={name} maxLength={80} placeholder="Optional — e.g. Home league, mock 3" onChange={(e) => setName(e.target.value)} />
      </div>

      {!model.demo ? (
        <div className={s.field}>
          <span className={s.fieldLabel}>Settings from</span>
          <select
            className={dk.input}
            aria-label="Settings from"
            value={teamId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setTeamId(id);
              // Dropping the team keeps "live" from quietly becoming a league-pending room: that one is chosen, not inherited.
              if (id === NO_TEAM && kind === "live") setKind("mock");
            }}
          >
            <option value={NO_TEAM}>No league — generic settings</option>
            {model.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.tag}
              </option>
            ))}
          </select>
          <span className={s.fieldHelp}>
            {team
              ? "Draft type, pick order, rounds and keepers come from this team's league."
              : kind === "live"
                ? "Placeholders until the Draft Tap connects: the ESPN league's own teams, scoring and rounds take over."
                : "Say how many teams and how the league scores."}
            {model.leftOut ? ` ${model.leftOut}` : null}
          </span>
        </div>
      ) : null}

      {!team && !model.demo && DRAFT_SPORTS.length > 1 ? (
        <div className={s.field}>
          <span className={s.fieldLabel}>Sport</span>
          <Choice label="Sport" value={sport.key} onChange={setNoLeague} of={DRAFT_SPORTS.map((x) => [x.key, x.name.toUpperCase()] as const)} />
        </div>
      ) : null}

      {!team ? (
        <div className={s.row2}>
          <div className={s.field}>
            <span className={s.fieldLabel}>Teams</span>
            <input className={dk.input} aria-label="Teams" type="number" min={2} max={model.demo ? 16 : 30} value={seats} onChange={(e) => setSeats(e.target.value)} />
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel}>Scoring</span>
            <Choice label="Scoring" value={format} onChange={setFormat} of={[["points", "POINTS"], ["categories", sport.draft.categories.toUpperCase()]]} />
          </div>
        </div>
      ) : null}

      {!model.demo ? (
        <div className={s.field}>
          <span className={s.fieldLabel}>Picks come from</span>
          <div className={s.choices} role="radiogroup">
            {sources.map((src) => (
              <button key={src.title} type="button" role="radio" aria-checked={kind === src.value} className={s.choice} onClick={() => setKind(src.value)}>
                <span className={s.radio} />
                <span>
                  <div className={s.choiceTitle}>{src.title}</div>
                  <div className={s.choiceText}>{src.text}</div>
                </span>
              </button>
            ))}
          </div>
          {existing ? (
            <span className={dk.error}>
              This league&apos;s draft already has a room —{" "}
              <a className={dk.link} href={model.hrefFor(existing)}>
                open #{existing}
              </a>
              .
            </span>
          ) : null}
        </div>
      ) : null}

      <div className={s.field}>
        <span className={s.fieldLabel}>Your seat {slotRequired ? "" : "(optional)"}</span>
        {seatCount > 0 ? (
          <div className={s.seats}>
            {Array.from({ length: seatCount }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={s.seatBtn} aria-pressed={slot === n} onClick={() => setSlot(slot === n ? null : n)}>
                {n}
              </button>
            ))}
          </div>
        ) : leagueUnknown || !espnSeat ? (
          <span className={s.fieldHelp}>{leagueUnknown ? "Reading the league's pick order…" : "No pick order yet — set your seat in the room once there is one."}</span>
        ) : null}
        {espnSeat && !leagueUnknown ? <span className={s.fieldHelp}>Leave it empty and we&apos;ll read it from ESPN when the Draft Tap connects.</span> : null}
      </div>

      <div className={s.row2}>
        {!model.demo ? (
          <div className={s.field}>
            <span className={s.fieldLabel}>Draft type</span>
            <select className={dk.input} aria-label="Draft type" value={draftType} onChange={(e) => setDraftType(e.target.value as DraftType | "")}>
              <option value="">{team ? "League default" : "Snake"}</option>
              <option value="snake">Snake</option>
              <option value="auction">Auction</option>
            </select>
          </div>
        ) : null}
        <div className={s.field}>
          <span className={s.fieldLabel}>Rounds</span>
          <input className={dk.input} type="number" min={1} max={40} value={rounds} placeholder={String(defaultRounds)} onChange={(e) => setRounds(e.target.value)} />
        </div>
      </div>
      {tooBig ? <span className={dk.error}>The demo pool holds {DEMO_POOL} players: fewer teams or rounds.</span> : null}
    </DeskDialog>
  );
}

/** One of a few, side by side. */
function Choice<K extends string>({ label, value, onChange, of }: { label: string; value: K; onChange: (to: K) => void; of: ReadonlyArray<readonly [K, string]> }) {
  return (
    <div className={dk.rail} role="radiogroup" aria-label={label}>
      {of.map(([key, title]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} className={`${dk.seg} ${value === key ? dk.segOn : ""}`} onClick={() => onChange(key)} style={{ flex: 1, justifyContent: "center" }}>
          {value === key ? <span className={dk.segPill} /> : null}
          <span className={dk.segLabel}>{title}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Import a finished ESPN draft: a room is opened for the team, the completed
 * draft folded in, and the recap opened. ESPN writes picks only when the draft
 * completes, so an unfinished one is refused.
 */
export function ImportDialog({
  open,
  onOpenChange,
  teams,
  leftOut,
  otherTeams,
  selectedTeamId,
  onImport,
  onDone,
  openRoom,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teams: TeamChoice[];
  leftOut: string | null;
  otherTeams: number;
  selectedTeamId: number | null;
  onImport: (teamId: number, name: string | null) => Promise<DraftSession>;
  onDone: (session: DraftSession) => void;
  openRoom: (id: number) => void;
}) {
  const [teamId, setTeamId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ImportFailure | null>(null);
  // Fresh form each time it opens. Keyed on the starting team, not on `teams`
  // (a new list on every lobby render), so a failed import's message and its
  // "Open it" outlast the re-render the failure itself causes.
  const startTeam = importFormStart(teams, selectedTeamId);
  useEffect(() => {
    if (!open) return;
    setTeamId(startTeam);
    setName("");
    setFailure(null);
  }, [open, startTeam]);

  const run = async () => {
    if (teamId == null) return;
    setBusy(true);
    setFailure(null);
    try {
      const session = await onImport(teamId, name.trim() || null);
      toast.success(`Imported ${session.pick_count} pick${session.pick_count === 1 ? "" : "s"} from ESPN`);
      onDone(session);
    } catch (error) {
      const f = importFailure(error);
      const kept = (error as { keptSessionId?: number } | null)?.keptSessionId;
      setFailure(f.outcomeUnknown && kept != null ? { ...f, existingSessionId: kept } : f);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import an ESPN draft"
      description="Drafted without a room? Fold the finished ESPN draft in and read its recap: every pick priced, every seat graded."
      footer={
        <button type="button" className={`${dk.btn} ${dk.btnPrimary}`} disabled={busy || teamId == null} onClick={() => void run()}>
          {busy ? "Importing…" : "Import"}
        </button>
      }
    >
      {teams.length === 0 ? (
        <span className={s.fieldHelp}>Only ESPN drafts can be imported, and none of your teams is in an ESPN league{leftOut ? " it reads" : ""}.{leftOut ? ` ${leftOut}` : null}</span>
      ) : (
        <>
          <div className={s.field}>
            <span className={s.fieldLabel}>Team</span>
            <select className={dk.input} aria-label="Team" value={teamId ?? ""} onChange={(e) => setTeamId(Number(e.target.value))}>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.tag}
                </option>
              ))}
            </select>
            {otherTeams > 0 ? <span className={s.fieldHelp}>Yahoo drafts cannot be imported yet.</span> : null}
            {leftOut ? <span className={s.fieldHelp}>{leftOut}</span> : null}
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel}>Name</span>
            <input className={dk.input} value={name} maxLength={80} placeholder="Optional" onChange={(e) => setName(e.target.value)} />
          </div>
        </>
      )}
      {failure ? (
        <span className={dk.error}>
          {failure.message}{" "}
          {failure.existingSessionId != null ? (
            <button type="button" className={dk.link} style={{ background: "none", border: 0, padding: 0, font: "inherit", cursor: "pointer" }} onClick={() => openRoom(failure.existingSessionId!)}>
              Open it
            </button>
          ) : null}
        </span>
      ) : null}
    </DeskDialog>
  );
}
