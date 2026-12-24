/**
 * Yahoo Fantasy API types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type YahooLeague = S["YahooLeagueResponse"];
export type YahooTeam = S["YahooTeamResponse"];
export type YahooAuthUrlResponse = S["YahooAuthUrlResponse"];
export type YahooLeaguesResponse = S["YahooLeaguesResponse"];
export type YahooTeamsResponse = S["YahooTeamsResponse"];
