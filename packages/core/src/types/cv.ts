/**
 * Signing in to cv, the terminal as a program of its own — generated from the
 * backend's OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

/** A terminal that asks to sign in: the code it shows, and what it calls its computer. */
export type CvLogin = S["CvLoginWaiting"];
/** A terminal signed in to the account. */
export type CvTerminal = S["CvTerminal"];
/** What the account lists: a terminal, or a phone with the app, which look the same there. */
export type SignedInDevice = CvTerminal | S["AppPhone"];
