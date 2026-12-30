/**
 * The API's answer envelope (backend schemas/common.py) — generated from the
 * backend's OpenAPI schema, apart from `data`, which each route has its own of.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

export type ApiStatus = components["schemas"]["ApiStatus"];
