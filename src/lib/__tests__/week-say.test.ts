/** What the Week desk says in words, which the website and the app both print. */
import { describe, expect, test } from "bun:test";
import { emptySay, gainSign } from "@cv/core/desks/week/market";
import { barLabel, barShare, barText, daySide, gameNote, gameState, laneSummary, playingText, quotasOf, scorerFacts, seatSay, spotsNote, tonightOf, type GameTime } from "@cv/core/desks/week/say";
import { weekOpp, type WeekChoice } from "@cv/core/lib/season-weeks";
import { SPORTS } from "@cv/core/lib/sports";
import type { StreamLane } from "@cv/core/types/stream-lane";
import type { DuelDay, Fighter, GridCell, StatBar, WeekGrid, WeekScorer } from "@cv/core/types/week-desk";

const cell = (state: GridCell["state"], more: Partial<GridCell> = {}) => ({ state, counts: true, value: 0, note: null, date: null, opp: null, line: null, ...more }) as GridCell;
const { nba, mlb } = SPORTS;
const time: GameTime = (hhmm, date) => `${hhmm} on ${date}`;

describe("a day's lineup", () => {
  const grid = (kind: string, states: GridCell["state"][]) =>
    ({
      days: [{ kind, date: "2026-11-10" }],
      lineups: { slots: [...states.map(() => ({ group: "active" })), { group: "active" }, { group: "bench" }], seats: [[...states.map((s) => ({ cell: cell(s) })), null, { cell: cell("live") }]] },
    }) as unknown as WeekGrid;

  test("counts the starters with a game, an empty spot among the idle", () => {
    expect(playingText(grid("today", ["live", "upcoming", "out"]), 0)).toBe("2 playing · 2 idle");
    expect(playingText(grid("past", ["final", "dnp"]), 0)).toBe("1 played");
    expect(playingText(grid("today", ["upcoming", "rests"]), 0)).toBe("1 playing · 2 idle");
    expect(seatSay(cell("rests", { value: null }), mlb.box)).toEqual({ points: null, why: "rests" });
  });

  test("today's games are the ones that count, the next of them by its own date", () => {
    const row = (c: GridCell, kind = "kept") => ({ player: {}, kind, cells: [c] });
    const rows = [
      row(cell("live")),
      row(cell("live", { counts: false })),
      row(cell("upcoming", { note: "19:00", date: "2026-11-11" })),
      row(cell("upcoming", { note: "22:00" })),
      row(cell("upcoming", { note: "12:00" }), "incoming"),
    ];
    const today = { days: [{ date: "2026-11-10" }], rows } as unknown as WeekGrid;
    expect(tonightOf(today, 0)).toEqual({ live: 1, toTip: 2, nextTip: "22:00", date: "2026-11-10" });
    expect(tonightOf(today, null).live).toBe(0);
    expect(tonightOf(null, 0).toTip).toBe(0);
  });
});

describe("a matchup", () => {
  const game = (more: object) => ({ opp: "@LAL", status: "scheduled", out: false, fpts: null, clock: null, time: "22:00", date: null, ...more }) as unknown as Fighter["game"];

  test("a game in a few words", () => {
    expect(gameNote(null, { weekly: false }, time)).toBe("no game");
    expect(gameNote(game({ status: "live", clock: "Q3 4:12" }), { weekly: false }, time)).toBe("Q3 4:12");
    expect(gameNote(game({ status: "final", fpts: 31 }), { weekly: false }, time)).toBe("final @LAL");
    expect(gameNote(game({}), { weekly: false }, time, "2026-11-10")).toBe("@LAL · 22:00 on 2026-11-10");
  });

  test("of who starts one game in several, whether this is his", () => {
    const say = (more: object) => gameNote(game(more), { weekly: false }, time, "2027-04-09");
    expect([say({ starts: 0.62 }), say({ starts: 0.96 }), say({ rests: true })]).toEqual(["@LAL · 62% to start", "@LAL · 22:00 on 2027-04-09", "@LAL · not starting"]);
    expect([gameState(game({ rests: true })), gameState(game({ starts: 0.62 }))]).toEqual(["rests", "upcoming"]);
    // ESPN's word on how he is goes first, and a game that is on or over is told as any other
    expect([gameState(game({ rests: true, out: true })), gameState(game({ rests: true, status: "live" }))]).toEqual(["out", "live"]);
  });

  test("a side's day: played, under way, ahead", () => {
    const side = { actual: 140, projected: 202.4, live: 3, done: 1, toPlay: 0 } as DuelDay["you"];
    expect(daySide(side, "today")).toEqual({ points: 140, projected: false, facts: "adj proj 202.4 · 3 live · 1 final" });
    expect(daySide({ ...side, live: 0 }, "past").facts).toBe("final");
    expect(daySide({ ...side, live: 0, toPlay: 6 }, "future")).toEqual({ points: 202.4, projected: true, facts: "6 to play" });
  });

  test("a note only where a side's lineup isn't the one that was set", () => {
    expect(spotsNote({ spotsAsToday: { you: false, opp: false }, kind: "past" })).toBeNull();
    expect(spotsNote({ spotsAsToday: { you: true, opp: false }, kind: "past" })).toStartWith("No lineup is on record for your side");
    expect(spotsNote({ spotsAsToday: { you: false, opp: true }, kind: "future" })).toStartWith("The opponent's spots are today's");
  });

  test("a scorer's games, and the bars", () => {
    expect(scorerFacts({ games: 1, benchGames: 2 } as WeekScorer)).toBe("1 game · 2 on bench");
    expect(scorerFacts({ games: 0, benchGames: 0 } as WeekScorer)).toBe("no games");
    const bar = { you: 3, opp: 9, lowerIsBetter: false, isRate: false, headline: false } as StatBar;
    expect([barShare(bar), barShare({ ...bar, lowerIsBetter: true }), barShare({ ...bar, you: 0, opp: 0 })]).toEqual([0.25, 0.75, 0.5]);
    expect([barText({ ...bar, isRate: true, you: 0.4815 }, "you", nba), barText(bar, "opp", nba), barText({ ...bar, headline: true, you: 1040 }, "you", nba)]).toEqual([".481", "9", "1,040.0"]);
  });

  test("a bar is written as the sport writes the stat, with a dash and no leader for a side without one", () => {
    const era = { key: "era", label: "ERA", you: 3.6, opp: 0, lowerIsBetter: true, isRate: true, headline: false, without: { you: false, opp: true } } as StatBar;
    expect([barText(era, "you", mlb), barText(era, "opp", mlb), barShare(era), barShare({ ...era, without: null })]).toEqual(["3.60", "—", 0.5, 0]);
    const outs = { ...era, key: "outs", label: "OUTS", isRate: false, you: 20 } as StatBar;
    expect([barLabel(outs, mlb), barText(outs, "you", mlb), barLabel(era, mlb), barLabel({ ...outs, key: "reb", label: "REB" }, nba)]).toEqual(["IP", "6.2", "ERA", "REB"]);
  });
});

