import { describe, expect, test } from "bun:test";
import { addCopy, laneNote, moveOnto, movesBySlot, movesLeft, openGrid, pickAgain, rowOf, spotsOf, weekRoster, withTrade, yourPlayers } from "@cv/core/lib/week-desk";
import { startLine, startNote } from "@cv/core/desks/week/tray";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { DeskSource, DeskTrayDay, DeskView, GridCell, LaneCell, MoveTarget, SourcePlayer, WeekDay } from "@cv/core/types/week-desk";

const C = 4, UT = 11, BE = 12, IR = 13;
const player = (id: number, name: string, over: Partial<SourcePlayer> = {}) => ({ id, name, ...over }) as SourcePlayer;
const wemby = player(1, "Victor Wembanyama"), daniels = player(2, "Dyson Daniels"), poeltl = player(3, "Jakob Poeltl");
const camara = player(9, "Toumani Camara");
const days = ["Mon", "Tue", "Wed"].map((dow, index) => ({ index, dow, date: `2026-11-${String(9 + index).padStart(2, "0")}`, kind: index ? "future" : "today" })) as WeekDay[];
const source = { days, mine: [wemby, daniels, poeltl], opponents: [] } as unknown as DeskSource;

const cell = (over: Partial<GridCell> = {}) => ({ state: "proj", counts: true, tag: null, value: 40, ...over }) as GridCell;
const seat = (playerId: number, over: object = {}) => ({ playerId, cell: cell(), staged: false, incoming: false, ...over });

/** One center, one utility spot, a bench seat and IR, over two days. */
const desk = (over: Partial<DeskView> = {}): DeskView =>
  ({
    source,
    previewed: [],
    moves: {},
    grid: {
      days,
      rows: [
        { key: "p1", kind: "player", playerId: 1, cells: [] },
        { key: "open", kind: "empty", playerId: null, cells: [] },
      ],
      lineups: {
        slots: [
          { key: "c-0", slotId: C, group: "active" }, { key: "ut-0", slotId: UT, group: "active" },
          { key: "12-0", slotId: BE, group: "bench" }, { key: "ir-0", slotId: IR, group: "ir" },
        ],
        seats: [[seat(1), null, seat(2, { cell: cell({ counts: false, tag: "BENCH" }) }), null], [seat(1), seat(3), seat(2), null]],
      },
    },
    ...over,
  }) as unknown as DeskView;

describe("opening an answer", () => {
  test("the players go back where the answer names them", () => {
    const grid = openGrid(desk());
    expect(grid.rows.map((r) => r.player?.name ?? null)).toEqual(["Victor Wembanyama", null]);
    expect(grid.lineups.seats[1].map((s) => s?.player.name ?? null)).toEqual(["Victor Wembanyama", "Jakob Poeltl", "Dyson Daniels", null]);
  });

  test("a previewed free agent has his own seat; one who also joins later is the previewed one there", () => {
    const d = desk({ previewed: [camara], source: { ...source, arriving: [player(9, "Camara, joining Wed")] } as DeskSource });
    d.grid.lineups.seats[0][1] = seat(9, { incoming: true }) as never;
    d.grid.lineups.seats[1][1] = seat(9) as never;
    const { seats } = openGrid(d).lineups;
    expect(seats[0][1]?.player).toBe(camara);
    expect(seats[1][1]?.player.name).toBe("Camara, joining Wed");
  });

  test("everyone of yours: here now, joining later, gone since", () => {
    const week = { ...source, arriving: [camara], gone: { mine: [player(8, "Jay Huff")], opponents: [] } } as unknown as DeskSource;
    expect(yourPlayers(week).map((p) => p.id)).toEqual([1, 2, 3, 9, 8]);
    expect(weekRoster(week).map((p) => p.id)).toEqual([1, 2, 3, 9]);
    expect(weekRoster(source)).toBe(source.mine);
  });
});

