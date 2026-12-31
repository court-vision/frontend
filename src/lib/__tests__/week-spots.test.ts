import { describe, expect, test } from "bun:test";
import { fixesOf, shareOf, spotSay, tradesOf, yourSpots } from "@cv/core/desks/week/spots";
import { sportOf } from "@cv/core/lib/sports";
import { withTrade } from "@cv/core/lib/week-desk";
import type { DeskView, MoveTarget, Seat, SlotRowDef, WeekGrid } from "@cv/core/types/week-desk";

const [C, UT, BE] = [4, 11, 12];
const [WEMBY, DANIELS, POELTL, JOKIC] = [1, 2, 3, 4];
const slots = [["C-0", C, "C", "active"], ["UT-0", UT, "UT", "active"], ["BE-0", BE, "BE", "bench"], ["BE-1", BE, "BE", "bench"]].map(([key, slotId, slot, group]) => ({ key, slotId, slot, group })) as SlotRowDef[];

const seat = (id: number, name: string, state: string, more: Partial<Seat> = {}, value = 30): Seat =>
  ({ player: { id, nbaId: id, name, team: "SAS", injury: null }, cell: { state, opp: "@ LAL", note: "7:30P", value: state === "out" || state === "none" ? null : value }, staged: false, incoming: false, shifted: null, outgoing: false, dropped: false, ...more }) as unknown as Seat;

const gridOf = (seats: Array<Seat | null>) => ({ sport: sportOf("nba"), days: [{ index: 0, date: "2026-11-10", dow: "Tue", kind: "today" }], lineups: { slots, seats: [seats], editable: [true] } }) as unknown as WeekGrid;
const deskOf = (moves: Record<number, MoveTarget[]>) => ({ moves: { 0: moves } }) as unknown as DeskView;
const swap = (slot: number, mover: number, other: number, from: number, gain: number): MoveTarget => ({ slot, with: other, moves: [[mover, slot], [other, from]], gain });

const wemby = (state = "upcoming") => seat(WEMBY, "Victor Wembanyama", state);
const daniels = seat(DANIELS, "Dyson Daniels", "upcoming");
const poeltl = seat(POELTL, "Jakob Poeltl", "upcoming");

describe("a day's lineup as a table", () => {
  test("a spot says who is in it and how his game stands; one with nobody stays", () => {
    const [center, util] = yourSpots(gridOf([wemby(), null, daniels, null]), 0);
    expect(center).toMatchObject({ slot: "C", player: { id: WEMBY, short: "Wembanyama" }, opp: "@LAL", points: 30, staged: false });
    expect(spotSay(center!, (at) => at ?? "")).toEqual({ opp: "@LAL", at: "7:30P" });
    expect(util).toMatchObject({ slot: "UT", player: null, state: "none", points: null });
  });

  test("a change that isn't sent and a drop are marked", () => {
    const [center, util] = yourSpots(gridOf([seat(WEMBY, "Victor Wembanyama", "upcoming", { staged: true }), seat(JOKIC, "Nikola Jokić", "upcoming", { dropped: true } as Partial<Seat>), daniels, null]), 0);
    expect([center!.staged, center!.leaving, util!.staged, util!.leaving]).toEqual([true, false, false, true]);
  });
});

describe("the rows that take a player", () => {
  const grid = gridOf([wemby(), null, daniels, poeltl]);

  test("his own moves, and those of whoever could take his spot; never his own row", () => {
    const desk = deskOf({ [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 4)], [POELTL]: [swap(C, POELTL, WEMBY, BE, -2)] });
    const trades = tradesOf(desk, grid, 0, WEMBY);
    expect([...trades].map(([key, t]) => [key, t.place.target.gain])).toEqual([["BE-0", 4], ["BE-1", -2]]);
  });

  test("letting go on one trades the two spots, whoever's move it is", () => {
    const desk = deskOf({ [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 4)] });
    const { from, to } = tradesOf(desk, grid, 0, WEMBY).get("BE-0")!;
    expect(yourSpots(withTrade(grid, 0, from, to), 0).map((s) => s.player?.id ?? null)).toEqual([DANIELS, null, WEMBY, POELTL]);
  });

  test("the bench's spare place without a row isn't one", () => {
    const desk = deskOf({ [WEMBY]: [{ slot: BE, with: null, moves: [[WEMBY, BE]], gain: -30 }] });
    expect(tradesOf(desk, grid, 0, WEMBY).size).toBe(0);
  });
});

describe("a spot that will score nothing", () => {
  const fixes = (seats: Array<Seat | null>, moves: Record<number, MoveTarget[]>) => {
    const grid = gridOf(seats);
    return [...fixesOf(deskOf(moves), 0, yourSpots(grid, 0), slots)].map(([key, f]) => [key, f.comesIn]);
  };

  test("the bench player who adds the most comes in, also where the move is his", () => {
    expect(fixes([wemby("out"), seat(JOKIC, "Nikola Jokić", "upcoming"), daniels, poeltl], { [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 20)], [POELTL]: [swap(C, POELTL, WEMBY, BE, 28)] })).toEqual([["C-0", POELTL]]);
  });

  test("he is offered once: for the one who is out before the one with no game", () => {
    const moves = { [DANIELS]: [swap(UT, DANIELS, JOKIC, BE, 20), swap(C, DANIELS, WEMBY, BE, 20.001)] };
    expect(fixes([seat(WEMBY, "Victor Wembanyama", "none"), seat(JOKIC, "Nikola Jokić", "out"), daniels, null], moves)).toEqual([["UT-0", DANIELS]]);
  });

  test("an open spot is filled, by nobody who doesn't play or adds nothing", () => {
    const open = (player: number, gain: number): MoveTarget[] => [{ slot: UT, with: null, moves: [[player, UT]], gain }];
    expect(fixes([wemby(), null, daniels, poeltl], { [DANIELS]: open(DANIELS, 25), [POELTL]: open(POELTL, 12) })).toEqual([["UT-0", DANIELS]]);
    expect(fixes([wemby(), null, seat(DANIELS, "Dyson Daniels", "none"), poeltl], { [DANIELS]: open(DANIELS, 25), [POELTL]: open(POELTL, 0) })).toEqual([]);
  });

  test("a starter who plays is left alone", () => {
    expect(fixes([wemby("live"), seat(JOKIC, "Nikola Jokić", "final"), daniels, null], { [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 9)] })).toEqual([]);
  });
});

test("your part of a spot is what your points are of the two's", () => {
  expect([shareOf(30, 10), shareOf(0, 10), shareOf(null, null), shareOf(-3, 10), shareOf(12, null)]).toEqual([0.75, 0, null, 0, 1]);
});
