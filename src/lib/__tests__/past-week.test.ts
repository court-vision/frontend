import { describe, expect, test } from "bun:test";
import { buildWeekGrid } from "../week-grid";
import { currentWeek, pastSourceFromApi, unrecordedWeeks, weekChoices, weekResult } from "../past-week";
import { DEMO_PAST_WEEKS, demoPastWeek } from "../week-demo-past";
import type { PastWeek, WeekFinal, WeeklyMatchupData } from "../../types/matchup";

const line = (id: number, fpts: number | null, slot: number | null, slotName: string | null) => ({
  player_id: id, name: `P${id}`, team: "SAS", position: "C", nba_player_id: null, had_game: fpts != null, fpts,
  lineup_slot: slotName, lineup_slot_id: slot, pts: 20, reb: 10, ast: 2, stl: 1, blk: 3, tov: 2, min: 32,
  fgm: 8, fga: 15, fg3m: 1, fg3a: 3, ftm: 3, fta: 4,
});
const side = (name: string, roster: unknown[], total: number) => ({
  team_id: 1, team_name: name, total_fpts: total, roster, categories: null, roster_source: "snapshot",
});

const FINAL: WeekFinal = {
  your_team_name: "Paint Beasts", opponent_team_name: "Splash Dept.", your_score: 104, opponent_score: 107.5,
  result: "loss", scoring_format: "points", category_comparison: null, score_source: "provider",
};

// Week 7: Wembanyama (1) started both days; Bench Guy (2) sat Monday and was cut after it.
const week = {
  matchup_period: 7,
  final: FINAL,
  days: [
    {
      date: "2026-12-01", day_type: "past", day_of_week: "Tue", day_index: 1,
      your_team: side("Paint Beasts", [line(1, 60, 4, "C")], 60),
      opponent_team: side("Splash Dept.", [line(9, 52.5, 0, "PG")], 52.5),
    },
    {
      date: "2026-11-30", day_type: "past", day_of_week: "Mon", day_index: 0,
      your_team: side("Paint Beasts", [line(1, 44, 4, "C"), line(2, 30, 12, "BE")], 44),
      opponent_team: side("Splash Dept.", [line(9, 55, 0, "PG")], 55),
    },
  ],
} as unknown as WeeklyMatchupData;

describe("pastSourceFromApi", () => {
  const src = pastSourceFromApi(week);

  test("every day is past and the final is the score", () => {
    expect(src.days.map((d) => d.kind)).toEqual(["past", "past"]);
    expect(src.todayIndex).toBeNull();
    expect(src.you).toEqual({ name: "Paint Beasts", current: 104 });
    expect(src.opp).toEqual({ name: "Splash Dept.", current: 107.5 });
    expect(src.format).toBe("points");
  });

  test("the lineups that counted: a player cut since is on the days he was rostered", () => {
    expect(src.mine.map((p) => p.id).sort()).toEqual([1, 2]);
    expect(src.pastLineups?.you[0]?.get(2)).toBe(12);
    expect(src.pastLineups?.you[1]?.has(2)).toBe(false);
    const grid = buildWeekGrid({ source: src, board: null, staged: {}, incoming: null, viewDay: 1 });
    expect(grid.now).toEqual({ you: 104, opp: 107.5 });
    expect(grid.lineups.editable).toEqual([false, false]);
    const bench = grid.rows.find((r) => r.player?.id === 2)!;
    expect(bench.cells[0]).toMatchObject({ value: 30, counts: false, tag: "BENCH" });
    expect(bench.cells[1].state).toBe("none");
  });

  test("a category week takes its comparison", () => {
    const cats = pastSourceFromApi({
      ...week,
      final: {
        ...FINAL, scoring_format: "categories", your_score: 5, opponent_score: 3, result: "win",
        category_comparison: {
          wins: 5, losses: 3, ties: 1,
          items: [{ key: "blk", label: "BLK", you: 21, opp: 12, winner: "you", higher_is_better: true, is_rate: false }],
        },
      },
    });
    expect(cats.format).toBe("categories");
    expect(cats.categories).toEqual([{ key: "blk", label: "BLK", higherIsBetter: true, isRate: false }]);
    expect(cats.weekCategories).toEqual([{ key: "blk", you: 21, opp: 12 }]);
  });
});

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
    expect(currentWeek({ ...week, final: null })).toEqual({ period: 7, start: "2026-11-30", end: "2026-12-01", opp: "Splash Dept." });
    expect(currentWeek({ ...week, days: [] })).toBeNull();
    expect(currentWeek(undefined)).toBeNull();
  });
});

describe("the demo's finished weeks", () => {
  test("each lists its final and reads as a finished week whose grid ends on it", () => {
    expect(DEMO_PAST_WEEKS.map((w) => w.matchup_period)).toEqual([1, 2, 3]);
    for (const listed of DEMO_PAST_WEEKS) {
      const data = demoPastWeek(listed.matchup_period)!;
      expect(data.final).toEqual(listed.final);
      const src = pastSourceFromApi(data);
      expect(src.days.every((d) => d.kind === "past")).toBe(true);
      const grid = buildWeekGrid({ source: src, board: null, staged: {}, incoming: null, viewDay: 0 });
      expect(grid.now.you).toBeCloseTo(listed.final!.your_score, 5);
      // The days' totals add up to the final: bench points never count.
      const days = grid.you.reduce((n, d) => n + (d.actual ?? 0), 0);
      expect(days).toBeCloseTo(listed.final!.your_score, 5);
    }
    expect(demoPastWeek(4)).toBeNull();
  });
});
