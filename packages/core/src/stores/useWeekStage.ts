import { create } from "zustand";
import type { BroughtMove } from "@cv/core/lib/week-trip";

/** A move is only good for the trip to the Week desk: after this it is dropped unstaged. */
const STAGE_TTL_MS = 60_000;

interface WeekStage {
  pending: { teamId: number | null; move: BroughtMove; at: number } | null;
  /** A move picked outside the Week desk (a Home row), for the team it is on; null is the demo's team. */
  put: (teamId: number | null, move: BroughtMove, now?: number) => void;
  /** The move waiting for this team, handed over once; null when there is none or it is stale. */
  take: (teamId: number | null, now?: number) => BroughtMove | null;
}

/**
 * The hand-off of a move to the Week desk's tray from another desk: the desk puts it here and
 * opens the Week desk, which takes it and stages its own row for it. Nothing is sent by this:
 * the move waits in the tray like any other. Never stored: a reload drops it.
 */
export const useWeekStage = create<WeekStage>()((set, get) => ({
  pending: null,
  put: (teamId, move, now = Date.now()) => set({ pending: { teamId, move, at: now } }),
  take: (teamId, now = Date.now()) => {
    const p = get().pending;
    if (!p || p.teamId !== teamId) return null;
    set({ pending: null });
    return now - p.at <= STAGE_TTL_MS ? p.move : null;
  },
}));
