import { describe, expect, test } from "bun:test";
import {
  complete,
  fold,
  matchPlayers,
  pathText,
  placeOf,
  resolvePath,
  sharedStart,
  shellDays,
  shellTeams,
  slugify,
  tokenize,
  type ShellPlayer,
  type ShellWorld,
} from "../terminal";

const teams = shellTeams([
  { id: 25, name: "Lvl. 3 Goblins" },
  { id: 21, name: "yoyo mama" },
  { id: 30, name: "Scout" },
]);
const days = shellDays([
  { dow: "Mon", date: "2026-11-09", kind: "past" },
  { dow: "Tue", date: "2026-11-10", kind: "today" },
  { dow: "Wed", date: "2026-11-11", kind: "future" },
]);
const world: ShellWorld = { teams, selected: teams[0], daysOf: (id) => (id === 25 ? days : null) };

const players: ShellPlayer[] = [
  { name: "Jalen Williams", team: "OKC", pos: "SG", nbaId: 1, espnId: 11, where: "roster" },
  { name: "Jalen Johnson", team: "ATL", pos: "F", nbaId: 2, espnId: 12, where: "roster" },
  { name: "Jaren Jackson Jr.", team: "MEM", pos: "PF", nbaId: 3, espnId: 13, where: "roster" },
  { name: "Nikola Jokić", team: "DEN", pos: "C", nbaId: 4, espnId: 14, where: "roster" },
  { name: "Victor Wembanyama", team: "SAS", pos: "C", nbaId: 5, espnId: 15, where: "opp" },
  { name: "Alperen Şengün", team: "HOU", pos: "C", nbaId: 6, espnId: 16, where: "roster" },
  { name: "Jalen Brunson", team: "NYK", pos: "PG", nbaId: 7, espnId: 17, where: "fa" },
];

const commands = [
  { name: "cd", arg: "path" as const, note: "" },
  { name: "clear", arg: "none" as const, note: "" },
  { name: "ls", arg: "path" as const, note: "" },
  { name: "stats", arg: "player" as const, note: "" },
  { name: "help", arg: "command" as const, note: "" },
];

describe("names", () => {
  test("fold drops accents and case", () => {
    expect(fold("Nikola Jokić")).toBe("nikola jokic");
    expect(fold("Alperen Şengün")).toBe("alperen sengun");
  });
  test("slugify makes a folder name", () => {
    expect(slugify("Lvl. 3 Goblins")).toBe("lvl-3-goblins");
    expect(slugify("  yoyo   mama ")).toBe("yoyo-mama");
    expect(slugify("!!!")).toBe("team");
  });
  test("a team that would take a desk's name, or share a slug, adds its id", () => {
    expect(teams.map((t) => t.slug)).toEqual(["lvl-3-goblins", "yoyo-mama", "scout-30"]);
    expect(shellTeams([{ id: 1, name: "A B" }, { id: 2, name: "a-b" }]).map((t) => t.slug)).toEqual(["a-b-1", "a-b-2"]);
    // An added id can meet another team's own name: each folder still names one team.
    expect(shellTeams([{ id: 30, name: "Scout" }, { id: 31, name: "Scout 30" }]).map((t) => t.slug)).toEqual(["scout-30-30", "scout-30-31"]);
  });
  test("a week with a weekday twice dates both", () => {
    const two = shellDays([
      { dow: "Mon", date: "2026-02-09" },
      { dow: "Tue", date: "2026-02-10" },
      { dow: "Mon", date: "2026-02-16" },
    ]);
    expect(two.map((d) => d.key)).toEqual(["mon-2-9", "tue", "mon-2-16"]);
    expect(two[1].label).toBe("Tue 2/10");
  });
});

