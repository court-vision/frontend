import { describe, expect, test } from "bun:test";
import { buildWeekGrid } from "../week-grid";
import { etInstant } from "../local-time";
import { sourceFromStreamer } from "../week-source";
import { DEMO_STREAMERS, DEMO_TODAY, demoBoard, demoSource } from "../week-demo";
import { DEFAULT_FILTERS, addsCountFrom, byStat, firstTipAt, joinBreakouts, marketCols, matchesFilters, oneDayTarget, rosterRoom, seasonOf } from "../market";
import { faValue, nightly } from "../live-prices";
import type { BreakoutCandidateResp } from "../../types/breakout";
import type { PlayerLine } from "../../types/player-lines";

const source = demoSource();
const board = demoBoard();
const fa = (name: string) => DEMO_STREAMERS.find((f) => f.name === name)!;

/** A breakout candidate, for the fields the join reads. */
const breakout = (player_id: number, nba_player_id: number, name: string) =>
  ({ beneficiary: { player_id, nba_player_id, name } }) as unknown as BreakoutCandidateResp;

describe("when an add counts", () => {
  test("before any game tips, today still counts", () => {
    const quiet = {
      ...source,
      mine: source.mine.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
      opponents: source.opponents.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
    };
    const calm = { ...board, players: board.players.map((p) => ({ ...p, game_started: false })) };
    const beforeTip = etInstant(board.nba_date, "18:59")!;
    expect(addsCountFrom(quiet, calm, beforeTip)).toBeNull();
  });

  test("the slate's first tip turns it, even when neither roster has a game under way", () => {
    const quiet = {
      ...source,
      mine: source.mine.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
      opponents: source.opponents.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
    };
    // The slate tips at 4 PM ET (a matinee nobody here plays in); both rosters' games come later.
    const calm = { ...board, first_game_time_et: "16:00", players: board.players.map((p) => ({ ...p, game_started: false })) };
    expect(firstTipAt(quiet, calm)).toBe(etInstant(board.nba_date, "16:00"));
    expect(addsCountFrom(quiet, calm, etInstant(board.nba_date, "15:59")!)).toBeNull();
    expect(addsCountFrom(quiet, calm, etInstant(board.nba_date, "16:00")!)).toBe(DEMO_TODAY + 1);
    // Only today's board says when today tips: another day's, or a day without games, says nothing.
    const tomorrow = { ...calm, nba_date: source.days[DEMO_TODAY + 1].date };
    expect(firstTipAt(quiet, tomorrow)).toBeNull();
    expect(addsCountFrom(quiet, tomorrow, etInstant(board.nba_date, "23:00")!)).toBeNull();
    expect(addsCountFrom(quiet, { ...calm, first_game_time_et: null }, etInstant(board.nba_date, "23:00")!)).toBeNull();
  });

  test("the one-day search never asks for a played day, or one past the week", () => {
    const days = source.days;
    const last = days.length - 1;
    // Before today's first tip: the asked-for day, or today when a played day is asked.
    expect(oneDayTarget(days, DEMO_TODAY, null)).toBe(DEMO_TODAY);
    expect(oneDayTarget(days, 0, null)).toBe(DEMO_TODAY);
    expect(oneDayTarget(days, last, null)).toBe(last);
    // After it: tomorrow at the earliest.
    expect(oneDayTarget(days, DEMO_TODAY, DEMO_TODAY + 1)).toBe(DEMO_TODAY + 1);
    // The last day after its first tip: an add counts next week, so there is no day to search.
    expect(oneDayTarget(days, last, last + 1)).toBeNull();
    expect(oneDayTarget([], 0, null)).toBeNull();
  });
});

describe("roster", () => {
  test("a full roster has no room; an empty spot does", () => {
    expect(rosterRoom(board)).toBe(0);
    expect(rosterRoom({ ...board, players: board.players.slice(1) })).toBe(1);
    expect(rosterRoom(null)).toBe(0);
  });
});

