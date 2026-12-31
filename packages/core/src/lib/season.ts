/**
 * Which season it is. The server is the source of truth (`GET /schedule/weeks`
 * → `season`, see `@cv/core/hooks/useSeason`); `SEASON_FALLBACK` covers loading,
 * SSR/static output, and an API build that predates the `season` block.
 * Bump the fallback at rollover.
 *
 * Dates are ISO `YYYY-MM-DD` compared against the fantasy day in ET.
 * This module is pure — no hooks.
 */

import { getTodayET } from "@cv/core/lib/utils";
import type { SeasonInfo } from "@cv/core/types/lineup";

interface Season {
  /** Canonical key, e.g. "2026-27". */
  key: string;
  /** Display label, e.g. "2026–27" (en dash). */
  label: string;
  /** Opening night — first fantasy day (schedule week 1 start_date). */
  regularSeasonStart: string;
  /** Its last day (last schedule week's end_date). */
  regularSeasonEnd: string;
}

const SEASON_FALLBACK: Season = {
  key: "2026-27",
  label: "2026–27",
  regularSeasonStart: "2026-10-20",
  regularSeasonEnd: "2027-04-11",
};

/** "2026-27" → "2025–26" for -1, "2026–27" for 0 (en dash). Unparseable keys pass through unchanged. */
function shiftedSeasonLabel(key: string, delta: number): string {
  const start = parseInt(key.slice(0, 4), 10);
  if (Number.isNaN(start)) return key;
  const from = start + delta;
  return `${from}–${String(from + 1).slice(-2)}`;
}

/** The API may still be an older build: only trust a `season` block that carries what we need. */
function usableSeasonInfo(info?: SeasonInfo | null): SeasonInfo | null {
  if (!info) return null;
  if (typeof info.key !== "string" || !info.key) return null;
  if (typeof info.regular_season_start !== "string" || typeof info.regular_season_end !== "string") return null;
  return info;
}

export interface ResolvedSeason extends Season {
  /** True until opening night — the season is still ahead of us. */
  isUpcoming: boolean;
  /** Label of the season before `key`, e.g. "2025–26" for 2026-27. */
  prevLabel: string;
}

/** The server's season block, or the fallback constants. */
export function resolveSeason(info?: SeasonInfo | null, today: string = getTodayET()): ResolvedSeason {
  const server = usableSeasonInfo(info);
  const season: Season = server
    ? {
        key: server.key,
        label: server.label || shiftedSeasonLabel(server.key, 0),
        regularSeasonStart: server.regular_season_start,
        regularSeasonEnd: server.regular_season_end,
      }
    : SEASON_FALLBACK;
  return {
    ...season,
    isUpcoming: today < season.regularSeasonStart,
    prevLabel: shiftedSeasonLabel(season.key, -1),
  };
}
