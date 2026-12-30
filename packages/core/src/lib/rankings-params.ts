/**
 * Rankings query parameters, normalized, and their API query. Pure.
 *
 * `scope` never reaches `toApiQuery`: it selects which endpoint to call, not a
 * query parameter. It is in `paramsKey` regardless, or the two scopes would
 * share a react-query cache entry.
 */

import type { RankingsParams, RankingsScope, RankingsWindow } from "@cv/core/types/rankings";
import type { ScoringFormat } from "@cv/core/types/scoring";

/** Category keys the backend can rank (services/scoring/category_rank.RANKABLE_KEYS). */
export const RANKABLE_KEYS = [
  "pts", "reb", "ast", "stl", "blk", "tov",
  "fgm", "fga", "fg_pct", "ftm", "fta", "ft_pct",
  "fg3m", "fg3a", "fg3_pct",
] as const;

function isWindow(v: number): v is 7 | 14 | 30 {
  return v === 7 || v === 14 || v === 30;
}

/** Keep only rankable keys, deduped, in order; empty → null. */
export function rankableCategories(keys: string[] | null | undefined): string[] | null {
  if (!keys) return null;
  const out: string[] = [];
  for (const k of keys) {
    const key = k.trim().toLowerCase();
    if ((RANKABLE_KEYS as readonly string[]).includes(key) && !out.includes(key)) out.push(key);
  }
  return out.length ? out : null;
}

export function normalizeParams(p: Partial<RankingsParams> | null | undefined): RankingsParams {
  const scope: RankingsScope = p?.scope === "league" ? "league" : "global";
  const format: ScoringFormat = p?.format === "categories" ? "categories" : "points";
  const window: RankingsWindow =
    typeof p?.window === "number" && isWindow(p.window) ? p.window : null;
  const categories = format === "categories" ? rankableCategories(p?.categories) : null;
  const minGames =
    format === "categories" && typeof p?.minGames === "number" && Number.isFinite(p.minGames)
      ? Math.min(82, Math.max(1, Math.round(p.minGames)))
      : null;
  return { scope, format, window, categories, minGames };
}

/** What these params ask the API for. A points ranking needs only its window. */
export function apiQuery({ format, window, categories, minGames }: RankingsParams) {
  return {
    ...(window !== null && { window }),
    ...(format === "categories" && {
      format,
      ...(categories?.length && { categories: categories.join(",") }),
      ...(minGames !== null && { min_games: minGames }),
    }),
  };
}

/** The same as text, for a key. */
export function toApiQuery(p: RankingsParams): string {
  return new URLSearchParams(Object.entries(apiQuery(p)).map(([name, value]) => [name, String(value)])).toString();
}

/**
 * Stable identity for query keys.
 *
 * `scope` is added explicitly because it is deliberately absent from
 * `toApiQuery` — without it, global and league rankings for the same
 * window/format would collide on one cache entry.
 */
export function paramsKey(p: RankingsParams): string {
  return `${p.scope}:${toApiQuery(p) || "season-points"}`;
}
