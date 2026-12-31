import { describe, expect, test } from "bun:test";
import { rowButton, type RowButton } from "@cv/core/lib/daily-actions";
import { afterSend, arrivalOf, broughtRow, leavesTrip, type BroughtMove } from "@cv/core/lib/week-trip";
import { useWeekStage } from "@cv/core/stores/useWeekStage";
import type { DailyAction, DailyActionKind } from "@cv/core/types/daily-actions";

const BE = 12, UT = 11;

function action(kind: DailyActionKind, pid: number, extra: Partial<DailyAction> = {}): DailyAction {
  const lineup = kind !== "add" && kind !== "add_drop";
  return {
    id: `${kind}:${pid}`,
    kind,
    title: `${kind} ${pid}`,
    player: { player_id: pid, name: `P${pid}` },
    moves: lineup ? [{ player_id: pid, name: `P${pid}`, from_slot_id: BE, from_slot: "BE", to_slot_id: UT, to_slot: "UT", role: "start" }] : [],
    transaction: lineup ? null : { pickup: { player_id: pid }, drop_player_id: null },
    ...extra,
  } as DailyAction;
}

interface Row {
  action: DailyAction;
  button: RowButton;
}
const row = (a: DailyAction, opts: { staged?: boolean; cannot?: string | null } = {}): Row => ({
  action: a,
  button: rowButton(a, { staged: opts.staged ?? false, cannot: opts.cannot ?? null }),
});
const brought = (a: DailyAction): BroughtMove => ({ id: a.id, kind: a.kind, title: a.title });

const START = action("start", 11);
const IR_IN = action("ir_in", 8);
const SWAP = action("add_drop", 99);
const BLOCKED = action("ir_out", 15, { moves: [], blocked_reason: "roster_full" });

describe("the row a move from Home is on the Week desk", () => {
  const rows = [row(IR_IN), row(START), row(SWAP)];
  test("is the one with its id", () => {
    expect(broughtRow(rows, brought(START), false)?.action).toBe(START);
    expect(broughtRow(rows, brought(SWAP), false)?.action).toBe(SWAP);
  });
  test("is none when the board has moved on and the move is not among today's", () => {
    expect(broughtRow(rows, brought(action("start", 12)), false)).toBeNull();
  });
  test("in the demo, whose Home teams have sample moves of their own, is the nearest still to stage: the same kind, then the same sort", () => {
    expect(broughtRow(rows, brought(action("ir_in", 7)), true)?.action).toBe(IR_IN);
    // A scratch is a start that can't wait
    expect(broughtRow(rows, brought(action("scratch", 7)), true)?.action).toBe(START);
    expect(broughtRow(rows, brought(action("ir_out", 7)), true)?.action).toBe(IR_IN);
    expect(broughtRow(rows, brought(action("add", 7)), true)?.action).toBe(SWAP);
    // No add left to stage: any move still open stands in
    expect(broughtRow([row(IR_IN), row(SWAP, { staged: true })], brought(action("add", 7)), true)?.action).toBe(IR_IN);
    expect(broughtRow([row(START, { staged: true })], brought(action("add", 7)), true)).toBeNull();
  });
  test("in the demo too, a move that is on the list is itself", () => {
    expect(broughtRow(rows, brought(SWAP), true)?.action).toBe(SWAP);
  });
});

describe("what the Week desk does with a move from Home", () => {
  test("stages its row", () => {
    expect(arrivalOf([row(START)], brought(START), false)).toEqual({ do: "stage", row: row(START) });
  });
  test("leaves a row that is staged already as it is", () => {
    expect(arrivalOf([row(START, { staged: true })], brought(START), false).do).toBe("nothing");
  });
  test("says so when the move is gone", () => {
    expect(arrivalOf([row(IR_IN)], brought(START), false)).toEqual({ do: "tell", why: "gone", reason: null });
    expect(arrivalOf([], brought(START), false)).toEqual({ do: "tell", why: "gone", reason: null });
  });
  test("says why when the row is there and can't be staged", () => {
    expect(arrivalOf([row(BLOCKED)], brought(BLOCKED), false)).toEqual({ do: "tell", why: "cannot", reason: "Roster full: drop a player first" });
    expect(arrivalOf([row(START, { cannot: "Today isn't on this week's grid" })], brought(START), false)).toEqual({
      do: "tell",
      why: "cannot",
      reason: "Today isn't on this week's grid",
    });
  });
});

