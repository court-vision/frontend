/**
 * What a lineup write (`swap`, `start`, `bench`) moves on a day's board, with no React in it. The
 * terminal's shell (Rust) names the players and asks the page for a plan; the rules an add or a drop
 * must pass are the Week desk's own (`drops.ts`).
 */
import {
  BENCH_SLOT_ID,
  IR_SLOT_ID,
  diff,
  eligibleTargets,
  isActiveSlot,
  isInjured,
  occupants,
  playerIndex,
  slotCapacity,
  slotName,
  stage,
  validateStaged,
  type Staged,
} from "@/lib/lineup-editor";
import type { LineupMove, LineupState } from "@/types/lineup-editor";

/** A player as a plan names him. */
type Named = { name: string; espnId: number | null };

/** What a lineup command moves on the day: the staging and the moves it sends, or why it can't. */
export type LineupPlan = { staged: Staged; moves: LineupMove[] } | { error: string };

function checked(board: LineupState, staged: Staged): LineupPlan {
  const errors = validateStaged(board, staged);
  if (errors.length) return { error: errors[0].message };
  const moves = diff(board, staged);
  return moves.length ? { staged, moves } : { error: "nothing to change" };
}

const moveKey = (m: LineupMove) => `${m.player_id}:${m.from_slot_id}:${m.to_slot_id}`;

/** The same moves, in any order: a send checks the board still gives what the plan printed. */
export function sameMoves(a: LineupMove[], b: LineupMove[]): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(moveKey));
  return b.every((m) => keys.has(moveKey(m)));
}

const notOn = (name: string) => ({ error: `${name} isn't on that day's roster` });

/** `swap a b`: each takes the other's spot. */
export function planSwap(board: LineupState, a: Named, b: Named): LineupPlan {
  const byId = playerIndex(board);
  const pa = a.espnId != null ? byId.get(a.espnId) : undefined;
  const pb = b.espnId != null ? byId.get(b.espnId) : undefined;
  if (!pa) return notOn(a.name);
  if (!pb) return notOn(b.name);
  if (pa.player_id === pb.player_id) return { error: "name two different players" };
  if (pa.lineup_slot_id === pb.lineup_slot_id) {
    return { error: `${pa.name} and ${pb.name} are both at ${slotName(pa.lineup_slot_id)}: nothing to swap` };
  }
  return checked(board, { [pa.player_id]: pb.lineup_slot_id, [pb.player_id]: pa.lineup_slot_id });
}

/** `bench p`: to the bench. */
export function planBench(board: LineupState, p: Named): LineupPlan {
  const lp = p.espnId != null ? playerIndex(board).get(p.espnId) : undefined;
  if (!lp) return notOn(p.name);
  if (lp.lineup_slot_id === BENCH_SLOT_ID) return { error: `${lp.name} is on the bench already` };
  return checked(board, { [lp.player_id]: BENCH_SLOT_ID });
}

/**
 * `start p`: into the first open spot he can play (PG before G before UT), or else in place of a
 * starter with no game that day. A starter who plays stays: that's a `swap` to choose.
 */
export function planStart(board: LineupState, p: Named): LineupPlan {
  const lp = p.espnId != null ? playerIndex(board).get(p.espnId) : undefined;
  if (!lp) return notOn(p.name);
  if (isActiveSlot(lp.lineup_slot_id)) return { error: `${lp.name} starts at ${slotName(lp.lineup_slot_id)} already` };
  if (lp.locked) return { error: `${lp.name} is locked${lp.game_started ? " (game started)" : ""}` };
  const targets = eligibleTargets(board, {}, lp.player_id).filter(isActiveSlot);
  // Each candidate is checked as ESPN would (a full roster can't take an IR player into an open
  // spot, say); one that fails gives way to the next, and the first reason is kept for the end.
  const refusals: string[] = [];
  const tryPlan = (staged: Staged): LineupPlan | null => {
    const plan = checked(board, staged);
    if ("error" in plan) {
      refusals.push(plan.error);
      return null;
    }
    return plan;
  };
  for (const slot of targets) {
    if (occupants(board, {}, slot).length >= slotCapacity(board, slot)) continue;
    const plan = tryPlan(stage(board, {}, lp.player_id, slot));
    if (plan) return plan;
  }
  // A full slot: a starter there with no game, or ruled out of it, makes way (and takes his spot).
  for (const slot of targets) {
    for (const o of occupants(board, {}, slot)) {
      const idle = !o.locked && (!o.has_game_today || (o.injury_status ?? "").toUpperCase() === "OUT");
      if (!idle || (lp.lineup_slot_id === IR_SLOT_ID && !isInjured(o))) continue;
      const plan = tryPlan({ [lp.player_id]: slot, [o.player_id]: lp.lineup_slot_id });
      if (plan) return plan;
    }
  }
  if (refusals.length) return { error: refusals[0] };
  const last = lp.name.split(" ").slice(-1)[0]?.toLowerCase() ?? "";
  return { error: `no open spot ${lp.name} can play, and every starter there plays tonight: swap ${last} <starter>` };
}
