import { describe, expect, test } from "bun:test";
import { misfit, sampleMove } from "@cv/core/desks/week/brought";
import type { DailyAction, DailyActionKind } from "@cv/core/types/daily-actions";

const [BE, UT] = [12, 11];
const [WEMBY, DANIELS, HART, JOE] = [1, 2, 3, 4];
const move = (player_id: number, from_slot_id: number, to_slot_id: number) => ({ player_id, from_slot_id, to_slot_id });
const actionOf = (kind: DailyActionKind, moves: object[], transaction: object | null = null) => ({ id: `${kind}:1`, kind, title: kind, moves, transaction, blocked_reason: null }) as unknown as DailyAction;

const SWAP = actionOf("start", [move(DANIELS, BE, UT), move(HART, UT, BE)]);
const PICKUP = actionOf("add_drop", [], { pickup: { player_id: JOE }, drop_player_id: HART });
const at = (player_id: number, lineup_slot_id: number, locked = false) => ({ player_id, lineup_slot_id, locked });
const board = (...players: ReturnType<typeof at>[]) => ({ scoring_period_id: 40, players });
const NOW = board(at(WEMBY, 4), at(DANIELS, BE), at(HART, UT));

describe("a move brought to Week from Home", () => {
  test("fits the lineup it was made for", () => {
    expect(misfit({ action: SWAP, period: 40 }, NOW)).toBeNull();
    expect(misfit({ action: PICKUP, period: 40 }, NOW)).toBeNull();
    expect(misfit({ action: SWAP, period: null }, NOW)).toBeNull();
  });
  test("not another day's, nor one the lineup has moved on from", () => {
    expect(misfit({ action: SWAP, period: 39 }, NOW)).toContain("another day");
    expect(misfit({ action: SWAP, period: 40 }, null)).toContain("Today");
    expect(misfit({ action: SWAP, period: 40 }, board(at(DANIELS, UT), at(HART, BE)))).toContain("changed");
    expect(misfit({ action: SWAP, period: 40 }, board(at(DANIELS, BE)))).toContain("changed");
  });
  test("not once one of its games has started", () => {
    expect(misfit({ action: SWAP, period: 40 }, board(at(DANIELS, BE), at(HART, UT, true)))).toContain("locked");
  });
  test("not a pickup already made, nor one whose drop is gone", () => {
    expect(misfit({ action: PICKUP, period: 40 }, board(at(HART, UT), at(JOE, BE)))).toContain("changed");
    expect(misfit({ action: PICKUP, period: 40 }, board(at(WEMBY, 4)))).toContain("changed");
  });
  test("the sample Home's stands for the sample week's own of its kind", () => {
    const scratch = { id: "scratch:9", kind: "scratch" as const, title: "" };
    expect(sampleMove([PICKUP, SWAP], scratch)).toBe(SWAP);
    expect(sampleMove([PICKUP, SWAP], { ...scratch, kind: "add" })).toBe(PICKUP);
    expect(sampleMove([], scratch)).toBeNull();
  });
});
