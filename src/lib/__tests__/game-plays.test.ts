import { describe, expect, test } from "bun:test";
import type { PlaysChange } from "typestry/data-platform";
import type { GamePlay, GamePlaysData } from "@/types/games";
import { firstLines, heldBack, layPlays, lineCount, newerPlays, periodTitle, playsByPeriod } from "../game-plays";

const SPURS = "0022600400";
const WEMBY = 1641705;

let next = 0;
/** A play of Dallas at San Antonio, after the one made before it unless it says where it goes. */
function play(over: Partial<GamePlay> = {}): GamePlay {
  next += 1;
  return {
    play_id: next, position: next * 10, period: 1, clock: "PT10M00.00S", kind: "2pt", team: "SAS", player_id: WEMBY,
    player: "V. Wembanyama", words: "misses 10-ft hook", note: null, made: false, points: 0, home_score: 0, away_score: 0,
    players: [WEMBY], ...over,
  };
}
const basket = (team: string, points: number, away: number, home: number, over: Partial<GamePlay> = {}) =>
  play({ team, points, made: true, words: "makes dunk", away_score: away, home_score: home, ...over });
const sub = (team: string, player: string, way: "in" | "out", over: Partial<GamePlay> = {}) =>
  play({ kind: "substitution", team, player, words: `checks ${way}`, made: null, ...over });

const held = (plays: GamePlay[], rev = 4): GamePlaysData => ({ game_id: SPURS, rev, final: false, plays });
const change = (over: Partial<PlaysChange>): PlaysChange => ({ game_id: SPURS, game_date: "2026-12-22", rev: 5, final: false, plays: [], gone: [], ...over });
const wired = (p: GamePlay) => ({ ...p, happened_at: null });

describe("layPlays", () => {
  test("a change goes over the plays held: new, corrected, taken back, in the game's order", () => {
    const [a, b, c] = [play(), play(), play()];
    const late = play({ position: a.position + 5 });
    const next = layPlays(held([a, b, c]), change({ plays: [wired({ ...b, words: "makes 10-ft hook" }), wired(late)], gone: [c.play_id] }));
    expect(next).toMatchObject({ rev: 5, final: false });
    const plays = (next as GamePlaysData).plays;
    expect(plays.map((p) => p.play_id)).toEqual([a.play_id, late.play_id, b.play_id]);
    expect(plays[0]).toBe(a); // untouched rows keep their object
    expect(plays[2].words).toBe("makes 10-ft hook");
  });

  test("the first change goes on nothing", () => {
    const p = play();
    for (const none of [null, held([], 0)]) {
      expect((layPlays(none, change({ rev: 1, plays: [wired(p)] })) as GamePlaysData).plays).toHaveLength(1);
    }
  });

  test("one already held changes nothing; one too far ahead is a gap", () => {
    const now = held([play()]);
    expect(layPlays(now, change({ rev: 4 }))).toBe(now);
    expect(layPlays(now, change({ rev: 2 }))).toBe(now);
    expect(layPlays(now, change({ rev: 6 }))).toBe("gap");
    expect(layPlays(null, change({ rev: 2 }))).toBe("gap");
  });

  test("a read that was out while pushes came doesn't take them back", () => {
    const now = held([play()], 6);
    expect(newerPlays(now, held([], 5))).toBe(now);
    expect(newerPlays(now, null)).toBe(now);
    const read = held([], 6);
    expect(newerPlays(now, read)).toBe(read);
    expect(newerPlays(undefined, null)).toBeNull();
  });
});

