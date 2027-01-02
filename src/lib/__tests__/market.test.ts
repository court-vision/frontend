import { describe, expect, test } from "bun:test";
import { DEMO_DAYS, DEMO_STREAMERS, DEMO_TODAY } from "@cv/core/lib/week-demo";
import { DEFAULT_FILTERS, byStat, joinBreakouts, marketCols, matchesFilters, oneDayTarget, seasonOf } from "@cv/core/lib/market";
import { SPORTS } from "@cv/core/lib/sports";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { PlayerLine } from "@cv/core/types/player-lines";

/** A breakout candidate, for the fields the join reads. */
const breakout = (player_id: number, nba_player_id: number, name: string) =>
  ({ beneficiary: { player_id, nba_player_id, name } }) as unknown as BreakoutCandidateResp;

describe("the one-day market", () => {
  test("the one-day search never asks for a played day, or one past the week", () => {
    const days = DEMO_DAYS;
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
  const order = (key: "reb" | "tov") => byStat(rows, lines, marketCols(false, SPORTS.nba).find((c) => c.key === key)!).map((r) => r.fa.nba_player_id);

  test("sorts best first, ties as they came, and anyone without stats last", () => {
    expect(order("reb")).toEqual([2, 1, 4, 3, null]);
  });

  test("fewest turnovers are the best", () => {
    expect(order("tov")).toEqual([2, 1, 4, 3, null]);
  });

  test("before any stats are in, the list stays as it came", () => {
    expect(byStat(rows, new Map(), marketCols(false, SPORTS.nba)[0])).toEqual(rows);
  });

  test("a category league has no fantasy points to show", () => {
    expect(marketCols(false, SPORTS.nba).map((c) => c.key)).toContain("fpts");
    expect(marketCols(true, SPORTS.nba).map((c) => c.key)).not.toContain("fpts");
    expect(marketCols(true, SPORTS.nba)).toHaveLength(marketCols(false, SPORTS.nba).length - 1);
  });
});

describe("seasonOf", () => {
  test("a season runs from one summer to the next", () => {
    expect(seasonOf("2026-10-20")).toBe("2026-27");
    expect(seasonOf("2027-04-11")).toBe("2026-27");
    expect(seasonOf("1999-12-31")).toBe("1999-00");
  });
});