describe("what the league counts only so much of, or asks for", () => {
  const limit = { stat: "gs", most: 12, used: { you: 5, opp: 7 }, toCome: { you: 4.8, opp: 6.7 } };
  const minimum = { stat: "outs", least: 30, soFar: { you: 20, opp: 76 }, toCome: { you: 5.4, opp: 130 } };

  test("where each side is headed, as the sport writes it", () => {
    const [starts, innings] = quotasOf({ limit, minimum }, mlb);
    expect([starts!.label, starts!.you, starts!.opp, starts!.bound, starts!.off]).toEqual(["Starts", "10", "14", "of 12", false]);
    expect([innings!.label, innings!.you, innings!.opp, innings!.bound, innings!.off]).toEqual(["Innings", "8.1", "68.2", "min 10.0", true]);
    expect(starts!.title).toContain("once a day begins with that many, no more of them count");
    expect(innings!.title).toContain("With fewer than 10.0, a side loses the categories that go by them");
  });

  test("past what counts is marked, and a league with neither says nothing", () => {
    expect(quotasOf({ limit: { ...limit, toCome: { you: 8, opp: 0 } } }, mlb).map((q) => q.off)).toEqual([true]);
    expect(quotasOf({}, nba)).toEqual([]);
  });
});

test("a lane: its plan with the adds it shares, or why it stands still", () => {
  const lane = { status: "active", reason: null, next_decision_at: null, projection: { gain: 18.4, adds: 1, adds_left: 4, lanes: 2, as_of: "2026-11-10T21:05:00Z", days: [] } } as unknown as StreamLane;
  expect(laneSummary(lane, "America/Chicago")).toStartWith("+18.4 projected · 1 add planned of 4 left, shared with 1 other lane · as of ");
  expect(laneSummary({ ...lane, projection: null }, "UTC")).toBe("waiting for its first decision");
  expect(laneSummary({ ...lane, status: "paused" }, "UTC")).toStartWith("paused: ");
});

test("the market: why a list is empty, and which way a gain goes", () => {
  expect(emptySay({ mode: "week", day: null, ranked: 3 })).toBe("Nobody matches these filters.");
  expect(emptySay({ mode: "day", day: null, ranked: 0 })).toBe("No day left this week to pick up for.");
  expect([gainSign(null), gainSign(0.04), gainSign(-3), gainSign(3)]).toEqual(["none", "flat", "down", "up"]);
});

test("a week names its opponent, or why it can't", () => {
  const week = { opp: null, kind: "ahead", playoffs: true } as WeekChoice;
  expect(weekOpp(week)).toBe("Opponent known once ESPN seeds the playoffs");
  expect(weekOpp({ ...week, playoffs: false })).toBe("No opponent yet");
  expect(weekOpp({ ...week, kind: "past" })).toBe("Opponent not on record");
  expect(weekOpp({ ...week, opp: "Splash Dept." })).toBe("vs Splash Dept.");
});
