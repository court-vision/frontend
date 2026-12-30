import { describe, expect, test } from "bun:test";
import type { GameLog } from "@cv/core/types/player";
import { DEFAULT_DAYS, MESH, dayAt, dayAtX, dayIndex, gameResult, gamesIn, meshParts, meshRange, moveSpan, nearerHandle, niceStep, rangeOf, spanDays, spanOf, startFor } from "@cv/core/lib/scout-glance";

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
    team_score: null,
    opp_score: null,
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

  // The weights as the API serves them beside the games.
  const weights = { pts: 1, reb: 1, ast: 2, stl: 4, blk: 4, tov: -2, fg3m: 1, fgm: 2, fga: -1, ftm: 1, fta: -1 };
  const parts = (x: GameLog) => meshParts(x, weights);

  test("each game's parts add up to its fantasy points", () => {
    stored.forEach((x) => expect(sum(parts(x))).toBe(x.fpts));
  });

  test("has eight parts, one per chart color, turnovers last and never positive", () => {
    expect(MESH).toHaveLength(8);
    expect(MESH[7].key).toBe("tov");
    stored.forEach((x) => expect(parts(x)[7]).toBeLessThanOrEqual(0));
  });

  test("bad shooting counts against him", () => {
    // 1 of 13 from the field and 10 of 12 at the line.
    expect(parts(stored[2])[6]).toBe(2 * 1 - 13 + 10 - 12);
  });

  test("the stacked range covers each game's totals above and below zero", () => {
    expect(meshRange(stored.map(parts), false, null)).toEqual({ lo: -21, hi: 121 });
  });

  test("the split range covers single parts only", () => {
    // Tallest part: Nov 4's 52 points; deepest: Oct 20's shooting.
    expect(meshRange(stored.map(parts), true, null)).toEqual({ lo: -13, hi: 52 });
  });

  test("the stacked range makes room for the season average line", () => {
    expect(meshRange([parts(stored[2])], false, 75).hi).toBe(75);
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
    expect(gamesIn(season, start).map((x) => x.date)[0]).toBe("2026-11-24");
  });

  test("reaches back to his fifth-latest game when he played under three in two weeks", () => {
    const hurt = season.filter((x) => x.date <= "2026-11-12").concat(log("2026-12-04"));
    const start = startFor(hurt, today, "default");
    expect(gamesIn(hurt, start)).toHaveLength(5);
    expect(dayAt(hurt[0].date, start)).toBe("2026-11-06");
  });

  test("a last-N window starts on the day of his Nth-latest game", () => {
    const start = startFor(season, today, "l5");
    expect(gamesIn(season, start)).toHaveLength(5);
    expect(dayAt(season[0].date, start)).toBe("2026-11-26");
  });

  test("a window longer than his season, and the season itself, start on his first game", () => {
    expect(startFor(season, today, "l30")).toBe(0);
    expect(startFor(season, today, "season")).toBe(0);
  });

  test("a one-game season still works", () => {
    const one = [log("2026-12-04")];
    expect(startFor(one, today, "default")).toBe(0);
    expect(gamesIn(one, 0)).toHaveLength(1);
    expect(gamesIn([], 0)).toEqual([]);
  });
});

describe("the two handles", () => {
  // Every other day from Oct 21 to Dec 4.
  const season = Array.from({ length: 23 }, (_, i) => log(dayAt("2026-10-21", 2 * i)));

  test("the games between the first and the last day, both included", () => {
    // Day 10 is Oct 31, day 20 is Nov 10.
    expect(gamesIn(season, 10, 20).map((x) => x.date)).toEqual(["2026-10-31", "2026-11-02", "2026-11-04", "2026-11-06", "2026-11-08", "2026-11-10"]);
    expect(gamesIn(season, 11, 11)).toEqual([]);
    expect(gamesIn(season, 40)).toHaveLength(3);
  });

  test("a handle stops at the other one", () => {
    expect(moveSpan({ start: 10, end: 20 }, "start", 4)).toEqual({ start: 4, end: 20 });
    expect(moveSpan({ start: 10, end: 20 }, "start", 25)).toEqual({ start: 20, end: 20 });
    expect(moveSpan({ start: 10, end: 20 }, "end", 30)).toEqual({ start: 10, end: 30 });
    expect(moveSpan({ start: 10, end: 20 }, "end", 3)).toEqual({ start: 10, end: 10 });
  });

  test("a press takes the nearer handle", () => {
    expect(nearerHandle({ start: 10, end: 20 }, 2)).toBe("start");
    expect(nearerHandle({ start: 10, end: 20 }, 14)).toBe("start");
    expect(nearerHandle({ start: 10, end: 20 }, 15)).toBe("start");
    expect(nearerHandle({ start: 10, end: 20 }, 16)).toBe("end");
    expect(nearerHandle({ start: 10, end: 20 }, 40)).toBe("end");
  });

  test("on two handles at one day, the side of the press decides, and a press on them waits for the first move", () => {
    expect(nearerHandle({ start: 12, end: 12 }, 11)).toBe("start");
    expect(nearerHandle({ start: 12, end: 12 }, 13)).toBe("end");
    expect(nearerHandle({ start: 12, end: 12 }, 12)).toBeNull();
  });

  test("the span is kept as dates, so logs that reach further back keep the same days", () => {
    // Opened on the page window's games (first game Nov 20), then the season arrives (first game Oct 21).
    const kept = rangeOf({ start: 3, end: 8 }, "2026-11-20", "2026-12-07");
    expect(kept).toEqual({ from: "2026-11-23", to: "2026-11-28" });
    expect(spanOf(kept, "2026-10-21", "2026-12-07")).toEqual({ start: 33, end: 38 });
  });

  test("a last handle on today stays on today, even when the logs change", () => {
    const kept = rangeOf({ start: 3, end: 17 }, "2026-11-20", "2026-12-07");
    expect(kept).toEqual({ from: "2026-11-23", to: null });
    expect(spanOf(kept, "2026-10-21", "2026-12-07")).toEqual({ start: 33, end: 47 });
    expect(spanOf(kept, "2026-10-21", "2026-12-08")).toEqual({ start: 33, end: 48 });
  });

  test("dates outside his games fold onto the first game and today", () => {
    expect(spanOf({ from: "2026-10-01", to: "2027-01-01" }, "2026-10-21", "2026-12-07")).toEqual({ start: 0, end: 47 });
  });

  test("the day under the pointer, with the handles' half-width inset at each end", () => {
    // 47 days on a 476 px track: centers from 8 px to 468 px, 10 px a day.
    expect(dayAtX(8, 476, 47, 8)).toBe(0);
    expect(dayAtX(0, 476, 47, 8)).toBe(0);
    expect(dayAtX(468, 476, 47, 8)).toBe(46);
    expect(dayAtX(500, 476, 47, 8)).toBe(46);
    expect(dayAtX(112, 476, 47, 8)).toBe(10);
    expect(dayAtX(117, 476, 47, 8)).toBe(11);
    expect(dayAtX(50, 476, 1, 8)).toBe(0);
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