describe("whether the user is still only sending what Home brought", () => {
  const inTray = { closest: (sel: string) => (sel === "[data-tray]" ? {} : null) };
  const elsewhere = { closest: () => null };
  test("a press or a key in the tray is the send itself", () => {
    expect(leavesTrip({ type: "pointerdown", target: inTray })).toBe(false);
    expect(leavesTrip({ type: "keydown", key: "ArrowRight", target: inTray })).toBe(false);
    expect(leavesTrip({ type: "keydown", key: "Enter", target: inTray })).toBe(false);
  });
  test("a press or a key anywhere else is something more", () => {
    expect(leavesTrip({ type: "pointerdown", target: elsewhere })).toBe(true);
    expect(leavesTrip({ type: "keydown", key: "p", target: elsewhere })).toBe(true);
    expect(leavesTrip({ type: "keydown", key: "Escape", target: elsewhere })).toBe(true);
    expect(leavesTrip({ type: "pointerdown", target: null })).toBe(true);
  });
  test("moving focus toward the tray, or holding a modifier, is not", () => {
    for (const key of ["Tab", "Shift", "Control", "Alt", "Meta"]) expect(leavesTrip({ type: "keydown", key, target: elsewhere })).toBe(false);
  });
});

describe("where the desk goes once a send is over", () => {
  const TRIP = { staged: true, alone: true };
  test("back to Home when the move was sent, nothing waits and nothing else was done", () => {
    expect(afterSend(TRIP, { clean: true }, true)).toBe("home");
  });
  test("nowhere when more was done on the desk", () => {
    expect(afterSend({ staged: true, alone: false }, { clean: true }, true)).toBe("over");
  });
  test("nowhere when the move was dropped unsent: an empty tray is not a move made", () => {
    // A pickup whose roster had moved on ESPN is taken out of the tray, and nothing was made
    expect(afterSend(TRIP, { clean: false }, true)).toBe("over");
    expect(afterSend({ staged: true, alone: false }, { clean: false }, true)).toBe("over");
  });
  test("the trip goes on while something is still in the tray: a refused day waits for its retry", () => {
    expect(afterSend(TRIP, { clean: false }, false)).toBe("wait");
    expect(afterSend(TRIP, { clean: true }, false)).toBe("wait");
  });
  test("a send with no move from Home in it changes nothing", () => {
    expect(afterSend(null, { clean: true }, true)).toBe("wait");
    expect(afterSend({ staged: false, alone: true }, { clean: true }, true)).toBe("wait");
  });
});

describe("the hand-off of a move to the Week desk", () => {
  const MOVE = brought(START);
  test("is taken once, by the team it is for", () => {
    useWeekStage.getState().put(25, MOVE, 1_000);
    expect(useWeekStage.getState().take(21, 2_000)).toBeNull();
    expect(useWeekStage.getState().take(null, 2_000)).toBeNull();
    expect(useWeekStage.getState().take(25, 2_000)).toEqual(MOVE);
    expect(useWeekStage.getState().take(25, 2_000)).toBeNull();
  });
  test("is dropped when the trip took too long to still be meant", () => {
    useWeekStage.getState().put(25, MOVE, 1_000);
    expect(useWeekStage.getState().take(25, 1_000 + 61_000)).toBeNull();
    expect(useWeekStage.getState().pending).toBeNull();
  });
  test("the demo's is taken by the demo's Week desk, and by no team", () => {
    useWeekStage.getState().put(null, MOVE, 1_000);
    expect(useWeekStage.getState().take(1, 2_000)).toBeNull();
    expect(useWeekStage.getState().take(null, 2_000)).toEqual(MOVE);
  });
  test("a newer move takes an older one's place", () => {
    useWeekStage.getState().put(25, MOVE, 1_000);
    useWeekStage.getState().put(25, brought(SWAP), 1_500);
    expect(useWeekStage.getState().take(25, 2_000)).toEqual(brought(SWAP));
  });
});
