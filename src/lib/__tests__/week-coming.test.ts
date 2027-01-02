import { describe, expect, test } from "bun:test";
import { withComing } from "@cv/core/desks/week/coming";
import { NOW_DAY, type TrayDay } from "@cv/core/desks/week/tray";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { WeekAct, WeekDeskData } from "@cv/core/types/week-desk";

const [PG, UT, BE] = [0, 11, 12];
const [WEMBY, WHITE, MAXEY, KESSLER, DANIELS] = [1, 2, 3, 4, 9];
const SLOTS = [{ slotId: PG, group: "active" }, { slotId: UT, group: "active" }, { slotId: BE, group: "bench" }, { slotId: BE, group: "bench" }];
const SEATS = [MAXEY, WEMBY, WHITE, KESSLER].map((playerId) => ({ playerId }));
const SWAP: [number, number][] = [[WHITE, PG], [MAXEY, BE]];

/** A week of two days, today the first, as far as the tray's columns go by it. */
const week = ({ addsFrom = null as number | null, today_day = 0 as number | null } = {}) =>
  ({
    today_day,
    boards: [0, 1].map(() => ({ players: [WEMBY, MAXEY, WHITE, KESSLER].map((player_id) => ({ player_id })) })),
    desk: {
      source: { sport: "nba", days: [{ dow: "Tue", date: "2026-11-10" }, { dow: "Wed", date: "2026-11-11" }], mine: [[WEMBY, "Victor Wembanyama"], [WHITE, "Derrick White"], [MAXEY, "Tyrese Maxey"], [KESSLER, "Walker Kessler"]].map(([id, name]) => ({ id, name })) },
      grid: { lineups: { slots: SLOTS, seats: [SEATS, SEATS] } },
      moves: [{ [WHITE]: [{ slot: PG, with: MAXEY, moves: SWAP, gain: 36.5 }] }, {}],
      roster: [{ id: KESSLER, dropGain: -4 }],
      addsFrom,
    },
  }) as unknown as WeekDeskData;
const agents = new Map([[DANIELS, { player_id: DANIELS, name: "Dyson Daniels", team: "ATL" } as StreamerPlayer]]);
const column = (over: Partial<TrayDay>): TrayDay => ({ day: 0, dow: "Tue", date: "11/10", moves: [], drops: [], swap: null, delta: 5, problems: [], error: null, ...over });

const move = (day = 0, moves = SWAP): WeekAct => ({ do: "move", day, moves });
const add = (drop: number | null = KESSLER, from: number | null = null): WeekAct => ({ do: "add", pick: { player: DANIELS, drop, from, bench: false, took: null } });
const SWAPPED = [
  { playerId: WHITE, name: "Derrick White", from: BE, to: PG, role: "start" as const },
  { playerId: MAXEY, name: "Tyrese Maxey", from: PG, to: BE, role: "bench" as const },
];
const tray = (days: TrayDay[], acts: WeekAct[], of = week()) => withComing(days, acts, of, agents);

describe("a press on its way, in the tray", () => {
  test("a lineup move opens its day, with what the week said it brings", () => {
    expect(tray([], [move()])).toEqual({ days: [column({ moves: SWAPPED, delta: 36.5 })], gain: 36.5 });
  });

  test("two who trade their spots stand as the lineup has them, whoever was moved", () => {
    const trade: WeekAct = { do: "move", day: 0, moves: [[MAXEY, UT], [WEMBY, PG]] };
    expect(tray([], [trade]).days[0]!.moves.map((m) => [m.playerId, m.role])).toEqual([[WEMBY, "shift"], [MAXEY, "shift"]]);
  });

  test("once the answer has it, nothing is added to that", () => {
    const answered = [column({ moves: SWAPPED, delta: 36.5 })];
    expect(tray(answered, [move()])).toEqual({ days: answered, gain: 0 });
  });

  test("it goes beside what the day has, which then brings nobody knows what, and days keep their order", () => {
    const { days, gain } = tray([column({ day: 1, dow: "Wed", date: "11/11", moves: SWAPPED })], [move(), { do: "drop", player: KESSLER }]);
    expect(days.map((d) => [d.day, d.moves.length, d.drops.length, d.delta])).toEqual([[0, 2, 1, null], [1, 2, 0, 5]]);
    expect(gain).toBe(32.5);
  });

  test("a move of somebody who is moved that day already is for the server to say", () => {
    const moved = [column({ moves: SWAPPED })];
    expect(tray(moved, [move(0, [[WHITE, UT], [WEMBY, PG]])]).days).toBe(moved);
  });

  test("a drop is made now, and says when it counts once today's games have started", () => {
    expect(tray([], [{ do: "drop", player: KESSLER }])).toEqual({ days: [column({ drops: [{ id: KESSLER, name: "Walker Kessler" }], dropsTiming: null, delta: -4 })], gain: -4 });
    expect(tray([], [{ do: "drop", player: KESSLER }], week({ addsFrom: 1, today_day: null })).days[0]).toMatchObject({ day: NOW_DAY, dow: "Now", dropsTiming: "Made now, counts from Wed: today's games have started" });
  });

  test("an add names both, on the day it is made, and what it brings comes with the answer", () => {
    const { days, gain } = tray([], [add(KESSLER, 1)]);
    expect(gain).toBeNull();
    expect(days).toEqual([column({ day: 1, dow: "Wed", date: "11/11", delta: null, swap: { add: { id: DANIELS, name: "Dyson Daniels", team: "ATL", games: "" }, drop: { id: KESSLER, name: "Walker Kessler" }, from: 1, timings: [], timing: null } })]);
    // There is one add at a time: another takes its place
    expect(tray([...days], [add(WHITE)]).days).toEqual(days);
  });

  test("what isn't known whole is left to the answer", () => {
    for (const act of [move(0, [[WHITE, PG], [77, BE]]), { do: "drop", player: 77 }, { do: "add", pick: { player: 77, drop: null, from: null } }, { do: "autoslot", days: [0] }, { do: "add", pick: null }] as WeekAct[]) expect(tray([], [act])).toEqual({ days: [], gain: 0 });
  });
});
