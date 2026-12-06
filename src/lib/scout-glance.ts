/**
 * The arithmetic behind Scout's player summary (`components/scout/Glance`): what
 * each stat was worth in a game, the last-N-days span its slider sets, and the
 * result of each game. Kept here, apart from the component, so it can be tested.
 */
import type { GameLog } from "@/types/player";
import { windowGames } from "@/lib/statWindow";
import type { Window } from "@/lib/scout";

// ---------------------------------------------------------------------------
// What each stat was worth: the house points formula, one term per stat.
// pts + reb + 2ast + 4stl + 4blk - 2to + 3pm + (2fgm - fga) + (ftm - fta)
// The terms add up to the stored fpts; the tests hold them to it.
// ---------------------------------------------------------------------------

export interface MeshCat {
  key: string;
  label: string;
  worth: (x: GameLog) => number;
}

/** In drawing order, which is also the order of the chart's eight colors. */
export const MESH: readonly MeshCat[] = [
  { key: "pts", label: "PTS", worth: (x) => x.pts },
  { key: "reb", label: "REB", worth: (x) => x.reb },
  { key: "ast", label: "AST", worth: (x) => 2 * x.ast },
  { key: "stl", label: "STL", worth: (x) => 4 * x.stl },
  { key: "blk", label: "BLK", worth: (x) => 4 * x.blk },
  { key: "fg3m", label: "3PM", worth: (x) => x.fg3m },
  { key: "shot", label: "Shooting", worth: (x) => 2 * x.fgm - x.fga + x.ftm - x.fta },
  { key: "tov", label: "TO", worth: (x) => -2 * x.tov },
];

/** One game's points split by the stat that earned (or cost) them, in `MESH` order. */
export function meshParts(x: GameLog): number[] {
  return MESH.map((c) => c.worth(x));
}

/**
 * The chart's value range: the tallest single part and the deepest negative one
 * when each stat has its own bar, else the stacked totals above and below zero.
 * The stacked view also makes room for the season average line.
 */
export function meshRange(games: readonly GameLog[], split: boolean, mean: number | null): { lo: number; hi: number } {
  let hi = 1;
  let lo = 0;
  games.forEach((x) => {
    const p = meshParts(x);
    if (split) {
      p.forEach((v) => {
        hi = Math.max(hi, v);
        lo = Math.min(lo, v);
      });
    } else {
      hi = Math.max(hi, p.filter((v) => v > 0).reduce((a, b) => a + b, 0));
      lo = Math.min(lo, p.filter((v) => v < 0).reduce((a, b) => a + b, 0));
    }
  });
  if (!split && mean != null) hi = Math.max(hi, mean);
  return { lo, hi };
}

/** A round axis step near `raw`: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

// ---------------------------------------------------------------------------
// The span. The slider picks a start day, one step per day from his first game
// of the season to today; the span is that day through today.
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** The summary opens on two weeks... */
export const DEFAULT_DAYS = 14;
/** ...unless he played fewer than this many games in them... */
const FEWEST_GAMES = 3;
/** ...when it reaches back to his fifth-latest game instead. */
const REACH_BACK = 5;

/** Days from `first` to `d`, counting `first` as 0. */
export function dayIndex(first: string, d: string): number {
  return Math.max(0, Math.round((dayMs(d) - dayMs(first)) / DAY));
}

/** How many days the slider covers: his first game through today. */
export function spanDays(first: string, today: string): number {
  return Math.max(1, dayIndex(first, today) + 1);
}

/** The ISO day `i` days after `first`. */
export function dayAt(first: string, i: number): string {
  return new Date(dayMs(first) + i * DAY).toISOString().slice(0, 10);
}

/**
 * Where the slider starts (a day index from his first game) for the summary's
 * own default or for one of the page's windows. A last-N-games window starts on
 * the day of the Nth-latest game, so the summary shows the same games as the page.
 * `logs` is oldest first and not empty.
 */
export function startFor(logs: readonly GameLog[], today: string, w: Window | "default"): number {
  const first = logs[0].date;
  if (w === "season") return 0;
  if (w === "default") {
    const twoWeeks = Math.max(0, spanDays(first, today) - DEFAULT_DAYS);
    const inThem = logs.filter((x) => dayIndex(first, x.date) >= twoWeeks).length;
    return inThem >= FEWEST_GAMES ? twoWeeks : dayIndex(first, logs[Math.max(0, logs.length - REACH_BACK)].date);
  }
  const k = windowGames(w) ?? logs.length;
  return dayIndex(first, logs[Math.max(0, logs.length - k)].date);
}

/** The games from day `start` on, oldest first. */
export function gamesFrom<T extends { date: string }>(logs: readonly T[], start: number): T[] {
  if (!logs.length) return [];
  const first = logs[0].date;
  return logs.filter((x) => dayIndex(first, x.date) >= start);
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export interface GameResult {
  won: boolean;
  us: number;
  them: number;
}

/** The game's final score from his side, or null before it is final (or from a server without scores). */
export function gameResult(x: GameLog): GameResult | null {
  if (x.team_score == null || x.opp_score == null) return null;
  return { won: x.team_score > x.opp_score, us: x.team_score, them: x.opp_score };
}
