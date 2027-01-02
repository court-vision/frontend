/** The line under the starters in the app's table: a day's points, or in a category league its stats and its categories. */
import { describe, expect, test } from "bun:test";
import { pointTotals, statTotals } from "@cv/core/desks/week/totals";
import { NBA } from "@cv/core/lib/sports/nba";
import type { DayTotal, DuelDay, StatBar, StatLine } from "@cv/core/types/week-desk";

const line = (pts: number, over: Partial<StatLine> = {}) => ({ min: 138.4, pts, reb: 36.2, ast: 26.3, stl: 4.4, blk: 4.2, tov: 11.3, fgm: 37, fga: 78, ftm: 21, fta: 26, fg3m: 7.3, fg3a: 20, ...over }) as StatLine;
const side = (over = {}) => ({ actual: 140, projected: 202.4, line: line(73), hasLine: true, live: 1, done: 2, toPlay: 2, ...over });
const bar = (leader: StatBar["leader"], headline = false) => ({ leader, headline }) as StatBar;
const duel = (kind: DuelDay["kind"], over = {}) => ({ kind, you: side(), opp: side({ actual: 176.5, toPlay: 0, live: 3 }), bars: [bar("you", true), bar("you"), bar("you"), bar("opp"), bar(null)], ...over }) as unknown as DuelDay;
const days = [{ line: line(110.4), led: 6 }, { line: line(98.6), led: 2 }] as unknown as [DayTotal, DayTotal];

describe("in points", () => {
  test("a side has its points, and what is left of its day", () => {
    const t = pointTotals(duel("today"), null, "today");
    expect(t).toMatchObject({ numbers: ["140.0", "176.5"], under: ["2 to play · adj proj 202.4", "3 live · adj proj 202.4"], name: "Total", soon: [false, false] });
    expect(t.lines[0]).toEqual(line(73));
    expect(t.read).toEqual(["Total, 140.0 points, 2 to play · adjusted projection 202.4", "Total, 140.0 to 176.5", "Total, 176.5 points, 3 live · adjusted projection 202.4"]);
  });

  test("a day ahead has no stats, and until the matchup is read only yours is known", () => {
    expect(pointTotals(duel("future"), null, "future")).toMatchObject({ numbers: ["202.4", "202.4"], lines: [null, null], name: "Adj proj", read: ["Total, 202.4 adjusted projection", "Total, 202.4 to 202.4, adjusted projection", "Total, 202.4 adjusted projection"] });
    expect(pointTotals(null, { actual: 140, projected: 202.4, starts: 0 }, "today").numbers).toEqual(["140.0", "—"]);
  });
});

describe("in categories", () => {
  test("a roster has its stats, with what is still expected of them, and the matchup the categories each side leads so far", () => {
    const t = statTotals(duel("today"), days, "today", NBA.box);
    expect(t).toMatchObject({ numbers: ["2", "1"], lines: [days[0].line, days[1].line], under: ["2 to play · adj proj", "3 live · adj proj"], name: "Categories so far", soon: [true, true] });
    expect(t.read[0]).toBe("Total, MIN 138, PTS 110, REB 36, AST 26, ST 4.4, BK 4.2, 3P 7.3, TO 11, FG/FT 37/78, FT 21/26, 2 to play · adjusted projection");
    expect(t.read[1]).toBe("Categories so far, 2 to 1");
  });

  test("no number that only ranks a side is said as points", () => {
    const said = (["past", "today", "future"] as const).flatMap((kind) => { const t = statTotals(duel(kind), days, kind, NBA.box); return [...t.read, ...t.numbers, ...t.under, t.name]; });
    expect(said.filter((s) => /140|176\.5|202\.4|points/.test(s))).toEqual([]);
    expect(statTotals(duel("past"), days, "past", NBA.box)).toMatchObject({ name: "Categories", under: ["", ""], soon: [false, false] });
  });

  test("once a side's games are over, its stats are its stats", () => {
    const t = statTotals(duel("today", { you: side({ live: 0, toPlay: 0 }) }), days, "today", NBA.box);
    expect([t.under, t.soon]).toEqual([["", "3 live · adj proj"], [false, true]]);
  });

  test("where nobody can say, a dash stands in place of a score, and nothing in place of the stats", () => {
    const t = statTotals(duel("future", { bars: [] }), [null, null], "future", NBA.box);
    expect(t).toMatchObject({ numbers: ["—", "—"], lines: [null, null], name: "Projected categories" });
    expect(t.read).toEqual(["Total, adjusted projection", "Projected categories, — to —", "Total, adjusted projection"]);
  });
});
