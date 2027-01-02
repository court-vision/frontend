/** The app's slate: the season's weeks, and each night's games as rows. */
import { addDays } from "@cv/core/lib/calendar-day";
import { NBA_TEAM_BY_ABBREV } from "@cv/core/lib/nbaTeams";
import { clockText, daysBetween, dow, gameState, gameStatusText, periodName, tipText, type GameState } from "@cv/core/lib/scout";
import type { GameInfo } from "@cv/core/types/games";

/** The Monday of a day's week. */
export const mondayOf = (iso: string): string => addDays(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));

/** The Mondays of every week from the season's first day to its last, and of today's where that is outside. */
export function weeksOf(first: string, last: string, today: string): string[] {
  const [from, to] = [mondayOf(today < first ? today : first), mondayOf(today > last ? today : last)];
  return Array.from({ length: daysBetween(from, to) / 7 + 1 }, (_, i) => addDays(from, i * 7));
}

export const daysOf = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

const DATE = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
/** "Thursday, December 31". */
export const longDay = (iso: string): string => DATE.format(new Date(`${iso}T12:00:00Z`));

/** "Spurs", "Trail Blazers". */
export function nickOf(abbrev: string): string {
  const name = NBA_TEAM_BY_ABBREV[abbrev]?.name;
  return !name ? abbrev : abbrev === "POR" ? "Trail Blazers" : name.slice(name.lastIndexOf(" ") + 1);
}
export const fullOf = (abbrev: string): string => NBA_TEAM_BY_ABBREV[abbrev]?.name ?? abbrev;

const [PERIOD, OVERTIME] = [12 * 60, 5 * 60];
/** When a period ends, in seconds from the tip. */
export const periodEnd = (period: number) => Math.min(period, 4) * PERIOD + Math.max(0, period - 4) * OVERTIME;

/** How far into the game a clock is; null where there is none to go by. */
export function playedAt(period: number | null | undefined, clock: string | null | undefined): number | null {
  const left = /^(\d+):(\d\d)$/.exec(clockText(clock));
  return period && left ? Math.max(periodEnd(period - 1), periodEnd(period) - Number(left[1]) * 60 - Number(left[2])) : null;
}

export interface GameRow {
  key: string;
  date: string;
  id: string | null;
  away: string;
  home: string;
  state: GameState;
  /** "Q3 6:40", "Final", "6:30 PM". */
  clock: string;
  /** The visitors' first; null before the tip. */
  score: readonly [number, number] | null;
  period: number;
  /** So many seconds of it are played; null where no clock says it. */
  played: number | null;
}

/** A game's row. `today`: a night that is over and still has a game to come had it called off. */
export function gameRow(g: GameInfo, today: string, tz?: string): GameRow {
  const state = gameState(g.status);
  const clock = state !== "scheduled" ? gameStatusText(g.status, g.period, g.game_clock, null, g.game_date, tz) : g.game_date < today ? "Not played" : g.start_time_et ? tipText(g.start_time_et, g.game_date, { tz }) : "No time yet";
  return { key: g.game_id ?? `${g.away_team}@${g.home_team}`, date: g.game_date, id: g.game_id, away: g.away_team, home: g.home_team, state, clock, score: state === "scheduled" ? null : [g.away_score ?? 0, g.home_score ?? 0], period: g.period ?? 0, played: state === "live" ? playedAt(g.period, g.game_clock) : null };
}

export const gameRows = (games: readonly GameInfo[], today: string, tz?: string): GameRow[] =>
  [...games].sort((a, b) => (a.start_time_et ?? "99").localeCompare(b.start_time_et ?? "99") || (a.game_id ?? "").localeCompare(b.game_id ?? "")).map((g) => gameRow(g, today, tz));

/** What a screen reader says of a game's row. */
export function gameSay(g: GameRow): string {
  const [a, h] = [nickOf(g.away), nickOf(g.home)];
  return g.score ? `${a} ${g.score[0]}, ${h} ${g.score[1]}, ${g.clock}` : `${a} at ${h}, ${g.clock}`;
}

export interface PeriodCell {
  /** What was scored in it; null for one that hasn't started. */
  points: number | null;
  won: boolean;
  /** It is being played. */
  now: boolean;
}
export interface Periods {
  names: string[];
  /** The visitors' first. */
  sides: readonly [PeriodCell[], PeriodCell[]];
}

/**
 * The points by period. The scores come sooner than these while a game is on, so what the period being played came to is
 * worked out from the score: the row then adds up to it at any moment.
 */
export function periodsOf(game: Pick<GameRow, "state" | "score" | "period">, away: readonly number[], home: readonly number[]): Periods | null {
  if (!game.score || game.period < 1) return null;
  const live = game.state === "live";
  const over = live ? game.period - 1 : Math.max(away.length, home.length);
  if (away.length < over || home.length < over || over + Number(live) < 1) return null;
  const count = Math.max(4, over + Number(live));
  const points = ([away, home] as const).map((side, s) => {
    const done = side.slice(0, over);
    return live ? [...done, Math.max(0, game.score![s]! - done.reduce((a, b) => a + b, 0))] : done;
  });
  const cells = (s: 0 | 1): PeriodCell[] =>
    Array.from({ length: count }, (_, i) => {
      const [mine, theirs] = [points[s]![i] ?? null, points[1 - s]![i] ?? null];
      return { points: mine, won: mine != null && theirs != null && mine > theirs, now: live && i === over };
    });
  return { names: Array.from({ length: count }, (_, i) => periodName(i + 1)), sides: [cells(0), cells(1)] };
}

/** "Fri Jan 1", for a game of another day. */
export const dayWord = (iso: string): string => `${dow(iso)} ${SHORT.format(new Date(`${iso}T12:00:00Z`))}`;
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const shortDay = (iso: string): string => SHORT.format(new Date(`${iso}T12:00:00Z`));

/** How much stands over an open game in a list of nights: the nights' own lines, its own included, and the games before it. Null when it isn't in them. */
export function gameSpan(nights: readonly { day: string; count: number; index: number }[], day: string): { nights: number; games: number } | null {
  let games = 0;
  for (const [i, n] of nights.entries()) {
    if (n.day === day) return n.index < 0 ? null : { nights: i + 1, games: games + n.index };
    games += n.count;
  }
  return null;
}
