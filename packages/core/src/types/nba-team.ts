/**
 * NBA team types — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type NBATeamStatsData = S["NBATeamStatsData"];
export type NBATeamRosterPlayer = S["NBATeamRosterPlayer"];
export type NBATeamRosterData = S["NBATeamRosterData"];
export type TeamLinesData = S["TeamLinesData"];
export type TeamPlayerLines = S["TeamPlayerLines"];
