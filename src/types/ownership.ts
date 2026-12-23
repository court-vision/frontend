/**
 * Ownership trend types — generated from the backend's OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components, paths } from "./generated/api";

type S = components["schemas"];

export type TrendingPlayer = S["TrendingPlayer"];
export type OwnershipTrendingData = S["OwnershipTrendingData"];

/** What `GET /ownership/trending` can be asked for. */
export type OwnershipTrendingParams = NonNullable<paths["/v1/ownership/trending"]["get"]["parameters"]["query"]>;
