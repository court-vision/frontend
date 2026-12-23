/**
 * Stream lanes (`/teams/{id}/stream-lanes`) — shims over the generated OpenAPI
 * schemas (`bun run generate:api`).
 *
 * A lane is a standing order to keep one roster spot streaming for the rest of
 * the matchup; a team can stream up to four spots, one lane each. Before each
 * day the server re-plans the team's lanes together (they share the adds) with
 * the players available then and, for each spot the plan switches, makes the
 * pickup. What the desk shows is a projection as of one moment; it can change.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type StreamLane = S["StreamLane"];
export type StreamLaneEvent = S["StreamLaneEvent"];
export type StreamLaneList = S["StreamLaneListData"];
export type StreamLanePlan = S["StreamLanePlan"];
export type LanePlayer = S["LanePlayer"];
export type LaneProjection = S["LaneProjection"];
export type StreamLaneStartRequest = S["StreamLaneStartReq"];
export type StreamLaneUpdateRequest = S["StreamLaneUpdateReq"];
export type StreamLaneResponse = S["StreamLaneResp"];
export type StreamLaneListResponse = S["StreamLaneListResp"];
export type StreamLanePlanResponse = S["StreamLanePlanResp"];
export type LaneNotify = StreamLane["notify"];
