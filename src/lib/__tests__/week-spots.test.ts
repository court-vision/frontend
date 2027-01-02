import { describe, expect, test } from "bun:test";
import { aheadSay, doubtSay, fixesOf, headingSay, scoreSay, sideSpots, spotSay, statSay, tradesOf, versus, worthSay, yourSpots } from "@cv/core/desks/week/spots";
import { sportOf } from "@cv/core/lib/sports";
import { withTrade } from "@cv/core/lib/week-desk";
import type { DeskView, DuelDay, MoveTarget, Seat, SlotRowDef, StatLine, WeekGrid } from "@cv/core/types/week-desk";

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
    expect(center).toMatchObject({ slot: "C", player: { id: WEMBY, short: "V. Wembanyama", last: "Wembanyama" }, opp: "@LAL", points: 30, staged: false });
    expect(spotSay(center!, (at) => at ?? "")).toEqual({ opp: "@LAL", at: "7:30P" });
    expect(util).toMatchObject({ slot: "UT", player: null, state: "none", points: null });
  });

  test("who may not play has what he scores if he does, with his chance beside it; a move counts him at both", () => {
    const his = seat(WEMBY, "Victor Wembanyama", "upcoming");
    const out = { ...his, player: { ...his.player, injury: "DAY_TO_DAY" }, cell: { ...his.cell, value: 2.7, ifPlays: 36.1, chance: 0.074 } } as Seat;
    const spot = yourSpots(gridOf([out, null, daniels, null]), 0)[0]!;
    expect(spot).toMatchObject({ points: 36.1, counted: 2.7, finish: 36.1, chance: 7, doubt: "DTD" });
    const { box } = sportOf("nba");
    expect([aheadSay(spot), doubtSay(spot), headingSay(spot, box, false), worthSay(spot, box, false)]).toEqual(["7% to play", "7%", "proj 36.1", "2.7"]);
  });

  test("who is as good as sure to play has no chance beside him, listed day-to-day or not", () => {
    const his = seat(WEMBY, "Victor Wembanyama", "upcoming");
    const say = (injury: string | null) => {
      const spot = yourSpots(gridOf([{ ...his, player: { ...his.player, injury }, cell: { ...his.cell, value: 28.5, ifPlays: 30.2, chance: 0.946 } } as Seat, null, null, null]), 0)[0]!;
      return [spot.points, aheadSay(spot), doubtSay(spot)];
    };
    expect([say("DAY_TO_DAY"), say(null)]).toEqual([[30.2, "projected", "DTD"], [30.2, "projected", null]]);
  });

  test("a pitcher's spot says how likely he is to start, until he is named", () => {
    const on = (state: string, starts: number | null) => {
      const his = seat(WEMBY, "Victor Wembanyama", state);
      return spotSay(yourSpots(gridOf([{ ...his, cell: { ...his.cell, starts } } as Seat, null, null, null]), 0)[0]!, (at) => at ?? "").at;
    };
    expect([on("upcoming", 0.62), on("upcoming", 0.96), on("upcoming", null), on("rests", null)]).toEqual(["62% to start", "7:30P", "7:30P", "not starting"]);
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

  test("a pitcher between two starts makes room like one with no game", () => {
    expect(fixes([wemby("rests"), seat(JOKIC, "Nikola Jokić", "upcoming"), daniels, null], { [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 9)] })).toEqual([["C-0", DANIELS]]);
  });

  test("a starter who plays is left alone", () => {
    expect(fixes([wemby("live"), seat(JOKIC, "Nikola Jokić", "final"), daniels, null], { [DANIELS]: [swap(C, DANIELS, WEMBY, BE, 9)] })).toEqual([]);
  });
});

