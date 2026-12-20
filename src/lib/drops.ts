/**
 * Dropping a player on his own, made now: the boards as they stand once he is
 * gone, the staged moves that leave with him, and why he can't be dropped.
 *
 * A drop is staged in the tray's today column beside the lineup moves and the
 * add / drop. The lineup moves are staged on the boards as they will stand
 * after the drops, so the spot a dropped player leaves can be filled; each
 * request to ESPN is still pinned to the board ESPN holds. The server stays
 * authoritative (`backend/services/roster_transaction_service.py`); these
 * gates mirror its refusals so the desk can say why before it asks.
 */
import { unstage, type Staged } from "./lineup-editor";
import { writeBlockedCopy, type LineupState } from "@/types/lineup-editor";

/** A staged drop: the player (ESPN id) and the first day (index) he is gone. */
export interface DropLeave {
  id: number;
  from: number;
}

/**
 * Each day's board with the players dropped by then left out. The same array
 * when nothing is dropped, and the same board for a day nobody leaves, so a
 * grid built on them rebuilds only where a drop changes something.
 */
export function withoutDropped(
  boards: ReadonlyArray<LineupState | undefined>,
  leaves: ReadonlyArray<DropLeave>
): ReadonlyArray<LineupState | undefined> {
  if (leaves.length === 0) return boards;
  return boards.map((b, day) => {
    if (!b) return b;
    const gone = new Set(leaves.filter((x) => day >= x.from).map((x) => x.id));
    if (!b.players.some((p) => gone.has(p.player_id))) return b;
    return { ...b, players: b.players.filter((p) => !gone.has(p.player_id)) };
  });
}

/**
 * Take a player's staged moves back on every day from `from` (the first day he
 * is gone) on, each with the swap it made (`unstage`): dropped, he can't move,
 * and whoever swapped with him would stay moved for nothing. Days before it he
 * still plays (dropped after today's first tip, he plays out today), so their
 * moves stay. `boards` are the ones the staging was made on. The same object
 * when he had nothing staged.
 */
export function unstageEverywhere(
  boards: ReadonlyArray<LineupState | undefined>,
  stagedByDay: Readonly<Record<number, Staged>>,
  playerId: number,
  from = 0
): Record<number, Staged> {
  let out: Record<number, Staged> | null = null;
  for (const [key, staged] of Object.entries(stagedByDay)) {
    const day = Number(key);
    const b = boards[day];
    if (!b || day < from) continue;
    const next = unstage(b, staged, playerId);
    if (next === staged) continue;
    out ??= { ...stagedByDay };
    out[day] = next;
  }
  return out ?? stagedByDay;
}

export interface DropBlockedInput {
  player: { id: number; name: string };
  /** Today's board as ESPN holds it (no staged drops applied); null when there is none. */
  board: LineupState | null | undefined;
  /** The players the team's active stream lanes hold their spots with. */
  laneHolders: ReadonlySet<number>;
  /** The players the user protected (the roster lock): never dropped. */
  protectedIds?: ReadonlySet<number>;
  /** A pending scheduled pickup that already drops him: its add's name and its day's. */
  scheduled: { add: string; day: string } | null;
  /** The add / drop staged in the tray already drops him. */
  pinnedDrops: boolean;
  /** The demo writes to nothing, so ESPN's write gate doesn't apply. */
  demo: boolean;
  /**
   * Past today's first tip ESPN takes a drop made now off tomorrow's roster, and he plays out
   * today: today's lock doesn't hold it (James, 2026-10-23), and the drop is checked against
   * `tomorrow`, that day's board when read (a player added after the tip is only on it).
   */
  afterTip?: boolean;
  tomorrow?: LineupState | null;
}

/**
 * Why this player can't be dropped now, as a sentence for the menu (and the
 * tray, once staged) — or null when he can. The server refuses the same cases:
 * a protected player (`drop_protected`), a locked player before today's first tip
 * (`drop_locked`), a lane holder (`drop_is_lane_holder`) and a player a scheduled pickup
 * drops (`drop_is_scheduled`).
 */
