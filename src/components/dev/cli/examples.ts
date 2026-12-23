import recorded from "./examples.json";

/** An example on a page: a line to type, and what it is for. */
export interface Example {
  /** The line, as typed at the prompt. */
  line: string;
  /** What it does, in a few words. */
  says?: string;
  /** Lines run before it, so its answer has something to show. */
  before?: string[];
  /** Keys pressed after it (an answer to its question, a view's own keys): the recording keeps the question. */
  keys?: string[];
  /** Where the prompt is; the demo's team when it isn't said. */
  at?: string[];
  /** It needs a team's folder though its command doesn't always (`view matchup`): see `needsTeam`. */
  team?: true;
  /** It takes the whole screen (`view`): the recording is that screen. */
  view?: boolean;
  /** How wide the terminal is, in columns. */
  cols?: number;
  /** False where there is nothing to show (it needs an account, or prints nothing). */
  out?: false;
}

/** A run of text in one color: `c` names the theme's, `b` is bold, `i` is on the accent. */
export interface Span {
  t: string;
  c?: "accent" | "up" | "down" | "warn" | "live" | "blue" | "soft" | "muted";
  b?: 1;
  i?: 1;
}

export type Line = Span[];

export interface Recorded {
  screen: Line[];
}

/** An example's name in `examples.json`: its line, with where it ran and what came around it. */
export function exampleKey(ex: Example): string {
  const at = ex.at ? `/${ex.at.join("/")} ` : "";
  const before = ex.before?.length ? `${ex.before.join(" ; ")} ; ` : "";
  const keys = ex.keys?.length ? ` ${JSON.stringify(ex.keys)}` : "";
  return `${at}${before}${ex.line}${keys}`;
}

const SCREENS = (recorded as { screens: Record<string, Recorded> }).screens;

/** What an example printed when it was recorded (scripts/cli-examples.ts); null for one with no recording. */
export function recordedOf(ex: Example): Recorded | null {
  return SCREENS[exampleKey(ex)] ?? null;
}
