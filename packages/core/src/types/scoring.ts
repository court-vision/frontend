/**
 * Scoring-format primitives shared by team, matchup, rankings, and insights types.
 *
 * Wire types are generated from the backend's OpenAPI schema (shim over
 * `packages/core/src/types/generated/api.ts`; regenerate with `bun run generate:api`).
 * Rates (FG%, FT%) are always 0–1 fractions on the wire.
 *
 * `ScoringFormat` is client-side vocabulary with no backend schema to generate
 * from.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

/** Provider-detected league scoring type (as stored on `usr.leagues`). */
export type ScoringType = S["LeagueSummary"]["scoring_type"];

/** What the UI actually renders. Roto and unsynced leagues fall back to points. */
export type ScoringFormat = "points" | "categories";

export type CategoryDef = S["CategoryDefResp"];

export type CategoryComparison = S["CategoryComparison"];

/**
 * Resolve the format the UI should render, mirroring the backend resolver:
 * only a synced categories league renders as categories; roto and unsynced
 * leagues render the points view.
 */
export function toScoringFormat(
  type: ScoringType | null | undefined,
  synced: boolean | null | undefined
): ScoringFormat {
  if (!synced) return "points";
  return type === "categories" ? "categories" : "points";
}
