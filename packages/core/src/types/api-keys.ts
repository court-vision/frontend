/**
 * API-key management types — generated from the backend's OpenAPI schema.
 *
 * This file is a shim: the names below are the ones the app has always
 * imported, re-exported from `packages/core/src/types/generated/api.ts` (regenerate with
 * `bun run generate:api`).
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type ApiKeyListItem = S["ApiKeyListItem"];
export type CreateApiKeyRequest = S["CreateApiKeyRequest"];
