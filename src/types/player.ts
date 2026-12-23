/**
 * NBA player types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

/** One game he played. The fixture fields are null when the stored schedule can't tell which game it was, the scores until it is final. */
export type GameLog = S["GameLog"];
export type AvgStats = S["AvgStats"];
export type AdvancedStatsData = S["AdvancedStatsData"];
export type PercentileData = S["PercentileData"];
/** Fantasy points per stat, by a game log's field names. */
export type PointWeights = PlayerStats["point_weights"];
export type PlayerStats = S["PlayerStats"];
/** The backend never returns a report older than 7 days. */
export type PlayerStatusData = S["PlayerStatusData"];
export type PlayerOwnershipData = S["PlayerOwnershipData"];
