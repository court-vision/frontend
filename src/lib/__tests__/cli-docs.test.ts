import { describe, expect, test } from "bun:test";
import { commandPage, commandSearch, guideSearch, linked, needsTeam } from "@/components/dev/cli/docs";
import { exampleKey, recordedOf, type Example } from "@/components/dev/cli/examples";
import recordings from "@/components/dev/cli/examples.json";
import { GUIDES, guideExamples } from "@/components/dev/cli/guides";
import { PAGES } from "@/components/dev/cli/pages";
import { PLACES, placeExamples } from "@/components/dev/cli/places";
import { CLI, commandNamed, otherNames } from "@/components/dev/cli/reference";
import { everyNode, filtered, firstFound, namesakes, trailTo } from "@/components/dev/cli/tree";
import { CLI_START, cliParam, devInitial, type CliSelection } from "@/components/dev/views";

/**
 * The commands come from the terminal (`reference.json`, written by its build) and the words around
 * them from here. A command added, renamed or dropped there fails here until its page follows.
 */

const names = CLI.commands.map((c) => c.name);
const examples: Example[] = [...PAGES.flatMap((p) => p.examples ?? []), ...PLACES.flatMap(placeExamples), ...GUIDES.flatMap(guideExamples)];
const nodes = everyNode();

/** The prose of every page, place and guide, where links and commands are named. */
const prose = [...PAGES.map((p) => p.body ?? ""), ...[...PLACES, ...GUIDES].flatMap((g) => g.parts.filter((p): p is string => typeof p === "string"))];

/** The flags a line gives its command (not a filter's after a pipe, nor a count: `git log -5`). */
function flagsOf(line: string): string[] {
  return (line.split(" | ")[0].match(/(?<=\s)--?[a-z][\w-]*/gi) ?? []);
}

describe("the CLI docs", () => {
  test("every command of the terminal is in the tree once, and has a page", () => {
    const listed = nodes.flatMap((n) => (n.sel?.kind === "command" ? [n.sel.id] : []));
    expect([...listed].sort()).toEqual([...names].sort());
    expect(names.filter((n) => !PAGES.some((p) => p.id === n))).toEqual([]);
  });

  test("every folder and file of the terminal is in the tree where it is, and has a page", () => {
    const places = nodes.flatMap((n) => (n.sel?.kind === "place" ? [n.sel.id] : []));
    expect([...places].sort()).toEqual(PLACES.map((p) => p.path).sort());
    const inside = (folder: string) => nodes.filter((n) => n.kind === "file" && n.path.slice(0, -n.name.length) === folder).map((n) => n.name);
    expect(inside("")).toEqual(CLI.files.top.map((f) => f.name));
    expect(inside("paint-beasts/")).toEqual(CLI.files.team.map((f) => f.name));
    expect(inside("paint-beasts/week/thu/")).toEqual(CLI.files.day.map((f) => f.name));
    // `fa` is a file, so its page is there and not in bin/; a day's own is linked from it.
    const at = (id: string) => trailTo({ kind: "command", id }).map((n) => n.name);
    expect(at("fa")).toEqual(["~", "paint-beasts/", "fa"]);
    expect(at("games")).toEqual(["~", "games"]);
    expect(at("swap")).toEqual(["~", "bin/", "swap"]);
    expect(namesakes(trailTo({ kind: "command", id: "fa" }).at(-1)!).map((n) => n.path)).toEqual(["paint-beasts/week/thu/fa"]);
  });

  test("no page is about a command the terminal hasn't got, or written twice", () => {
    expect(PAGES.map((p) => p.id).filter((id) => !commandNamed(id))).toEqual([]);
    expect(new Set(PAGES.map((p) => p.id)).size).toBe(PAGES.length);
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
  });

  test("a page says something, unless its command is another name for one that does", () => {
    const silent = PAGES.filter((p) => !p.body && !p.examples?.length && !commandNamed(p.id)?.stands.length);
    expect(silent.map((p) => p.id)).toEqual([]);
  });

  test("the examples are lines the terminal knows, by command and by flag", () => {
    for (const ex of examples) {
      const words = ex.line.split(" ");
      const command = commandNamed(words[0]);
      expect(command, ex.line).not.toBeNull();
      // `at thu add …` takes the flags of the command after the day.
      const inner = words[0] === "at" ? commandNamed(words[2]) : null;
      const takes = [command, inner, ...(command?.stands ?? []).map(commandNamed)].map((c) => `${c?.usage} ${c?.flags.flat().join(" ")}`).join(" ");
      for (const flag of flagsOf(ex.line)) expect(takes, ex.line).toContain(flag);
    }
  });

  test("an example shows what it printed, or says it has nothing to show", () => {
    expect(examples.filter((ex) => ex.out !== false && !recordedOf(ex)).map(exampleKey)).toEqual([]);
    const shown = new Set(examples.filter((ex) => ex.out !== false).map(exampleKey));
    expect(Object.keys(recordings.screens).filter((key) => !shown.has(key))).toEqual([]);
  });

  test("links go to a page that is there", () => {
    const to = (sel: CliSelection) => trailTo(sel).length > 0;
    for (const page of [...PAGES, ...PLACES]) for (const see of page.see ?? []) expect(to(linked(see)), `${JSON.stringify(page)} -> ${see}`).toBe(true);
    const hrefs = prose.flatMap((text) => [...text.matchAll(/\]\((\/developer\?view=cli[^)]*)\)/g)].map((m) => m[1]));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      const { cli } = devInitial(Object.fromEntries(new URL(href, "https://www.courtvision.dev").searchParams));
      expect(cli != null && to(cli), href).toBe(true);
    }
  });

  test("the address the terminal prints under help opens that command's page", () => {
    expect(devInitial({ view: "cli", c: "fa" })).toEqual({ view: "cli", op: null, guide: null, cli: { kind: "command", id: "fa" } });
    expect(devInitial({ view: "cli", g: "pipes" }).cli).toEqual({ kind: "guide", id: "pipes" });
    expect(devInitial({ view: "cli", p: "paint-beasts/week" }).cli).toEqual({ kind: "place", id: "paint-beasts/week" });
    expect(devInitial({ view: "cli" }).cli).toBeNull();
  });

  test("every page has an address of its own", () => {
    const all = nodes.flatMap((n) => n.sel ?? []);
    for (const sel of all) {
      const param = cliParam(sel);
      expect(devInitial({ view: "cli", ...(param ? { [param[0]]: param[1] } : {}) }).cli ?? CLI_START).toEqual(sel);
    }
  });
});

