import { describe, expect, it } from "bun:test";
import points from "@cv/core/__fixtures__/draft-demo/points.json";
import categories from "@cv/core/__fixtures__/draft-demo/categories.json";
import { boardItems, catColumns, catSay, gainTone, gainsOf, inOrder, isMyTurn, lastMade, othersNext, pickToMake, positionsOf, rosterSpots, startersTotal, topCall, undrafted } from "@cv/core/desks/draft/tables";
import { cellSay, roundsOpen, roundsSay, sessionAt, wallOf } from "@cv/core/desks/draft/wall";
import { demoAdvance, demoBoard, demoPick, demoRecap, demoSession, demoUndoFrom, newDemoRoom, type DemoFixture, type DemoRoom } from "@cv/core/lib/draft-demo";

const pool = points as unknown as DemoFixture;
const cats = categories as unknown as DemoFixture;

/** Seat 2 of 10, on the clock at #22 with one round behind it. */
function room(fixture = pool, format: "points" | "categories" = "points"): DemoRoom {
  let r = newDemoRoom(-9, { format, size: 10, rounds: 13, mySlot: 2 }, 0);
  for (let i = 0; i < 2; i++) {
    r = demoAdvance(r, fixture, "my_turn", 0).room;
    const top = topCall(demoBoard(r, fixture, "espn").rows)!;
    r = demoPick(r, fixture, { player_id: top.player_id, by_me: true }, 0).room;
  }
  return demoAdvance(r, fixture, "my_turn", 0).room;
}
const open = room();
const session = demoSession(open, pool);

describe("the wall", () => {
  it("has a row for each round and in it a cell for each seat, whichever way the round went", () => {
    const wall = wallOf(session)!;
    expect([wall.rows.length, wall.rows[0]!.length, wall.now]).toEqual([13, 10, 3]);
    expect(wall.rows[1]!.map((c) => c.overall)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11]);
    expect(wall.rows.map((r) => r.findIndex((c) => c.mine))).toEqual(Array(13).fill(1));
    expect(wall.rows[2]!.map((c) => c.state).slice(0, 4)).toEqual(["made", "now", "next", "next"]);
    expect(wall.rows[0]![0]!.player?.position).toBeTruthy();
  });
  it("ends one round after the one being drafted, and never shows fewer than three", () => {
    expect([1, 2, 3, 12, 13].map((now) => roundsOpen({ now, rounds: 13 }))).toEqual([3, 3, 4, 13, 13]);
    expect(roundsOpen({ now: 1, rounds: 2 })).toBe(2);
    expect(roundsOpen({ now: 5, rounds: 13 }, true)).toBe(13);
    expect([roundsSay(2, 13), roundsSay(1, 1)]).toEqual(["Rounds 2 to 4", "Round 1"]);
  });
  it("has none for an auction or a room without its order", () => {
    expect(wallOf({ ...session, draft_type: "auction" })).toBeNull();
    expect(wallOf({ ...session, league_size: null })).toBeNull();
  });
  it("tells a screen reader whose pick it is and who went", () => {
    const wall = wallOf(session)!;
    expect(cellSay(wall.rows[2]![1]!)).toBe("Pick 22, yours, being picked");
    expect(cellSay(wall.rows[2]![2]!)).toBe("Pick 23, seat 3, open");
  });
});

describe("a draft as it stood", () => {
  it("counts to your pick from there", () => {
    const back = sessionAt(session, 16);
    expect([back.picks.length, back.next_overall_pick, back.my_next_pick, back.picks_until_my_turn]).toEqual([16, 17, 19, 2]);
    expect(sessionAt(session, 18).picks_until_my_turn).toBe(0);
    // Right after a pick of yours the next one is far off
    expect(sessionAt(session, 19).picks_until_my_turn).toBe(2);
  });
  it("leaves the keepers where they are and skips them", () => {
    const keeper = { ...session.picks[0]!, overall_pick: 18, source: "keeper" as const };
    const back = sessionAt({ ...session, picks: [...session.picks.filter((p) => p.overall_pick !== 18), keeper] }, 16);
    expect([back.pick_count, back.next_overall_pick, back.picks_until_my_turn]).toEqual([17, 17, 1]);
  });
  it("goes back to a pick of yours in one go", () => {
    const back = demoSession(demoUndoFrom(open, 19), pool);
    expect([back.picks.length, back.next_overall_pick, isMyTurn(back)]).toEqual([18, 19, true]);
  });
});