export function dropBlockedReason({
  player,
  board,
  laneHolders,
  protectedIds,
  scheduled,
  pinnedDrops,
  demo,
  afterTip = false,
  tomorrow = null,
}: DropBlockedInput): string | null {
  if (!board) return "Dropping from here needs an ESPN team.";
  if (!demo && !board.can_write) return writeBlockedCopy(board.write_blocked_reason);
  const roster = afterTip && tomorrow ? tomorrow : board;
  const onBoard = roster.players.find((p) => p.player_id === player.id);
  if (!onBoard) return `${player.name} isn't on ${roster === board ? "today's" : "tomorrow's"} ESPN roster.`;
  if (protectedIds?.has(player.id)) return `${player.name} is protected: unprotect him to drop him.`;
  if (onBoard.locked && !afterTip) {
    return onBoard.game_started
      ? `${player.name} is locked until tomorrow: his game has started.`
      : `${player.name} is locked on ESPN today.`;
  }
  if (laneHolders.has(player.id)) return "A stream lane is streaming his spot: stop it to drop him.";
  if (scheduled) {
    return `${player.name} is already being dropped for ${scheduled.add} on ${scheduled.day}: cancel that pickup to drop him now.`;
  }
  if (pinnedDrops) return "The add staged in the tray already drops him.";
  return null;
}

/** An add, with the drop it rides on, as the tray and the terminal check it before asking ESPN. */
export interface AddDropCheck {
  /** Today's board as ESPN holds it: what an add made now is pinned to. */
  today: LineupState | null;
  /** The day it is scheduled for; null when it is made now. */
  from: number | null;
  /** Today's first tip has passed: an add made now counts from tomorrow. */
  afterTip: boolean;
  add: { id: number; name: string; waivers: boolean };
  /** Who leaves: the player it replaces (or the staged drop it rides on); null into an open spot. */
  out: { id: number; name: string } | null;
  protectedIds: ReadonlySet<number>;
  laneHolders: ReadonlySet<number>;
  /** The team's pickups still to be made. */
  pending: ReadonlyArray<{ add: { player_id: number; name: string }; drop?: { player_id: number } | null; nba_date: string }>;
  /** "Thu", for a pickup's day. */
  dayLabel: (date: string) => string;
  /** Open roster spots on `today` (`rosterRoom`). */
  room: number;
  demo: boolean;
}

/**
 * Why this add / drop can't be made (or scheduled), or null when it can. Locks and waivers on a
 * later day are the server's to wait out when the day comes; made now, a player locked on today's
 * roster holds it until his game ends, unless today's first tip has passed (he leaves tomorrow).
 */
export function addDropBlockedReason(c: AddDropCheck): string | null {
  const { today, from, out, add } = c;
  if (!today) return from != null ? "Scheduling a pickup needs an ESPN team." : "Add and drop from here need an ESPN team.";
  const dup = from != null ? c.pending.find((p) => p.add.player_id === add.id) : undefined;
  const already = out ? c.pending.find((p) => p.drop?.player_id === out.id) : undefined;
  if (out && c.protectedIds.has(out.id)) return `${out.name} is protected: unprotect him to drop him.`;
  if (dup) return `${add.name} is already scheduled for ${c.dayLabel(dup.nba_date)}.`;
  if (already && out) return `${out.name} is already being dropped for ${already.add.name} on ${c.dayLabel(already.nba_date)}.`;
  if (out && c.laneHolders.has(out.id)) return "A stream lane is streaming his spot: stop it to drop him.";
  if (from == null && !c.afterTip && out) {
    const on = today.players.find((p) => p.player_id === out.id);
    // Before today's first tip a move now is today's, and he is only on a later day's roster.
    if (!on) return `${out.name} isn't on today's roster.`;
    // After today's first tip he leaves tomorrow, so his game tonight doesn't hold the add.
    if (on.locked) return `${out.name} is locked until his game ends.`;
  }
  if (from == null && add.waivers) return `${add.name} is on waivers.`;
  if (!c.demo && !today.can_write) return writeBlockedCopy(today.write_blocked_reason);
  if (!out && c.room === 0) return "Your roster is full: pick someone to drop.";
  return null;
}
