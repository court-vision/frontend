/**
 * Team & league types — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 *
 * Credentials are structurally absent on the read side (`LeagueInfoPublic`)
 * and structurally unrepresentable on the write side (`LeagueInfoWrite` —
 * the backend model cannot carry a raw Yahoo token, so neither can this
 * file, however it is regenerated).
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

// Fantasy provider type
export type FantasyProvider = S["FantasyProvider"];

/** Per-team override of the rendered scoring format (e.g. view a points league as 9-cat). */
export type ScoringPreview = "points" | "categories";

// Provider-detected league settings (backend LeagueSummary)
export type LeagueSummary = S["LeagueSummary"];

// Full league detail (backend LeagueDetail, GET /teams/{id}/league)
export type LeagueDetail = S["LeagueDetail"];

// Team response from backend (backend TeamResponse)
export type TeamResponseData = S["TeamResponse"];

/** What the client sends (backend `LeagueInfoWrite`). Credentials are
 *  optional: omit them to keep the stored ones (the server merges), supply
 *  them to replace. Yahoo tokens cannot be represented here — the browser
 *  holds an opaque `yahoo_connection_id`, never the tokens. */
export type LeagueInfoRequest = S["LeagueInfoWrite"];