describe("the board's rows", () => {
  const ask = { position: null, search: "", all: false };
  const board = demoBoard(open, pool, "espn");

  it("goes by our order on your pick, with the one to draft first", () => {
    const items = boardItems(board.rows, session, ask);
    const [first, second] = items as Array<{ kind: "row"; top: boolean; row: { room_rank: number } }>;
    expect([first!.top, second!.top]).toEqual([true, false]);
    expect(first!.row.room_rank).toBe(1);
    expect(items.every((i) => i.kind === "row")).toBe(true);
  });
  it("goes by ESPN's while you wait, and has the line where the others will have picked", () => {
    const waiting = sessionAt(session, 22);
    const items = boardItems(undrafted(board.rows, waiting), waiting, ask);
    // 23 to 38 pick before #39
    expect(waiting.picks_until_my_turn).toBe(16);
    expect(items[0]).toEqual({ kind: "more", n: 12 });
    expect(items.slice(1, 5).every((i) => i.kind === "row" && i.gone)).toBe(true);
    expect(items[5]).toEqual({ kind: "line", pick: 39 });
    expect(boardItems(board.rows, waiting, { ...ask, all: true }).findIndex((i) => i.kind === "line")).toBe(16);
  });
  it("never names somebody a position cap rules out", () => {
    const capped = board.rows.map((r) => (r.room_rank === 1 ? { ...r, cap_blocked: true, room_rank: null } : r));
    expect(topCall(capped)!.room_rank).toBe(2);
    expect(topCall([{ ...board.rows[0]!, cap_blocked: true }])).toBeNull();
  });
  it("is one plain list when a name is looked for, and cut to a position", () => {
    const found = boardItems(board.rows, sessionAt(session, 22), { ...ask, search: board.rows[30]!.name.slice(0, 6) });
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((i) => i.kind === "row" && !i.top)).toBe(true);
    const centers = boardItems(board.rows, session, { ...ask, position: "C" });
    expect(centers.every((i) => i.kind === "row" && i.row.primary_position === "C")).toBe(true);
    expect(centers.filter((i) => i.kind === "row" && i.top)).toHaveLength(1);
    expect(positionsOf(board.rows, board.meta)).toEqual(["PG", "SG", "SF", "PF", "C"]);
  });
  it("leaves out whoever went since it was read, and your keepers", () => {
    const [a, b] = board.rows;
    const left = undrafted(board.rows, {
      picks: [{ ...session.picks[0]!, player_id: a!.player_id }],
      keepers: [{ player_id: b!.player_id, espn_player_id: null, name: null, round: 5, overall_pick: 42 }],
    });
    expect(left).toHaveLength(board.rows.length - 2);
  });
});

describe("your roster by slot", () => {
  it("has every slot, and the total is the starters'", () => {
    const board = demoBoard(open, pool, "espn");
    const spots = rosterSpots(session, board);
    expect(spots).toHaveLength(13);
    const men = spots.flatMap((s) => s.man ?? []);
    expect(men.map((m) => m.pick).sort()).toEqual([19, 2]);
    expect(startersTotal(spots)).toBeCloseTo(men.reduce((sum, m) => sum + m.value!, 0), 5);
    expect(men.every((m) => m.games != null && m.team)).toBe(true);
  });
  it("seats a pick the board hasn't seen yet", () => {
    const board = demoBoard(open, pool, "espn");
    const top = topCall(board.rows)!;
    const after = demoSession(demoPick(open, pool, { player_id: top.player_id, by_me: true }, 0).room, pool);
    const men = rosterSpots(after, board).flatMap((s) => s.man ?? []);
    expect(men.map((m) => m.name)).toContain(top.name);
  });
  it("tries somebody out in the slot he would take, which leaves the rest where they are", () => {
    const board = demoBoard(open, pool, "espn");
    const row = undrafted(board.rows, session).find((r) => r.primary_position === "SF")!;
    const [without, with_] = [rosterSpots(session, board), rosterSpots(session, board, null, row)];
    const tried = with_.filter((s) => s.trying);
    expect(tried.map((s) => [s.slot, s.man?.name, s.man?.pick])).toEqual([["SF", row.name, null]]);
    expect(with_.filter((s) => !s.trying && s.man)).toEqual(without.filter((s) => s.man));
    expect(startersTotal(with_)! - startersTotal(without)!).toBeCloseTo(row.value!, 5);
  });
  it("has each pick's gain in the recap", () => {
    const done = demoAdvance(open, pool, "end", 0).room;
    const recap = demoRecap(done, pool);
    const men = rosterSpots(demoSession(done, pool), demoBoard(done, pool, "espn"), recap).flatMap((s) => s.man ?? []);
    expect(men).toHaveLength(13);
    const mine = recap.seats.find((s) => s.is_me)!;
    expect(men.reduce((sum, m) => sum + (m.gain ?? 0), 0)).toBeCloseTo(mine.market_value_over_slot!, 0);
    const tone = gainTone(gainsOf(recap));
    const tones = recap.picks.map((p) => tone(p.overall_pick));
    expect(new Set(tones)).toEqual(new Set(["up", "down", null]));
  });
});

