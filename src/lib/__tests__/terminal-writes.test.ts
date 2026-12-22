import { describe, expect, test } from "bun:test";
import type { ShellPlayer } from "../terminal";
import { planBench, planStart, planSwap, sameMoves } from "../terminal-writes";
import { slotName } from "../lineup-editor";
import { demoBoard } from "../week-demo";

const board = demoBoard();
const shell = (name: string, where: ShellPlayer["where"] = "roster"): ShellPlayer => {
  const p = board.players.find((x) => x.name === name);
  return { name, team: p?.team ?? null, pos: null, nbaId: null, espnId: p?.player_id ?? null, where };
};
const fas: ShellPlayer[] = [
  { name: "Victor Wembanyama", team: "SAS", pos: "C", nbaId: 1641705, espnId: 9001, where: "fa" },
  { name: "Dyson Daniels", team: "ATL", pos: "PG/SG", nbaId: 1630700, espnId: 9002, where: "fa" },
];
const slotOf = (moves: Array<{ player_id: number; to_slot_id: number }>, name: string) =>
  slotName(moves.find((m) => m.player_id === shell(name).espnId)!.to_slot_id);

describe("lineup commands on a day's board", () => {
  test("swap: each takes the other's spot", () => {
    const plan = planSwap(board, shell("Tyrese Maxey"), shell("Derrick White"));
    if ("error" in plan) throw new Error(plan.error);
    expect(slotOf(plan.moves, "Derrick White")).toBe("PG");
    expect(slotOf(plan.moves, "Tyrese Maxey")).toBe("BE");
  });
  test("swap refuses what ESPN would: a locked player, an ineligible spot, two on the bench", () => {
    expect(planSwap(board, shell("Jalen Williams"), shell("Derrick White"))).toEqual({ error: "Jalen Williams is locked (game started)" });
    expect("error" in planSwap(board, shell("Tyrese Maxey"), shell("Walker Kessler"))).toBe(true);
    expect(planSwap(board, shell("Walker Kessler"), shell("Derrick White"))).toEqual({ error: "Walker Kessler and Derrick White are both at BE: nothing to swap" });
  });
  test("start: an open spot first, else a starter ruled out or with no game", () => {
    const plan = planStart(board, shell("Derrick White"));
    if ("error" in plan) throw new Error(plan.error);
    // Maxey is OUT at PG, the first spot White can play.
    expect(slotOf(plan.moves, "Derrick White")).toBe("PG");
    expect(slotOf(plan.moves, "Tyrese Maxey")).toBe("BE");
    expect(planStart(board, shell("Nikola Jokić"))).toEqual({ error: "Nikola Jokić starts at C already" });
  });
  test("bench: to the bench, unless locked or there already", () => {
    const plan = planBench(board, shell("Tyrese Maxey"));
    if ("error" in plan) throw new Error(plan.error);
    expect(slotOf(plan.moves, "Tyrese Maxey")).toBe("BE");
    expect(planBench(board, shell("Derrick White"))).toEqual({ error: "Derrick White is on the bench already" });
    expect(planBench(board, shell("Nikola Jokić"))).toEqual({ error: "Nikola Jokić is locked (game started)" });
  });
  test("a player not on the day's board is named", () => {
    expect(planBench(board, fas[0])).toEqual({ error: "Victor Wembanyama isn't on that day's roster" });
  });
  test("a send only goes out when the board still gives the printed moves", () => {
    const a = planSwap(board, shell("Tyrese Maxey"), shell("Derrick White"));
    const b = planSwap(board, shell("Derrick White"), shell("Tyrese Maxey"));
    if ("error" in a || "error" in b) throw new Error("swap failed");
    expect(sameMoves(a.moves, [...b.moves].reverse())).toBe(true);
    // Swapped on ESPN meanwhile: the same op now swaps them back, which the plan never showed.
    const back = a.moves.map((m) => ({ ...m, from_slot_id: m.to_slot_id, to_slot_id: m.from_slot_id }));
    expect(sameMoves(a.moves, back)).toBe(false);
    expect(sameMoves(a.moves, a.moves.slice(1))).toBe(false);
  });
});
