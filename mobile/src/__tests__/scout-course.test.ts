import { describe, expect, test } from "bun:test";
import { chanceSay, courseOf, leadSay, leadsOf, momentSay } from "@cv/core/desks/scout/course";
import { gameRow, periodEnd, playedAt, type GameRow } from "@cv/core/desks/scout/slate";
import type { GameInfo, GameScoreSnapshot } from "@cv/core/types/games";
import { curveOf } from "../screens/scout/curve";

const TODAY = "2026-12-31";
const row = (over: Partial<GameInfo>): GameRow =>
  gameRow({ game_id: "1", game_date: TODAY, away_team: "SAS", home_team: "CHA", start_time_et: "19:00", status: "in_progress", away_score: 0, home_score: 0, period: 1, game_clock: "PT12M00.00S", arena: null, ...over } as GameInfo, TODAY, "America/Chicago");
const kept = (period: number, clock: string, away_score: number, home_score: number, home_win_chance: number | null = 0.4, game_status = 2) =>
  ({ game_status, period, game_clock: clock, away_score, home_score, home_win_chance, captured_at: "2026-12-31T23:00:00Z" }) as GameScoreSnapshot;
const HISTORY = [kept(1, "PT12M00.00S", 0, 0, 0.35), kept(1, "PT10M00.00S", 0, 3), kept(1, "PT09M30.00S", 0, 3), kept(1, "PT06M00.00S", 9, 3), kept(2, "PT12M00.00S", 30, 20, 0.1)];

describe("the game's clock", () => {
  test("goes from the tip, over times of five minutes too", () => {
    expect(playedAt(1, "PT12M00.00S")).toBe(0);
    expect(playedAt(3, "4:05")).toBe(2 * 720 + 475);
    expect(playedAt(5, "PT05M00.00S")).toBe(2880);
    expect(playedAt(4, null)).toBeNull();
    expect([4, 5, 6].map(periodEnd)).toEqual([2880, 3180, 3480]);
  });
});

describe("how a game went", () => {
  test("is a moment for each score, and the last is what was pushed", () => {
    const course = courseOf(HISTORY, row({ period: 2, game_clock: "PT11M00.00S", away_score: 32, home_score: 20 }))!;
    expect(course.moments.map((m) => m.score)).toEqual([[0, 0], [0, 3], [9, 3], [30, 20], [32, 20]]);
    expect(course.moments.at(-1)).toMatchObject({ at: 780, clock: "Q2 11:00", chance: 0.1 });
    expect(course.moments[0]).toMatchObject({ clock: "Q1", chance: 0.35 });
    expect(course.ends).toEqual([720, 1440, 2160, 2880]);
    expect(leadsOf(course).map((m) => m?.score)).toEqual([[32, 20], [0, 3]]);
  });

  test("ends where the game did, an overtime later too", () => {
    const over = [...HISTORY, kept(5, "PT00M10.00S", 120, 118)];
    const course = courseOf(over, row({ status: "final", period: 5, game_clock: null, away_score: 120, home_score: 118 }))!;
    expect(course.moments.at(-1)).toMatchObject({ at: 3180, clock: "Final", score: [120, 118] });
    expect(course.ends).toHaveLength(5);
  });

  test("a clock that is put back does not turn the line around", () => {
    const course = courseOf([...HISTORY.slice(0, 2), kept(1, "PT10M30.00S", 2, 3)], row({ game_clock: "PT09M00.00S", away_score: 2, home_score: 3 }))!;
    expect(course.moments.map((m) => m.at)).toEqual([0, 120, 120, 180]);
  });

  test("a row that is behind the kept scores does not turn the line around either", () => {
    const at = (clock: string, away: number, home: number) => courseOf([...HISTORY, kept(2, "PT03M00.00S", 52, 40)], row({ period: 2, game_clock: clock, away_score: away, home_score: home }))!.moments.at(-1)!;
    expect(at("PT04M00.00S", 50, 40)).toMatchObject({ clock: "Q2 3:00", score: [52, 40] });
    // Free throws: the clock stands, and the points say which is newer
    expect(at("PT03M00.00S", 51, 40)).toMatchObject({ score: [52, 40] });
    expect(at("PT03M00.00S", 53, 40)).toMatchObject({ score: [53, 40] });
    // A basket that was taken back, and a clock that was put back with one more in
    expect(at("PT02M50.00S", 50, 40)).toMatchObject({ clock: "Q2 2:50", score: [50, 40] });
    expect(at("PT03M05.00S", 52, 42)).toMatchObject({ score: [52, 42] });
  });

  test("there is none of a game whose scores were not kept, and none before the first basket", () => {
    expect(courseOf([], row({ status: "final", away_score: 99, home_score: 90 }))).toBeNull();
    expect(courseOf([], row({ period: 2, game_clock: "PT04M00.00S", away_score: 50, home_score: 40 }))).toBeNull();
    expect(courseOf(HISTORY.slice(0, 1), row({}))).toBeNull();
    expect(courseOf([kept(0, "", 0, 0, null, 1)], row({ status: "scheduled" }))).toBeNull();
  });

  test("names a team once where it is ahead and likelier to win", () => {
    const g = { away: "SAS", home: "CHA" };
    const at = (score: [number, number], chance: number | null) => momentSay({ at: 0, clock: "", score, chance }, g);
    expect(at([30, 9], 0.01)).toBe("Spurs by 21, 99% to win");
    expect(at([9, 11], 0.16)).toBe("Hornets by 2, Spurs 84% to win");
    expect(at([9, 9], 0.16)).toBe("Even, Spurs 84% to win");
    expect(at([9, 11], null)).toBe("Hornets by 2");
    expect([leadSay([1, 1], g), chanceSay(null, g)]).toEqual(["Even", null]);
  });
});

describe("its line", () => {
  const course = courseOf(HISTORY, row({ period: 2, game_clock: "PT12M00.00S", away_score: 30, home_score: 20 }))!;
  const curve = curveOf(course, { width: 400, top: 0, bottom: 80, text: 15, snap: Math.round });
  const [away, lead, home] = curve.y;

  test("stands on the floor for a team's points, and on the middle for the lead", () => {
    expect([away[0], home[0], lead[0]]).toEqual([80, 80, curve.base[1]]);
    expect(away.at(-1)!).toBeLessThan(home.at(-1)!);
    // A small lead doesn't fill the chart, and there is room over it for its number
    expect(Math.min(...lead)).toBeCloseTo(19.75);
    expect(curve.ends).toEqual([100, 200, 300, 400]);
  });

  test("is even between two sides' stretches, which meet there", () => {
    expect(curve.runs.map((r) => r.side)).toEqual([1, 0]);
    expect(curve.runs[1]!.from).toBe(curve.runs[0]!.to);
    expect(lead[curve.runs[0]!.to]).toBe(curve.base[1]);
    // A moment of the game is still where it was: the even point is one more
    expect(curve.stops).toHaveLength(course.moments.length);
    expect(curve.stops.at(-1)).toBe(curve.x.length - 1);
  });

  test("says each side's points after a quarter, and the most it was ahead by", () => {
    expect(curve.marks.map((ms) => ms.map((m) => m.say))).toEqual([["30"], ["+10", "+3"], ["20"]]);
    for (const marks of curve.marks) for (const m of marks) expect(m.y >= 0 && m.y + 15 <= 80).toBe(true);
  });
});
