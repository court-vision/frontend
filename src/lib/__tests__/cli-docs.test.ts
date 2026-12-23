import { describe, expect, test } from "bun:test";
import { commandPage, commandSearch, guideSearch, linked, needsTeam } from "@/components/dev/cli/docs";
import { exampleKey, recordedOf, type Example } from "@/components/dev/cli/examples";
import recordings from "@/components/dev/cli/examples.json";
import { GUIDES, guideExamples } from "@/components/dev/cli/guides";
import { GROUPS, PAGES } from "@/components/dev/cli/pages";
import { CLI, commandNamed, otherNames } from "@/components/dev/cli/reference";
import { CLI_START, cliParam, devInitial, type CliSelection } from "@/components/dev/views";

/**
 * The commands come from the terminal (`reference.json`, written by its build) and the words around
 * them from here. A command added, renamed or dropped there fails here until its page follows.
 */

const names = CLI.commands.map((c) => c.name);
const examples: Example[] = [...PAGES.flatMap((p) => p.examples ?? []), ...GUIDES.flatMap(guideExamples)];

/** The prose of every page and guide, where links and commands are named. */
const prose = [...PAGES.map((p) => p.body ?? ""), ...GUIDES.flatMap((g) => g.parts.filter((p): p is string => typeof p === "string"))];

/** The flags a line gives its command (not a filter's after a pipe, nor a count: `git log -5`). */
function flagsOf(line: string): string[] {
  return (line.split(" | ")[0].match(/(?<=\s)--?[a-z][\w-]*/gi) ?? []);
}

describe("the CLI docs", () => {
  test("every command of the terminal is listed once, and has a page", () => {
    const listed = GROUPS.flatMap((g) => g.commands);
    expect([...listed].sort()).toEqual([...names].sort());
    expect(names.filter((n) => !PAGES.some((p) => p.id === n))).toEqual([]);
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
    const to = (sel: { kind: string; id: string }) => (sel.kind === "guide" ? GUIDES.some((g) => g.id === sel.id) : commandNamed(sel.id) != null);
    for (const page of PAGES) for (const see of page.see ?? []) expect(to(linked(see)), `${page.id} -> ${see}`).toBe(true);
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
    expect(devInitial({ view: "cli" }).cli).toBeNull();
  });

  test("every page and guide has an address of its own", () => {
    const all: CliSelection[] = [...names.map((id) => ({ kind: "command" as const, id })), ...GUIDES.map((g) => ({ kind: "guide" as const, id: g.id }))];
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

  test("a command with no page of its own still opens", () => {
    expect(commandPage("nothing-yet")).toEqual({ id: "nothing-yet" });
  });
});
