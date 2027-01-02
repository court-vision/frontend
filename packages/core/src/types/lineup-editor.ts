/**
 * Lineup board and lineup write types — shims over the generated
 * OpenAPI schemas (`bun run generate:api`), plus the user-facing copy for the
 * reasons a board is read-only.
 *
 * Slot ids are ESPN's, and mean what the board's `sport` says (packages/core/src/lib/sports).
 * `LineupPlayer.player_id` is the ESPN id (same id space as the matchup and
 * roster responses); `nba_player_id` is for headshots and Scout.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type LineupState = S["LineupState"];
export type LineupPlayer = S["LineupPlayer"];

/** Who goes where on one day, in a request for one or several. */
export type LineupDay = S["LineupDayReq"];
export type SendLineupsRequest = S["SendLineupsReq"];
export type SendLineupsData = S["SendLineupsData"];
/** How one day of a send went. */
export type DaySent = S["DaySent"];
export type LineupMoveResult = S["LineupMoveResult"];

/**
 * One reason a set of moves cannot be sent (backend `MoveErrorResp`). It only
 * ever travels inside a 422's `data.errors`, so the API's document has no
 * schema for it; the shape mirrors `backend/schemas/lineup_editor.py`.
 * `player_id` is null for slot-level errors (CAPACITY).
 */
export interface MoveError {
  player_id: number | null;
  code: MoveErrorCode | string;
  message: string;
}

export type MoveErrorCode =
  | "UNKNOWN_PLAYER"
  | "DUPLICATE_PLAYER"
  | "SAME_SLOT"
  | "STALE_SLOT"
  | "LOCKED"
  | "UNTOUCHABLE_SLOT"
  | "INELIGIBLE"
  | "CAPACITY"
  | "ROSTER_FULL";

export type WriteBlockedReason = NonNullable<LineupState["write_blocked_reason"]>;

/** Why the board is read-only, as a sentence the banner can show. */
export const WRITE_BLOCKED_COPY: Record<WriteBlockedReason, string> = {
  writes_disabled: "Lineup changes from Court Vision are switched off right now.",
  no_credentials: "Add your ESPN cookies in Account to edit your lineup here.",
  not_team_owner: "The stored ESPN login doesn't own this team.",
  no_scoring_period: "ESPN hasn't opened today's lineup yet.",
  provider_not_supported: "Lineup editing is available for ESPN teams.",
  sport_not_supported: "These lineups can only be looked at here for now, so make your changes on ESPN.",
  provider_read_only: "This Yahoo connection is read-only, so make lineup changes on Yahoo.",
  team_id_unresolved:
    "Couldn't match this team on ESPN — check the team name in Account.",
};

export function writeBlockedCopy(reason: string | null | undefined): string {
  return (
    (reason && WRITE_BLOCKED_COPY[reason as WriteBlockedReason]) ||
    "Lineup changes aren't available for this team right now."
  );
}
