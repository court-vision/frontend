/**
 * A move brought whole from another screen (`BroughtMove.whole`), to a Week that doesn't read today's moves itself:
 * whether it still fits the team's lineup, which may have changed since that screen read it. Pure.
 */
import { broughtRow, type BroughtMove } from "@cv/core/lib/week-trip";
import { rowButton } from "@cv/core/lib/daily-actions";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { LineupState } from "@cv/core/types/lineup-editor";

type Board = Pick<LineupState, "scoring_period_id"> & { players: ReadonlyArray<Pick<LineupState["players"][number], "player_id" | "lineup_slot_id" | "locked">> };

/** Why a move can't be staged on today's lineup as it stands now; null when it can. */
export function misfit({ action, period }: NonNullable<BroughtMove["whole"]>, board: Board | null | undefined): string | null {
  if (!board) return "Today isn't one of this week's days.";
  const gone = "Your lineup changed since Home read it.";
  if (period != null && board.scoring_period_id != null && period !== board.scoring_period_id) return "It was for another day's lineup.";
  const on = new Map(board.players.map((p) => [p.player_id, p]));
  const moves = action.moves ?? [];
  if (moves.some((m) => on.get(m.player_id)?.lineup_slot_id !== m.from_slot_id)) return gone;
  if (moves.some((m) => on.get(m.player_id)!.locked)) return "A player in it is locked: his game has started.";
  const { transaction: add } = action;
  if (add && (on.has(add.pickup.player_id) || (add.drop_player_id != null && !on.has(add.drop_player_id)))) return gone;
  return null;
}

/** The sample week's own move for one brought from the sample Home, whose teams aren't the sample week's. */
export const sampleMove = (actions: readonly DailyAction[], move: BroughtMove): DailyAction | null =>
  broughtRow(actions.map((action) => ({ action, button: rowButton(action, { staged: false, cannot: null }) })), move, true)?.action ?? null;
