/** The Week desk in a category league: stats and categories where a points league has fantasy points. */
import { describe, expect, test } from "bun:test";
import {
  columnEdge,
  columnTotal,
  gainText,
  ledMargin,
  ledText,
  lineTitle,
  priceText,
  scoreAtEnd,
  scoreNote,
  scoreNow,
  scoreOf,
  shortLine,
} from "@cv/core/desks/week/categories";
import { agentFacts, breakoutSignals, dropFacts, worthTitle } from "@cv/core/desks/week/market";
import { daySide, laneSummary, seatSay, weekScopeTitle, weekSide } from "@cv/core/desks/week/say";
import { NBA } from "@cv/core/lib/sports/nba";
import { openGrid } from "@cv/core/lib/week-desk";
import { peaksOf } from "@cv/core/lib/week-grid";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { StreamLane } from "@cv/core/types/stream-lane";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { CategoryFinish, DeskView, DuelDay, GridCell, MarketRow, MatchupCategory, Race, StatBar, StatLine, WeekSummary } from "@cv/core/types/week-desk";

const line = (over: Partial<StatLine> = {}) =>
  ({ min: 34, pts: 28, reb: 11, ast: 4, stl: 1, blk: 4, tov: 2, fgm: 10, fga: 19, ftm: 6, fta: 7, fg3m: 2, fg3a: 5, ...over }) as StatLine;
/** What is expected of Victor Wembanyama. */
const expected = line({ min: 33.4, pts: 27.6, reb: 11.2, ast: 3.7, stl: 1.1, blk: 3.6, tov: 3.1, fgm: 9.6, fga: 19.4, ftm: 5.8, fta: 7.1, fg3m: 2.4 });
const cell = (state: GridCell["state"], over: Partial<GridCell> = {}) =>
  ({ state, counts: true, value: 60, note: null, date: null, opp: null, line: null, expected: null, ...over }) as GridCell;
const ahead = cell("upcoming", { value: 105.8, expected });
const played = cell("final", { line: line() });

const category = (key: string, over: Partial<MatchupCategory> = {}) => ({ key, label: key, isRate: false, higherIsBetter: true, ...over }) as MatchupCategory;
const categories = [category("pts"), category("fg_pct", { isRate: true }), category("tov", { higherIsBetter: false })];
const column = (key: string) => NBA.box.grid.find((c) => c.key === key)!;

