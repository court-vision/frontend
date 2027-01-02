/** How an open game went: its score by the game's own clock, for the chart between its two teams. */
import { clockText, favoured, gameState, periodName } from "@cv/core/lib/scout";
import type { GameScoreSnapshot } from "@cv/core/types/games";
import { nickOf, periodEnd, playedAt, type GameRow } from "./slate";

export interface Moment {
  /** So many seconds into the game. */
  at: number;
  /** "Q3 4:05". */
  clock: string;
  /** The visitors' first. */
  score: readonly [number, number];
  /** The home side's chance to win then. */
  chance: number | null;
}
export interface Course {
  /** The tip, then one for each score there was. The last one is now, or the end. */
  moments: Moment[];
  /** When each period ends, those to come too. */
  ends: number[];
}

const pointsOf = ([away, home]: readonly [number, number]) => away + home;

/**
 * The scores that were kept of a game, each at the moment it was first seen. They are read again now and then, and the score
 * of a game that is on is pushed: so its row says where it stands. Null for a game whose scores were not kept.
 */
export function courseOf(history: readonly GameScoreSnapshot[], game: Pick<GameRow, "state" | "score" | "period" | "played" | "clock">): Course | null {
  const moments: Moment[] = [{ at: 0, clock: periodName(1), score: [0, 0], chance: null }];
  const add = (m: Moment) => {
    const last = moments[moments.length - 1]!;
    // A clock that was put back: the score is what it was all the same
    const next = { ...m, at: Math.max(last.at, m.at) };
    if (next.score.join() !== last.score.join()) moments.push(next);
    else if (last.chance == null) moments[moments.length - 1] = { ...last, chance: next.chance };
  };
  let end: Moment | null = null;
  let periods = Math.max(4, game.period);
  for (const h of history) {
    const at = gameState(h.game_status) === "scheduled" ? null : playedAt(h.period, h.game_clock);
    if (at == null) continue;
    end = { at, clock: `${periodName(h.period)} ${clockText(h.game_clock)}`, score: [h.away_score, h.home_score], chance: h.home_win_chance ?? null };
    add(end);
    periods = Math.max(periods, h.period!);
  }
  if (!end) return null;
  // The two are read apart, so either can be behind: the row is the newer one where its clock or its points are further on
  if (game.state === "live" && game.score && game.played != null && (game.played > end.at || pointsOf(game.score) > pointsOf(end.score))) {
    end = { at: game.played, clock: game.clock, score: game.score, chance: end.chance };
  }
  if (game.state === "final" && game.score) end = { at: periodEnd(periods), clock: "Final", score: game.score, chance: null };
  add(end);
  const last = moments[moments.length - 1]!;
  if (end.at > last.at) moments.push(end);
  else if (end.clock === "Final") moments[moments.length - 1] = { ...last, clock: end.clock, chance: null };
  return moments.length > 1 ? { moments, ends: Array.from({ length: periods }, (_, i) => periodEnd(i + 1)) } : null;
}

/** "Spurs by 21", "Even". */
export function leadSay([away, home]: readonly [number, number], game: Pick<GameRow, "away" | "home">): string {
  return away === home ? "Even" : `${nickOf(away > home ? game.away : game.home)} by ${Math.abs(away - home)}`;
}

/** "Spurs 72% to win", "50% to win". */
export function chanceSay(chance: number | null, game: Pick<GameRow, "away" | "home">): string | null {
  const f = favoured(chance, game.away, game.home);
  return f && `${f.team ? `${nickOf(f.team)} ` : ""}${f.pct}% to win`;
}

/** "Spurs by 21, 99% to win", and the team with the better chance where it isn't the one ahead: "Wizards by 2, Spurs 84% to win". */
export function momentSay({ score, chance }: Moment, game: Pick<GameRow, "away" | "home">): string {
  const [lead, say] = [score[0] - score[1], chanceSay(chance, game)];
  const ahead = `${nickOf(lead > 0 ? game.away : game.home)} `;
  return [leadSay(score, game), say && (lead && say.startsWith(ahead) ? say.slice(ahead.length) : say)].filter(Boolean).join(", ");
}

/** The most either side was ahead by, and when. */
export function leadsOf({ moments }: Course): readonly [Moment | null, Moment | null] {
  const most = (sign: 1 | -1) => moments.reduce<Moment | null>((best, m) => ((m.score[0] - m.score[1]) * sign > (best ? (best.score[0] - best.score[1]) * sign : 0) ? m : best), null);
  return [most(1), most(-1)];
}
