/**
 * A game's play-by-play, as the Scout desk's game sheet shows it: the pushed
 * changes laid over the plays a screen holds, and the plays set out for
 * reading (newest first, by period, a run of substitutions on one line).
 */
import type { PlaysChange } from "typestry/data-platform";
import type { GamePlay, GamePlaysData } from "@/types/games";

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

/** The plays by period, newest first; `scoring` keeps only those that put points on the board. */
export function playsByPeriod(plays: readonly GamePlay[], scoring: boolean = false): PeriodPlays[] {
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
      if (!scoring) run.push(p);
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
    if (scoring && p.points === 0) continue;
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
 * doesn't push the line they are on.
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
  return { shown, newer };
}

export const lineCount = (periods: PeriodPlays[]): number => periods.reduce((n, g) => n + g.lines.length, 0);

/** "1st quarter", "overtime", "2nd overtime". */
export function periodTitle(period: number): string {
  const nth = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
  if (period <= 4) return `${nth(period)} quarter`;
  return period === 5 ? "Overtime" : `${nth(period - 4)} overtime`;
}
