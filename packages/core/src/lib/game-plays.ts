/**
 * A game's play-by-play, as the Scout desk's game sheet shows it: the pushed
 * changes laid over the plays a screen holds, the kinds and the players a
 * reader keeps of them, and the plays set out for reading (newest first, by
 * period, a run of substitutions on one line).
 */
import type { PlaysChange } from "typestry/data-platform";
import type { GamePlay, GamePlaysData } from "@cv/core/types/games";

/**
 * The held plays with a pushed change over them: a play replaces the one with
 * its id, the ones the NBA took back go, and the rest keep their objects. The
 * held plays themselves when the change is one they have. "gap" when a change
 * before this one was missed: only a read of the whole game mends that.
 */
export function layPlays(held: GamePlaysData | null, change: PlaysChange): GamePlaysData | null | "gap" {
  const rev = held?.rev ?? 0;
  if (change.rev <= rev) return held;
  if (change.rev !== rev + 1) return "gap";
  const plays = new Map((held?.plays ?? []).map((p) => [p.play_id, p]));
  for (const id of change.gone) plays.delete(id);
  for (const p of change.plays) plays.set(p.play_id, p);
  return {
    game_id: change.game_id,
    rev: change.rev,
    final: change.final,
    plays: [...plays.values()].sort((a, b) => a.position - b.position),
  };
}

/** A read, unless the pushes moved on while it was out: the plays held are then the newer. */
export function newerPlays(held: GamePlaysData | null | undefined, read: GamePlaysData | null): GamePlaysData | null {
  return held && held.rev > (read?.rev ?? 0) ? held : read;
}

// ---------------------------------------------------------------------------
// Which of them to show
// ---------------------------------------------------------------------------

/** The kinds a reader can pick, any number at once, in the order they are offered: the box score's columns first. */
export const PLAY_KINDS = [
  { v: "scoring", label: "Scoring", title: "The plays that put points on the board" },
  { v: "threes", label: "Threes", title: "Threes made" },
  { v: "rebounds", label: "Rebounds", title: "Rebounds, a team's included" },
  { v: "assists", label: "Assists", title: "Baskets someone set up" },
  { v: "steals", label: "Steals", title: "Steals" },
  { v: "blocks", label: "Blocks", title: "Blocked shots" },
  { v: "turnovers", label: "Turnovers", title: "Turnovers, a team's included" },
  { v: "fouls", label: "Fouls", title: "Fouls, by who committed them" },
  { v: "subs", label: "Subs", title: "Who came on and who went off" },
] as const;
export type PlayKind = (typeof PLAY_KINDS)[number]["v"];

/** Everyone (null), one side, or some players by their NBA ids. */
export type PlaysWho = { team: string } | { players: readonly number[] } | null;

export interface PlaysFilter {
  /** None is every play. */
  kinds: readonly PlayKind[];
  who: PlaysWho;
}

/** Who set a basket up: the other player in it. */
const passer = (p: GamePlay): number | null => (p.made && p.points > 1 ? (p.players.find((id) => id !== p.player_id) ?? null) : null);

/** Whether a play is one of a kind. */
const IS: Record<PlayKind, (p: GamePlay) => boolean> = {
  scoring: (p) => p.points > 0,
  threes: (p) => p.points === 3,
  rebounds: (p) => p.kind === "rebound",
  assists: (p) => passer(p) != null,
  steals: (p) => p.kind === "steal",
  blocks: (p) => p.kind === "block",
  turnovers: (p) => p.kind === "turnover",
  fouls: (p) => p.kind === "foul",
  subs: (p) => p.kind === "substitution",
};

/** A play of a kind, counted for whom the box score counts it: an assist is the passer's, the rest whose play it is. */
function counts(p: GamePlay, kind: PlayKind, who: PlaysWho): boolean {
  if (!IS[kind](p)) return false;
  if (!who) return true;
  if ("team" in who) return p.team === who.team;
  const his = kind === "assists" ? passer(p) : p.player_id;
  return his != null && who.players.includes(his);
}

/** Whether a filter keeps a play. With no kind picked, a player's plays are all those he is in: his assists and the fouls he drew too. */
export function keeps(p: GamePlay, { kinds, who }: PlaysFilter): boolean {
  if (kinds.length > 0) return kinds.some((k) => counts(p, k, who));
  if (!who) return true;
  return "team" in who ? p.team === who.team : p.players.some((id) => who.players.includes(id));
}

/** How many plays of each kind there are: everyone's, a side's, or some players' as their box score lines have them. */
export function kindCounts(plays: readonly GamePlay[], who: PlaysWho): Record<PlayKind, number> {
  return Object.fromEntries(PLAY_KINDS.map(({ v }) => [v, plays.filter((p) => counts(p, v, who)).length])) as Record<PlayKind, number>;
}

export interface PlaysPlayer {
  id: number;
  name: string;
}

