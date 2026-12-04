import { describe, expect, test } from "bun:test";
import { buildWeekGrid } from "../week-grid";
import { DEMO_DAYS, DEMO_STREAMERS, DEMO_TODAY, demoBoard, demoSchedule, demoSource } from "../week-demo";
import { sourceFromStreamer } from "../week-source";
import { weekSummary } from "../matchup-week";

const source = demoSource();
const board = demoBoard();
const grid = buildWeekGrid({ source, board, staged: {}, incoming: null, viewDay: DEMO_TODAY });
const week = weekSummary(source, grid);

describe("weekSummary", () => {
  test("ranks each side's players by the points that counted, best first", () => {
    const you = week.you.players.map((p) => p.counted);
    expect(you).toEqual([...you].sort((a, b) => b - a));
    expect(week.you.players[0]).toMatchObject({ name: "Alperen Şengün", counted: 77.5, games: 2, live: true });
    expect(week.opp.players[0]).toMatchObject({ name: "Paolo Banchero", counted: 85, games: 2 });
  });

  test("the counted points add up to the score so far", () => {
    expect(week.you.counted).toBe(source.you.current!);
    expect(week.opp.counted).toBe(source.opp.current!);
  });

  test("bench points are kept apart and never counted", () => {
    const hart = week.you.players.find((p) => p.name === "Josh Hart")!;
    expect(hart).toMatchObject({ counted: 0, games: 0, benched: 33.5, benchGames: 1 });
    const herro = week.opp.players.find((p) => p.name === "Tyler Herro")!;
    expect(herro).toMatchObject({ counted: 0, benched: 31.5 });
    expect(week.opp.benched).toBe(53.5);
    // Below everyone who counted, above those who haven't played.
    const names = week.you.players.map((p) => p.name);
    expect(names.indexOf("Josh Hart")).toBeGreaterThan(names.indexOf("Ausar Thompson"));
    expect(names.indexOf("Josh Hart")).toBeLessThan(names.indexOf("Derrick White"));
  });

  test("a player dropped since keeps the points he scored, marked gone", () => {
    const ausar = week.you.players.find((p) => p.name === "Ausar Thompson")!;
    expect(ausar).toMatchObject({ gone: true, counted: 24.5, games: 1 });
  });

  test("a player with no game yet is listed with nothing scored", () => {
    const white = week.you.players.find((p) => p.name === "Derrick White")!;
    expect(white).toMatchObject({ counted: 0, games: 0, benched: 0, benchGames: 0, live: false });
  });

  test("a previewed add and staged moves change nothing: only what ESPN holds counted", () => {
    const fa = DEMO_STREAMERS.find((s) => s.name === "Dyson Daniels")!;
    const player = sourceFromStreamer(fa, DEMO_DAYS, demoSchedule(fa.team), DEMO_TODAY);
    const replaces = board.players.find((p) => p.name === "Walker Kessler")!.player_id;
    const preview = buildWeekGrid({ source, board, staged: {}, incoming: { player, replaces }, viewDay: DEMO_TODAY });
    const previewed = weekSummary(source, preview);
    expect(previewed.you.players.some((p) => p.name === "Dyson Daniels")).toBe(false);
    expect(previewed.you.counted).toBe(week.you.counted);
  });

  test("before the week starts nothing has scored", () => {
    const ahead = { ...source, days: source.days.map((d) => ({ ...d, kind: "future" as const })), todayIndex: null };
    const g = buildWeekGrid({ source: ahead, board, staged: {}, incoming: null, viewDay: 0 });
    const w = weekSummary(ahead, g);
    expect(w.started).toBe(false);
    expect(w.you.players).toHaveLength(0);
  });

  test("a finished day with no lineup on record is flagged as approximate", () => {
    expect(week.approximate).toEqual([]);
    const bare = { ...source, gone: undefined, pastLineups: undefined };
    const g = buildWeekGrid({ source: bare, board, staged: {}, incoming: null, viewDay: DEMO_TODAY });
    expect(weekSummary(bare, g).approximate).toEqual([0]);
  });

  test("a day with no lineup on record splits points by the spots it is shown in", () => {
    // Derrick White sits on today's bench; give him a game on Monday, a day with no record.
    const mine = source.mine.map((p) =>
      p.name !== "Derrick White"
        ? p
        : { ...p, games: [{ opp: "vs LAL", time: null, status: "final" as const, fpts: 20, clock: null, remaining: 0, out: false, line: null }, ...p.games.slice(1)] }
    );
    const bare = { ...source, mine, gone: undefined, pastLineups: undefined };
    const g = buildWeekGrid({ source: bare, board, staged: {}, incoming: null, viewDay: DEMO_TODAY });
    expect(weekSummary(bare, g).you.players.find((p) => p.name === "Derrick White")).toMatchObject({ counted: 0, games: 0, benched: 20, benchGames: 1 });
  });
});
