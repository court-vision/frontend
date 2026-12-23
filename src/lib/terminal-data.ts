/**
 * What the terminal's shell reads from the app, as JSON: the answers to its calls. The shell is Rust
 * (features/terminal, compiled to Wasm) and words and lays out everything it prints itself, so these
 * are data, never drawn rows; the same answers can come from the API in the `cv` command line.
 * Each type mirrors one in features/terminal/src/shell/data.rs (camelCase on the wire).
 */

/** A player the shell can name: on your roster, the other side's, or the market's. */
export interface ShellPlayer {
  name: string;
  team: string | null;
  /** "PG/SG" */
  pos: string | null;
  nbaId: number | null;
  espnId: number | null;
  where: "roster" | "opp" | "fa";
}

/** A player as an answer names him: enough to print his name as a link. */
export interface Who {
  name: string;
  nbaId: number | null;
  espnId: number | null;
}

/** The page behind the pane. */
export interface PageIn {
  /** "Week · Paint Beasts · Tue 11/10" */
  label: string;
  /** Where the page is, as a path (`["home"]`, `["week"]`), when it isn't one of your teams. */
  path: string[];
  /** The team the page is on, by id: the shell names its folder, and a first prompt starts there. */
  team: number | null;
  /** The day of that team's week the page is turned to, as its folder (`tue`). */
  day: string | null;
  /** The page is still finding out where it is: a first prompt waits for it. */
  pending: boolean;
  /** What `dime` tells Dime of the page (its desk, team, day and view). */
  dime: string | null;
}

/** Where the shell runs: `WebShell.setWorld`. */
export interface WorldIn {
  /** Your teams; null until they are read. */
  teams: Array<{ id: number; name: string; note: string | null }> | null;
  demo: boolean;
  page: PageIn | null;
  signedIn: boolean;
  /** Who is signed in, as a key only: `dime -c` follows each account's own chats. */
  user: string | null;
}

export interface DayPts {
  actual: number | null;
  projected: number | null;
}

/** One spot of a day's lineup. */
export interface Seat {
  /** "PG", "UT", "BE", "IR" */
  slot: string;
  /** A slot that scores (the bench and IR don't). */
  active: boolean;
  player: Who | null;
  /** `state`: none, out, dnp, live, final or pre; `text` as the Week desk words it, in the viewer's zone. */
  game: { state: string; text: string } | null;
  value: number | null;
  played: boolean;
  notes: string[];
}

export interface WeekDay {
  key: string;
  label: string;
  index: number;
  today: boolean;
  date: string;
  kind: "past" | "today" | "future";
  /** Your starters with a game. */
  starts: number;
  you: DayPts;
  opp: DayPts;
  lineup: Seat[];
  /** What `dime` tells Dime of the place from this day's folder. */
  dime: string | null;
}

export interface StatLine {
  min: number | null;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  ftm: number;
  fta: number;
  fg3m: number;
}

/** A player's game today, for `stats` to put above his season. */
export interface Tonight {
  espnId: number;
  line: StatLine | null;
  fpts: number | null;
  /** "@LAL 7:30P", "v BOS final · out" */
  label: string;
}

/** One of your teams' week, as the shell reads it (the `week` and `market` calls). */
export interface TeamWeek {
  teamId: number;
  /** Why the week can't be read; nothing else is set then. */
  failed: string | null;
  /** "Paint Beasts · week 4" */
  label: string;
  period: number;
  range: string | null;
  you: { name: string; now: number | null };
  opp: { name: string; now: number | null };
  projected: { you: number | null; opp: number | null };
  days: WeekDay[];
  players: ShellPlayer[];
  /** The free agents are read (adds and `@fa` need them). */
  marketReady: boolean;
  tonight: Tonight[];
  /** What `dime` tells Dime of the place from the team's folder. */
  dime: string | null;
}

/** A player a macro names, with why; what it names (the `macro` call). */
export interface MacroPick {
  player: ShellPlayer;
  note: string;
}

/** What a macro names, or why it names nobody (`@out` with nobody out). */
export type MacroAnswer = { picks: MacroPick[]; about: string } | { error: string };

/** A player in a write's plan. */
export interface PlanPlayer {
  who: Who;
  /** "PG/SG · SAS" */
  team: string | null;
  /** His rest-of-season value a game; null where his average stands in. */
  ros: number | null;
  avg: number | null;
}

/** One move of a lineup plan. */
export interface PlanMove {
  who: Who;
  role: "start" | "bench" | "move";
  from: string;
  to: string;
  game: string | null;
  /** "out", "day to day" */
  status: string | null;
  proj: number | null;
  hasGame: boolean;
}

/** What a write will do, as the shell prints it above `Send to ESPN? [y/N]`. */
export interface Plan {
  /** The server's name for it (the demo's is the host's): the send names it. */
  id: number;
  /**
   * `lineup` is one day's or, with `days`, several's (`auto week`); `cancel` calls a scheduled pickup
   * off; `protect` and `unprotect` set and lift the roster lock on `add`, one of your own.
   */
  kind: "lineup" | "add" | "drop" | "cancel" | "protect" | "unprotect";
  team: string;
  /** The lineup's day, or the day a pickup is scheduled for: "Tue 12/22". */
  day: string | null;
  moves: PlanMove[];
  /** The lineups of a plan for several days, soonest first. */
  days?: { day: string; moves: PlanMove[] }[];
  /** The days after it that ESPN carries a lineup into ("Wed–Sun"). */
  carries: string | null;
  add: PlanPlayer | null;
  games: number | null;
  /** The day the free agent's games count from; null: the rest of the week. */
  lands: string | null;
  drop: PlanPlayer | null;
  /** "Made now, counts today" */
  timing: string | null;
  /** The day a drop made after today's first tip leaves your roster. */
  leaves: string | null;
  scheduled: boolean;
  gain: number | null;
  addsLeft: number | null;
  /** What protecting him calls off, a line each: "the pickup of A Free Agent on Thu 12/24". */
  cancels?: string[];
}

/** How a send went. */
export interface Sent {
  ok: boolean;
  message: string;
  ms?: number;
}

/** A write the shell asks to plan: players by ESPN id. */
export type PlanOp =
  | { kind: "swap"; a: number; b: number }
  | { kind: "start" | "bench" | "ir"; p: number }
  | { kind: "move"; p: number; slot: string }
  | { kind: "auto"; week: boolean }
  | { kind: "cancel"; pickup: number }
  | { kind: "add"; fa: number; drop: number | null }
  | { kind: "drop"; p: number }
  | { kind: "protect" | "unprotect"; p: number };

/** A write the shell asks to plan from a signed-in pane: one of its own, or a move Dime proposed (an AI desk chip, by id). */
export type TerminalOp = PlanOp | { kind: "chip"; proposal: number };

