/**
 * The week desk's market in the browser: narrowing the list, matching breakout candidates to it, and
 * the day the one-day search asks for. What a free agent adds to the week, and who to give up for him, come
 * from the server (`fantasy::desk::pool` in the features repo).
 */
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { Sport } from "@cv/core/lib/sports";
import type { PositionFilter } from "@cv/core/types/draft";
import type { PlayerLine } from "@cv/core/types/player-lines";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { WeekDay } from "@cv/core/types/week-desk";

/**
 * The day the one-day market searches: the day asked for, but never a day already
 * played or one an add made now no longer reaches. Null once no day of the week is
 * left: after the last day's first tip an add counts from next week, and the search
 * only knows this week's days (the API refuses an index past the last one).
 */
export function oneDayTarget(days: ReadonlyArray<Pick<WeekDay, "index" | "kind">>, asked: number, addFrom: number | null): number | null {
  const first = addFrom ?? days.find((d) => d.kind !== "past")?.index ?? 0;
  const day = Math.max(asked, first);
  return day < days.length ? day : null;
}

export interface MarketFilters {
  position: PositionFilter;
  b2bOnly: boolean;
  hideInjured: boolean;
  hideWaivers: boolean;
  query: string;
}

export const DEFAULT_FILTERS: MarketFilters = { position: "all", b2bOnly: false, hideInjured: false, hideWaivers: false, query: "" };

export function isInjured(fa: Pick<StreamerPlayer, "injured" | "injury_status">): boolean {
  const s = (fa.injury_status ?? "").toUpperCase();
  return fa.injured || (s !== "" && s !== "ACTIVE" && s !== "HEALTHY");
}

export function matchesFilters(fa: StreamerPlayer, f: MarketFilters): boolean {
  if (f.position !== "all" && !fa.valid_positions.includes(f.position)) return false;
  if (f.b2bOnly && !fa.has_b2b) return false;
  if (f.hideInjured && isInjured(fa)) return false;
  if (f.hideWaivers && fa.acquisition_status === "waivers") return false;
  const q = f.query.trim().toLowerCase();
  if (q && !fa.name.toLowerCase().includes(q) && fa.team.toLowerCase() !== q) return false;
  return true;
}

/** "PG/SG", "2B/OF": the positions a list can be cut to, without the slots several of them share. */
export function positionLabel(fa: Pick<StreamerPlayer, "valid_positions">, { draft }: Pick<Sport, "draft">): string {
  const core = fa.valid_positions.filter((p) => draft.positions.includes(p));
  return (core.length ? core : fa.valid_positions.slice(0, 2)).join("/");
}

export interface BreakoutRow {
  candidate: BreakoutCandidateResp;
  /** The beneficiary in your league's free-agent pool, when he is in it. */
  fa: StreamerPlayer | null;
}

/**
 * Breakout candidates against your league's pool. The breakout list is
 * league-blind, so a beneficiary already rostered elsewhere (or beyond the
 * pool searched) comes back with no free agent beside him.
 */
export function joinBreakouts(candidates: BreakoutCandidateResp[], pool: StreamerPlayer[]): BreakoutRow[] {
  const byEspn = new Map(pool.map((f) => [f.player_id, f]));
  const byNba = new Map(pool.filter((f) => f.nba_player_id != null).map((f) => [f.nba_player_id!, f]));
  return candidates.map((candidate) => {
    const b = candidate.beneficiary;
    const fa = byEspn.get(b.player_id) ?? (b.nba_player_id != null ? byNba.get(b.nba_player_id) : undefined) ?? null;
    return { candidate, fa };
  });
}

type LineKey = Exclude<keyof PlayerLine, "nba_player_id">;

export interface MarketCol {
  key: LineKey;
  label: string;
  /** What it is, in words: its heading's title. */
  name: string;
  digits: number;
  better: "high" | "low";
}

/** The stats beside each free agent, a game over the window picked, in this order. */
const MARKET_COLS: readonly MarketCol[] = [
  { key: "gp", label: "GP", name: "games in the window", digits: 0, better: "high" },
  { key: "fpts", label: "FPTS", name: "fantasy points", digits: 1, better: "high" },
  { key: "min", label: "MIN", name: "minutes", digits: 0, better: "high" },
  { key: "pts", label: "PTS", name: "points", digits: 1, better: "high" },
  { key: "reb", label: "REB", name: "rebounds", digits: 1, better: "high" },
  { key: "ast", label: "AST", name: "assists", digits: 1, better: "high" },
  { key: "stl", label: "STL", name: "steals", digits: 1, better: "high" },
  { key: "blk", label: "BLK", name: "blocks", digits: 1, better: "high" },
  { key: "tov", label: "TO", name: "turnovers", digits: 1, better: "low" },
  { key: "fg3m", label: "3PM", name: "threes made", digits: 1, better: "high" },
  { key: "fg_pct", label: "FG%", name: "field goal percentage", digits: 0, better: "high" },
  { key: "ft_pct", label: "FT%", name: "free throw percentage", digits: 0, better: "high" },
];

const NO_COLS: readonly MarketCol[] = [];

/**
 * None in a sport whose players' stats aren't kept yet. Fantasy points aren't the measure in a category league, and its
 * lines carry none.
 */
export function marketCols(categories: boolean, { does }: Pick<Sport, "does">): readonly MarketCol[] {
  if (!does.stats) return NO_COLS;
  return categories ? MARKET_COLS.filter((c) => c.key !== "fpts") : MARKET_COLS;
}

/** Free agents by one stat over the window, best first; those without it last, each tie in the order it came. */
export function byStat<T extends { fa: Pick<StreamerPlayer, "nba_player_id"> }>(rows: readonly T[], lines: ReadonlyMap<number, PlayerLine>, col: MarketCol): T[] {
  const of = (r: T) => (r.fa.nba_player_id != null ? lines.get(r.fa.nba_player_id)?.[col.key] ?? null : null);
  return [...rows].sort((a, b) => {
    const x = of(a);
    const y = of(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return col.better === "high" ? y - x : x - y;
  });
}

/** The NBA season a day of it falls in, as the API names it: "2026-27". */
export function seasonOf(date: string): string {
  const [year, month] = date.split("-").map(Number);
  const start = month >= 8 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
