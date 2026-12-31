import type { MoveRole } from "@cv/core/types/week-desk";

export interface TrayMove {
  playerId: number;
  name: string;
  from: number;
  to: number;
  role: MoveRole;
}

export interface SwapTiming {
  /** null: made now. */
  day: number | null;
  label: string;
  delta: number;
}

/** The add / drop staged in a day's column: made now (today's column) or scheduled for that day. */
export interface TraySwap {
  add: { id: number; name: string; team: string; games: string };
  /**
   * Who is dropped; null for an add into an open roster spot. `staged`: a drop
   * staged on its own that the add rides on (it fills the spot he frees), which
   * its × takes back.
   */
  drop: { id: number; name: string; staged?: boolean } | null;
  /** The day it is scheduled for; null: made now. */
  from: number | null;
  /** When it could be made: now, or before one of his later game days, with what each does to the week. */
  timings: SwapTiming[];
  /** When the server makes a scheduled one, in words. */
  timing: string | null;
}

/** A day's column in the tray. */
export interface TrayDay {
  day: number;
  /** "Thu" */
  dow: string;
  /** "11/12" */
  date: string;
  moves: TrayMove[];
  /** Players dropped on their own, made now (today's column). */
  drops: Array<{ id: number; name: string }>;
  /** When those drops count, in words, once today's first tip has passed (they play out today). */
  dropsTiming?: string | null;
  swap: TraySwap | null;
  /** What this day's moves add to the week. */
  delta: number;
  /** Why ESPN would refuse them as they stand: the day can't be confirmed. */
  problems: string[];
  /** Why the last send of this day failed. */
  error: string | null;
}