describe("the moves an answer lists", () => {
  const to = (slot: number, other: number | null, gain = 0): MoveTarget => ({ slot, with: other, moves: [], gain });
  const targets = [to(UT, 3, 5), to(UT, 1, 2), to(BE, null)];

  test("a menu has one move into each slot, the first", () => {
    expect(movesBySlot(targets)).toEqual([targets[0], targets[2]]);
  });

  test("a drop onto a seat is the move that trades with who sits there", () => {
    expect(moveOnto(targets, UT, 1)).toBe(targets[1]);
    expect(moveOnto(targets, UT, 2)).toBeUndefined();
    // A spare spot takes him whoever the seat under the pointer shows.
    expect(moveOnto(targets, BE, 2)).toBe(targets[2]);
    expect(moveOnto(targets, C, undefined)).toBeUndefined();
  });

  test("the two spots a move trades, by who sits there now", () => {
    const grid = openGrid(desk());
    expect(spotsOf(grid, 0, 2, to(UT, null))).toEqual({ from: "12-0", to: "ut-0" });
    expect(spotsOf(grid, 1, 2, to(UT, 3))).toEqual({ from: "12-0", to: "ut-0" });
    // Drawn since with another lineup: there is no such pair to trade.
    expect(spotsOf(grid, 1, 2, to(UT, null))).toBeNull();
    expect(spotsOf(grid, 0, 3, to(UT, null))).toBeNull();
  });
});

describe("a move drawn before its answer is in", () => {
  test("the two seats trade on that day alone, and say whether they count", () => {
    const grid = openGrid(desk());
    const next = withTrade(grid, 1, "ut-0", "12-0");
    expect(next.lineups.seats[1].map((s) => s?.player.id ?? null)).toEqual([1, 2, 3, null]);
    expect(next.lineups.seats[1][1]).toMatchObject({ staged: true, cell: { counts: true, tag: null } });
    expect(next.lineups.seats[1][2]).toMatchObject({ staged: true, cell: { counts: false, tag: "BENCH" } });
    expect(next.lineups.seats[0]).toBe(grid.lineups.seats[0]);
    expect(grid.lineups.seats[1][1]?.player.id).toBe(3);
  });

  test("into an empty spot, and onto IR", () => {
    const grid = openGrid(desk());
    const up = withTrade(grid, 0, "12-0", "ut-0").lineups.seats[0];
    expect(up.map((s) => s?.player.id ?? null)).toEqual([1, 2, null, null]);
    const ir = withTrade(grid, 0, "c-0", "ir-0").lineups.seats[0];
    expect(ir[3]).toMatchObject({ cell: { counts: false, tag: "IR" } });
  });

  test("onto a bench with every row taken: a row more, as the answer will draw it", () => {
    const grid = openGrid(desk());
    const spots = spotsOf(grid, 1, 1, { slot: BE, with: null, moves: [], gain: 0 });
    expect(spots).toEqual({ from: "c-0", to: "12-1" });
    const { slots, seats } = withTrade(grid, 1, spots!.from, spots!.to).lineups;
    expect(slots.map((s) => s.key)).toEqual(["c-0", "ut-0", "12-0", "12-1", "ir-0"]);
    expect(seats[1].map((s) => s?.player.id ?? null)).toEqual([null, 3, 2, 1, null]);
    expect(seats[0].map((s) => s?.player.id ?? null)).toEqual([1, null, 2, null, null]);
  });

  test("a spot the lineup doesn't have, or a day without one, changes nothing", () => {
    const grid = openGrid(desk());
    expect(withTrade(grid, 0, "c-0", "gone")).toBe(grid);
    expect(withTrade(grid, 2, "c-0", "12-0")).toBe(grid);
  });
});

describe("what goes to the server and to ESPN", () => {
  test("one of today's moves, as an ask carries it", () => {
    const action = {
      id: "add-9", kind: "add_drop", title: "Add Toumani Camara", blocked_reason: undefined, moves: [{ player_id: 1, to_slot_id: UT, from_slot_id: BE }],
      transaction: { pickup: { player_id: 9, name: "Toumani Camara" }, drop_player_id: 3 },
    } as unknown as DailyAction;
    expect(rowOf(action)).toEqual({
      id: "add-9", kind: "add_drop" as DailyAction["kind"], moves: [{ player_id: 1, to_slot_id: UT }],
      transaction: { pickup: { player_id: 9 }, drop_player_id: 3 }, blocked_reason: null,
    });
    expect(rowOf({ id: "x", kind: "start" } as unknown as DailyAction)).toMatchObject({ moves: [], transaction: null });
  });

  test("a day sends only what the lineup ESPN holds still needs", () => {
    const board = { players: [{ player_id: 1, lineup_slot_id: C }, { player_id: 2, lineup_slot_id: UT }] } as unknown as LineupState;
    expect(movesLeft(board, { 1: BE, 2: UT, 77: C })).toEqual([{ player_id: 1, from_slot_id: C, to_slot_id: BE }]);
  });
});