describe("the week's score", () => {
  const finish = { record: { wins: 4, losses: 4, ties: 0 }, categories: [] } as CategoryFinish;

  test("is in categories, now and at the end", () => {
    expect(scoreNow({ categories, now: { you: 2, opp: 0 } })).toEqual({ you: 2, opp: 0, tied: 1 });
    const end = { categories: Array(8).fill(categories[0]), finish };
    expect(scoreAtEnd(end)).toEqual({ you: 4, opp: 4, tied: 0, unprojected: 0 });
    expect(scoreNote(scoreAtEnd(end)!)).toBe("categories");
  });

  test("says which the end leaves out: nobody projects offensive rebounds", () => {
    const end = scoreAtEnd({ categories: Array(9).fill(categories[0]), finish: { ...finish, record: { wins: 4, losses: 3, ties: 1 } } });
    expect(end).toEqual({ you: 4, opp: 3, tied: 1, unprojected: 1 });
    expect(scoreNote(end!)).toBe("categories · 1 tied · 1 not projected");
  });

  test("a points league has none, and nothing is tied before anything is scored", () => {
    expect(scoreNow({ categories: null, now: { you: 440.5, opp: 398 } })).toBeNull();
    expect(scoreAtEnd({ categories, finish: null })).toBeNull();
    expect(scoreNow({ categories, now: { you: 0, opp: 0 } })?.tied).toBe(0);
  });

  test("nor is one that a side has no number in, an ERA before the first out", () => {
    const cells = { pts: { you: 12, opp: 9, leader: "you" }, fg_pct: { you: 0.5, opp: 0.5, leader: "tie" }, tov: { you: null, opp: 3, leader: null } };
    const race = { columns: [{ kind: "now", cells }] } as unknown as Race;
    expect(scoreNow({ categories, now: { you: 1, opp: 0 } }, race)).toEqual({ you: 1, opp: 0, tied: 1 });
    const bar = (leader: StatBar["leader"], without?: StatBar["without"]) => ({ leader, without }) as StatBar;
    expect(scoreOf([bar("you"), bar(null), bar(null, { you: true, opp: false })])).toEqual({ you: 1, opp: 0, tied: 1 });
  });

  test("a day's comes from its bars, without the one of the whole score", () => {
    const bar = (leader: StatBar["leader"], headline = false) => ({ leader, headline }) as StatBar;
    expect(scoreOf([bar("you", true), bar("you"), bar("opp"), bar("you"), bar(null)])).toEqual({ you: 2, opp: 1, tied: 1 });
  });

  test("in words", () => {
    expect(scoreNote({ you: 4, opp: 3, tied: 1 })).toBe("categories · 1 tied");
    expect(scoreNote({ you: 4, opp: 4, tied: 0 })).toBe("categories");
    expect([ledText({ led: 0 }), ledText({ led: null })]).toEqual(["0", "—"]);
    expect(ledMargin({ led: 5 }, { led: 3 })).toEqual({ margin: 2, text: "+2" });
    expect(ledMargin({ led: 3 }, { led: 3 }).text).toBe("even");
    expect(ledMargin({ led: 5 }, { led: null })).toEqual({ margin: 0, text: "—" });
  });

  test("the finish and the categories come with the desk, in a category league alone", () => {
    const desk = (format: string, more: object = {}) =>
      ({ source: { format, categories, mine: [], opponents: [], days: [] }, previewed: [], grid: { rows: [], lineups: { slots: [], seats: [] } }, ...more }) as unknown as DeskView;
    expect(openGrid(desk("categories", { finish }))).toMatchObject({ categories, finish });
    expect(openGrid(desk("points"))).toMatchObject({ categories: null, finish: null });
  });
});

describe("a player's game", () => {
  test("is his box score once it began, and what is expected of him before", () => {
    expect(shortLine(played, NBA.box)).toBe("28/11/4");
    expect(shortLine(ahead, NBA.box)).toBe("28/11/4");
    expect(shortLine(cell("upcoming"), NBA.box)).toBe("—");
    expect(lineTitle(ahead, NBA.box)).toStartWith("Projected: 33.4 MIN · 27.6 P · 11.2 R");
    expect(lineTitle(played, NBA.box)).toStartWith("34 MIN · 28 P");
    expect(lineTitle(cell("upcoming"), NBA.box)).toBeNull();
  });

  test("never says his value, which isn't points", () => {
    expect(seatSay(ahead, NBA.box, true)).toEqual({ points: "28/11/4", under: "proj", live: false });
    expect(seatSay(played, NBA.box, true)).toEqual({ points: "28/11/4", under: "34 min", live: false });
    expect(seatSay(cell("upcoming"), NBA.box, true)).toEqual({ points: null, why: "" });
    expect(seatSay(ahead, NBA.box)).toMatchObject({ points: "105.8", under: "proj" });
  });

  test("a gain and a price are named for what they are", () => {
    expect([gainText(8.4, true, "wk"), gainText(8.4, false, "wk"), gainText(8.4, false)]).toEqual(["+8.4 value", "+8.4 wk", "+8.4"]);
    expect([priceText(91.2, true), priceText(48, false)]).toEqual(["91.2 value", "48.0 proj"]);
  });

  test("a free agent and whom to drop for him are priced in value, never points", () => {
    const fa = { team: "ATL", valid_positions: ["PG", "SG"] } as StreamerPlayer;
    const row = (live: boolean) => ({ worth: { value: 31.4, live } }) as MarketRow;
    const say = (byStats: boolean) => ({ sport: NBA, byStats, day: null });
    expect([agentFacts(fa, row(true), say(true)), agentFacts(fa, row(false), say(true))]).toEqual(["ATL · PG/SG · 31.4 val", "ATL · PG/SG · 31.4 val"]);
    expect([agentFacts(fa, row(true), say(false)), agentFacts(fa, row(false), say(false))]).toEqual(["ATL · PG/SG · 31.4 exp", "ATL · PG/SG · 31.4/g"]);
    expect([dropFacts({ season: 24.1, avg: 30 }, say(true)), dropFacts({ season: null, avg: 30 }, say(true))]).toEqual(["24.1 value ROS", "30.0 value"]);
    expect([dropFacts({ season: 24.1, avg: 30 }, say(false)), dropFacts({ season: null, avg: 30 }, say(false))]).toEqual(["24.1 ROS", "30.0/g"]);
    for (const { worth } of [row(true), row(false)]) {
      expect(worthTitle(worth, "that day", true)).not.toContain("oints");
      expect(worthTitle(worth, "that day", false)).toContain("oints");
    }
  });

  test("the lanes, the breakouts and the week's button leave points out too", () => {
    const lane = { status: "active", next_decision_at: null, projection: { gain: 18.4, adds: 1, adds_left: 4, lanes: 1, as_of: "2026-11-10T21:05:00Z", days: [] } } as unknown as StreamLane;
    expect(laneSummary(lane, "UTC", true)).toStartWith("+18.4 value projected · 1 add planned of 4 left · ");
    const breakout = { signals: { depth_rank: 2, projected_min_boost: 6.1, opp_fpts_avg: 24, opp_game_count: 5 } } as BreakoutCandidateResp;
    expect([breakoutSignals(breakout, true), breakoutSignals(breakout)]).toEqual(["#2 on the depth chart · +6.1 min", "#2 on the depth chart · +6.1 min · 24.0 FP/g in 5 games without him"]);
    expect([weekScopeTitle(true).includes("points"), weekScopeTitle(false).includes("points")]).toEqual([false, true]);
  });

  test("a value ahead isn't shaded against points played", () => {
    const cells = [ahead, played, cell("final", { value: 200, counts: false }), null];
    expect(peaksOf(cells, true)(ahead)).toBe(105.8);
    expect(peaksOf(cells, true)(played)).toBe(60);
    expect(peaksOf(cells, false)(played)).toBe(105.8);
  });
});

