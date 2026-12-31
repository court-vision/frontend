/**
 * The Scout desk's wire types: the public player directory (search), the
 * profile snapshot, trends, the ESPN preseason projection and the ESPN
 * draft market. Shims over the generated OpenAPI schema; regenerate with
 * `bun run generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type PlayerSearchItem = S["PlayerSearchItem"];
export type PlayerSearchData = S["PlayerSearchData"];
export type PlayerProfileDetails = S["PlayerProfileDetails"];
export type ProjectionStats = S["ProjectionStats"];
export type ESPNMarketPlayer = S["ESPNMarketPlayer"];
/** Court Vision's rest-of-season boards as stored each morning (`/v1/rankings/live`). */
export type LiveRankingsData = S["LiveRankingsData"];
export type LiveRankingsPlayer = S["LiveRankingsPlayer"];
export type LiveBoardPlace = S["LiveBoardPlace"];
export type LivePlayerRankData = S["LivePlayerRankData"];
export type LiveRankDay = S["LiveRankDay"];
export type EspnRankAge = S["EspnRankAge"];

/** The ESPN market's sort keys and the movement endpoint's direction, as the API spells them. */
export type MarketSort = "rank" | "adp" | "auction_value" | "auction_value_avg";
export type MarketDirection = "up" | "down" | "both";