describe("the add's card", () => {
  const add = (over: Partial<NonNullable<DeskTrayDay["add"]>> = {}) =>
    ({ player: { id: 9, name: "Toumani Camara" }, drop: { id: 3, name: "Jakob Poeltl" }, rides: false, from: null, lands: null, games: 1, timing: null, gain: 12, timings: [{ day: null, gain: 12 }, { day: 2, gain: 8 }], refusal: null, choice: false, over: null, benched: false, ...over }) as NonNullable<DeskTrayDay["add"]>;
  const fa = { team: "POR" } as StreamerPlayer;

  test("made now, today", () => {
    expect(addCopy(add(), days, null, fa)).toEqual({
      add: { id: 9, name: "Toumani Camara", team: "POR", games: "1 game left" },
      drop: { id: 3, name: "Jakob Poeltl", staged: undefined },
      from: null,
      timings: [{ day: null, label: "Now", delta: 12 }, { day: 2, label: "Wed", delta: 8 }],
      timing: null,
      start: null,
    });
  });

  test("made now after today's first tip counts from tomorrow, and says so", () => {
    const copy = addCopy(add({ lands: 1, games: 2 }), days, 1, fa);
    expect(copy.add.games).toBe("2 games from Tue");
    expect(copy.timing).toBe("Made now, counts from Tue: today's games have started");
    expect(addCopy(add({ lands: 3, games: 0 }), days, 3, fa)).toMatchObject({
      add: { games: "no games left this week" }, timing: "Made now, counts from next week: today's games have started",
    });
  });

  test("a scheduled one keeps the server's own timing; one riding a staged drop says so", () => {
    const copy = addCopy(add({ from: 2, lands: 2, timing: "Tries at 3:00 AM", rides: true }), days, 1, undefined);
    expect(copy).toMatchObject({ from: 2, timing: "Tries at 3:00 AM", drop: { staged: true }, add: { team: "" } });
  });

  test("on a full lineup its box names who sits; unticked, or with nobody to sit, he joins the bench", () => {
    const later = { from: 2, lands: 2, timing: "Tries at 3:00 AM" };
    const over = { id: 2, name: "Dyson Daniels" };
    const ticked = addCopy(add({ ...later, choice: true, over }), days, 1, fa);
    expect(ticked).toMatchObject({ timing: "Tries at 3:00 AM", start: { over: "Dyson Daniels", bench: false } });
    expect(startLine(ticked.start!)).toBe("Start him over D. Daniels, who has no game");
    expect(startNote(ticked.start!)).toEndWith("then sits until you or auto-lineup start him again");
    expect(addCopy(add({ ...later, choice: true, over, benched: true }), days, 1, fa)).toMatchObject({
      timing: "Tries at 3:00 AM · he joins your bench", start: { over: "Dyson Daniels", bench: true },
    });
    expect(addCopy(add({ ...later, benched: true }), days, 1, fa)).toMatchObject({ timing: "Tries at 3:00 AM · he joins your bench", start: null });
    const shift = addCopy(add({ ...later, choice: true }), days, 1, fa).start!;
    expect([startLine(shift), startNote(shift)]).toEqual(["Start him: the others shift to make room", null]);
    expect(startNote({ ...ticked.start!, bench: true })).toBeNull();
  });
});

test("the same free agent picked again, for another drop, keeps his day and his unticked box", () => {
  const last = { player: 9, drop: 2, from: 3, bench: true, took: 2 };
  expect(pickAgain({ player: 9, drop: 3 }, last)).toEqual({ player: 9, drop: 3, from: 3, bench: true });
  expect(pickAgain({ player: 8, drop: 3 }, last)).toEqual({ player: 8, drop: 3, from: null });
  expect(pickAgain({ player: 9, drop: null }, null)).toEqual({ player: 9, drop: null, from: null });
});

describe("a lane's day in words", () => {
  const lane = (over: Partial<LaneCell>) => ({ failed: null, detail: null, ...over }) as LaneCell;

  test("nothing to explain, what the lane decided, or why a switch didn't go through", () => {
    expect(laneNote(lane({}))).toBeNull();
    expect(laneNote(lane({ detail: "Kept: he plays twice more" }))).toBe("Kept: he plays twice more");
    expect(laneNote(lane({ failed: { add: "Jay Huff", status: "ESPN refused it", reason: null } }))).toBe("Jay Huff: ESPN refused it");
    expect(laneNote(lane({ failed: { add: "Jay Huff", status: null, reason: null } }))).toBe("Jay Huff: not made");
  });
});
