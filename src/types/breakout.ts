/**
 * Breakout pickup types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

/** `player_id` is his ESPN id; Scout needs `nba_player_id` (null when he isn't matched). */
export type BreakoutBeneficiary = S["BreakoutBeneficiary"];
export type BreakoutInjuredPlayer = S["BreakoutInjuredPlayer"];
export type BreakoutSignals = S["BreakoutSignals"];
export type BreakoutCandidateResp = S["BreakoutCandidateResp"];
export type BreakoutData = S["BreakoutData"];
export type BreakoutResponse = S["BreakoutResp"];
