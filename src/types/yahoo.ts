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

// Temporary OAuth state stored in component during flow
export interface YahooOAuthState {
  /**
   * Opaque, user-scoped handle to credentials the server stored during the
   * OAuth callback. The browser never receives Yahoo tokens — they used to
   * arrive as query parameters, which put long-lived refresh tokens into
   * browser history, the Referer header, and every log on the path.
   */
  connectionId: number;
  selectedLeague: YahooLeague | null;
  selectedTeam: YahooTeam | null;
}
