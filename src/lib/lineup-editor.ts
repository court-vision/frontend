/**
 * The lineup slots' names and the few lineup rules the app still keeps:
 * how staged moves become the moves a send carries (`diff`), what kind of
 * move each is, and the fresh board a ROSTER_STALE refusal hands back. Which
 * moves are legal is the server's answer (the Week desk's and the
 * terminal's), never worked out here.
 *
 * `Staged` holds only the players whose slot differs from the board the
 * server sent, keyed by ESPN player id.
 */
import { toApiError } from "./api-error";
import type { LineupMove, LineupState } from "@/types/lineup-editor";

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

export const SLOT_NAMES: Readonly<Record<number, string>> = {
  0: "PG",
  1: "SG",
  2: "SF",
  3: "PF",
  4: "C",
  5: "G",
  6: "F",
  7: "SG/SF",
  8: "G/F",
  9: "PF/C",
  10: "F/C",
  11: "UT",
  12: "BE",
  13: "IR",
};

export const BENCH_SLOT_ID = 12;
export const IR_SLOT_ID = 13;

export function slotName(id: number): string {
  return SLOT_NAMES[id] ?? `Slot ${id}`;
}

export function isActiveSlot(id: number): boolean {
  return id >= 0 && id <= 11;
}

// ---------------------------------------------------------------------------
// Staging model
// ---------------------------------------------------------------------------

/** player_id → slot_id, only for players whose slot differs from the server board. */
export type Staged = Record<number, number>;

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

export type MoveRole = "start" | "bench" | "shift";

/** start: bench → active; bench: anything → bench; shift: the rest (active ↔ active, IR moves). */
export function moveRole(move: Pick<LineupMove, "from_slot_id" | "to_slot_id">): MoveRole {
  if (move.from_slot_id === BENCH_SLOT_ID && isActiveSlot(move.to_slot_id)) return "start";
  if (move.to_slot_id === BENCH_SLOT_ID) return "bench";
  return "shift";
}

const ROLE_ORDER: Record<MoveRole, number> = { start: 0, shift: 1, bench: 2 };

/**
 * The moves to send: `from_slot_id` is the server slot, `to_slot_id` the
 * staged one. Starts come before shifts before benchings, and the two halves
 * of a swap are kept adjacent (the start first).
 */
export function diff(state: LineupState, staged: Staged): LineupMove[] {
  const moves: LineupMove[] = [];
  for (const p of state.players) {
    const to = staged[p.player_id];
    if (to !== undefined && to !== p.lineup_slot_id) {
      moves.push({ player_id: p.player_id, from_slot_id: p.lineup_slot_id, to_slot_id: to });
    }
  }
  const sorted = [...moves].sort((a, b) => ROLE_ORDER[moveRole(a)] - ROLE_ORDER[moveRole(b)]);

  const out: LineupMove[] = [];
  const emitted = new Set<number>();
  for (const m of sorted) {
    if (emitted.has(m.player_id)) continue;
    out.push(m);
    emitted.add(m.player_id);
    const partner = sorted.find(
      (o) =>
        !emitted.has(o.player_id) &&
        o.from_slot_id === m.to_slot_id &&
        o.to_slot_id === m.from_slot_id
    );
    if (partner) {
      out.push(partner);
      emitted.add(partner.player_id);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stale boards
// ---------------------------------------------------------------------------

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
