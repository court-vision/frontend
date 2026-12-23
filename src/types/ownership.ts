/**
 * Ownership trend types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components, routes } from "./generated/api";

type S = components["schemas"];

export type TrendingPlayer = S["TrendingPlayer"];
export type OwnershipTrendingData = S["OwnershipTrendingData"];

/** What `GET /ownership/trending` can be asked for. */
export type OwnershipTrendingParams = routes["GET /v1/ownership/trending"]["query"];
