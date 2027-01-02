/** What a row of the app's Scout says: a player's line in a game, or a game's worth of his season, as the cells of one table. */
import { fmtDelta, fmtStat, deltaSign, type StatLine } from "@cv/core/lib/scout";
import { MESH, meshParts } from "@cv/core/lib/scout-glance";
import type { GameLog, PointWeights } from "@cv/core/types/player";

/** The columns of every table of players, in their order. Shooting has a column of its own, a rate over the other. */
export const CELLS = ["min", "pts", "reb", "ast", "stl", "blk", "fg3m", "tov"] as const;
type Cell = (typeof CELLS)[number];

/** The numbers of one game: a live line, a line of a finished game and a game of a player's log all have them. */
export type Counted = Record<Cell | "fgm" | "fga" | "ftm" | "fta" | "fpts", number>;
/** A game's worth of a longer time: `fg_pct` and `ft_pct` go from 0 to 100, null for who took no shot. */
export type Averaged = Record<Cell, number> & { fpts: number | null; fg_pct: number | null; ft_pct: number | null };

export interface Row {
  /** In the order of `CELLS`. */
  cells: string[];
  fg: string;
  ft: string;
  value: string;
}

const rate = (n: number | null): string => (n == null ? "–" : `${Math.round(n)}%`);

export const countedRow = (l: Counted): Row => ({
  cells: CELLS.map((k) => String(l[k])),
  fg: `${l.fgm}/${l.fga}`,
  ft: `${l.ftm}/${l.fta}`,
  value: String(l.fpts),
});

/** Whole numbers by default, which is what a narrow table has room for. */
export const averagedRow = (a: Averaged, digits: 0 | 1 = 0): Row => ({
  cells: CELLS.map((k) => (k === "min" ? String(Math.round(a[k])) : a[k].toFixed(digits))),
  fg: rate(a.fg_pct),
  ft: rate(a.ft_pct),
  value: fmtStat(a.fpts),
});

/** The API's averages and ours are named apart. */
export const averagedOf = (l: StatLine): Averaged => ({ min: l.min, pts: l.pts, reb: l.reb, ast: l.ast, stl: l.stl, blk: l.blk, fg3m: l.fg3m, tov: l.tov, fpts: l.fpts, fg_pct: l.fgPct, ft_pct: l.ftPct });

/** Some lines as a game's worth of them, or of so many games: shooting goes by every shot, not by the games' rates. */
export function eachOf(lines: readonly Counted[], games = lines.length): Averaged {
  const sum = (k: keyof Counted) => lines.reduce((n, l) => n + l[k], 0);
  const share = (made: number, of: number) => (of ? (made / of) * 100 : null);
  const each = Object.fromEntries([...CELLS, "fpts" as const].map((k) => [k, sum(k) / games])) as Record<Cell | "fpts", number>;
  return { ...each, fg_pct: share(sum("fgm"), sum("fga")), ft_pct: share(sum("ftm"), sum("fta")) };
}

/** Everybody's lines added up: a side of a game. Minutes added up say nothing. */
export function totalRow(lines: readonly Counted[]): Row {
  const sum = (k: keyof Counted) => lines.reduce((n, l) => n + l[k], 0);
  const all = Object.fromEntries([...CELLS, "fgm", "fga", "ftm", "fta", "fpts"].map((k) => [k, sum(k as keyof Counted)])) as Counted;
  const row = countedRow(all);
  return { ...row, cells: row.cells.map((v, i) => (i ? v : "")) };
}

export interface Change {
  say: string;
  /** Good or bad news for him; null for as good as none. */
  tone: "up" | "down" | null;
}

/** How a game or a few differ from the season, column by column. Turnovers are better low. */
export function changeRow(now: Averaged, season: Averaged): { cells: Change[]; fg: Change; ft: Change; value: Change } {
  const change = (a: number | null, b: number | null, digits: 0 | 1, better: "high" | "low" = "high"): Change => {
    const by = a == null || b == null ? null : a - b;
    const tone = by != null && Math.abs(by) < (digits ? 0.05 : 0.5) ? null : deltaSign(by, better);
    return { say: tone ? fmtDelta(by, digits) : "–", tone };
  };
  return {
    cells: CELLS.map((k) => change(now[k], season[k], k === "min" ? 0 : 1, k === "tov" ? "low" : "high")),
    fg: change(now.fg_pct, season.fg_pct, 0),
    ft: change(now.ft_pct, season.ft_pct, 0),
    value: change(now.fpts, season.fpts, 1),
  };
}

const AT = Object.fromEntries(MESH.map((c, i) => [c.key, i])) as Record<string, number>;

/** What each stat was worth in fantasy points, a game: under its own column, with both kinds of shot as one. They add up to his points. */
export function worthRow(games: readonly GameLog[], weights: PointWeights): { cells: string[]; shots: string; value: string } | null {
  if (!games.length || !Object.keys(weights).length) return null;
  const parts = games.map((g) => meshParts(g, weights));
  const each = MESH.map((_, i) => parts.reduce((n, p) => n + p[i]!, 0) / games.length);
  const say = (n: number) => (Math.abs(n) < 0.05 ? "0" : `${n < 0 ? "−" : ""}${Math.abs(n).toFixed(games.length > 1 ? 1 : Number.isInteger(n) ? 0 : 1)}`);
  return { cells: CELLS.map((k) => (k === "min" ? "" : say(each[AT[k]!]!))), shots: say(each[AT.shot!]!), value: say(each.reduce((a, b) => a + b, 0)) };
}
