"use client";

/*
 * The terminal's own read of a team: the week of the team its cwd is in, whatever page is open
 * (James, 2026-12-21: "self-contained, almost like a headless version of court vision"). It reads
 * through the Week desk's own queries (`useWeekCore`), so a team the desk has open is read once,
 * and draws nothing: it hands the terminal what `ls`, Tab, `stats`, the writes and the macros read.
 * Lineups are ESPN's as set: the terminal's writes skip the desk's tray, so nothing staged there
 * counts here.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Staged } from "@/lib/lineup-editor";
import { addsCountFrom, firstTipAt } from "@/lib/market";
import { dropBlockedReason, withoutDropped, type DropLeave } from "@/lib/drops";
import { shellDays, type ShellPlayer, type ShellTeam } from "@/lib/terminal";
import { sourceFromStreamer } from "@/lib/week-source";
import {
  buildWeekGrid,
  defaultViewDay,
  weekRoster,
  type GridInput,
  type Incoming,
  type WeekSource,
} from "@/lib/week-grid";
import type { StreamerPlayer } from "@/types/streamer";
import { terminalDropped, useTerminalContext, type TerminalContext } from "@/components/desk/useTerminal";
import { useViewerZone } from "@/hooks/useViewerZone";
import { monthDay, oppShort, tip } from "./format";
import { DayList, WeekList } from "./terminal-list";
import { useWeekShell, type WeekShellInput } from "./terminal-writes";
import { useDemoCore } from "./useDemoWeek";
import { useWeekCore, type TeamCore } from "./useWeekCore";

const NO_STAGING: Staged = {};
const NO_DAYS: ReadonlySet<number> = new Set();
const NO_LEAVES: DropLeave[] = [];
/** The five positions, for the terminal's line about a player ("PG/SG"). */
const BASE_POSITIONS = ["PG", "SG", "SF", "PF", "C"];
/** A roster player's positions from the slots he may fill (ids 0-4 are PG to C). */
function positionsOf(eligible: readonly number[]): string | null {
  return BASE_POSITIONS.filter((_, i) => eligible.includes(i)).join("/") || null;
}

/** A previewed add: made now, or scheduled for `from` (the roster stands until then). */
function incomingFor(player: Incoming["player"], replaces: number, from: number | null | undefined): Incoming {
  return from != null ? { player, replaces, from } : { player, replaces };
}

/**
 * Reads `team` for the terminal and registers what it holds. The demo has one sample team, whose
 * week the Week desk's demo shares.
 */
export default function TerminalTeam({ team, demo }: { team: ShellTeam; demo: boolean }) {
  return demo ? <DemoTeam team={team} /> : <LiveTeam team={team} />;
}

function LiveTeam({ team }: { team: ShellTeam }) {
  const { core } = useWeekCore(team.id);
  return <TeamShell team={team} core={core} />;
}

function DemoTeam({ team }: { team: ShellTeam }) {
  const { core } = useDemoCore();
  return <TeamShell team={team} core={core} />;
}

/** Why a team's week can't be read, for the terminal to print. */
function failure(core: TeamCore, team: ShellTeam): string | null {
  switch (core.status) {
    case "signed-out":
      return "sign in to read your teams";
    case "no-team":
      return `${team.slug} isn't one of your teams`;
    case "error":
      return core.message ?? `${team.name}'s week couldn't be read`;
    case "empty":
      return `${team.name} has no matchup week under way`;
    default:
      return null;
  }
}

