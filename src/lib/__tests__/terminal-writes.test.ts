import { describe, expect, test } from "bun:test";
import { complete, parseMacro, tokenize, type ShellPlayer, type ShellWorld } from "../terminal";
import { nameOne, parseWriteLine, planBench, planStart, planSwap, sameMoves, splitNames } from "../terminal-writes";
import { slotName } from "../lineup-editor";
import { demoBoard } from "../week-demo";

const board = demoBoard();
const shell = (name: string, where: ShellPlayer["where"] = "roster"): ShellPlayer => {
  const p = board.players.find((x) => x.name === name);
  return { name, team: p?.team ?? null, pos: null, nbaId: null, espnId: p?.player_id ?? null, where };
};
const roster = board.players.map((p) => shell(p.name));
const fas: ShellPlayer[] = [
  { name: "Victor Wembanyama", team: "SAS", pos: "C", nbaId: 1641705, espnId: 9001, where: "fa" },
  { name: "Dyson Daniels", team: "ATL", pos: "PG/SG", nbaId: 1630700, espnId: 9002, where: "fa" },
];
const slotOf = (moves: Array<{ player_id: number; to_slot_id: number }>, name: string) =>
  slotName(moves.find((m) => m.player_id === shell(name).espnId)!.to_slot_id);

describe("parseMacro", () => {
  test("reads a macro and its count, capped", () => {
    expect(parseMacro("@worst")).toEqual({ name: "worst", n: null, word: "@worst" });
    expect(parseMacro("@fa:5")?.n).toBe(5);
    expect(parseMacro("@fa")?.n).toBe(10);
    expect(parseMacro("@fa:99")?.n).toBe(25);
  });
  test("an unknown word, or a count on a macro that takes none, is no macro", () => {
    expect(parseMacro("@nope")).toBeNull();
    expect(parseMacro("@worst:2")).toBeNull();
    expect(parseMacro("worst")).toBeNull();
  });
});

describe("parseWriteLine", () => {
  test("takes flags out and keeps a run of words together", () => {
    const line = parseWriteLine(["josh", "hart", "derrick", "white", "-y"]);
    expect(line.flags).toEqual({ yes: true, dry: false });
    expect(line.main).toEqual([{ kind: "words", words: ["josh", "hart", "derrick", "white"] }]);
    expect(line.drop).toBeNull();
  });
  test("splits an add at drop, a macro on its own", () => {
    const line = parseWriteLine(["dyson", "daniels", "drop", "@worst", "--dry"], true);
    expect(line.flags.dry).toBe(true);
    expect(line.main).toEqual([{ kind: "words", words: ["dyson", "daniels"] }]);
    expect(line.drop).toEqual([{ kind: "macro", macro: { name: "worst", n: null, word: "@worst" } }]);
  });
  test("a quoted name stays one segment; unknown flags and macros are kept for the error", () => {
    const line = parseWriteLine(["Josh Hart", "white", "--force", "@nope"]);
    expect(line.main).toEqual([
      { kind: "words", words: ["Josh Hart"] },
      { kind: "words", words: ["white"] },
    ]);
    expect(line.unknown).toEqual(["--force", "@nope"]);
  });
  test("drop is a player's word in a command that has no drop", () => {
    expect(parseWriteLine(["drop", "x"]).main).toEqual([{ kind: "words", words: ["drop", "x"] }]);
  });
});

describe("naming players", () => {
  test("one name: the same name, or the only match", () => {
    expect(nameOne(roster, "maxey", "player")).toEqual({ player: shell("Tyrese Maxey") });
    const many = nameOne(roster, "jalen", "player");
    expect("error" in many && many.many?.length).toBe(2);
    expect(nameOne(roster, "wemby", "player of yours")).toEqual({ error: 'no player of yours named "wemby"' });
  });
  test("two names in one run split where each side names one player", () => {
    expect(splitNames(["maxey", "white"], roster, 2, "player")).toEqual({ players: [shell("Tyrese Maxey"), shell("Derrick White")] });
    expect(splitNames(["josh", "hart", "derrick", "white"], roster, 2, "player")).toEqual({ players: [shell("Josh Hart"), shell("Derrick White")] });
    expect(splitNames(["jalen", "johnson", "white"], roster, 2, "player")).toEqual({ players: [shell("Jalen Johnson"), shell("Derrick White")] });
  });
  test("two names that don't split into two players say so", () => {
    expect(splitNames(["maxey"], roster, 2, "player")).toEqual({ error: "name two players" });
    expect(splitNames(["maxey", "wemby"], roster, 2, "player")).toEqual({ error: 'couldn\'t find two players in "maxey wemby"' });
    const unsure = splitNames(["jalen", "white"], roster, 2, "player");
    expect("error" in unsure && unsure.error).toBe('"jalen" could be 2 players: ⇥ picks one');
  });
});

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

describe("Tab on a write", () => {
  const world: ShellWorld = { teams: [], selected: null, daysOf: () => null };
  const commands = [
    { name: "swap", arg: "roster" as const, note: "" },
    { name: "add", arg: "add" as const, note: "" },
    { name: "ls", arg: "path" as const, note: "" },
  ];
  const players = [...roster, ...fas];
  const run = (line: string, macroPicks?: (w: string) => Array<{ value: string; label: string }> | null) =>
    complete({ line, commands, world, cwd: [], players, macroPicks });

  test("the second name completes after a whole first one", () => {
    const c = run("swap Josh Hart der");
    expect(c?.start).toBe("swap Josh Hart ".length);
    expect(c?.candidates.map((x) => x.value)).toEqual(["Derrick White "]);
  });
  test("a loose first word doesn't hold the second back: the fewest last words that name someone", () => {
    const c = run("swap maxey wh");
    expect(c?.start).toBe("swap maxey ".length);
    expect(c?.candidates[0].label).toBe("Derrick White");
  });
  test("an add names free agents, then yours after drop", () => {
    expect(run("add wem")?.candidates.map((x) => x.label)).toEqual(["Victor Wembanyama"]);
    expect(run("add Victor Wembanyama drop kes")?.candidates.map((x) => x.label)).toEqual(["Walker Kessler"]);
    expect(run("swap wem")).toBeNull();
  });
  test("flags and macro names complete; a whole macro walks its players", () => {
    expect(run("swap maxey white --d")?.candidates.map((x) => x.value)).toEqual(["--dry "]);
    expect(run("add @f")?.candidates.map((x) => x.value)).toEqual(["@fa"]);
    const picks = run("add @fa:2", (w) => (w === "@fa:2" ? fas.map((p) => ({ value: `${p.name} `, label: p.name })) : null));
    expect(picks?.start).toBe(4);
    expect(picks?.candidates.map((x) => x.label)).toEqual(["Victor Wembanyama", "Dyson Daniels"]);
  });
  test("ls takes macro names too, and never a macro's players", () => {
    expect(run("ls @o")?.candidates.map((x) => x.value)).toEqual(["@out", "@opp"]);
    expect(run("ls @fa:2", () => [{ value: "Victor Wembanyama ", label: "Victor Wembanyama" }])).toBeNull();
  });
  test("an apostrophe inside a name is a letter, so a name Tab put there reads back whole", () => {
    expect(tokenize("drop De'Aaron Fox --dry")).toEqual(["drop", "De'Aaron", "Fox", "--dry"]);
    expect(tokenize(`dime what's 'the move'`)).toEqual(["dime", "what's", "the move"]);
  });
});
