/**
 * Yahoo Fantasy API types — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type YahooLeague = S["YahooLeagueResponse"];
export type YahooTeam = S["YahooTeamResponse"];
