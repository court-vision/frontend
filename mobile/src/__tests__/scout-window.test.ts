import { describe, expect, test } from "bun:test";
import { lookAt, ranksOf } from "@cv/core/desks/scout/player";
import { monthsOf, movedOver, noneIn, windowWords } from "@cv/core/desks/scout/window";
import { dayAt, dayIndex } from "@cv/core/lib/scout-glance";
import type { GameLog, PlayerStats } from "@cv/core/types/player";

// His first game is October's only one, he missed November, and it is New Year's Day
const [FIRST, TODAY] = ["2026-10-30", "2027-01-01"];
const log = (date: string) => ({ date, opponent: "CHA", home: false, team_score: 115, opp_score: 93, min: 30, pts: 20, reb: 5, ast: 4, stl: 1, blk: 0, fg3m: 2, tov: 3, fgm: 8, fga: 16, ftm: 2, fta: 2, fpts: 30 }) as unknown as GameLog;
const logs = [FIRST, "2026-12-01", "2026-12-20", "2026-12-29", TODAY].map(log);
const span = (from: string, to = TODAY, first = FIRST) => ({ start: dayIndex(first, from), end: dayIndex(first, to) });

describe("the months of his season", () => {
  test("lie side by side from his first game to today, one of a single day too", () => {
    const months = monthsOf(logs, FIRST, TODAY, span(FIRST));
    expect(months.map((m) => [m.key, m.label, m.name, m.games])).toEqual([["2026-10", "Oct", "October", 1], ["2026-11", "Nov", "November", 0], ["2026-12", "Dec", "December", 3], ["2027-01", "Jan", "January", 1]]);
    expect(months.map((m) => [dayAt(FIRST, m.span.start), dayAt(FIRST, m.span.end)])).toEqual([[FIRST, "2026-10-31"], ["2026-11-01", "2026-11-30"], ["2026-12-01", "2026-12-31"], [TODAY, TODAY]]);
    expect(monthsOf([log(TODAY)], TODAY, TODAY, { start: 0, end: 0 })).toMatchObject([{ key: "2027-01", span: { start: 0, end: 0 }, games: 1, held: "all" }]);
  });

  test("are held by their games, not by their days", () => {
    const held = (from: string, to?: string) => monthsOf(logs, FIRST, TODAY, span(from, to)).map((m) => m.held);
    expect(held(FIRST)).toEqual(["all", "all", "all", "all"]);
    expect(held("2026-12-15")).toEqual(["none", "none", "some", "all"]);
    // Two days without a game are left out of December
    expect(held("2026-12-01", "2026-12-29")).toEqual(["none", "none", "all", "none"]);
    expect(held("2026-12-02", "2026-12-10")).toEqual(["none", "none", "none", "none"]);
  });

  test("one without a game goes by its days", () => {
    const november = (from: string, to: string) => monthsOf(logs, FIRST, TODAY, span(from, to))[1]!.held;
    expect([november("2026-11-01", "2026-11-30"), november("2026-11-20", "2026-12-05"), november("2026-12-01", TODAY)]).toEqual(["all", "some", "none"]);
    expect(monthsOf(logs.slice(0, 4), FIRST, TODAY, span("2026-12-26")).at(-1)).toMatchObject({ games: 0, held: "all" });
  });
});

describe("a window's words", () => {
  const words = (from: string, to = TODAY, today = TODAY) => Object.values(windowWords(span(from, to), FIRST, today));

  test("the whole season, a month of it, days up to today, or two days", () => {
    expect(words(FIRST)).toEqual(["This season", "This season"]);
    expect(words("2026-12-01", "2026-12-31")).toEqual(["December", "In December"]);
    expect(words("2026-12-19")).toEqual(["Last 14 days", "In 14 days"]);
    expect(words("2026-12-03", "2026-12-20")).toEqual(["Dec 3–20", "Dec 3–20"]);
    expect(words("2026-11-28", "2026-12-05")).toEqual(["Nov 28–Dec 5", "Nov 28–Dec 5"]);
    expect(words("2026-12-03", "2026-12-03")).toEqual(["Dec 3", "Dec 3"]);
  });

  test("the first month starts at his first game, and this one ends today", () => {
    expect(words(FIRST, "2026-10-31")).toEqual(["October", "In October"]);
    expect(words("2026-12-01", "2026-12-20", "2026-12-20")).toEqual(["December", "In December"]);
    expect(words("2026-12-02", "2026-12-31")).toEqual(["Dec 2–31", "Dec 2–31"]);
  });

  test("a single day is today, a whole month when it is all there is of it, and a season when it is all there is", () => {
    expect(words("2026-12-20", "2026-12-20", "2026-12-20")).toEqual(["Today", "Today"]);
    expect(words(TODAY)).toEqual(["January", "In January"]);
    expect(windowWords({ start: 0, end: 0 }, TODAY, TODAY).title).toBe("This season");
  });
});

