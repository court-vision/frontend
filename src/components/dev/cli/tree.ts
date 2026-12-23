import type { CliSelection } from "../views";
import { commandSearch, guideSearch, has } from "./docs";
import { GUIDES } from "./guides";
import { placePage } from "./places";
import { CLI, commandNamed, type Command, type TerminalFile } from "./reference";

/**
 * The docs as the terminal's own folders: a team with its files and its week, the files at the top,
 * and every command in `bin/`. Made from the terminal's tables (reference.ts), so a file or a
 * command it gains is in the tree with the next build. The guides, which are only here, are a folder
 * of their own beside it.
 */
export interface TreeNode {
  /** As the terminal writes it after `~/` (`paint-beasts/week/thu/fa`); `~` is the top, `docs/pipes` a guide. */
  path: string;
  name: string;
  about: string;
  kind: "folder" | "file" | "command" | "guide";
  /** A file's: the line that prints it in its folder. */
  line?: string;
  /** The page it opens; none for `docs/`, which only holds the guides. */
  sel: CliSelection | null;
  children?: TreeGroup[];
}

/** What a folder holds, in the order the terminal lists it; `bin/` has its commands by what they are for. */
export interface TreeGroup {
  title?: string;
  nodes: TreeNode[];
}

/** The team the docs are about: the demo's, whose output the examples show. */
export const TEAM = "paint-beasts";
export const TOP = "~";
const WEEK = `${TEAM}/week`;
export const DAY = `${WEEK}/thu`;

/**
 * Where a command's page is in the tree: at the file it prints, or in `bin/`. A name that is a file
 * in several folders has it in the first (`fa` in the team's, `games` at the top); the others have
 * a page of their own, which links to it.
 */
function homeOf(name: string): string {
  const prints = (f: TerminalFile) => f.name === name && f.line.split(" ")[0] === name;
  if (CLI.files.top.some(prints)) return name;
  if (CLI.files.team.some(prints)) return `${TEAM}/${name}`;
  return `bin/${name}`;
}

function fileNodes(files: TerminalFile[], folder: string): TreeNode[] {
  return files.map((f) => {
    const path = folder ? `${folder}/${f.name}` : f.name;
    const sel: CliSelection = homeOf(f.name) === path ? { kind: "command", id: f.name } : { kind: "place", id: path };
    return { path, name: f.name, about: f.about, kind: "file", line: f.line, sel };
  });
}

function folder(path: string, about: string, children: TreeGroup[]): TreeNode {
  return { path, name: path === TOP ? TOP : `${path.split("/").pop()}/`, about, kind: "folder", sel: { kind: "place", id: path }, children };
}

function commandNode(c: Command): TreeNode {
  return { path: `bin/${c.name}`, name: c.name, about: c.about, kind: "command", sel: { kind: "command", id: c.name } };
}

/** The commands in `bin/`, as the terminal groups them, then the Unix names and the sign-in. A file's own command is with the file. */
export function commandGroups(): Array<{ title: string; commands: Command[] }> {
  const inBin = (c: Command) => homeOf(c.name) === `bin/${c.name}`;
  const named = CLI.groups.map(([title, names]) => ({ title, commands: names.flatMap((n) => commandNamed(n) ?? []) }));
  const of = (home: Command["home"]) => CLI.commands.filter((c) => c.home === home);
  return [...named, { title: "as on any Unix", commands: of("unix") }, { title: "only in cv", commands: of("cli") }]
    .map((g) => ({ ...g, commands: g.commands.filter(inBin) }))
    .filter((g) => g.commands.length > 0);
}

const day = folder(DAY, "a day of it", [{ nodes: fileNodes(CLI.files.day, DAY) }]);
const week = folder(WEEK, "its days", [{ nodes: [day] }]);
const team = folder(TEAM, "a team", [{ nodes: [...fileNodes(CLI.files.team, TEAM), week] }]);
const bin = folder(
  "bin",
  "every command",
  commandGroups().map((g) => ({ title: g.title, nodes: g.commands.map(commandNode) }))
);
const docs: TreeNode = {
  path: "docs",
  name: "docs/",
  about: "the guides",
  kind: "folder",
  sel: null,
  children: [{ nodes: GUIDES.map((g) => ({ path: `docs/${g.id}`, name: `${g.id}.md`, about: g.title, kind: "guide", sel: { kind: "guide", id: g.id } })) }],
};

export const ROOTS: TreeNode[] = [docs, folder(TOP, "the top", [{ nodes: [team, ...fileNodes(CLI.files.top, ""), bin] }])];

const under = (n: TreeNode): TreeNode[] => (n.children ?? []).flatMap((g) => g.nodes);

/** The tree in reading order. */
export function everyNode(nodes: TreeNode[] = ROOTS): TreeNode[] {
  return nodes.flatMap((n) => [n, ...everyNode(under(n))]);
}

/** From the root to the page that is open: the path across the top. Empty for a page that isn't there. */
export function trailTo(sel: CliSelection, nodes: TreeNode[] = ROOTS): TreeNode[] {
  for (const n of nodes) {
    if (n.sel?.kind === sel.kind && n.sel.id === sel.id) return [n];
    const rest = trailTo(sel, under(n));
    if (rest.length) return [n, ...rest];
  }
  return [];
}

/** The other folders that have a file of this name: a day's `fa` beside the team's. */
export function namesakes(node: TreeNode): TreeNode[] {
  return node.kind === "file" ? everyNode().filter((n) => n.kind === "file" && n.name === node.name && n.path !== node.path) : [];
}

/** Whether what is typed in the filter finds this page: by its name and path, or by its words. */
function matches(node: TreeNode, q: string): boolean {
  if (has(`${node.path} ${node.about}`.toLowerCase(), q)) return true;
  if (!node.sel) return false;
  if (node.sel.kind === "command") return commandSearch(commandNamed(node.sel.id)!, q);
  if (node.sel.kind === "guide") return guideSearch(GUIDES.find((g) => g.id === node.sel!.id)!, q);
  const page = placePage(node.sel.id);
  return page != null && has([page.summary, ...page.parts.filter((p) => typeof p === "string")].join(" ").toLowerCase(), q);
}

/** The tree with only what the filter finds, and the folders on the way to it. */
export function filtered(q: string, nodes: TreeNode[] = ROOTS): TreeNode[] {
  if (!q.trim()) return nodes;
  return nodes.flatMap((n) => {
    if (!n.children) return matches(n, q.trim()) ? [n] : [];
    const children = n.children.map((g) => ({ ...g, nodes: filtered(q, g.nodes) })).filter((g) => g.nodes.length > 0);
    return children.length || (n.sel && matches(n, q.trim())) ? [{ ...n, children }] : [];
  });
}

/** What Enter opens in the filter: the page of that very name, else the first one found. */
export function firstFound(q: string): CliSelection | null {
  const found = everyNode(filtered(q));
  const named = found.find((n) => n.name.replace(/\/$|\.md$/, "") === q.trim().toLowerCase());
  return (named?.sel ? named : found.find((n) => n.sel && !n.children) ?? found.find((n) => n.sel))?.sel ?? null;
}
