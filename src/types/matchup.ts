/**
 * Matchup types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

// Player data within a matchup context (backend MatchupPlayerResp)
export type MatchupPlayer = S["MatchupPlayerResp"];

export type { CategoryComparison } from "./scoring";

// Complete matchup data structure
export type MatchupData = S["MatchupData"];

// ---- Live matchup types ----

export type PlayerLiveStats = S["PlayerLiveStats"];

export type LiveMatchupPlayer = S["LiveMatchupPlayer"];

export type LiveMatchupData = S["LiveMatchupData"];

export type LiveMatchupResponse = S["LiveMatchupResp"];

// ---- Daily matchup types (day-by-day navigation) ----

export type DailyMatchupPlayerStats = S["DailyMatchupPlayerStats"];

export type DailyMatchupFuturePlayer = S["DailyMatchupFuturePlayer"];

// ---- Weekly matchup types (full period in one request) ----

export type WeeklyMatchupData = S["WeeklyMatchupData"];

/** How a finished week ended: on a week read by number only, never the current week. */
export type WeekFinal = S["WeekFinal"];

// ---- Past weeks (the Week desk's week picker) ----

export type PastWeek = S["PastWeek"];

export type PastWeeksData = S["PastWeeksData"];

export type PastWeeksResponse = S["PastWeeksResp"];
