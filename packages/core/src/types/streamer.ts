/**
 * A free agent worth streaming: a shim over the generated OpenAPI schemas
 * (`bun run generate:api`). `player_id` is the ESPN id (the id the roster
 * transaction takes); `nba_player_id` is for headshots and Scout.
 */
import type { components } from "@cv/core/types/generated/api";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";

type S = components["schemas"];

/**
 * A streaming candidate. `acquisition_status` is null when the provider did
 * not say (Yahoo); `waivers_until` is the ISO date a waiver claim clears.
 */
export type StreamerPlayer = S["StreamerPlayerResp"] & {
  // Attached client-side when player matches a breakout candidate
  breakout_context?: BreakoutCandidateResp;
};
