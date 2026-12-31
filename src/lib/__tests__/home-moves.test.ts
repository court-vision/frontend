import { describe, expect, test } from "bun:test";
import { HOME_DEMO, HOME_DEMO_DATE, HOME_DEMO_SLATE } from "@cv/core/lib/home-demo";
import { diffWords, flagOf, gameWords, gamesOf, moveDiff, rosterOf, rowEnd, rowFacts, slotChange, type MoveRow } from "@cv/core/lib/home-moves";
import { SPORTS } from "@cv/core/lib/sports";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { TeamOverview } from "@cv/core/types/team-overview";

const ET = "America/New_York";
const team = (id: number): TeamOverview => HOME_DEMO.teams.find((t) => t.team_id === id)!;
const BEASTS = team(25);
const [SCRATCH, STREAM] = BEASTS.items.map((i) => i.action);
const IR_IN = team(21).items[0].action;
const DIME_START = team(30).items[0].action;
const GAMES = gamesOf(HOME_DEMO_SLATE);

const { words } = SPORTS.nba;
const facts = (row: MoveRow) => rowFacts(row, words, HOME_DEMO_DATE, ET);
const lines = (action: DailyAction, on: TeamOverview, games = GAMES) =>
  moveDiff(action, on, games).rows.map((r) => [r.tone, r.name, facts(r).join(" · "), rowEnd(r)]);

describe("an injury status as a row flags it", () => {
  test("a healthy player has no flag", () => {
    expect([null, undefined, "", "ACTIVE", "healthy", "NORMAL"].map(flagOf)).toEqual([null, null, null, null, null, null]);
  });
  test("each status has its short word", () => {
    expect(["OUT", "out for season", "QUESTIONABLE", "Q", "DOUBTFUL", "DAY_TO_DAY", "SUSPENSION", "GTD"].map(flagOf)).toEqual(["OUT", "OUT", "Q", "Q", "D", "DTD", "SUSP", "GTD"]);
  });
});

describe("the night's games by NBA team", () => {
  test("each side reads its own opponent, its tip and whether the game is on", () => {
    expect(GAMES.get("POR")).toEqual({ opp: "vs PHI", tipEt: "22:00", state: "scheduled" });
    expect(GAMES.get("PHI")).toEqual({ opp: "@ POR", tipEt: "22:00", state: "scheduled" });
    expect(GAMES.get("BOS")).toMatchObject({ opp: "@ ORL", state: "live" });
    expect(GAMES.get("NYK")).toBeUndefined();
    expect(gamesOf(null).size).toBe(0);
  });
});

describe("tonight's game in a row's words", () => {
  test("a game to come says against whom and when, in the viewer's zone", () => {
    expect(gameWords({ opp: "vs PHI", tipEt: "22:00", state: "scheduled" }, words, HOME_DEMO_DATE, ET)).toBe("vs PHI 10:00 PM");
    expect(gameWords({ opp: "vs PHI", tipEt: "22:00", state: "scheduled" }, words, HOME_DEMO_DATE, "America/Los_Angeles")).toBe("vs PHI 7:00 PM");
    expect(gameWords({ opp: null, tipEt: "22:00", state: "scheduled" }, words, HOME_DEMO_DATE, ET)).toBe("plays 10:00 PM");
    expect(gameWords({ opp: null, tipEt: null, state: "scheduled" }, words, HOME_DEMO_DATE, ET)).toBe("plays tonight");
  });
  test("a game under way or over says so, and no game is said plainly", () => {
    expect(gameWords({ opp: "@ LAL", tipEt: "22:00", state: "live" }, words, HOME_DEMO_DATE, ET)).toBe("@ LAL · live");
    expect(gameWords({ opp: "@ LAL", tipEt: "22:00", state: "final" }, words, HOME_DEMO_DATE, ET)).toBe("@ LAL · final");
    expect(gameWords(null, words)).toBe("no game today");
    expect(gameWords(undefined, words)).toBeNull();
  });
});