describe("what a number did over a window", () => {
  const stored = (...days: [string, number][]) => days.map(([day, value]) => ({ day, value }));
  const daily = Array.from({ length: 31 }, (_, i) => ({ day: dayAt("2026-12-01", i), value: 40 + i / 2 }));

  test("seven days through today are counted from seven days ago", () => {
    expect(movedOver(daily, { from: "2026-12-25", to: "2026-12-31" })).toEqual({ by: 3.5, since: null });
  });

  test("one that is long past counts neither what came before it nor after", () => {
    expect(movedOver(daily, { from: "2026-12-05", to: "2026-12-10" })).toEqual({ by: 3, since: null });
  });

  test("a missing day is passed over, a hole of more than a week is not", () => {
    const holes = stored(["2026-12-01", 10], ["2026-12-12", 20], ["2026-12-20", 15.2]);
    expect(movedOver(holes, { from: "2026-12-05", to: "2026-12-22" })).toEqual({ by: 5.2, since: null });
    expect(movedOver(holes, { from: "2026-12-10", to: "2026-12-22" })).toEqual({ by: -4.8, since: "2026-12-12" });
    expect(movedOver(holes, { from: "2026-12-05", to: "2026-12-22" }, 1)).toBeNull();
    expect(movedOver(holes, { from: "2026-12-05", to: "2026-12-31" })).toBeNull();
  });

  test("a record that starts inside it says since when", () => {
    expect(movedOver(daily, { from: "2026-10-30", to: "2026-12-31" })).toEqual({ by: 15, since: "2026-12-01" });
  });

  test("a board he isn't on is not a missing one", () => {
    const boards = (...of: [string, number | null][]) => of.map(([day, value]) => ({ day, value }));
    const week = { from: "2026-12-25", to: "2026-12-31" };
    expect(movedOver(boards(["2026-12-24", 20], ["2026-12-30", 10]), week)).toEqual({ by: -10, since: null });
    expect(movedOver(boards(["2026-12-24", 20], ["2026-12-30", 10], ["2026-12-31", null]), week)).toBeNull();
    expect(movedOver(boards(["2026-12-23", 20], ["2026-12-24", null], ["2026-12-26", 15], ["2026-12-31", 10]), week)).toEqual({ by: -5, since: "2026-12-26" });
  });

  test("nothing in it, or a single day, is no change, and one that came to nothing is a plain 0", () => {
    expect(movedOver([], { from: "2026-12-25", to: "2026-12-31" })).toBeNull();
    expect(movedOver(stored(["2026-12-24", 5]), { from: "2026-12-25", to: "2026-12-31" })).toBeNull();
    expect(movedOver(stored(["2026-12-28", 5]), { from: "2026-12-25", to: "2026-12-31" })).toBeNull();
    expect(movedOver(daily, { from: "2026-10-30", to: "2026-11-20" })).toBeNull();
    expect(movedOver(stored(["2026-12-24", 5.02], ["2026-12-31", 5]), { from: "2026-12-25", to: "2026-12-31" })!.by).toBe(0);
  });
});

test("with one game picked the window keeps its name, and the title is that game's", () => {
  const stats = { id: 1, name: "Victor Wembanyama", team: "SAS", games_played: 5, avg_stats: {}, game_logs: logs, point_weights: {} } as unknown as PlayerStats;
  const december = { from: "2026-12-01", to: "2026-12-31" };
  expect(lookAt(stats, logs, december, TODAY, null)).toMatchObject({ name: "December", over: "In December", title: "December", count: "3 games" });
  expect(lookAt(stats, logs, december, TODAY, "2026-12-29")).toMatchObject({ name: "December", over: "In December", title: "@CHA", head: "Dec 29" });
});

describe("what the page says of a window", () => {
  test("without a game in it", () => {
    expect(["Last 7 days", "December", "Dec 3–20", "Today"].map(noneIn)).toEqual(["No games in the last 7 days.", "No games in December.", "No games in these days.", "No games today."]);
  });

  test("a day he wasn't ranked on is left out of his ranks", () => {
    const rank = { board_days: ["2026-12-30", "2026-12-31", TODAY], espn_days: ["2026-12-31", TODAY], history: [{ as_of: "2026-12-30", points: 4, espn_points: null }, { as_of: "2026-12-31", points: null, espn_points: 9 }, { as_of: TODAY, points: 2, espn_points: 7 }] } as unknown as Parameters<typeof ranksOf>[0];
    expect(ranksOf(rank, "points")).toEqual([{ day: "2026-12-30", value: 4 }, { day: "2026-12-31", value: null }, { day: TODAY, value: 2 }]);
    expect(ranksOf(rank, "espn_points").map((d) => d.value)).toEqual([9, 7]);
    expect(ranksOf(null, "points")).toEqual([]);
  });
});
