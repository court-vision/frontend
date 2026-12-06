import { describe, expect, test } from "bun:test";
import type { GameLog } from "@/types/player";
import { DEFAULT_DAYS, MESH, dayAt, dayIndex, gameResult, gamesFrom, meshParts, meshRange, niceStep, spanDays, startFor } from "@/lib/scout-glance";

function log(date: string, over: Partial<GameLog> = {}): GameLog {
  return {
    date,
    game_id: null,
    opponent: "DAL",
    home: true,
    fpts: 0,
    pts: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tov: 0,
    min: 30,
    fgm: 0,
    fga: 0,
    fg3m: 0,
    fg3a: 0,
    ftm: 0,
    fta: 0,
    ...over,
  };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("the mesh", () => {
  // Stored lines, as the API served them (fpts is the backend's own number).
  const stored: GameLog[] = [
    log("2026-12-04", { fpts: 64, pts: 40, reb: 6, ast: 2, stl: 1, blk: 2, tov: 2, fgm: 13, fga: 21, fg3m: 3, fg3a: 7, ftm: 11, fta: 13 }),
    log("2026-11-04", { fpts: 119, pts: 52, reb: 24, ast: 2, stl: 2, blk: 8, tov: 1, fgm: 16, fga: 28, fg3m: 1, fg3a: 8, ftm: 19, fta: 23 }),
    log("2026-10-20", { fpts: 38, pts: 12, reb: 13, ast: 3, stl: 1, blk: 6, tov: 4, fgm: 1, fga: 13, fg3m: 0, fg3a: 4, ftm: 10, fta: 12 }),
  ];

  test("each game's parts add up to its fantasy points", () => {
    stored.forEach((x) => expect(sum(meshParts(x))).toBe(x.fpts));
  });

  test("has eight parts, one per chart color, turnovers last and never positive", () => {
    expect(MESH).toHaveLength(8);
    expect(MESH[7].key).toBe("tov");
    stored.forEach((x) => expect(meshParts(x)[7]).toBeLessThanOrEqual(0));
  });

  test("bad shooting counts against him", () => {
    // 1 of 13 from the field and 10 of 12 at the line.
    expect(meshParts(stored[2])[6]).toBe(2 * 1 - 13 + 10 - 12);
  });

  test("the stacked range covers each game's totals above and below zero", () => {
    expect(meshRange(stored, false, null)).toEqual({ lo: -21, hi: 121 });
  });

  test("the split range covers single parts only", () => {
    // Tallest part: Nov 4's 52 points; deepest: Oct 20's shooting.
    expect(meshRange(stored, true, null)).toEqual({ lo: -13, hi: 52 });
  });

  test("the stacked range makes room for the season average line", () => {
    expect(meshRange([stored[2]], false, 75).hi).toBe(75);
  });

  test("axis steps are round", () => {
    expect(niceStep(17)).toBe(20);
    expect(niceStep(21.5)).toBe(25);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(0.9)).toBe(1);
  });
});

describe("the span", () => {
  test("days count from his first game, today included", () => {
    expect(dayIndex("2026-10-21", "2026-10-21")).toBe(0);
    expect(dayIndex("2026-10-21", "2026-11-01")).toBe(11);
    expect(spanDays("2026-10-21", "2026-10-21")).toBe(1);
    expect(spanDays("2026-10-21", "2026-12-06")).toBe(47);
    expect(dayAt("2026-10-21", 11)).toBe("2026-11-01");
  });

  test("days count right across the end of daylight time", () => {
    expect(dayIndex("2026-10-31", "2026-11-02")).toBe(2);
  });

  // Every other day from Oct 21 to Dec 4.
  const season = Array.from({ length: 23 }, (_, i) => log(dayAt("2026-10-21", 2 * i)));
  const today = "2026-12-06";

  test("opens on the last two weeks", () => {
    const start = startFor(season, today, "default");
    expect(spanDays(season[0].date, today) - start).toBe(DEFAULT_DAYS);
    expect(gamesFrom(season, start).map((x) => x.date)[0]).toBe("2026-11-24");
  });

  test("reaches back to his fifth-latest game when he played under three in two weeks", () => {
    const hurt = season.filter((x) => x.date <= "2026-11-12").concat(log("2026-12-04"));
    const start = startFor(hurt, today, "default");
    expect(gamesFrom(hurt, start)).toHaveLength(5);
    expect(dayAt(hurt[0].date, start)).toBe("2026-11-06");
  });

  test("a last-N window starts on the day of his Nth-latest game", () => {
    const start = startFor(season, today, "l5");
    expect(gamesFrom(season, start)).toHaveLength(5);
    expect(dayAt(season[0].date, start)).toBe("2026-11-26");
  });

  test("a window longer than his season, and the season itself, start on his first game", () => {
    expect(startFor(season, today, "l30")).toBe(0);
    expect(startFor(season, today, "season")).toBe(0);
  });

  test("a one-game season still works", () => {
    const one = [log("2026-12-04")];
    expect(startFor(one, today, "default")).toBe(0);
    expect(gamesFrom(one, 0)).toHaveLength(1);
    expect(gamesFrom([], 0)).toEqual([]);
  });
});

describe("results", () => {
  test("reads the final score from his side", () => {
    expect(gameResult(log("2026-12-04", { team_score: 118, opp_score: 105 }))).toEqual({ won: true, us: 118, them: 105 });
    expect(gameResult(log("2026-12-04", { team_score: 99, opp_score: 101 }))).toEqual({ won: false, us: 99, them: 101 });
  });

  test("has none before the game is final, or from a server without scores", () => {
    expect(gameResult(log("2026-12-04", { team_score: null, opp_score: null }))).toBeNull();
    expect(gameResult(log("2026-12-04"))).toBeNull();
  });
});
