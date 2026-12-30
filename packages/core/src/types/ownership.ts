/**
 * Ownership trend types — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components, routes } from "@cv/core/types/generated/api";

type S = components["schemas"];

/** What `GET /ownership/trending` can be asked for. */
export type OwnershipTrendingParams = routes["GET /v1/ownership/trending"]["query"];
