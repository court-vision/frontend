import { describe, expect, test } from "bun:test";
import { begun, currentWeek, opens, standing, unrecordedWeeks, weekChoices, weekResult } from "@cv/core/lib/season-weeks";
import type { PastWeek, UpcomingWeek, WeekFinal } from "@cv/core/types/matchup";

const FINAL: WeekFinal = {
  your_team_name: "Paint Beasts", opponent_team_name: "Splash Dept.", your_score: 104, opponent_score: 107.5,
  result: "loss", scoring_format: "points", category_comparison: null, score_source: "provider",
};

describe("weekResult", () => {
  test("points and categories", () => {
    expect(weekResult(FINAL)).toEqual({ kind: "loss", letter: "L", score: "104.0–107.5", you: 104, opp: 107.5 });
    expect(weekResult({ ...FINAL, your_score: 1040, opponent_score: 1040, result: "tie" })?.score).toBe("1,040.0–1,040.0");
    expect(
      weekResult({
        ...FINAL, scoring_format: "categories", your_score: 5, opponent_score: 3, result: "win",
        category_comparison: { wins: 5, losses: 3, ties: 1, items: [] },
      })
    ).toEqual({ kind: "win", letter: "W", score: "5–3–1", you: 5, opp: 3 });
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

const coming = (period: number, opp: string | null, playoffs = false): UpcomingWeek => ({
  matchup_period: period, start_date: `2026-12-${period + 6}`, end_date: `2026-12-${period + 12}`, opponent_team_name: opp, playoffs,
});
const THIS_WEEK = { period: 8, start: "2026-12-07", end: "2026-12-13", opp: "Glass Cleaners" };

describe("weekChoices", () => {
  test("the season in order: the finished weeks, this one, the ones to come", () => {
    const rows = weekChoices(
      THIS_WEEK,
      [listed(6, "Fast Break Co."), listed(7, null), listed(9, "never past this one")],
      [coming(9, "Paint Beasts"), coming(8, "never this one again"), coming(10, null, true)]
    );
    expect(rows.map((r) => [r.period, r.kind, r.opp])).toEqual([
      [6, "past", "Fast Break Co."], [7, "past", "Splash Dept."], [8, "current", "Glass Cleaners"],
      [9, "ahead", "Paint Beasts"], [10, "ahead", null],
    ]);
    expect(rows.map((r) => r.result?.letter ?? null)).toEqual(["L", "L", null, null, null]);
  });

  test("a playoff round with no opponent yet can't be opened; every other week can", () => {
    const rows = weekChoices(THIS_WEEK, [listed(7, null, null)], [coming(9, "Paint Beasts"), coming(10, null, true), coming(11, "Glass Cleaners", true)]);
    expect(rows.map((r) => [r.period, r.playoffs, opens(r)])).toEqual([
      [7, false, true], [8, false, true], [9, false, true], [10, true, false], [11, true, true],
    ]);
  });

  test("a list that already has this week finished wins over a week read from before the rollover", () => {
    const rows = weekChoices({ period: 7, start: "2026-11-30", end: "2026-12-06", opp: "Splash Dept." }, [
      listed(6, "Fast Break Co."), listed(7, "Splash Dept."),
    ]);
    expect(rows.map((r) => [r.period, r.kind])).toEqual([[6, "past"], [7, "past"]]);
  });

  test("with no current week, only the others", () => {
    expect(weekChoices(null, [listed(1, "A")], [coming(3, "B")]).map((r) => r.period)).toEqual([1, 3]);
  });
});

describe("begun", () => {
  test("names the staged weeks ESPN has turned to, soonest first", () => {
    const staged = new Set([THIS_WEEK.period + 2, THIS_WEEK.period + 1]);
    expect(begun(staged, THIS_WEEK)).toEqual([]);
    expect(begun(staged, null)).toEqual([]);
    expect(begun(staged, { ...THIS_WEEK, period: THIS_WEEK.period + 1 })).toEqual([THIS_WEEK.period + 1]);
    expect(begun(staged, { ...THIS_WEEK, period: THIS_WEEK.period + 3 })).toEqual([THIS_WEEK.period + 1, THIS_WEEK.period + 2]);
  });
});

describe("standing", () => {
  test("a later week is let go once it is the one under way; a finished one stays", () => {
    const ahead = { period: 9, kind: "ahead" as const };
    expect(standing(ahead, THIS_WEEK)).toEqual(ahead);
    expect(standing(ahead, null)).toEqual(ahead);
    expect(standing(ahead, { ...THIS_WEEK, period: 9 })).toBeNull();
    const past = { period: 6, kind: "past" as const };
    expect(standing(past, THIS_WEEK)).toEqual(past);
    expect(standing(null, THIS_WEEK)).toBeNull();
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
  test("the week under way as the picker's row for it", () => {
    const day = (index: number, date: string) => ({ index, date, dow: "", kind: "past" as const });
    const week = { period: 7, days: [day(0, "2026-11-30"), day(1, "2026-12-01")], opp: { name: "Splash Dept.", current: null } };
    expect(currentWeek(week)).toEqual({ period: 7, start: "2026-11-30", end: "2026-12-01", opp: "Splash Dept." });
    expect(currentWeek({ ...week, opp: { name: "", current: null } })?.opp).toBeNull();
    expect(currentWeek({ ...week, days: [] })).toBeNull();
  });
});