describe("a free agent's price", () => {
  const camara = fa("Toumani Camara");

  test("each game is worth that night's own price, and his per-game figure is their average", () => {
    const priced = { ...camara, live_values: camara.game_days.map((_, i) => (i === 0 ? 8 : 30)) };
    const p = sourceFromStreamer(priced, source.days);
    expect(camara.game_days.map((d) => p.dayAvg?.[d])).toEqual(priced.live_values);
    expect(p.dayAvg?.[0]).toBeNull(); // Monday is played: no price, no game
    expect(p.avg).toBeCloseTo((8 + 30 * (camara.game_days.length - 1)) / camara.game_days.length, 6);

    const hart = source.mine.find((x) => x.name === "Josh Hart")!.id;
    const grid = buildWeekGrid({ source, board, staged: {}, incoming: { player: p, replaces: hart }, viewDay: DEMO_TODAY, mode: "best" });
    const row = grid.rows.find((r) => r.kind === "incoming")!;
    expect(camara.game_days.map((d) => row.cells[d].value)).toEqual(priced.live_values);
  });

  test("unpriced, or priced for other days than he plays, he reads as his recent average", () => {
    const none = { ...camara, live_values: null };
    expect(nightly(none)).toBeNull();
    expect(faValue(none)).toEqual({ value: camara.avg_points_last_n!, live: false });
    expect(sourceFromStreamer(none, source.days).dayAvg).toBeUndefined();
    expect(sourceFromStreamer(none, source.days).avg).toBe(camara.avg_points_last_n!);
    expect(nightly({ ...camara, live_values: [30] })).toBeNull();
    expect(nightly({ ...camara, live_values: [] })).toBeNull();
  });

  test("the figure a row shows is the asked-for day's price, else his games left averaged", () => {
    const priced = { ...camara, game_days: [2, 4], live_values: [12, 30] };
    expect(faValue(priced, 2)).toEqual({ value: 12, live: true });
    expect(faValue(priced, 3)).toEqual({ value: 21, live: true }); // no game that day: the week's figure
    expect(faValue(priced)).toEqual({ value: 21, live: true });
  });

  test("his figure counts only the games a pickup reaches", () => {
    const priced = { ...camara, game_days: [2, 4], live_values: [8, 30] };
    // After day 2's first tip an add made now counts from day 3: only the later game is his to play for you.
    expect(faValue(priced, null, 3)).toEqual({ value: 30, live: true });
    expect(faValue(priced, null, 2)).toEqual({ value: 19, live: true });
    // The one-day market keeps the asked-for day's own price.
    expect(faValue(priced, 4, 3)).toEqual({ value: 30, live: true });
    // No game left that it reaches: nothing to price, so his recent average.
    expect(faValue(priced, null, 5)).toEqual({ value: camara.avg_points_last_n!, live: false });
  });

  test("the demo's day-to-day free agent is priced lower on his first night", () => {
    const eason = fa("Tari Eason");
    expect(eason.injury_status).toBe("DAY_TO_DAY");
    const [first, ...later] = eason.live_values!;
    expect(first).toBeLessThan(later[0]);
    expect(eason.live_week).toBeCloseTo(eason.live_values!.reduce((a, v) => a + v, 0), 2);
  });
});

describe("the pane's rows", () => {
  test("filters: position, back-to-backs, injuries, waivers, name or team", () => {
    const pool = DEMO_STREAMERS;
    const only = (patch: Partial<typeof DEFAULT_FILTERS>) => pool.filter((f) => matchesFilters(f, { ...DEFAULT_FILTERS, ...patch }));
    expect(only({ position: "C" }).every((f) => f.valid_positions.includes("C"))).toBe(true);
    expect(only({ b2bOnly: true }).every((f) => f.has_b2b)).toBe(true);
    expect(only({ hideInjured: true }).some((f) => f.injured)).toBe(false);
    expect(only({ hideWaivers: true }).some((f) => f.acquisition_status === "waivers")).toBe(false);
    expect(only({ query: "tor" }).map((f) => f.team)).toEqual(["TOR", "TOR"]);
    expect(only({ query: "camara" })).toHaveLength(1);
  });

  test("breakouts join the pool; a beneficiary not on the market comes back alone", () => {
    const rows = joinBreakouts([breakout(4869342, 1630700, "Dyson Daniels"), breakout(1, 1630541, "Moses Moody"), breakout(4397014, 1631253, "Kelly Oubre Jr.")], DEMO_STREAMERS);
    expect(rows.filter((r) => r.fa).map((r) => r.fa!.name)).toEqual(["Dyson Daniels", "Moses Moody"]);
    expect(rows.find((r) => !r.fa)?.candidate.beneficiary.name).toBe("Kelly Oubre Jr.");
  });
});

describe("the stats beside each free agent", () => {
  const line = (nba_player_id: number, reb: number, tov: number) => ({ nba_player_id, reb, tov }) as unknown as PlayerLine;
  const rows = [1, 2, 3, null, 4].map((nba_player_id) => ({ fa: { nba_player_id } }));
  const lines = new Map([line(1, 5, 2), line(2, 9.1, 0.4), line(4, 5, 3.1)].map((l) => [l.nba_player_id, l]));
  const order = (key: "reb" | "tov") => byStat(rows, lines, marketCols(false).find((c) => c.key === key)!).map((r) => r.fa.nba_player_id);

  test("sorts best first, ties as they came, and anyone without stats last", () => {
    expect(order("reb")).toEqual([2, 1, 4, 3, null]);
  });

  test("fewest turnovers are the best", () => {
    expect(order("tov")).toEqual([2, 1, 4, 3, null]);
  });

  test("before any stats are in, the list stays as it came", () => {
    expect(byStat(rows, new Map(), marketCols(false)[0])).toEqual(rows);
  });

  test("a category league has no fantasy points to show", () => {
    expect(marketCols(false).map((c) => c.key)).toContain("fpts");
    expect(marketCols(true).map((c) => c.key)).not.toContain("fpts");
    expect(marketCols(true)).toHaveLength(marketCols(false).length - 1);
  });
});

describe("seasonOf", () => {
  test("a season runs from one summer to the next", () => {
    expect(seasonOf("2026-10-20")).toBe("2026-27");
    expect(seasonOf("2027-04-11")).toBe("2026-27");
    expect(seasonOf("1999-12-31")).toBe("1999-00");
  });
});
