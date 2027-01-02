/**
 * The arithmetic behind Scout's player summary (`components/scout/Glance`): what
 * each stat was worth in a game, the last-N-days span its slider sets, and the
 * result of each game. Kept here, apart from the component, so it can be tested.
 */
import type { GameLog, PointWeights } from "@cv/core/types/player";
import { windowGames } from "@cv/core/lib/statWindow";
import type { Window } from "@cv/core/lib/scout";

// ---------------------------------------------------------------------------
// What each stat was worth: its count times its weight in the house points
// formula. The weights come with the player's games, so the parts add up to the
// stored fpts.
// ---------------------------------------------------------------------------

export interface MeshCat {
  key: string;
  label: string;
  /** The game log fields it is worth: one stat, or a shooting line's makes and attempts together. */
  stats: ReadonlyArray<"pts" | "reb" | "ast" | "stl" | "blk" | "tov" | "fg3m" | "fgm" | "fga" | "ftm" | "fta">;
}

/** In drawing order, which is also the order of the chart's eight colors. */
export const MESH: readonly MeshCat[] = [
  { key: "pts", label: "PTS", stats: ["pts"] },
  { key: "reb", label: "REB", stats: ["reb"] },
  { key: "ast", label: "AST", stats: ["ast"] },
  { key: "stl", label: "STL", stats: ["stl"] },
  { key: "blk", label: "BLK", stats: ["blk"] },
  { key: "fg3m", label: "3PM", stats: ["fg3m"] },
  { key: "shot", label: "Shooting", stats: ["fgm", "fga", "ftm", "fta"] },
  { key: "tov", label: "TO", stats: ["tov"] },
];

/** One game's points split by the stat that earned (or cost) them, in `MESH` order. */
export function meshParts(x: GameLog, weights: PointWeights): number[] {
  return MESH.map((c) => c.stats.reduce((sum, k) => sum + x[k] * (weights[k] ?? 0), 0));
}

/**
 * The chart's value range over the games' parts: the tallest single part and the deepest negative one
 * when each stat has its own bar, else the stacked totals above and below zero.
 * The stacked view also makes room for the season average line.
 */
export function meshRange(games: ReadonlyArray<readonly number[]>, split: boolean, mean: number | null): { lo: number; hi: number } {
  let hi = 1;
  let lo = 0;
  games.forEach((p) => {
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
export function startFor(logs: readonly { date: string }[], today: string, w: Window | "default"): number {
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

/** The games from day `start` through day `end` (through today when left out), oldest first. */
export function gamesIn<T extends { date: string }>(logs: readonly T[], start: number, end = Infinity): T[] {
  if (!logs.length) return [];
  const first = logs[0].date;
  return logs.filter((x) => {
    const i = dayIndex(first, x.date);
    return i >= start && i <= end;
  });
}

// ---------------------------------------------------------------------------
// The slider's two handles: a first day and a last day, both day indexes.
// ---------------------------------------------------------------------------

export interface Span {
  start: number;
  end: number;
}

export type Handle = "start" | "end";

/**
 * The span as dates: what the summary keeps between renders. Indexes count from
 * his first game in the logs at hand, and the sheet can swap in logs that reach
 * further back (the page's window answers before the season does), so an index
 * kept across that swap would point at another day. `to: null` is "today", which
 * keeps an untouched last handle on today.
 */
export interface DateSpan {
  from: string;
  to: string | null;
}

/** The handles' day indexes for a date span, counted from `first`, within his first game and today. */
export function spanOf(range: DateSpan, first: string, today: string): Span {
  const last = spanDays(first, today) - 1;
  const start = Math.min(dayIndex(first, range.from), last);
  const end = range.to == null ? last : Math.max(start, Math.min(dayIndex(first, range.to), last));
  return { start, end };
}

/** The date span for the handles' day indexes; a last handle on today keeps following today. */
export function rangeOf(span: Span, first: string, today: string): DateSpan {
  const last = spanDays(first, today) - 1;
  return { from: dayAt(first, span.start), to: span.end >= last ? null : dayAt(first, span.end) };
}

/** Moves one handle to day `to`. A handle stops at the other one, so the span always keeps at least one day. */
export function moveSpan(span: Span, which: Handle, to: number): Span {
  return which === "start" ? { start: Math.min(to, span.end), end: span.end } : { start: span.start, end: Math.max(to, span.start) };
}

/**
 * The handle a press on day `d` takes: the nearer one (the first on a tie). When
 * both handles sit on one day and the press lands on it, there is no telling
 * yet: null, and the first move decides (left takes the first day, right the last).
 */
export function nearerHandle(span: Span, d: number): Handle | null {
  if (span.start === span.end) return d < span.start ? "start" : d > span.end ? "end" : null;
  return Math.abs(d - span.start) <= Math.abs(d - span.end) ? "start" : "end";
}

/**
 * The day under a pointer `x` pixels from the track's left edge. The handles'
 * centers run from `inset` to `width - inset` (half a handle in from each end),
 * the way a range input places its thumb.
 */
export function dayAtX(x: number, width: number, days: number, inset: number): number {
  if (days <= 1) return 0;
  const p = (x - inset) / Math.max(1, width - 2 * inset);
  return Math.min(days - 1, Math.max(0, Math.round(p * (days - 1))));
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