describe("who picks next", () => {
  const keeper = { ...session.picks[0]!, overall_pick: 130, source: "keeper" as const };
  it("is you on your turn, and then the pick is sent with the number on the screen", () => {
    expect([othersNext(session), pickToMake(session)]).toEqual([false, 22]);
    // Somebody took a pick back in the middle: your player doesn't go there
    expect(pickToMake({ ...session, next_overall_pick: 7 })).toBe(22);
  });
  it("is the other seats until your turn", () => {
    const back = sessionAt(session, 16);
    expect([othersNext(back), pickToMake(back)]).toEqual([true, 17]);
  });
  it("goes on after a pick of yours that the website took back, and comes back to it at the end", () => {
    const without = { ...session, picks: session.picks.filter((p) => p.overall_pick !== 2), next_overall_pick: 2 };
    expect([inOrder(without).next_overall_pick, pickToMake(inOrder(without))]).toEqual([22, 22]);
    expect(inOrder(session)).toBe(session);
    const end = { ...without, picks: [...without.picks, { ...session.picks[0]!, overall_pick: 130 }], my_next_pick: null, picks_until_my_turn: null };
    expect([isMyTurn(inOrder(end)), pickToMake(inOrder(end))]).toEqual([true, 2]);
    // Another seat's is not yours to make, and in a draft entered by hand the open number is simply the next one entered
    expect(isMyTurn(inOrder({ ...end, next_overall_pick: 3 }))).toBe(false);
    expect(inOrder({ ...without, kind: "manual" }).next_overall_pick).toBe(2);
  });
  it("is the other seats to the end after your last pick", () => {
    const last = { ...session, picks: [...session.picks, { ...session.picks[0]!, overall_pick: 122 }, keeper], my_next_pick: null, picks_until_my_turn: null };
    expect([lastMade(last.picks), othersNext(last)]).toEqual([122, true]);
    // The draft ran to its end, and a number in the middle stayed open: nobody comes back to it
    const end = { ...last, picks: [...last.picks, { ...session.picks[0]!, overall_pick: 130 }], next_overall_pick: 7 };
    expect(othersNext(end)).toBe(false);
    expect(othersNext({ ...last, status: "completed" })).toBe(false);
  });
});

describe("a category league", () => {
  it("has its own columns where a points league has points", () => {
    const board = demoBoard(room(cats, "categories"), cats, "espn");
    const cols = catColumns(board.meta);
    expect(cols.map((c) => c.label)).toEqual(cats.meta.categories.map((c) => c.label));
    expect(cols).toHaveLength(9);
    const line = board.rows[0]!.categories;
    expect(catSay(line, cols[0]!)).toMatch(/^\.\d{3}$/);
    expect(catSay(line, cols.find((c) => c.key === "pts")!)).toMatch(/^\d+\.\d$/);
    expect(catSay(null, cols[0]!)).toBe("");
    expect(catColumns(pool.meta)).toEqual([]);
    expect(rosterSpots(demoSession(room(cats, "categories"), cats), board).flatMap((s) => s.man ?? []).every((m) => m.categories)).toBe(true);
  });
});