describe("the matchup's side of the table", () => {
  const game = (status: string, more = {}) => ({ status, opp: "@ LAL", time: "7:30P", clock: null, fpts: null, line: null, out: false, remaining: 0, ...more });
  const his = (id: number, name: string, on: ReturnType<typeof game> | null, more = {}) => ({ id, nbaId: id, name, team: "SAS", injury: null, game: on, counts: true, fpts: on?.fpts ?? 30, projected: false, staged: false, incoming: false, shifted: false, outgoing: false, ...more });
  const row = (key: string, slot: string, group: string, you: unknown, opp: unknown) => ({ key, slot, group, you, opp, edge: null });
  const duel = {
    kind: "today",
    rows: [
      row("C-0", "C", "active", his(WEMBY, "Victor Wembanyama", game("live", { clock: "Q3 4:12", fpts: 28 }), { finishFpts: 44.5 }), his(JOKIC, "Nikola Jokić", game("scheduled"))),
      row("opp-9", "UT", "active", null, his(9, "Paolo Banchero", game("final", { fpts: 12 }))),
      row("BE-0", "BE", "bench", his(DANIELS, "Dyson Daniels", null), null),
      row("opp-8", "BE", "bench", null, his(8, "Alex Sarr", game("scheduled", { out: true }), { fpts: null })),
    ],
  } as unknown as DuelDay;
  const grid = gridOf([wemby("live"), null, daniels, poeltl]);
  const yours = yourSpots(grid, 0, duel);
  const theirs = sideSpots(duel, "opp", "2026-11-10");

  test("what a game that is on is heading for comes from the matchup; before it, it is the projection, and after it nothing", () => {
    expect(yours.map((s) => s.finish)).toEqual([44.5, null, 30, 30]);
    expect(theirs.map((s) => s.finish)).toEqual([30, null, null, null]);
    expect(yourSpots(grid, 0)[0]!.finish).toBeNull();
  });

  test("their players too have what they score if they play", () => {
    const doubtful = { ...duel, rows: [row("C-0", "C", "active", null, his(JOKIC, "Nikola Jokić", game("scheduled", { ifPlays: 52.4, chance: 0.4 }), { fpts: 21, injury: "QUESTIONABLE" }))] } as unknown as DuelDay;
    expect(sideSpots(doubtful, "opp", "2026-11-10")[0]).toMatchObject({ points: 52.4, counted: 21, finish: 52.4, chance: 40 });
  });

  test("who is on the court is marked on both sides", () => {
    const wembys = wemby("live");
    const on = gridOf([{ ...wembys, cell: { ...wembys.cell, onCourt: true } } as Seat, null, daniels, poeltl]);
    expect(yourSpots(on, 0, duel).map((s) => s.onCourt)).toEqual([true, false, false, false]);
    const banchero = { ...duel, rows: [row("UT-0", "UT", "active", null, his(9, "Paolo Banchero", game("live", { fpts: 12, onCourt: true }))), ...duel.rows] } as DuelDay;
    expect(sideSpots(banchero, "opp", "2026-11-10").map((s) => s.onCourt)).toEqual([true, false, false, false, false]);
  });

  test("your rows stay as they are, and a spot only they have comes after its kind", () => {
    const rows = versus(yours, theirs);
    expect(rows.map((r) => [r.key, r.you?.player?.id ?? null, r.opp?.player?.id ?? null])).toEqual([["C-0", WEMBY, JOKIC], ["UT-0", null, null], ["opp-9", null, 9], ["BE-0", DANIELS, null], ["BE-1", POELTL, null], ["opp-8", null, 8]]);
    expect(versus(yours, []).map((r) => r.key)).toEqual(["C-0", "UT-0", "BE-0", "BE-1"]);
  });

  test("read down, the scores tell who has played, who will and who won't", () => {
    const say = (spots: typeof yours) => spots.map((s) => scoreSay(s, (n) => String(n)));
    expect(say(theirs)).toEqual(["–", "12", "", ""]);
    expect(say(yours)).toEqual(["30", "", "–", "–"]);
  });

  test("in a category league a row is a line in short, so far or as it is expected, and never the number that ranks him", () => {
    const { box } = sportOf("nba");
    const line = (pts: number, reb: number, ast: number) => ({ pts, reb, ast }) as StatLine;
    const [now, end, before] = [line(28, 7, 5), line(38.4, 10.6, 6.2), line(27.6, 11.2, 3.7)];
    const cats = {
      ...duel,
      rows: [
        row("C-0", "C", "active", his(WEMBY, "Victor Wembanyama", game("live", { clock: "Q3 4:12", fpts: 28, line: now, expected: end }), { finishFpts: 44.5 }), his(JOKIC, "Nikola Jokić", game("scheduled", { expected: before }))),
        row("BE-0", "BE", "bench", his(DANIELS, "Dyson Daniels", null), his(9, "Paolo Banchero", game("final", { fpts: 12, line: now }))),
      ],
    } as unknown as DuelDay;
    const wembys = wemby("live");
    const spots = [yourSpots(gridOf([{ ...wembys, cell: { ...wembys.cell, line: now } } as Seat, null, daniels, null]), 0, cats)[0]!, ...sideSpots(cats, "opp", "2026-11-10")];
    expect(spots.map((s) => statSay(s, box))).toEqual(["28/7/5", "–", "28/7/5"]);
    expect(spots.map((s) => headingSay(s, box, true))).toEqual(["proj 38/11/6", "proj 28/11/4", null]);
    expect(spots.map((s) => worthSay(s, box, true))).toEqual(["28/7/5", "28/11/4", "28/7/5"]);
    expect([headingSay(spots[0]!, box, false), worthSay(spots[1]!, box, false)]).toEqual(["proj 44.5", "30.0"]);
    // Before its game nobody may be able to say
    expect([headingSay(theirs[0]!, box, true), worthSay(theirs[0]!, box, true)]).toEqual([null, null]);
  });
});
