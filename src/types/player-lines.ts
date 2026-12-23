/**
 * Many players' averages over the season or their last N games (`GET /teams/{id}/player-lines`, the
 * demo's `GET /week/sample/player-lines`): shims over the generated OpenAPI schemas
 * (`bun run generate:api`). One line per player with a game that season, by NBA id.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type PlayerLine = S["PlayerLine"];
export type PlayerLinesData = S["PlayerLinesData"];
export type PlayerLinesResponse = S["PlayerLinesResp"];