describe("a lineup move as a diff", () => {
  test("who starts comes in, who sits goes out, and a shift only changes slot", () => {
    expect(lines(SCRATCH, BEASTS)).toEqual([
      ["in", "Donovan Clingan", "POR · vs PHI 10:00 PM", "BE → UT"],
      ["out", "Kyrie Irving", "DAL · ruled out", "G → BE"],
      ["slot", "Tyrese Maxey", "PHI · @ POR 10:00 PM", "UT → G"],
    ]);
    expect(moveDiff(SCRATCH, BEASTS, GAMES).note).toBeNull();
  });
  test("each row has the NBA id its portrait and its Scout sheet go by", () => {
    expect(moveDiff(SCRATCH, BEASTS).rows.map((r) => r.nbaId)).toEqual([1642270, 202681, 1630178]);
    const bare = { ...BEASTS, tonight: { ...BEASTS.tonight!, seats: BEASTS.tonight!.seats.map((s) => ({ ...s, nba_player_id: null })) } };
    // Maxey is neither of the move's two players: only his seat knows his id
    expect(moveDiff(SCRATCH, bare).rows.map((r) => r.nbaId)).toEqual([1642270, 202681, null]);
  });
  test("a scratch says the ruling the server made, which ESPN's status may not show yet", () => {
    const doubtful = { ...SCRATCH, title: "Kyrie Irving ruled doubtful: start Donovan Clingan" };
    expect(moveDiff(doubtful, BEASTS).rows[1].flag).toBe("ruled doubtful");
    // A plain start keeps the seat's own status
    expect(moveDiff({ ...SCRATCH, kind: "start", title: "Start Donovan Clingan" }, BEASTS).rows[1].flag).toBe("OUT");
  });
  test("a start over a starter with no game", () => {
    expect(lines(DIME_START, team(30))).toEqual([
      ["in", "Rudy Gobert", "MIN · @ UTA 9:00 PM", "BE → UT"],
      ["out", "LaMelo Ball", "CHA · no game today", "UT → BE"],
    ]);
  });
  test("a start into an empty seat says so, as no row does", () => {
    const alone = { ...DIME_START, counterpart: null, moves: DIME_START.moves.slice(0, 1) };
    const diff = moveDiff(alone, team(30));
    expect(diff.rows.map((r) => r.tone)).toEqual(["in"]);
    expect(diff.note).toBe("into an empty seat");
  });
  test("an IR move only changes a slot", () => {
    expect(lines(IR_IN, team(21))).toEqual([["slot", "Tobias Harris", "DET · OUT", "BE → IR"]]);
    expect(moveDiff(IR_IN, team(21)).note).toBeNull();
  });
  test("a move that came with no lineup moves shows its own players, and what blocks it", () => {
    // He can't come off IR while the roster is full: the row still says off IR, the note what is in the way
    const blocked = { ...IR_IN, kind: "ir_out", title: "Move Tobias Harris off IR", moves: [], blocked_reason: "roster_full", player: { ...IR_IN.player, lineup_slot: "IR" } } as DailyAction;
    const diff = moveDiff(blocked, team(21));
    expect(diff.rows.map((r) => [r.tone, r.name, slotChange(r), rowEnd(r)])).toEqual([["slot", "Tobias Harris", "IR → BE", "IR → BE"]]);
    expect(diff.note).toBe("the roster is full, so a seat has to open first");
    expect(diffWords(diff)).toBe("moves Tobias Harris IR to BE");
    // The same when his slot didn't come with him, and onto IR the other way
    expect(slotChange(moveDiff({ ...blocked, player: { ...blocked.player, lineup_slot: null } }, team(21)).rows[0])).toBe("IR → BE");
    expect(slotChange(moveDiff({ ...IR_IN, moves: [] }, team(21)).rows[0])).toBe("BE → IR");
    const bare = moveDiff({ ...SCRATCH, moves: [] }, BEASTS);
    expect(bare.rows.map((r) => [r.tone, r.name])).toEqual([["in", "Donovan Clingan"], ["out", "Kyrie Irving"]]);
  });
});

describe("a pickup as a diff", () => {
  test("the free agent comes in with his game off the slate, the drop goes out", () => {
    expect(lines(STREAM, BEASTS)).toEqual([
      ["in", "Isaiah Joe", "OKC · @ LAL 10:00 PM", "24.8 avg"],
      ["out", "Fred VanVleet", "NYK · no game today", "21.4 avg"],
    ]);
    expect(moveDiff(STREAM, BEASTS, GAMES).rows.map((r) => [r.nbaId, r.from, r.to])).toEqual([[1630198, null, null], [1627832, "BE", null]]);
  });
  test("without the slate his row has only his tip", () => {
    expect(facts(moveDiff(STREAM, BEASTS).rows[0])).toEqual(["OKC", "plays 10:00 PM"]);
    expect(facts(moveDiff({ ...STREAM, game_time_et: null }, BEASTS).rows[0])).toEqual(["OKC"]);
  });
  test("a pickup with a live price says what he is worth tonight", () => {
    const live = { ...STREAM, transaction: { ...STREAM.transaction!, pickup: { ...STREAM.transaction!.pickup, live_day: 31 } } };
    expect(rowEnd(moveDiff(live, BEASTS, GAMES).rows[0])).toBe("31.0 tonight");
  });
  test("an add with nobody to drop takes an open seat", () => {
    const add = { ...STREAM, kind: "add", counterpart: null, transaction: { ...STREAM.transaction!, drop_player_id: null } } as DailyAction;
    const diff = moveDiff(add, BEASTS, GAMES);
    expect(diff.rows.map((r) => r.tone)).toEqual(["in"]);
    expect(diff.note).toBe("into an open roster seat");
    expect(moveDiff({ ...add, blocked_reason: "roster_full" }, BEASTS, GAMES).note).toBe("the roster is full, so a seat has to open first");
  });
});

describe("what stands beside a name", () => {
  test("a player who sits out says so in place of his game", () => {
    const [, irving] = moveDiff(SCRATCH, BEASTS).rows;
    expect(irving.game).toMatchObject({ opp: "@ CHI" });
    expect(facts(irving)).toEqual(["DAL", "ruled out"]);
    expect(facts({ ...irving, flag: "Q" })).toEqual(["DAL", "@ CHI 8:00 PM", "Q"]);
  });
  test("the roster reads every seat, the bench with it", () => {
    const roster = rosterOf(BEASTS);
    expect(roster.size).toBe(BEASTS.tonight!.seats.length + BEASTS.tonight!.bench.length);
    expect(rosterOf({ ...BEASTS, tonight: null }).size).toBe(0);
  });
});

describe("a move in words, for a screen reader", () => {
  test("says who comes in, who goes out and who moves, with the slots", () => {
    expect(diffWords(moveDiff(SCRATCH, BEASTS))).toBe("in Donovan Clingan BE to UT, out Kyrie Irving G to BE, moves Tyrese Maxey UT to G");
    expect(diffWords(moveDiff(STREAM, BEASTS))).toBe("in Isaiah Joe, out Fred VanVleet");
  });
});