describe("a day's totals", () => {
  const you = line({ pts: 112.4, fgm: 41, fga: 85, tov: 12 });
  const opp = line({ pts: 97, fgm: 38, fga: 85, tov: 9 });

  test("shots are the rate a league scores", () => {
    expect(columnTotal(column("fg"), you)).toBe(".482");
    expect(columnTotal(column("pts"), you)).toBe("112");
    expect(columnTotal(column("fg"), line({ fgm: 0, fga: 0 }))).toBe("0/0");
  });

  test("the edge is the category's, so fewer turnovers lead", () => {
    expect(columnEdge(column("pts"), you, opp, categories)).toEqual({ text: "+15.4", leader: "you" });
    expect(columnEdge(column("tov"), you, opp, categories)).toEqual({ text: "+3", leader: "opp" });
    expect(columnEdge(column("fg"), you, opp, categories)).toEqual({ text: "+.035", leader: "you" });
    expect(columnEdge(column("pts"), you, you, categories)).toEqual({ text: "even", leader: null });
  });

  test("a lead too small to print is still a lead", () => {
    const [a, b] = [line({ fgm: 50.06, fga: 100 }), line({ fgm: 50.04, fga: 100 })];
    expect(columnEdge(column("fg"), a, b, categories)).toEqual({ text: "+.000", leader: "you" });
    expect(columnEdge(column("pts"), line({ pts: 100.1 }), line({ pts: 100.12 }), categories)).toEqual({ text: "−0.0", leader: "opp" });
  });

  test("none where the league doesn't score the column", () => {
    expect(columnEdge(column("reb"), you, opp, categories)).toBeNull();
    expect(columnEdge(column("min"), you, opp, categories)).toBeNull();
  });
});

describe("under a side's score", () => {
  test("no points in a category league", () => {
    const side = { actual: 140, projected: 202.4, live: 3, done: 1, toPlay: 0 } as DuelDay["you"];
    expect(daySide(side, "today", true).facts).toBe("3 live · 1 final");
    const week = { players: [{ live: true }] } as WeekSummary["you"];
    expect([weekSide(week, "7"), weekSide(week, ""), weekSide(week, null)]).toEqual(["proj 7 · 1 live", "1 live", "final · 1 live"]);
  });
});
