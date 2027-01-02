import { describe, expect, test } from "bun:test";
import { agentFacts, agentTitle, dropFacts, dropTitle, marketModes, marketPositions } from "@cv/core/desks/week/market";
import { dealsIn, protectsIn } from "@cv/core/desks/week/options";
import { marketCols, matchesFilters, DEFAULT_FILTERS, positionLabel } from "@cv/core/lib/market";
import { SPORTS } from "@cv/core/lib/sports";
import { chanceSay, daySay, mayPlay, turnOf, turnsSay, unlikely } from "@cv/core/lib/turns";
import { addCopy } from "@cv/core/lib/week-desk";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { DeskTrayDay, MarketRow, WeekDay, WeekDeskData } from "@cv/core/types/week-desk";

const { mlb, nba, nfl } = SPORTS;

/** An ace whose next start falls on Friday, or Saturday; a closer; a hitter with the odd day off. */
const ACE = { games: 1.4, starts: 1.4, days: [0, 0.97, 0, 0, 0, 0.38, 0.05] };
const CLOSER = { games: 2.16, starts: 0, days: [0.45, 0.45, 0.42, 0.42, 0, 0.42, 0] };
const BAT = { games: 4.6, starts: 0, days: [0.92, 0.92, 0.92, 0, 0.92, 0.92, 0] };
const agent = (team: string, ...valid_positions: string[]) => ({ team, valid_positions }) as StreamerPlayer;
const row = (value: number, turns?: MarketRow["turns"]) => ({ worth: { value, live: true }, turns }) as MarketRow;

describe("a player who takes turns", () => {
  test("is counted in starts when he does nothing else", () => {
    expect([ACE, CLOSER, BAT].map(turnOf)).toEqual(["start", "game", "game"]);
    expect([ACE, CLOSER, BAT].map(turnsSay)).toEqual(["1.4 starts", "2.2 games", "4.6 games"]);
    expect(turnsSay({ games: 1.02, starts: 0.98, days: [] })).toBe("1 start");
    // One who starts and relieves is counted in games, also when he mostly starts.
    expect(turnsSay({ games: 2, starts: 0.5, days: [] })).toBe("2 games");
    expect(turnsSay({ games: 2, starts: 1.2, days: [] })).toBe("2 games");
  });

  test("a day says his chance of it, and which days he likelier sits out", () => {
    expect([chanceSay(ACE, 1), chanceSay(BAT, 0)]).toEqual(["97% to start", "92% to play"]);
    expect([daySay(ACE, 5, "Sat"), daySay(ACE, 0, "Mon"), daySay(undefined, 0, "Mon")]).toEqual(["Sat: 38% to start", undefined, undefined]);
    expect([mayPlay(ACE, 5), mayPlay(ACE, 2), mayPlay(null, 2)]).toEqual([true, false, true]);
    expect([unlikely(ACE, 5), unlikely(ACE, 1), unlikely(null, 1)]).toEqual([true, false, false]);
  });
});

describe("baseball's market", () => {
  const say = (day: number | null, byStats = false) => ({ sport: mlb, byStats, day });

  test("prices a free agent by the start or the game, with how many he is expected to have", () => {
    expect(agentFacts(agent("SEA", "P", "SP"), row(9.8, ACE), say(null))).toBe("SEA · SP · 1.4 starts at 9.8");
    expect(agentFacts(agent("SEA", "2B", "2B/SS", "IF", "CF", "OF", "UTIL"), row(2.4, BAT), say(null))).toBe("SEA · 2B/OF · 4.6 games at 2.4");
    expect(agentFacts(agent("SEA", "P", "SP"), row(2.1, ACE), say(null, true))).toBe("SEA · SP · 1.4 starts at 2.1 val");
  });

  test("whose next start falls after the week isn't expected to play", () => {
    expect(agentFacts(agent("SEA", "P", "SP"), row(0, { games: 0, starts: 0, days: [0, 0, 0, 0, 0, 0, 0] }), say(null))).toBe("SEA · SP · not expected to play");
  });

  test("and on one day by his chance of it", () => {
    expect(agentFacts(agent("SEA", "P", "SP"), row(13.6, ACE), say(1))).toBe("SEA · SP · 97% to start, 13.6");
    expect(agentTitle(row(13.6, ACE), say(1))).toContain("How likely he is to start that day");
    expect(agentTitle(row(9.8, ACE), say(null))).toStartWith("Expected points a start");
    expect(agentTitle(row(2.4, BAT), say(null))).toStartWith("Expected points a game");
  });

  test("whom to drop is priced a day, not to be read against a start", () => {
    expect(dropFacts({ season: 2.7, avg: 13.1 }, say(null))).toBe("2.7 a day ROS");
    expect(dropTitle(say(null))).toContain("the days he doesn't play counted");
    expect(dropFacts({ season: 24.1, avg: 30 }, { sport: nba, byStats: false })).toBe("24.1 ROS");
  });

  test("is cut to baseball's positions, and shows no basketball", () => {
    expect(marketPositions(mlb)).toEqual(["all", "C", "1B", "2B", "3B", "SS", "OF", "DH", "SP", "RP"]);
    expect(marketPositions(nba)).toEqual(["all", "PG", "SG", "SF", "PF", "C"]);
    expect(marketModes(mlb).map((m) => m.id)).toEqual(["week", "day"]);
    expect(marketModes(nba).map((m) => m.id)).toEqual(["week", "day", "breakouts"]);
    expect(marketCols(false, mlb)).toEqual([]);
    expect(matchesFilters({ ...agent("SEA", "CF", "OF", "UTIL"), name: "A Player" }, { ...DEFAULT_FILTERS, position: "OF" })).toBe(true);
    expect(positionLabel(agent("SEA", "P", "RP", "SP"), mlb)).toBe("RP/SP");
  });

  test("weighs adds, drops and streamed spots before any is sent, and protects nobody until then", () => {
    const week = { data: { boards: [{}], today_day: 0 } as unknown as WeekDeskData, kind: "current", demo: true } as const;
    expect([nba, mlb, nfl].map((sport) => dealsIn("current", sport))).toEqual([true, true, false]);
    expect([nba, mlb, nfl].map((sport) => protectsIn({ ...week, sport }))).toEqual([true, false, false]);
    expect(dealsIn("past", mlb)).toBe(false);
  });
});

describe("an add in the tray", () => {
  const days = ["Mon", "Tue", "Wed"].map((dow) => ({ dow })) as WeekDay[];
  const add = (more: object) =>
    ({ player: { id: 1, name: "A Player" }, drop: null, rides: false, from: null, lands: null, games: 3, timing: null, choice: false, over: null, benched: false, gain: 0, timings: [], refusal: null, ...more }) as NonNullable<DeskTrayDay["add"]>;
  const games = (more: object) => addCopy(add(more), days, null, undefined).add.games;

  test("says how many starts or games he has left", () => {
    expect(games({})).toBe("3 games left");
    expect(games({ lands: 1, games: 1 })).toBe("1 game from Tue");
    expect(games({ turns: ACE })).toBe("1.4 starts left");
    expect(games({ turns: BAT, lands: 2 })).toBe("4.6 games from Wed");
  });
});
