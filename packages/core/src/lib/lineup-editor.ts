/**
 * The few lineup rules the app still keeps: what a refusal says of each move, and the fresh board a
 * ROSTER_STALE refusal hands back. Which moves are legal, and which ones a day still needs, is the
 * server's answer, never worked out here.
 */
import { ROSTER_MOVE_INVALID, toApiError } from "@cv/core/lib/api-error";
import type { LineupState, MoveError } from "@cv/core/types/lineup-editor";

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

/** Why the rules refuse a day's moves, move by move, when that is why they were refused. */
export function moveErrors(error: unknown): MoveError[] {
  const e = toApiError(error);
  return e.code === ROSTER_MOVE_INVALID ? (e.data as { errors?: MoveError[] } | null)?.errors ?? [] : [];
}

/** The fresh board a ROSTER_STALE (409) error hands back, if any. */
export function staleLineup(error: unknown): LineupState | null {
  const data = toApiError(error).data;
  if (typeof data !== "object" || data === null) return null;
  const lineup = (data as { lineup?: unknown }).lineup;
  if (typeof lineup !== "object" || lineup === null) return null;
  return typeof (lineup as LineupState).roster_version === "string" ? (lineup as LineupState) : null;
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

/** "2026-10-20" → "Tue, Oct 20" (calendar date, no timezone shift). */
export function formatNbaDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
