/**
 * Stream lanes in the browser: what changed between two reads of them, and their history in words.
 * Where each lane stands on each day of the week comes from the server (`fantasy::desk::lanes` in the
 * features repo).
 */
import type { StreamLaneEvent, StreamLaneList } from "@cv/core/types/stream-lane";

// ---------------------------------------------------------------------------
// Between reads
// ---------------------------------------------------------------------------

/** What one read of a team's lanes says they have done, to compare with the next. */
export interface LaneMarks {
  /** The newest event of an open lane: a newer one is a decision, which may have scheduled a pickup. */
  newest: number;
  /** Who holds each lane's spot. */
  holders: Map<number, number>;
  /** The pickups the lanes' switches made. */
  made: Set<number>;
}

export function laneMarks(list: StreamLaneList): LaneMarks {
  const lanes = [...list.open, ...list.recent];
  return {
    newest: Math.max(0, ...list.open.flatMap((l) => l.events.map((e) => e.id))),
    holders: new Map(lanes.map((l) => [l.id, l.holder.player_id])),
    made: new Set(
      lanes.flatMap((l) =>
        l.events.flatMap((e) => (e.action === "switch" && e.pickup_status === "executed" && e.pickup_id != null ? [e.pickup_id] : []))
      )
    ),
  };
}

/**
 * Whether a lane changed the roster on ESPN since the last read: a pickup made
 * since, or a spot that changed hands. The server makes a lane's pickup in the
 * same run that decides it, so it is often made before any read saw it pending,
 * and the pickups' own check (seen pending, then executed) never sees it run.
 */
export function laneMovedRoster(before: LaneMarks, after: LaneMarks): boolean {
  if ([...after.made].some((id) => !before.made.has(id))) return true;
  return [...after.holders].some(([lane, holder]) => before.holders.has(lane) && before.holders.get(lane) !== holder);
}

// ---------------------------------------------------------------------------
// In words
// ---------------------------------------------------------------------------

const WHY: Record<string, string> = {
  as_projected: "as projected",
  projected_gone: "the projected player was gone",
  replanned: "re-planned with the latest projections",
};

const LANE_REASONS: Record<string, string> = {
  holder_gone: "the spot's player left the roster",
  auth_expired: "your ESPN connection expired",
  provider_not_supported: "this league's rosters can't be changed from here",
  paused_by_user: "you paused it",
  stopped: "you stopped it",
  // The roster lock: protecting the spot's player stops the lane, and nothing drops him
  stopped_for_protected: "you protected the spot's player",
  drop_protected: "the spot's player is protected",
  protections_unread: "your protected players couldn't be read",
  // Dime's lane chips, applied by you (the reason Dime gave is the event's detail)
  paused_by_dime: "you applied Dime's pause",
  stopped_by_dime: "you applied Dime's stop",
  // Dime's lane chips, sent by Dime itself on a team where streaming acts (autopilot step 5)
  paused_by_autopilot: "Dime paused it",
  stopped_by_autopilot: "Dime stopped it",
  matchup_over: "the matchup ended",
  team_not_found: "the team is gone",
  missed: "no decision was made in time",
  already_scheduled: "that player was already scheduled",
  unavailable: "he was no longer available",
  acquisition_limit: "the league's add limit was reached",
  roster_full: "the roster was full",
  deadline: "the day's games started first",
  espn_rejected: "ESPN refused it",
};

/** Why a lane is paused or ended, in words. */
export function laneReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (reason.startsWith("can_write:")) return "ESPN won't take changes for this team right now";
  return LANE_REASONS[reason] ?? reason.replace(/_/g, " ");
}

const DIME_APPLIED = new Set(["dime", "paused_by_dime", "stopped_by_dime"]);
const DIME_ACTED = new Set(["autopilot", "paused_by_autopilot", "stopped_by_autopilot"]);

/** A step Dime proposed (you applied it, or Dime did on its own): its reason, as the lane's history says it. */
function dimeSaid(e: Pick<StreamLaneEvent, "reason" | "detail">): string {
  const reason = e.reason ?? "";
  if (DIME_ACTED.has(reason)) return e.detail ? `. Dime, on its own: ${e.detail}` : " (Dime, on its own)";
  const dime = DIME_APPLIED.has(reason);
  return dime && e.detail ? `. Dime: ${e.detail}` : dime ? " (Dime's)" : "";
}

/** One line of a lane's history. */
export function eventLine(e: StreamLaneEvent, dayLabel: (date: string) => string): string {
  const day = e.nba_date ? `${dayLabel(e.nba_date)}: ` : "";
  const why = e.reason && WHY[e.reason] ? ` (${WHY[e.reason]})` : "";
  switch (e.action) {
    case "started":
      return `Started${e.nba_date ? `, from ${dayLabel(e.nba_date)}` : ""}${dimeSaid(e)}`;
    case "switch": {
      const outcome =
        e.pickup_status === "executed" ? "picked up" : e.pickup_status === "pending" || !e.pickup_status ? "picking up" : "tried to pick up";
      return `${day}${outcome} ${e.add?.name ?? "a free agent"}${e.drop ? ` for ${e.drop.name}` : ""}${why}`;
    }
    case "keep":
      return `${day}kept the spot as it was${why}`;
    case "blocked":
      return `${day}couldn't act: ${laneReason(e.reason) ?? "unknown"}`;
    case "paused":
      return `Paused: ${laneReason(e.reason) ?? "unknown"}${dimeSaid(e)}`;
    case "resumed":
      return `Resumed${dimeSaid(e)}`;
    case "ended":
      return `Ended: ${laneReason(e.reason) ?? "unknown"}${dimeSaid(e)}`;
  }
}

// ---------------------------------------------------------------------------
// Demo: a projection made in the browser
// ---------------------------------------------------------------------------