describe("playsByPeriod", () => {
  test("newest first, each period with what its sides scored", () => {
    const plays = [
      play({ kind: "period", team: null, player: null, player_id: null, words: "start of the 1st quarter", made: null }),
      basket("SAS", 2, 0, 2),
      basket("DAL", 3, 3, 2),
      play({ period: 2, home_score: 2, away_score: 3 }),
      basket("SAS", 3, 3, 5, { period: 2 }),
    ];
    const periods = playsByPeriod(plays);
    expect(periods.map((g) => [g.period, g.away, g.home, g.lines.length])).toEqual([[2, 0, 3, 2], [1, 3, 2, 3]]);
    expect(periods[0].lines[0]).toMatchObject({ kind: "play", play: plays[4] });
    expect(playsByPeriod([])).toEqual([]);
  });

  test("a side's substitutions in a row are one line", () => {
    const plays = [
      play(),
      sub("SAS", "S. Castle", "out"),
      sub("DAL", "C. Flagg", "in"),
      sub("SAS", "D. Vassell", "in"),
      sub("SAS", "V. Wembanyama", "out"),
      play({ kind: "timeout" }),
      sub("SAS", "V. Wembanyama", "in"),
    ];
    const lines = playsByPeriod(plays)[0].lines;
    expect(lines.map((l) => (l.kind === "subs" ? [l.team, l.on.map((p) => p.player), l.off.map((p) => p.player)] : l.play.kind))).toEqual([
      ["SAS", ["V. Wembanyama"], []],
      "timeout",
      ["DAL", ["C. Flagg"], []],
      ["SAS", ["D. Vassell"], ["S. Castle", "V. Wembanyama"]],
      "2pt",
    ]);
  });

  test("substitutions on both sides of a period's end are two lines, each in its own", () => {
    const periods = playsByPeriod([sub("SAS", "S. Castle", "out"), sub("SAS", "D. Vassell", "in", { period: 2 })]);
    expect(periods.map((g) => [g.period, g.lines.length])).toEqual([[2, 1], [1, 1]]);
  });

  test("scoring keeps the baskets, and the period's score is still the whole of it", () => {
    const periods = playsByPeriod([play(), basket("SAS", 2, 0, 2), sub("SAS", "S. Castle", "out"), play({ period: 2, home_score: 2 })], true);
    expect(periods).toHaveLength(1);
    expect(periods[0]).toMatchObject({ period: 1, home: 2 });
    expect(lineCount(periods)).toBe(1);
  });

  test("a basket that ties the game or takes the lead says so; the first one doesn't", () => {
    const swings = (scores: [string, number, number][]) =>
      playsByPeriod(scores.map(([team, away, home]) => basket(team, 2, away, home)))
        .flatMap((g) => g.lines)
        .map((l) => (l.kind === "play" ? l.swing : null))
        .reverse();
    expect(swings([["SAS", 0, 2], ["DAL", 2, 2], ["DAL", 4, 2], ["SAS", 4, 5], ["SAS", 4, 7], ["DAL", 6, 7]])).toEqual([null, "tie", "lead", "lead", null, null]);
    // The side that was tied goes in front again: it never lost the lead to anyone.
    expect(swings([["SAS", 0, 2], ["DAL", 2, 2], ["SAS", 2, 4], ["DAL", 5, 4]])).toEqual([null, "tie", null, "lead"]);
  });
});

describe("what a reader sees", () => {
  const periods = playsByPeriod([play(), play(), play({ period: 2 }), play({ period: 2 }), play({ period: 2 })]);

  test("the latest few, over as many periods as they take", () => {
    expect(firstLines(periods, 2).map((g) => [g.period, g.lines.length])).toEqual([[2, 2]]);
    expect(firstLines(periods, 4).map((g) => [g.period, g.lines.length])).toEqual([[2, 3], [1, 1]]);
    expect(firstLines(periods, 99)).toEqual(periods);
  });

  test("a list held still leaves out what came since, and counts it", () => {
    const from = periods[1].lines[0].position;
    const { shown, newer } = heldBack(periods, from);
    expect(shown.map((g) => g.period)).toEqual([1]);
    expect(newer).toBe(3);
    expect(heldBack(periods, null)).toEqual({ shown: periods, newer: 0 });
    expect(heldBack(periods, 9_999).newer).toBe(0);
  });

  test("a line of substitutions that grows stays where it was", () => {
    const plays = [play(), sub("SAS", "S. Castle", "out")];
    const at = plays[1].position;
    const { shown, newer } = heldBack(playsByPeriod([...plays, sub("SAS", "D. Vassell", "in")]), at);
    expect([lineCount(shown), newer]).toEqual([2, 0]);
  });

  test("period names", () => {
    expect([1, 2, 3, 4, 5, 6].map(periodTitle)).toEqual(["1st quarter", "2nd quarter", "3rd quarter", "4th quarter", "Overtime", "2nd overtime"]);
  });
});
