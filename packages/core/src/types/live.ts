/**
 * Live game-data types — generated from the backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`. The hand-written predecessor of this file was missing
 * `ftm`/`fta`, which the wire has always carried.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type LivePlayerData = S["LivePlayerItem"];
