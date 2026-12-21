"use client";

import { useCallback, useMemo, useState } from "react";
import { create } from "zustand";
import {
  DEMO_DAYS,
  DEMO_ROSTER,
  DEMO_STREAMERS,
  DEMO_TODAY,
  demoAssignment,
  demoBoard,
  demoPeriod,
  demoPlan,
  demoScheduledPickup,
  demoSource,
  demoTransact,
} from "@/lib/week-demo";
import type { LineupMove, LineupState } from "@/types/lineup-editor";
import type { ScheduledPickup } from "@/types/scheduled-pickup";
import type { StreamLaneList } from "@/types/stream-lane";
import type { StreamerPlayer } from "@/types/streamer";
import type { DayLineups } from "./useDayBoards";
import { DEMO_TEAM } from "@/lib/demo-team";
import { NO_PROTECTED, type TeamCore } from "./useWeekCore";

export { DEMO_TEAM } from "@/lib/demo-team";

type Roster = typeof DEMO_ROSTER;

/**
 * The demo week as it stands after what was done to it: the roster after adds and drops, each
 * day's lineup edit (ESPN's carry-forward applied on read), the pickups, lanes and protections.
 * One store, so the Week desk and the terminal (on any desk) change the same week. Kept until the
 * page reloads.
 */
interface DemoWeekState {
  roster: Roster;
  /** Each day's own edit (where everyone sits), by player. */
  edits: Record<number, Record<number, number>>;
  /** Adds made in the demo: each uses one of the matchup's, whoever is dropped later. */
  addsMade: number;
  /** Bumped by each write, so each day's board reads as a new version. */
  version: number;
  pickups: ScheduledPickup[];
  lanes: StreamLaneList;
  protectedIds: ReadonlySet<number>;
  nextPickupId: number;
  nextLaneId: number;
}

export const useDemoWeek = create<DemoWeekState>()(() => ({
  roster: DEMO_ROSTER,
  edits: {},
  addsMade: 0,
  version: 1,
  pickups: [],
  lanes: { open: [], recent: [] },
  protectedIds: NO_PROTECTED,
  nextPickupId: 1,
  nextLaneId: 1,
}));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The demo has nothing to read again or let go of: one function, so what holds it keeps its identity. */
const noop = () => {};

/** A day's board from the store as it stands now. */
function boardFor(day: number, version: number | string): LineupState {
  const s = useDemoWeek.getState();
  return demoBoard(s.roster, `demo-${version}-${day}`, day, demoAssignment(s.roster, s.edits, day), s.addsMade);
}

/** The demo's writes, made on the store. A pickup the store refuses says why. */
export const demoWrites = {
  edit(day: number, board: LineupState, moves: LineupMove[]) {
    const next: Record<number, number> = Object.fromEntries(board.players.map((p) => [p.player_id, p.lineup_slot_id]));
    for (const m of moves) next[m.player_id] = m.to_slot_id;
    useDemoWeek.setState((s) => ({ edits: { ...s.edits, [day]: next }, version: s.version + 1 }));
  },
  transact(add: number | null, drop: number | null) {
    useDemoWeek.setState((s) => ({
      roster: demoTransact(s.roster, add, drop),
      addsMade: s.addsMade + (add != null ? 1 : 0),
      version: s.version + 10,
    }));
  },
  schedule(add: StreamerPlayer, drop: number | null, day: number): string | null {
    const s = useDemoWeek.getState();
    if (s.pickups.some((p) => p.add.player_id === add.player_id)) return `A pickup of ${add.name} is already scheduled`;
    const out = drop != null ? s.roster.find((r) => r.id === drop) ?? null : null;
    const pickup = demoScheduledPickup(s.nextPickupId, add, out, day);
    useDemoWeek.setState({
      nextPickupId: s.nextPickupId + 1,
      pickups: [...s.pickups, pickup].sort((a, b) => a.scoring_period_id - b.scoring_period_id || a.id - b.id),
    });
    return null;
  },
};

/**
 * The demo week as a team's core: what the Week desk's demo draws and what the terminal reads of
 * the demo team. Its sends wait a moment, as a real one would.
 */
export function useDemoCore(): { core: TeamCore; roster: Roster; boards: Array<LineupState | undefined> } {
  const roster = useDemoWeek((s) => s.roster);
  const version = useDemoWeek((s) => s.version);
  const pickups = useDemoWeek((s) => s.pickups);
  const lanes = useDemoWeek((s) => s.lanes);
  const protectedIds = useDemoWeek((s) => s.protectedIds);
  const [applying, setApplying] = useState(false);
  const [transacting, setTransacting] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const clearScheduleError = useCallback(() => setScheduleError(null), []);

  // Built from the store, whose every write bumps the version
  const boards = useMemo(
    () => DEMO_DAYS.map((d) => (d.index >= DEMO_TODAY ? boardFor(d.index, version) : undefined)),
    [version]
  );
  const source = useMemo(() => demoSource(roster), [roster]);
  const makeSource = useCallback(() => source, [source]);

  const apply = useCallback(async (day: number, board: LineupState, moves: LineupMove[]) => {
    setApplying(true);
    await wait(350);
    demoWrites.edit(day, board, moves);
    setApplying(false);
    return { lineup: boardFor(day, Date.now()), verified: true };
  }, []);
  const todayBoard = boards[DEMO_TODAY];
  const lineup = useMemo<DayLineups>(
    () => ({
      boards,
      todayDay: DEMO_TODAY,
      boardDate: DEMO_DAYS[DEMO_TODAY]?.date ?? null,
      periodOf: (day) => demoPeriod(day),
      loading: false,
      apply,
      // The demo's boards are built from its own edits on every render: nothing to read again.
      settle: () => {},
      refresh: async (day) => (day >= DEMO_TODAY ? boardFor(day, Date.now()) : null),
      planToday: async () => demoPlan(todayBoard!),
      applying,
    }),
    [boards, apply, todayBoard, applying]
  );

  const transact = useCallback(async (add: number | null, drop: number | null) => {
    setTransacting(true);
    await wait(450);
    demoWrites.transact(add, drop);
    setTransacting(false);
    return { status: "ok" } as const;
  }, []);

  const schedulePickup = useCallback(async (add: StreamerPlayer, drop: number | null, day: number) => {
    setScheduleError(null);
    setScheduling(true);
    await wait(400);
    const refused = demoWrites.schedule(add, drop, day);
    setScheduling(false);
    if (refused) {
      setScheduleError(refused);
      return "refused" as const;
    }
    return "ok" as const;
  }, []);

  const rosterIds = useMemo(() => new Set(roster.map((r) => r.id)), [roster]);
  const streamers = useMemo(() => DEMO_STREAMERS.filter((s) => !rosterIds.has(s.player_id)), [rosterIds]);
  const pickupList = useMemo(() => ({ pending: pickups, recent: [] }), [pickups]);

  const core: TeamCore = {
    demo: true,
    status: "ready",
    message: null,
    teamId: DEMO_TEAM.id,
    makeSource,
    lineup,
    transact,
    transacting,
    transactError: null,
    clearTransactError: noop,
    pickups: pickupList,
    schedulePickup,
    scheduling,
    scheduleError,
    clearScheduleError,
    lanes,
    protectedIds,
    streamers,
    streamersLoading: false,
    requestStreamers: noop,
  };
  return { core, roster, boards };
}
