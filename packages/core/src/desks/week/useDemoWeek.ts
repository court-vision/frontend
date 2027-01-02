"use client";

import { useCallback, useMemo, useState } from "react";
import { create } from "zustand";
import { DEMO_ROSTER, DEMO_TODAY, demoAssignment, demoBoard, demoRosterOn, demoTransact } from "@cv/core/lib/week-demo";
import { postSampleDesk } from "@cv/core/lib/generated/calls";
import { userMessage } from "@cv/core/lib/api-error";
import { NO_CHOICES, NO_PROTECTED } from "@cv/core/lib/week-desk-link";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneList } from "@cv/core/types/stream-lane";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { SampleSent, Staged } from "@cv/core/types/week-desk";
import { refusedDays, type DayWent, type LineupWrites, type PickupBoxes, type RosterWrites } from "@cv/core/desks/week/useTeamWrites";

export { DEMO_TEAM } from "@cv/core/lib/demo-team";

type Roster = typeof DEMO_ROSTER;

/**
 * The demo week as it stands after what was done to it. Its server (`/v1/week/sample`) stores
 * nothing: it works the week out after `sent`, everything sent so far, which goes with every ask.
 * The pickups, lanes and protections are its answer's. The roster after adds and drops and each day's
 * lineup edit are kept here too, for the boards the demo's writes answer with. One store, so the Week
 * desk and the terminal (on any desk, through the server's sample routes) change the same week. Kept
 * until the page reloads.
 */
interface DemoWeekState {
  /** Oldest first. Its server names a pickup or a lane by its place here, from 1. */
  sent: SampleSent[];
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
}

export const useDemoWeek = create<DemoWeekState>()(() => ({
  sent: [],
  roster: DEMO_ROSTER,
  edits: {},
  addsMade: 0,
  version: 1,
  pickups: [],
  lanes: { open: [], recent: [] },
  protectedIds: NO_PROTECTED,
}));

/** The demo has nothing to read again or let go of: one function, so what holds it keeps its identity. */
const noop = () => {};

/** A day's board from the store as it stands now. */
function boardFor(day: number, version: number | string): LineupState {
  const s = useDemoWeek.getState();
  const roster = demoRosterOn(s.roster, day);
  return demoBoard(roster, `demo-${version}-${day}`, day, demoAssignment(roster, s.edits, day), s.addsMade);
}

/** What is being sent in the demo: the next goes once it is in, on the week it left. */
let demoLine: Promise<unknown> = Promise.resolve();

/**
 * Send something in the demo: its server works the week out with it, and what it can't take (a day
 * played, a player already on the roster) rejects with the API's error and isn't kept.
 */
export function demoSend(what: SampleSent, then: (s: DemoWeekState) => Partial<DemoWeekState> = () => ({})): Promise<void> {
  const run = demoLine.then(async () => {
    const sent = [...useDemoWeek.getState().sent, what];
    const week = await postSampleDesk({ body: { choices: NO_CHOICES, sent } }, null);
    useDemoWeek.setState((s) => ({
      ...then(s),
      sent,
      ...(week ? { pickups: week.pickups.pending, lanes: week.lanes, protectedIds: new Set(week.protected) } : {}),
    }));
  });
  demoLine = run.catch(() => {});
  return run;
}

const demoWrites = {
  /** Whether there was anything to send: an earlier day's lineup carries into the days after it. */
  lineup: async (day: number, slots: Readonly<Staged>) => {
    const here = new Map(boardFor(day, useDemoWeek.getState().version).players.map((p) => [p.player_id, p.lineup_slot_id]));
    const moves = Object.entries(slots)
      .map(([player, to]): [number, number] => [Number(player), to])
      .filter(([player, to]) => here.has(player) && here.get(player) !== to);
    if (moves.length === 0) return false;
    await demoSend({ do: "lineup", day, moves }, (s) => ({
      edits: { ...s.edits, [day]: Object.fromEntries([...here, ...moves]) },
      version: s.version + 1,
    }));
    return true;
  },
  roster: (add: number | null, drop: number | null) =>
    demoSend({ do: "roster", add, drop }, (s) => ({
      roster: demoTransact(s.roster, add, drop),
      addsMade: s.addsMade + (add != null ? 1 : 0),
      version: s.version + 10,
    })),
};

/**
 * A write the terminal planned on the sample week, sent as the Week desk's demo sends its own: a
 * lineup or roster write keeps the boards the demo's writes answer with in step, so a later send from
 * the desk reads the week the terminal left.
 */
export function demoSendPlanned(what: SampleSent): Promise<void> {
  switch (what.do) {
    case "lineup":
      return demoWrites.lineup(what.day, Object.fromEntries(what.moves)).then(noop);
    case "lineups":
      // Each day's moves are laid over the days before it, as its server does.
      return demoSend(what, (s) => {
        const edits = { ...s.edits };
        for (const { day, lineup } of what.days) {
          edits[day] = { ...demoAssignment(demoRosterOn(s.roster, day), edits, day), ...Object.fromEntries(lineup) };
        }
        return { edits, version: s.version + 1 };
      });
    case "roster":
      return demoWrites.roster(what.add ?? null, what.drop ?? null);
    default:
      return demoSend(what);
  }
}

/** The demo's writes, as a team's: the Week desk's demo and the terminal send with the same ones. */
export function useDemoWrites(): { lineup: LineupWrites; roster: RosterWrites } {
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const clearScheduleError = useCallback(() => setScheduleError(null), []);

  const lineup = useMemo<LineupWrites>(
    () => ({
      // Its answer to the next ask is worked out after everything sent: nothing to read again.
      send: async (days) => {
        const went: DayWent[] = [];
        for (const [i, { day, slots }] of days.entries()) {
          try {
            went.push({ day, outcome: (await demoWrites.lineup(day, slots)) ? "sent" : "had_it", error: null });
          } catch (err) {
            return [...went, ...refusedDays(days.slice(i), err)];
          }
        }
        return went;
      },
      refresh: async (day) => (day >= DEMO_TODAY ? boardFor(day, Date.now()) : null),
    }),
    []
  );

  const transact = useCallback(async (add: number | null, drop: number | null) => {
    try {
      await demoWrites.roster(add, drop);
      return { status: "ok" } as const;
    } catch (err) {
      return { status: "refused", message: userMessage(err) } as const;
    }
  }, []);

  const schedulePickup = useCallback(async (add: StreamerPlayer, drop: number | null, day: number, { start, claim }: PickupBoxes) => {
    setScheduleError(null);
    try {
      await demoSend({ do: "pickup", add: add.player_id, drop, day, start_over_idle: start, claim_on_waivers: claim });
      return "ok" as const;
    } catch (err) {
      setScheduleError(userMessage(err));
      return "refused" as const;
    }
  }, []);

  return {
    lineup,
    roster: { transact, schedulePickup, scheduleError, clearScheduleError },
  };
}
