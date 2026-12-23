import data from "@/lib/cv-terminal/reference.json";

/**
 * The terminal's own command table (features/terminal `shell::reference`), as `build-web.sh` wrote it
 * beside the Wasm module: what `help` prints, the flags Tab offers and the files `ls` lists. The CLI docs take
 * each command's name, usage and one-line account from here, so they can't name one the terminal
 * hasn't got.
 */
export interface Command {
  name: string;
  /** `own` is the shell's, `unix` a name every Unix has, `cli` only `cv`'s (signing in and out). */
  home: "own" | "unix" | "cli";
  usage: string;
  about: string;
  /** The commands it is another name for (`rm` is `drop`); empty for one that does its own work. */
  stands: string[];
  /** It changes the team: it prints its plan and asks before anything is sent. */
  writes: boolean;
  flags: Array<[string, string]>;
}

/** A file in one of the terminal's folders: its name, and the line that prints it there. */
export interface TerminalFile {
  name: string;
  line: string;
  about: string;
}

interface Reference {
  commands: Command[];
  /** The commands that are no file's, by what they are for: `/bin` as `ls` lists it. */
  groups: Array<[title: string, names: string[]]>;
  files: { top: TerminalFile[]; team: TerminalFile[]; day: TerminalFile[] };
  filters: Array<{ name: string; usage: string; about: string }>;
  macros: Array<{ name: string; counted: boolean; about: string; example: string }>;
  places: Array<{ name: string; href: string; about: string }>;
  /** What everyone calls a player, and who that is. */
  called: Array<[string, string]>;
  plays: Array<{ words: string[]; about: string }>;
}

export const CLI = data as unknown as Reference;

export function commandNamed(name: string | null | undefined): Command | null {
  return CLI.commands.find((c) => c.name === name) ?? null;
}

/** The other names a command answers to: `rm` for `drop`. */
export function otherNames(name: string): string[] {
  return CLI.commands.filter((c) => c.stands.includes(name)).map((c) => c.name);
}

/** What a filter matches a command on: its name, its usage, what it does and its other names. */
export function commandWords(c: Command): string {
  return [c.name, c.usage, c.about, ...otherNames(c.name), ...c.stands].join(" ").toLowerCase();
}
