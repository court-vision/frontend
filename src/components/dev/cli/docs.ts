import type { CliSelection } from "../views";
import type { Example } from "./examples";
import type { CliGuide } from "./guides";
import { PAGES, type CommandPage } from "./pages";
import { commandNamed, commandWords, type Command } from "./reference";

export function commandPage(name: string): CommandPage {
  return PAGES.find((p) => p.id === name) ?? { id: name };
}

/** Whether an example needs a team's folder to run in: by its command, or by a player it names as `@fa:1`. */
export function needsTeam({ line, team }: Example): boolean {
  if (team || /(^|\s)@/.test(line)) return true;
  const command = commandNamed(line.split(" ")[0]);
  return command != null && [command.name, ...command.stands].some((name) => commandPage(name).team);
}

/** A `see` entry as what it opens: `guide:pipes`, `place:paint-beasts/lineup`, or a command's name. */
export function linked(to: string): CliSelection {
  const [, kind, id] = /^(guide|place):(.+)$/.exec(to) ?? [];
  return kind ? { kind: kind as "guide" | "place", id } : { kind: "command", id: to };
}

/** Whether every word of the filter is somewhere in the text. */
export function has(text: string, q: string): boolean {
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** A command by its name, its other names, what it takes and does, and the words of its page. */
export function commandSearch(cmd: Command, q: string): boolean {
  if (!q.trim()) return true;
  const page = commandPage(cmd.name);
  return has(`${commandWords(cmd)} ${(page.body ?? "").toLowerCase()}`, q.trim());
}

export function guideSearch(g: CliGuide, q: string): boolean {
  if (!q.trim()) return true;
  const text = g.parts.filter((p) => typeof p === "string").join(" ");
  return has(`${g.title} ${g.summary} ${text}`.toLowerCase(), q.trim());
}
