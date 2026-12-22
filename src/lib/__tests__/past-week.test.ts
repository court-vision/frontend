import { describe, expect, test } from "bun:test";
import { currentWeek, unrecordedWeeks, weekChoices, weekResult } from "../past-week";
import type { PastWeek, WeekFinal } from "../../types/matchup";

const FINAL: WeekFinal = {
  your_team_name: "Paint Beasts", opponent_team_name: "Splash Dept.", your_score: 104, opponent_score: 107.5,
  result: "loss", scoring_format: "points", category_comparison: null, score_source: "provider",
};

describe("weekResult", () => {
  test("points and categories", () => {
    expect(weekResult(FINAL)).toEqual({ kind: "loss", letter: "L", score: "104.0–107.5" });
    expect(weekResult({ ...FINAL, your_score: 1040, opponent_score: 1040, result: "tie" })?.score).toBe("1,040.0–1,040.0");
    expect(
      weekResult({
        ...FINAL, scoring_format: "categories", your_score: 5, opponent_score: 3, result: "win",
        category_comparison: { wins: 5, losses: 3, ties: 1, items: [] },
      })
    ).toEqual({ kind: "win", letter: "W", score: "5–3–1" });
    // No comparison: the ties aren't known, so none are claimed.
    expect(
      weekResult({ ...FINAL, scoring_format: "categories", your_score: 5, opponent_score: 3, result: "win" })?.score
    ).toBe("5–3");
    expect(weekResult(null)).toBeNull();
  });
});

const listed = (period: number, opp: string | null, final: WeekFinal | null = FINAL): PastWeek => ({
  matchup_period: period, start_date: `2026-11-0${period}`, end_date: `2026-11-1${period}`, opponent_team_name: opp,
  days: 7, stored_days: 7, final,
});

describe("weekChoices", () => {
  test("this week first, then the finished weeks newest first", () => {
    const rows = weekChoices({ period: 8, start: "2026-12-07", end: "2026-12-13", opp: "Glass Cleaners" }, [
      listed(6, "Fast Break Co."), listed(7, null), listed(9, "never past this one"),
    ]);
    expect(rows.map((r) => [r.period, r.current, r.opp])).toEqual([
      [8, true, "Glass Cleaners"], [7, false, "Splash Dept."], [6, false, "Fast Break Co."],
    ]);
    expect(rows[1].result?.letter).toBe("L");
    expect(rows[0].result).toBeNull();
  });

  test("a list that already has this week finished wins over a week read from before the rollover", () => {
    const rows = weekChoices({ period: 7, start: "2026-11-30", end: "2026-12-06", opp: "Splash Dept." }, [
      listed(6, "Fast Break Co."), listed(7, "Splash Dept."),
    ]);
    expect(rows.map((r) => [r.period, r.current])).toEqual([[7, false], [6, false]]);
  });

  test("with no current week, only the finished ones", () => {
    expect(weekChoices(null, [listed(1, "A")]).map((r) => r.period)).toEqual([1]);
  });
});

describe("unrecordedWeeks", () => {
  test("names the weeks before this one with no lineups on record", () => {
    expect(unrecordedWeeks(8, [3, 4, 5, 6, 7].map((p) => listed(p, "A")))).toBe("Weeks 1–2");
    expect(unrecordedWeeks(4, [1, 3].map((p) => listed(p, "A")))).toBe("Week 2");
    expect(unrecordedWeeks(5, [2, 3].map((p) => listed(p, "A")))).toBe("Weeks 1, 4");
    expect(unrecordedWeeks(3, [1, 2].map((p) => listed(p, "A")))).toBeNull();
    expect(unrecordedWeeks(1, [])).toBeNull();
  });
});

describe("currentWeek", () => {
  test("the week under way as the picker's first row", () => {
    const day = (index: number, date: string) => ({ index, date, dow: "", kind: "past" as const });
    const week = { period: 7, days: [day(0, "2026-11-30"), day(1, "2026-12-01")], opp: { name: "Splash Dept.", current: null } };
    expect(currentWeek(week)).toEqual({ period: 7, start: "2026-11-30", end: "2026-12-01", opp: "Splash Dept." });
    expect(currentWeek({ ...week, opp: { name: "", current: null } })?.opp).toBeNull();
    expect(currentWeek({ ...week, days: [] })).toBeNull();
  });
});
