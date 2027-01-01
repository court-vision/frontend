/**
 * A move brought to the Week desk from the Home desk: which of today's rows it is, what the
 * desk does with it on arrival, and whether the trip is still only that (Home, staged, sent),
 * in which case sending it leads back to Home. Pure.
 */
import { isTransactionAction, type RowButton } from "@cv/core/lib/daily-actions";
import type { DailyAction, DailyActionKind } from "@cv/core/types/daily-actions";

/** A move named on another desk: enough for the Week desk to find its own row for it. */
export interface BroughtMove {
  id: string;
  kind: DailyActionKind;
  /** The row's own sentence, for telling the user what became of it. */
  title: string;
  /** All of it and ESPN's day it is for, for a Week that doesn't read today's moves itself (the phone app's). */
  whole?: { action: DailyAction; period: number | null };
}

interface Row {
  action: DailyAction;
  button: RowButton;
}

const canStage = (r: Row) => r.button.intent === "stage" && !r.button.disabled;

/**
 * Today's row for a brought move: the one with its id (ids are stable within a board). The
 * demo's Home teams are sample rows of their own, so there the Week demo stands in its nearest
 * move still to stage: one of the same kind (a start for a scratch, which is one), else of the
 * same sort (a lineup move, or an add), else any.
 */
export function broughtRow<R extends Row>(rows: readonly R[], move: BroughtMove, demo: boolean): R | null {
  const own = rows.find((r) => r.action.id === move.id);
  if (own || !demo) return own ?? null;
  const kind = move.kind === "scratch" ? "start" : move.kind;
  const add = kind === "add" || kind === "add_drop";
  const open = rows.filter(canStage);
  return open.find((r) => r.action.kind === kind) ?? open.find((r) => isTransactionAction(r.action) === add) ?? open[0] ?? null;
}

/**
 * What the desk does with a brought move once today's moves are read: stage its row; nothing,
 * it is staged already; or say why it can't be (`gone`: the lineup changed since Home read it
 * and the move is no longer one of today's; `cannot`: the row is there and can't be staged).
 */
export type Arrival<R> = { do: "stage"; row: R } | { do: "nothing"; row: R } | { do: "tell"; why: "gone" | "cannot"; reason: string | null };

export function arrivalOf<R extends Row>(rows: readonly R[], move: BroughtMove, demo: boolean): Arrival<R> {
  const row = broughtRow(rows, move, demo);
  if (!row) return { do: "tell", why: "gone", reason: null };
  if (canStage(row)) return { do: "stage", row };
  if (row.button.intent === "unstage") return { do: "nothing", row };
  return { do: "tell", why: "cannot", reason: row.button.reason };
}

/** Keys that only move focus or modify another key: pressing one is not doing something else on the desk. */
const PASSING_KEYS = new Set(["Tab", "Shift", "Control", "Alt", "Meta", "CapsLock"]);

/**
 * Whether a press or a key on the Week desk is something other than sending what was brought.
 * Everything in the tray belongs to the trip (confirming a day, the slider, Send, taking the
 * move back); a press or a key anywhere else means the user is doing more here, and the desk
 * stays put after the send.
 */
export function leavesTrip(e: { type: string; key?: string; target: unknown }): boolean {
  if (e.type === "keydown" && PASSING_KEYS.has(e.key ?? "")) return false;
  const el = e.target as { closest?: (selector: string) => unknown } | null;
  return !el?.closest?.("[data-tray]");
}

/**
 * What the desk does when a send has run to its end, with a move from Home in it. `clean`: every
 * write the send set out to make was made (none refused, none put off, none dropped unsent because
 * the roster had moved on ESPN). `home`: the move is sent and nothing waits, and nothing else was
 * done here, so the desk goes back to Home. `over`: the tray is empty but the desk stays, because
 * more was done here or the move was dropped unsent and the user has a board to look at. `wait`:
 * something is still in the tray (a refused day kept for a retry), so the trip goes on.
 */
export function afterSend(trip: { staged: boolean; alone: boolean } | null, send: { clean: boolean }, trayEmpty: boolean): "home" | "over" | "wait" {
  if (!trip?.staged || !trayEmpty) return "wait";
  return send.clean && trip.alone ? "home" : "over";
}
