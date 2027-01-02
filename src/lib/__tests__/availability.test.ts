import { describe, expect, test } from "bun:test";
import { gridCellTitle, rulingTitle } from "@cv/core/lib/availability";
import type { GridCell, Ruling } from "@cv/core/types/week-desk";

describe("rulingTitle and gridCellTitle", () => {
  const ruling: Ruling = {
    verdict: "out", decidedBy: "espn_injuries", reason: "Left Ankle; Sprain", expectedReturn: null,
    changedAt: "2026-11-10T21:30:00Z",
  };
  const tz = "America/New_York";
  const now = Date.parse("2026-11-10T23:00:00Z");

  test("the verdict, why, who said so and when, in the viewer's zone", () => {
    expect(rulingTitle(ruling, { tz, now })).toBe("Out: Left Ankle; Sprain (ESPN's injury list, 4:30 PM)");
    expect(rulingTitle(ruling, { tz: "America/Chicago", now })).toBe("Out: Left Ankle; Sprain (ESPN's injury list, 3:30 PM)");
    expect(rulingTitle(ruling, { tz, now: Date.parse("2026-11-12T15:00:00Z") })).toBe("Out: Left Ankle; Sprain (ESPN's injury list, Tue 4:30 PM)");
  });

  test("an expected return, an unknown source, and a verdict with nothing beside it", () => {
    expect(rulingTitle({ ...ruling, expectedReturn: "2026-11-20", decidedBy: "nba_report" }, { tz, now }))
      .toBe("Out: Left Ankle; Sprain, back Nov 20 (the NBA injury report, 4:30 PM)");
    expect(rulingTitle({ ...ruling, decidedBy: "rotowire", changedAt: null }, { tz, now })).toBe("Out: Left Ankle; Sprain (rotowire)");
    // The news reader's claims decide verdicts since 2026-12-11, under the report log's name for them.
    expect(rulingTitle({ ...ruling, reason: null, decidedBy: "news_claim" }, { tz, now })).toBe("Out (a news report, 4:30 PM)");
    expect(rulingTitle({ verdict: "probable", decidedBy: null, reason: null, expectedReturn: "2026-11-20", changedAt: null })).toBe("Probable: back Nov 20");
    expect(rulingTitle({ verdict: "available", decidedBy: null, reason: null, expectedReturn: "2026-11-20", changedAt: null })).toBe("Available");
  });

  test("a cell's tooltip: the ruling stands in for 'out', and sits beside a tag", () => {
    const cell = (extra: Partial<GridCell>): GridCell => ({ state: "upcoming", value: 30, opp: "vs BOS", note: "19:30", counts: true, tag: null, ...extra });
    const opts = { tz, now };
    expect(gridCellTitle(cell({ state: "out", counts: false }), opts)).toBe("Out for this game");
    expect(gridCellTitle(cell({ state: "out", counts: false, ruling }), opts)).toBe("Out: Left Ankle; Sprain (ESPN's injury list, 4:30 PM)");
    expect(gridCellTitle(cell({ tag: "BENCH", ruling: { ...ruling, verdict: "questionable" } }), opts))
      .toBe("On the bench: this game doesn't count · Questionable: Left Ankle; Sprain (ESPN's injury list, 4:30 PM)");
    expect(gridCellTitle(cell({}), opts)).toBeUndefined();
    expect(gridCellTitle(cell({ state: "dnp", counts: false, ruling }), opts)).toBe("Didn't play");
    expect(gridCellTitle(cell({ state: "final", value: 30, ruling }), opts)).toBeUndefined();
  });

  test("a game in doubt: how likely he is to play it, and what the sums count it for", () => {
    const cell = (extra: Partial<GridCell>): GridCell => ({ state: "upcoming", value: 2.7, ifPlays: 36.1, chance: 0.074, opp: "vs BOS", note: "19:30", counts: true, tag: null, ...extra });
    const opts = { tz, now, injury: "DAY_TO_DAY" };
    expect(gridCellTitle(cell({}), opts)).toBe("7% to play · adj proj 2.7");
    expect(gridCellTitle(cell({}), { ...opts, byStats: true })).toBe("7% to play");
    expect(gridCellTitle(cell({ tag: "BENCH", ruling: { ...ruling, verdict: "questionable" } }), opts))
      .toBe("On the bench: this game doesn't count · 7% to play · adj proj 2.7 · Questionable: Left Ankle; Sprain (ESPN's injury list, 4:30 PM)");
    expect(gridCellTitle(cell({ value: 28.5, ifPlays: 30.2, chance: 0.946 }), opts)).toBeUndefined();
  });

  test("a pitcher's cell: named, likely, resting, or over the league's limit by then", () => {
    const cell = (extra: Partial<GridCell>): GridCell => ({ state: "upcoming", value: 12, opp: "vs SEA", note: "19:05", counts: true, tag: null, ...extra });
    expect(gridCellTitle(cell({ starts: 0.96 }))).toBe("Named to start");
    expect(gridCellTitle(cell({ starts: 0.62 }))).toBe("62% to start: what he is expected to do is at that chance");
    expect(gridCellTitle(cell({ starts: 0.62, chance: 0.62, ifPlays: 19.4 }))).toBe("62% to start · adj proj 12.0");
    expect(gridCellTitle(cell({ state: "rests", value: null, counts: false }))).toBe("His team plays, and he isn't expected to start");
    expect(gridCellTitle(cell({ starts: 0.96, counts: false, tag: "LIMIT" }))).toBe("Over the league's limit by then: this start doesn't count");
  });
});
