/**
 * Breakout pickup types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type BreakoutCandidateResp = S["BreakoutCandidateResp"];
export type BreakoutData = S["BreakoutData"];
export type BreakoutResponse = S["BreakoutResp"];
