/**
 * Scheduled pickups as the week desk lays them out: which day of the week each
 * lands on, and what became of it in words.
 *
 * The server's timing rule (backend `attempt_window`): a pickup for ESPN day D
 * is first tried at D-1's first tip-off, after which an acquisition counts for
 * D and the player to drop still plays out D-1; a D-1 without games means the
 * rollover into D-1. D's own first tip-off is the deadline.
 */
import type { ScheduledPickup, ScheduledPickupList } from "@cv/core/types/scheduled-pickup";
import { SCHEDULED_PICKUP_NOT_PENDING, dataString, toApiError, userMessage } from "@cv/core/lib/api-error";
import type { WeekDay } from "@cv/core/types/week-desk";

export interface PickupView {
  id: number;
  status: ScheduledPickup["status"];
  /** Its day in this week; null when it falls in another week. */
  day: number | null;
  /** The NBA date it is for. */
  date: string;
  add: ScheduledPickup["add"];
  drop: ScheduledPickup["drop"];
  /** Why it is waiting, or how it settled, in words. */
  note: string | null;
  /** When a pending one is first tried (ISO). */
  notBefore: string;
  /** Made for a stream lane. */
  lane: boolean;
}

/**
 * Pending pickups (soonest first), then the ones that didn't go through for a
 * day of this week (skipped, failed, expired), with why. One that ran has left
 * the list: its player is on the roster from his day, as that day's ESPN board
 * shows him. Cancelled ones are left out, and so are those of the lanes whose
 * own rows show them (`shownLanes`); any other lane's (one that ended, or all
 * of them when the lanes didn't load) stay, marked as a lane's.
 */
export function pickupViews(
  list: ScheduledPickupList,
  days: ReadonlyArray<WeekDay>,
  shownLanes: ReadonlyArray<number> = []
): PickupView[] {
  const dayOf = (date: string) => days.find((d) => d.date === date)?.index ?? null;
  const inLaneRow = (p: ScheduledPickup) => p.lane_id != null && shownLanes.includes(p.lane_id);
  const settled = list.recent.filter(
    (p) => p.status !== "cancelled" && p.status !== "executed" && dayOf(p.nba_date) != null && !inLaneRow(p)
  );
  return [...list.pending.filter((p) => !inLaneRow(p)), ...settled].map((p) => ({
    id: p.id,
    status: p.status,
    day: dayOf(p.nba_date),
    date: p.nba_date,
    add: p.add,
    drop: p.drop ?? null,
    note: pickupNote(p),
    notBefore: p.not_before_at,
    lane: p.lane_id != null,
  }));
}

const REASONS: Record<string, string> = {
  add_on_waivers: "he's on waivers",
  add_locked: "his game has started",
  drop_locked: "the player to drop was locked",
  drop_missing: "the player to drop had already left the roster",
  already_on_roster: "he was already on your roster",
  unavailable: "he was no longer available",
  roster_full: "your roster was full",
  locked_on_day: "his game had started",
  deadline: "that day's games started first",
  max_attempts: "too many tries",
  auth_expired: "your ESPN connection expired",
  writer_unavailable: "ESPN couldn't be reached",
  provider_error: "ESPN couldn't be reached",
  writes_disabled: "roster changes are paused",
  espn_rejected: "ESPN refused it",
  period_lag: "ESPN hasn't rolled over to the next day yet",
  holder_plays_today: "the player to drop plays first",
  unverified: "ESPN hasn't confirmed it yet",
  team_not_found: "the team is no longer connected",
  // The roster lock: a pickup never drops a protected player (made as an add only when a seat is free)
  drop_protected: "the player to drop is protected",
  protections_unread: "your protected players couldn't be read",
  // A pickup Dime scheduled itself, stopped when it came due
  dime_off: "Dime is switched off",
  dime_paused: "Dime is paused on this team",
  dime_not_allowed: "the account no longer has Dime",
  dime_not_acting: "daily actions aren't at AI on this team any more",
  dime_reserve: "it would have used the add Dime keeps for you",
  // A waiver claim the pickup put in
  claim_in: "the claim is in, and ESPN runs it overnight",
  claim_unseen: "ESPN hasn't said what became of the claim",
  claim_lost: "another team's claim got him",
  claim_canceled: "the claim was taken back on ESPN",
  claim_failed: "ESPN didn't grant the claim",
};

const words = (reason: string) => REASONS[reason] ?? reason.replace(/_/g, " ");

/** A pickup's state in words: why it waits, or what became of it. */
export function pickupNote(p: Pick<ScheduledPickup, "status" | "reason" | "seated_slot" | "detail"> & Partial<Pick<ScheduledPickup, "claim_on_waivers">>): string | null {
  switch (p.status) {
    case "pending":
      return p.reason ? `Waiting: ${words(p.reason)}` : p.claim_on_waivers ? "Claims him off waivers" : null;
    case "executed": {
      const came = p.reason === "claim_won" ? "Won on a waiver claim" : "Added";
      const added = p.seated_slot ? `${came}, starting at ${p.seated_slot}` : `${came}, on the bench`;
      // Protected after it was scheduled: made as an add only (a seat was free)
      return p.reason === "drop_protected" ? `${added}, nothing dropped: ${words(p.reason)}` : added;
    }
    case "skipped":
      return `Skipped: ${p.reason ? words(p.reason) : "nothing to do"}`;
    case "failed":
      return `Failed: ${p.detail || (p.reason ? words(p.reason) : "ESPN refused it")}`;
    case "expired":
      return `Expired: ${p.reason ? words(p.reason) : "that day's games started first"}`;
    case "cancelled":
      return "Cancelled";
  }
}

/**
 * What a refused cancel tells the user. The pickup is never taken off the list
 * for one: the list is read again and shows it as the server has it. A pickup
 * that settled first (409 NOT_PENDING, its status in `data`) is an error only
 * if it ran; any other refusal, such as a pickup being made right now, is an
 * error in the server's words.
 */
export function cancelRefusal(error: unknown): { tone: "error" | "info"; message: string } {
  const err = toApiError(error);
  if (err.code !== SCHEDULED_PICKUP_NOT_PENDING) {
    return { tone: "error", message: userMessage(err, "Couldn't cancel that pickup") };
  }
  switch (dataString(err, "status")) {
    case "executed":
      return { tone: "error", message: "Too late to cancel: that pickup already ran" };
    case "cancelled":
      return { tone: "info", message: "That pickup was already cancelled" };
    default:
      // Skipped, failed or expired: it never ran, and the list now says why.
      return { tone: "info", message: userMessage(err, "That pickup is no longer pending") };
  }
}