describe("paths", () => {
  test("resolvePath walks like a shell", () => {
    expect(resolvePath(["a", "b"], "..")).toEqual(["a"]);
    expect(resolvePath(["a"], "../../..")).toEqual([]);
    expect(resolvePath(["a"], "~/x/y")).toEqual(["x", "y"]);
    expect(resolvePath(["a"], "/x")).toEqual(["x"]);
    expect(resolvePath(["a"], "")).toEqual([]);
    expect(resolvePath(["a"], "./tue/")).toEqual(["a", "tue"]);
    expect(pathText([])).toBe("~");
    expect(pathText(["a", "tue"])).toBe("~/a/tue");
  });
  test("placeOf names teams, days, desks and week", () => {
    expect(placeOf(world, [])).toEqual({ kind: "home" });
    expect(placeOf(world, ["lvl-3-goblins"])).toMatchObject({ kind: "team", team: { id: 25 } });
    expect(placeOf(world, ["week"])).toMatchObject({ kind: "team", team: { id: 25 } });
    expect(placeOf(world, ["lvl-3-goblins", "today"])).toMatchObject({ kind: "day", key: "tue" });
    expect(placeOf(world, ["lvl-3-goblins", "wed"])).toMatchObject({ kind: "day", day: { index: 2 } });
    expect(placeOf(world, ["scout"])).toMatchObject({ kind: "desk", href: "/scout" });
    expect(placeOf(world, ["dev"])).toMatchObject({ kind: "desk", href: "/developer" });
  });
  test("placeOf refuses what isn't there", () => {
    expect(placeOf(world, ["nope"])).toEqual({ error: "no such team or desk: nope" });
    expect(placeOf(world, ["lvl-3-goblins", "fri"])).toMatchObject({ error: expect.stringContaining("no day fri") });
    expect(placeOf(world, ["scout", "x"])).toMatchObject({ error: expect.any(String) });
    expect(placeOf(world, ["lvl-3-goblins", "tue", "wed"])).toEqual({ error: "tue is a day, with no folders under it (cd ../wed?)" });
  });
  test("a team whose week isn't on screen takes a weekday on trust", () => {
    expect(placeOf(world, ["yoyo-mama", "sat"])).toMatchObject({ kind: "day", day: null, key: "sat" });
    expect(placeOf(world, ["yoyo-mama", "someday"])).toMatchObject({ error: expect.any(String) });
  });
});

describe("words", () => {
  test("tokenize keeps quoted words together", () => {
    expect(tokenize(`dime "what is the page telling me"`)).toEqual(["dime", "what is the page telling me"]);
    expect(tokenize("  ls   ~/a  ")).toEqual(["ls", "~/a"]);
    expect(tokenize(`x '' y`)).toEqual(["x", "", "y"]);
  });
  test("matchPlayers ranks the same name, then a start, then a word's start", () => {
    expect(matchPlayers(players, "ja").map((p) => p.name)).toEqual(["Jalen Williams", "Jalen Johnson", "Jaren Jackson Jr.", "Jalen Brunson"]);
    expect(matchPlayers(players, "jackson").map((p) => p.name)).toEqual(["Jaren Jackson Jr."]);
    expect(matchPlayers(players, "jok").map((p) => p.name)).toEqual(["Nikola Jokić"]);
    expect(matchPlayers(players, "sengun").map((p) => p.name)).toEqual(["Alperen Şengün"]);
    expect(matchPlayers(players, "wemby")).toEqual([]);
    expect(matchPlayers(players, "wemb").map((p) => p.name)).toEqual(["Victor Wembanyama"]);
    expect(matchPlayers(players, "jalen j").map((p) => p.name)).toEqual(["Jalen Johnson"]);
  });
  test("sharedStart ignores case", () => {
    expect(sharedStart(["Jalen Williams", "jalen Johnson"])).toBe("Jalen ");
    expect(sharedStart(["a"])).toBe("a");
    expect(sharedStart([])).toBe("");
  });
});

describe("complete", () => {
  const run = (line: string, cwd: string[] = []) => complete({ line, commands, world, cwd, players });
  test("the first word is a command", () => {
    expect(run("c")?.candidates.map((c) => c.value)).toEqual(["cd ", "clear "]);
    expect(run("zz")).toBeNull();
  });
  test("cd completes folders, teams and desks", () => {
    expect(run("cd l")?.candidates.map((c) => c.value)).toEqual(["lvl-3-goblins/"]);
    expect(run("cd s")?.candidates.map((c) => c.value)).toEqual(["scout-30/", "scout/"]);
    expect(run("cd lvl-3-goblins/t")?.candidates.map((c) => c.value)).toEqual(["lvl-3-goblins/tue/"]);
    expect(run("cd t", ["lvl-3-goblins"])?.candidates.map((c) => c.value)).toEqual(["tue/"]);
    expect(run("cd ~/y")).toMatchObject({ start: 3, candidates: [{ value: "~/yoyo-mama/" }] });
  });
  test(".. is offered once a dot is typed below ~", () => {
    expect(run("cd .", ["lvl-3-goblins"])?.candidates.map((c) => c.value)).toEqual(["../"]);
    expect(run("cd .", [])).toBeNull();
  });
  test("stats completes names from the start of its argument", () => {
    const c = run("stats ja");
    expect(c?.start).toBe(6);
    expect(c?.candidates.map((x) => x.value)).toEqual(["Jalen Williams", "Jalen Johnson", "Jaren Jackson Jr.", "Jalen Brunson"]);
    expect(c?.candidates[0].note).toBe("SG · OKC · yours");
  });
  test("help completes a command name; clear takes nothing", () => {
    expect(run("help st")?.candidates.map((c) => c.value)).toEqual(["stats"]);
    expect(run("clear x")).toBeNull();
  });
});