describe("trying an example", () => {
  test("goes into a team first only when the line needs one", () => {
    const needs = (line: string, team?: true) => needsTeam({ line, team });
    expect(needs("fa C 5")).toBe(true);
    // By the command it is another name for, by a macro, and by its own word.
    expect(needs("rm hart")).toBe(true);
    expect(needs("stats @fa:1")).toBe(true);
    expect(needs("view matchup", true)).toBe(true);
    expect(needs("stats wemby")).toBe(false);
    expect(needs("view sas@dal")).toBe(false);
  });
});

describe("finding a command", () => {
  const found = (q: string) => CLI.commands.filter((c) => commandSearch(c, q)).map((c) => c.name);

  test("by its name, by its other names and by what it does", () => {
    expect(found("fa")).toContain("fa");
    expect(otherNames("drop")).toContain("rm");
    expect(found("rm")).toContain("drop");
    expect(found("free agent")).toContain("add");
    expect(found("no such thing")).toEqual([]);
    expect(found("  ")).toEqual(names);
  });

  test("and a guide by its text", () => {
    expect(GUIDES.filter((g) => guideSearch(g, "cargo")).map((g) => g.id)).toEqual(["cv"]);
  });

  test("the tree keeps what the filter finds, with the folders on the way to it", () => {
    const paths = (q: string) => everyNode(filtered(q)).map((n) => n.path);
    expect(paths("cargo")).toEqual(["docs", "docs/cv"]);
    expect(paths("scottish")).toEqual([]);
    expect(paths("thu/games")).toEqual(["~", "paint-beasts", "paint-beasts/week", "paint-beasts/week/thu", "paint-beasts/week/thu/games"]);
    expect(everyNode(filtered(" "))).toEqual(nodes);
  });

  test("Enter opens the page of that name, else the first found", () => {
    expect(firstFound("swap")).toEqual({ kind: "command", id: "swap" });
    expect(firstFound("lineup")).toEqual({ kind: "place", id: "paint-beasts/lineup" });
    expect(firstFound("bin")).toEqual({ kind: "place", id: "bin" });
    expect(firstFound("cargo")).toEqual({ kind: "guide", id: "cv" });
    expect(firstFound("no such thing")).toBeNull();
  });

  test("a command with no page of its own still opens", () => {
    expect(commandPage("nothing-yet")).toEqual({ id: "nothing-yet" });
  });
});
