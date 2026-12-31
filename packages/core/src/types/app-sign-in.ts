/**
 * Signing in to the iPhone app — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

/** A phone signed in to the account. */
export type AppPhone = S["AppPhone"];
