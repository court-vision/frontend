/**
 * Today's moves on the Week desk: row order, the one button each row gets, and
 * how a row reads on the strip. The server writes the row copy, stages a row
 * and says which rows are staged (`fantasy::desk::today` in the features repo).
 */
import type { LineupState } from "@cv/core/types/lineup-editor";
import type {
  DailyAction,
  DailyActionBlockedReason,
  DailyActionKind,
  DailyActionsData,
} from "@cv/core/types/daily-actions";

export const KIND_ORDER: Record<DailyActionKind, number> = {
  // A starter ruled out (our verdicts) and the bench player who takes his spot: first, it can't wait.
  scratch: -1,
  ir_out: 0,
  ir_in: 1,
  start: 2,
  add_drop: 3,
  add: 3,
};

/** The short word for a row's kind (the box's tag column). */
export const KIND_WORD: Record<DailyActionKind, string> = {
  scratch: "SCRATCH",
  start: "START",
  ir_in: "TO IR",
  ir_out: "OFF IR",
  add: "ADD",
  add_drop: "SWAP",
};

const NO_TIP = "99:99";

/** Kind order, then tip-off (unknown last), then name: the server's own order, so idempotent. */
export function sortActions(actions: readonly DailyAction[]): DailyAction[] {
  return [...actions].sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (a.game_time_et ?? NO_TIP).localeCompare(b.game_time_et ?? NO_TIP) ||
      a.player.name.localeCompare(b.player.name)
  );
}

function movesOf(a: DailyAction) {
  return a.moves ?? [];
}

/** A row that stages lineup moves (start, scratch, IR) and is not blocked. */
export function isLineupAction(a: DailyAction): boolean {
  return (a.kind === "start" || a.kind === "scratch" || a.kind === "ir_in" || a.kind === "ir_out") && movesOf(a).length > 0 && !a.blocked_reason;
}

/** A row that stages an add (and maybe a drop) into the desk's tray. */
export function isTransactionAction(a: DailyAction): boolean {
  return (a.kind === "add" || a.kind === "add_drop") && !!a.transaction;
}

export const ROW_BLOCKED_COPY: Record<DailyActionBlockedReason, string> = {
  roster_full: "Roster full: drop a player first",
};

export function rowBlockedCopy(a: DailyAction): string | null {
  if (!a.blocked_reason) return null;
  return ROW_BLOCKED_COPY[a.blocked_reason] ?? "Not available right now";
}

export type RowIntent = "stage" | "unstage" | "none";

export interface RowButton {
  label: "Stage" | "Staged" | "Blocked";
  intent: RowIntent;
  disabled: boolean;
  /** Why the button can't stage, for a hint; null when it can. */
  reason: string | null;
}

/**
 * The one button a row gets: Stage, or Staged (pressed again, it unstages).
 * Staging never sends anything: lineup moves wait in the tray, an add in the
 * dock. `cannot` is why the desk can't stage right now (no today on the grid,
 * rows computed against an older board).
 */
export function rowButton(a: DailyAction, opts: { staged: boolean; cannot: string | null }): RowButton {
  if (a.blocked_reason) return { label: "Blocked", intent: "none", disabled: true, reason: rowBlockedCopy(a) };
  if (!isLineupAction(a) && !isTransactionAction(a)) return { label: "Blocked", intent: "none", disabled: true, reason: null };
  if (opts.staged) return { label: "Staged", intent: "unstage", disabled: false, reason: null };
  return { label: "Stage", intent: "stage", disabled: opts.cannot != null, reason: opts.cannot };
}

/** The desk's board moved on since the rows were computed (another roster, or another day): a refetch is due. */
export function boardMismatch(
  data: Pick<DailyActionsData, "roster_version" | "scoring_period_id">,
  board: Pick<LineupState, "roster_version" | "scoring_period_id"> | null | undefined
): boolean {
  if (!board) return false;
  if (data.scoring_period_id != null && board.scoring_period_id != null && data.scoring_period_id !== board.scoring_period_id) return true;
  return !!data.roster_version && board.roster_version !== data.roster_version;
}

const SILENT_STREAMER_ERRORS = new Set(["day_mismatch", "value_kind_mismatch"]);

/**
 * A muted hint for why the list has no pickup: the league's adds are used up (the server leaves
 * the pickup out and says why, `adds_blocked`), or the free-agent search genuinely failed; the
 * day/scale guards stay silent.
 */
export function streamersHint(data: Pick<DailyActionsData, "streamers_error" | "adds_blocked">): string | null {
  const spent = data.adds_blocked;
  if (spent) return `No pickup today: ${spent.charAt(0).toLowerCase()}${spent.slice(1)}`;
  const err = data.streamers_error;
  if (!err || SILENT_STREAMER_ERRORS.has(err)) return null;
  return "Free agents unavailable: no pickup today";
}

/** What an empty list says; with the adds used up no free agent was weighed, so it doesn't say none beats your idle players. */
export function emptyMovesCopy(addsBlocked: boolean): string {
  return addsBlocked
    ? "Nothing to do: everyone who plays today starts, and IR is in order."
    : "Nothing to do: everyone who plays today starts, IR is in order, and no free agent beats your idle players.";
}

// ---------------------------------------------------------------------------
// The strip's line
// ---------------------------------------------------------------------------

const SUFFIXES = new Set(["JR", "JR.", "SR", "SR.", "II", "III", "IV", "V"]);

/** "Jaren Jackson Jr." → "Jackson": a surname for the strip, suffixes dropped. */
export function surname(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  while (parts.length > 1 && SUFFIXES.has(parts[parts.length - 1].toUpperCase())) parts.pop();
  return parts.length > 1 ? parts.slice(1).join(" ") : parts[0] ?? "";
}

/** The longest a line gets: the strip shares the tape with the week's numbers. */
export const LINE_MAX = 20;

/** How a row reads on the strip: a verb and surnames. */
export function moveLine(a: DailyAction): string {
  const who = surname(a.player.name);
  switch (a.kind) {
    case "start":
      return `Start ${who}`;
    case "scratch": {
      // "Hart for Brunson": who starts, for the player ruled out, when it fits the strip.
      const swap = a.counterpart ? `${who} for ${surname(a.counterpart.name)}` : "";
      return swap && [...swap].length <= LINE_MAX ? swap : `Start ${who}`;
    }
    case "ir_in":
      return `${who} to IR`;
    case "ir_out":
      return `${who} off IR`;
    case "add":
      return `Add ${who}`;
    case "add_drop": {
      // "Thompson for Murray" when it fits the strip; the pickup alone when it doesn't.
      const swap = a.counterpart ? `${who} for ${surname(a.counterpart.name)}` : "";
      return swap && [...swap].length <= LINE_MAX ? swap : `Add ${who}`;
    }
  }
}