/** Each side's players who have a play to their name, by last name. */
export function playersIn(plays: readonly GamePlay[]): Map<string, PlaysPlayer[]> {
  const sides = new Map<string, Map<number, PlaysPlayer>>();
  for (const p of plays) {
    if (p.player_id == null || !p.player || !p.team) continue;
    const side = sides.get(p.team) ?? new Map<number, PlaysPlayer>();
    side.set(p.player_id, { id: p.player_id, name: p.player });
    sides.set(p.team, side);
  }
  const last = (name: string) => name.slice(name.indexOf(" ") + 1);
  return new Map([...sides].map(([team, side]) => [team, [...side.values()].sort((a, b) => last(a.name).localeCompare(last(b.name)) || a.name.localeCompare(b.name))]));
}

// ---------------------------------------------------------------------------
// Set out for reading
// ---------------------------------------------------------------------------

/** What a basket did to the game: took the lead from the other side, or drew it level. */
export type Swing = "lead" | "tie";

export interface PlayLine {
  kind: "play";
  play: GamePlay;
  position: number;
  swing: Swing | null;
}

/** A side's substitutions in one stoppage. */
export interface SubsLine {
  kind: "subs";
  /** The first of them, and its place: more can join it. */
  id: number;
  position: number;
  clock: string;
  team: string | null;
  on: GamePlay[];
  off: GamePlay[];
}

export type Line = PlayLine | SubsLine;

export interface PeriodPlays {
  period: number;
  /** What each side scored in it, whatever lines are shown. */
  away: number;
  home: number;
  /** Newest first. */
  lines: Line[];
}

/** One side's players going on and off together, however the league orders them. */
function subsLines(run: GamePlay[]): SubsLine[] {
  const sides = new Map<string | null, SubsLine>();
  for (const p of run) {
    const line = sides.get(p.team) ?? { kind: "subs", id: p.play_id, position: p.position, clock: p.clock, team: p.team, on: [], off: [] };
    (p.words.endsWith("out") ? line.off : line.on).push(p);
    sides.set(p.team, line);
  }
  return [...sides.values()];
}

/** The plays by period, newest first, only those `keep` takes. What a period came to and who took the lead are read off all of them. */
export function playsByPeriod(plays: readonly GamePlay[], keep: (p: GamePlay) => boolean = () => true): PeriodPlays[] {
  const periods: PeriodPlays[] = [];
  let away = 0;
  let home = 0;
  let leader = 0; // the side last in front, as the sign of away - home: a tie keeps it
  let run: GamePlay[] = [];
  const at = (n: number): PeriodPlays => {
    let last = periods[periods.length - 1];
    if (!last || last.period !== n) periods.push((last = { period: n, away: 0, home: 0, lines: [] }));
    return last;
  };
  const endRun = () => {
    if (run.length > 0) at(run[0].period).lines.push(...subsLines(run));
    run = [];
  };
  for (const p of plays) {
    if (p.kind === "substitution") {
      if (run.length > 0 && run[0].period !== p.period) endRun();
      if (keep(p)) run.push(p);
      continue;
    }
    endRun();
    const group = at(p.period);
    const ahead = Math.sign(p.away_score - p.home_score);
    const led = leader;
    if (ahead !== 0) leader = ahead;
    group.away += p.away_score - away;
    group.home += p.home_score - home;
    away = p.away_score;
    home = p.home_score;
    if (!keep(p)) continue;
    const swing = p.points === 0 ? null : ahead === 0 ? "tie" : led !== 0 && ahead !== led ? "lead" : null;
    group.lines.push({ kind: "play", play: p, position: p.position, swing });
  }
  endRun();
  for (const g of periods) g.lines.reverse();
  return periods.reverse().filter((g) => g.lines.length > 0);
}

/** The first `n` lines, in their periods. */
export function firstLines(periods: PeriodPlays[], n: number): PeriodPlays[] {
  const out: PeriodPlays[] = [];
  for (const g of periods) {
    if (n <= 0) break;
    out.push({ ...g, lines: g.lines.slice(0, n) });
    n -= g.lines.length;
  }
  return out;
}

/**
 * The lines up to `position`, and how many newer ones that leaves out: what a
 * reader who has scrolled down the list keeps in front of them, so a new play
 * doesn't push the line they are on. With no line left to be on, all of them.
 */
export function heldBack(periods: PeriodPlays[], position: number | null): { shown: PeriodPlays[]; newer: number } {
  if (position == null) return { shown: periods, newer: 0 };
  let newer = 0;
  const shown: PeriodPlays[] = [];
  for (const g of periods) {
    const lines = g.lines.filter((l) => l.position <= position);
    newer += g.lines.length - lines.length;
    if (lines.length > 0) shown.push({ ...g, lines });
  }
  return shown.length > 0 ? { shown, newer } : { shown: periods, newer: 0 };
}

export const lineCount = (periods: PeriodPlays[]): number => periods.reduce((n, g) => n + g.lines.length, 0);

/** "1st quarter", "overtime", "2nd overtime". */
export function periodTitle(period: number): string {
  const nth = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
  if (period <= 4) return `${nth(period)} quarter`;
  return period === 5 ? "Overtime" : `${nth(period - 4)} overtime`;
}