function TeamShell({ team, core }: { team: ShellTeam; core: TeamCore }) {
  const tz = useViewerZone();
  const { lineup, makeSource, requestStreamers } = core;
  const rawBoards = lineup.boards;
  const todayDay = lineup.todayDay;
  // Today's lineup as ESPN holds it: what an add / drop is pinned to.
  const rawToday = todayDay != null ? rawBoards[todayDay] ?? null : null;
  const rawBoard = rawToday ?? rawBoards.find((b) => !!b) ?? null;
  const source = useMemo(() => makeSource(rawBoard, rawBoards), [makeSource, rawBoard, rawBoards]);
  const roster = useMemo(() => (source ? weekRoster(source) : []), [source]);

  // After today's first tip an add made now counts from tomorrow (as on the Week desk); the clock
  // is read again right after the tip, so the terminal turns over with it.
  const tipAt = useMemo(() => (source ? firstTipAt(source, rawBoard) : null), [source, rawBoard]);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (tipAt == null) return;
    const wait = tipAt - Date.now();
    if (wait > 2 ** 31 - 1) return;
    // A week read after the tip passed (the clock still says before it) turns over at once.
    const t = setTimeout(() => setClock((c) => (c > tipAt ? c : Date.now())), Math.max(wait + 1000, 0));
    return () => clearTimeout(t);
  }, [tipAt]);
  const addFrom = useMemo(() => (source ? addsCountFrom(source, rawBoard, clock) : null), [source, rawBoard, clock]);
  const dropFrom = addFrom ?? todayDay;

  // ---- the week as ESPN holds it, and what one change of the terminal's does to it ----
  const dayBoards = useMemo(() => rawBoards.map((b) => (b ? { board: b, staged: NO_STAGING } : null)), [rawBoards]);
  const viewDay = source ? defaultViewDay(source) : 0;
  const build = useCallback(
    (src: WeekSource, over: Partial<GridInput> = {}) =>
      buildWeekGrid({ source: src, board: rawBoard, staged: NO_STAGING, dayBoards, incoming: null, dropping: NO_LEAVES, viewDay, mode: "espn", held: NO_DAYS, ...over }),
    [rawBoard, dayBoards, viewDay]
  );
  const grid = useMemo(() => (source ? build(source) : null), [source, build]);
  const weekWith = useCallback(
    (over: { day?: number; next?: Staged; leave?: DropLeave; incoming?: Incoming | null } = {}) => {
      if (!source) return 0;
      const leaves = over.leave ? [over.leave] : NO_LEAVES;
      const bs = withoutDropped(rawBoards, leaves);
      const dbs = bs.map((b, i) => (b ? { board: b, staged: i === over.day && over.next ? over.next : NO_STAGING } : null));
      const b0 = (todayDay != null ? bs[todayDay] : undefined) ?? bs.find((b) => !!b) ?? null;
      const st0 = todayDay != null ? dbs[todayDay]?.staged ?? NO_STAGING : NO_STAGING;
      return build(source, { board: b0, staged: st0, dayBoards: dbs, dropping: leaves, incoming: over.incoming ?? null }).projected.you;
    },
    [source, rawBoards, todayDay, build]
  );
  const weekNow = useMemo(() => weekWith(), [weekWith]);
  const faGain = useCallback(
    (fa: StreamerPlayer, replaces: number, from: number | null = null) => {
      if (!source) return 0;
      const at = from ?? addFrom;
      return weekWith({ incoming: incomingFor(sourceFromStreamer(fa, source.days, null, at), replaces, at) }) - weekNow;
    },
    [source, addFrom, weekWith, weekNow]
  );

  // ---- pickups, lanes and protections: why a drop or an add is refused ----
  const { periodOf } = lineup;
  /** A later day a pickup is scheduled for, rather than made now (as on the Week desk). */
  const schedulable = useCallback(
    (day: number) => !!source && source.days[day]?.kind === "future" && periodOf(day) != null && day !== addFrom,
    [source, periodOf, addFrom]
  );
  const pending = core.pickups.pending;
  const pickupDayLabel = useCallback(
    (date: string) => {
      const d = source?.days.find((x) => x.date === date);
      return d ? d.dow : monthDay(date);
    },
    [source]
  );
  const laneHolders = useMemo(
    () => new Set(core.lanes.open.filter((l) => l.status === "active").map((l) => l.holder.player_id)),
    [core.lanes.open]
  );
  const { protectedIds, demo } = core;
  const dropReason = useCallback(
    (id: number) => {
      const pickup = pending.find((p) => p.drop?.player_id === id);
      return dropBlockedReason({
        player: { id, name: roster.find((p) => p.id === id)?.name ?? `#${id}` },
        board: rawToday,
        laneHolders,
        protectedIds,
        scheduled: pickup ? { add: pickup.add.name, day: pickupDayLabel(pickup.nba_date) } : null,
        // The tray's staged add is the Week desk's; the terminal never holds one.
        pinnedDrops: false,
        demo,
        afterTip: addFrom != null,
        tomorrow: addFrom != null ? rawBoards[addFrom] ?? null : null,
      });
    },
    [pending, roster, rawToday, laneHolders, protectedIds, pickupDayLabel, demo, addFrom, rawBoards]
  );

  // ---- who the terminal can name: yours, theirs, the free agents read ----
  const faById = useMemo(() => new Map(core.streamers.map((f) => [f.player_id, f])), [core.streamers]);
  const days = useMemo(() => (source ? shellDays(source.days) : []), [source]);
  const players = useMemo<ShellPlayer[]>(() => {
    if (!source) return [];
    const mine = [...source.mine, ...(source.arriving ?? [])].map(
      (p): ShellPlayer => ({ name: p.name, team: p.team, pos: positionsOf(p.eligible), nbaId: p.nbaId, espnId: p.id, where: "roster" })
    );
    const theirs = source.opponents.map(
      (p): ShellPlayer => ({ name: p.name, team: p.team ?? null, pos: null, nbaId: p.nbaId ?? null, espnId: p.id, where: "opp" })
    );
    const market = [...faById.values()].map(
      (f): ShellPlayer => ({
        name: f.name,
        team: f.team,
        pos: f.valid_positions.filter((v) => BASE_POSITIONS.includes(v)).join("/") || null,
        nbaId: f.nba_player_id,
        espnId: f.player_id,
        where: "fa",
      })
    );
    return [...mine, ...theirs, ...market];
  }, [source, faById]);

  // The free agents: read once the terminal asks for them (an add, `@fa`), as the market reads them.
  const [poolAsked, setPoolAsked] = useState(false);
  const marketReady = !core.streamersLoading && (core.streamers.length > 0 || poolAsked);
  const market = useMemo(
    () => ({
      ready: marketReady,
      load: () => {
        setPoolAsked(true);
        requestStreamers();
      },
    }),
    [marketReady, requestStreamers]
  );

  // The writes and macros read the team when they run (filled in below, after a render).
  const shellRef = useRef<WeekShellInput | null>(null);
  const { writes, macro } = useWeekShell(shellRef, team.id);
  const shellInput: WeekShellInput | null = source
    ? {
        teamId: team.id,
        teamName: team.name,
        demo,
        source,
        rawBoards,
        todayDay,
        addFrom,
        lineup,
        transact: core.transact,
        schedulePickup: core.schedulePickup,
        scheduleError: core.scheduleError,
        schedulable,
        pending,
        pickupDayLabel,
        laneHolders,
        protectedIds,
        dropReason,
        roster,
        players,
        faById,
        streamers: core.streamers,
        marketReady,
        faGain,
        dropGain: (id) => (dropFrom == null ? 0 : weekWith({ leave: { id, from: dropFrom } }) - weekNow),
        lineupGain: (day, next) => weekWith({ day, next }) - weekNow,
        // The Week desk on this team (on screen or not) lets go of what it had staged on him.
        onDropped: (id) => terminalDropped(team.id, id),
        tz,
      }
    : null;
  useLayoutEffect(() => {
    shellRef.current = shellInput;
  });
  // Once this reader lets go (the pane closed, the prompt left), a plan it made sends nothing.
  useEffect(
    () => () => {
      shellRef.current = null;
    },
    []
  );

  const failed = failure(core, team);
  const boardsLoading = lineup.loading;
  const ctx = useMemo<TerminalContext | null>(() => {
    if (failed) return { teamId: team.id, failed };
    // Each day's ESPN lineup on its first read: a listing drawn before it would show a guessed one.
    if (!source || !grid || boardsLoading) return null;
    const teamId = team.id;
    const tonight = (p: ShellPlayer) => {
      const today = source.todayIndex;
      if (today == null || p.espnId == null || p.where === "fa") return null;
      const found =
        p.where === "roster"
          ? [...source.mine, ...(source.arriving ?? [])].find((x) => x.id === p.espnId)
          : source.opponents.find((x) => x.id === p.espnId);
      const game = found?.games[today] ?? null;
      if (!game) return null;
      const opp = oppShort(game.opp);
      const when = game.status === "live" ? game.clock ?? "live" : game.status === "final" ? "final" : tip(game.time, source.days[today]?.date, { tz });
      return { line: game.line ?? null, fpts: game.fpts, label: `${opp} ${when}${game.out ? " · out" : ""}` };
    };
    return {
      teamId,
      label: `${team.name} · week ${source.period}`,
      days,
      players,
      list: (place, here) => {
        if (place.kind === "team" && place.team.id === teamId) return <WeekList source={source} grid={grid} days={days} focus={here} />;
        if (place.kind === "day" && place.team.id === teamId && place.day) return <DayList grid={grid} index={place.day.index} day={place.day} tz={tz} />;
        return null;
      },
      tonight,
      writes,
      macro,
      market,
      dime: (day) => {
        const d = day ? source.days[day.index] : null;
        const when = d ? `${d.dow} ${d.date}${d.kind === "today" ? " (today)" : ""}` : "the whole week";
        return `team ${teamId} (${team.name}), week ${source.period}, ${when}, lineups as set on ESPN`;
      },
    };
  }, [failed, team.id, team.name, source, grid, boardsLoading, days, players, tz, writes, macro, market]);
  useTerminalContext(ctx);
  return null;
}
