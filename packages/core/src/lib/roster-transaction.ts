/**
 * What the page says about an add or a drop on ESPN: the copy for the outcome
 * or the refusal. The rules themselves are the server's (`backend/services/roster_transactions`).
 */
import {
  ROSTER_TRANSACTION_INVALID,
  ROSTER_WRITE_REJECTED,
  dataNumber,
  dataString,
  toApiError,
  userMessage,
} from "@cv/core/lib/api-error";
import { formatNbaDate } from "@cv/core/lib/lineup-editor";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { RosterTransactionData, TransactionInvalidReason } from "@cv/core/types/roster-transaction";

export interface TransactionOutcomeCopy {
  tone: "success" | "warning";
  message: string;
}

/**
 * The toast for a 200: what happened on ESPN, built from `added`/`dropped`
 * (either may be absent). A write ESPN accepted but the re-read could not
 * confirm is a warning, not a success.
 */
export function transactionOutcomeCopy(
  data: Pick<RosterTransactionData, "added" | "dropped" | "verified"> &
    Partial<Pick<RosterTransactionData, "counts_from">> & { lineup?: Pick<LineupState, "nba_date"> | null }
): TransactionOutcomeCopy {
  if (!data.verified) {
    return { tone: "warning", message: "Sent to ESPN — not confirmed yet, check your roster" };
  }
  const parts: string[] = [];
  if (data.added) parts.push(`Added ${data.added.name}`);
  if (data.dropped) parts.push(`${data.added ? "dropped" : "Dropped"} ${data.dropped.name}`);
  const what = parts.length ? parts.join(" · ") : "Roster updated";
  // Made after today's first tip, it counts from tomorrow (the board handed back is today's).
  const later = data.counts_from && data.lineup?.nba_date && data.counts_from > data.lineup.nba_date;
  return { tone: "success", message: `${what} on ESPN${later ? `, counts from ${formatNbaDate(data.counts_from)}` : ""}` };
}

export interface TransactionError {
  /** Set on a 422 ROSTER_TRANSACTION_INVALID; null when ESPN itself refused (409). */
  reason: TransactionInvalidReason | null;
  /** The player the refusal is about, when the server named one. */
  playerId: number | null;
  message: string;
}

/**
 * The refusals the page explains in place: a 422 the server explained
 * (`data.reason`, a user sentence in `message`) or a 409 ESPN rejected with
 * its own sentence. Null for everything else — those are toasts.
 */
export function transactionError(error: unknown): TransactionError | null {
  if (error == null) return null;
  const err = toApiError(error);
  if (err.code === ROSTER_TRANSACTION_INVALID) {
    return {
      reason: (dataString(err, "reason") as TransactionInvalidReason | null) ?? null,
      playerId: dataNumber(err, "player_id"),
      message: userMessage(err),
    };
  }
  if (err.code === ROSTER_WRITE_REJECTED) {
    return { reason: null, playerId: null, message: userMessage(err) };
  }
  return null;
}

/**
 * Refusals that mean the free agents on screen are out of date (the player is
 * no longer one, or never was), so they should be read again.
 */
export const STALE_POOL_REASONS: ReadonlySet<TransactionInvalidReason> = new Set<TransactionInvalidReason>([
  "add_on_waivers",
  "add_not_available",
  "add_not_found",
]);
