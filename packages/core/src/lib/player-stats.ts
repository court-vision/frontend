/**
 * The Week desk's player stats pane: the pure parts. Who a stats id names
 * (yours, the opponent's, a free agent) is the desk's to resolve; this turns
 * what it finds into the pane's player and sums his week.
 */
import type { DayGame, SourceOpponent, SourcePlayer, WeekDay } from "@cv/core/types/week-desk";

/** Whose player the pane shows: yours, a free agent in the market, or the opponent's. */
export type StatsKind = "mine" | "fa" | "opp";

/** An opponent's player as the pane reads him (no lineup slots of yours to fill). */
export function opponentAsPlayer(opp: SourceOpponent): SourcePlayer {
  return {
    id: opp.id,
    name: opp.name,
    team: opp.team,
    nbaId: opp.nbaId,
    avg: opp.avg,
    season: null,
    injury: opp.injury,
    eligible: [],
    games: opp.games,
  };
}

export interface WeekSummary {
  /** Games played or under way. */
  played: number;
  /** Their points (live ones so far). */
  scored: number;
  /** Games still to tip, not ruled out. */
  left: number;
  /** What they are expected to bring: each at its own price, which counts his chance to play it, or at his points per game where it has none. */
  projected: number;
  /** Every one of them has a price of its own. */
  adjusted: boolean;
}

/** A game to come at the chance that he plays it: the day's price, or what the engine says of the game. */
const priced = (player: SourcePlayer, g: DayGame, day: number): number | null =>
  player.dayAvg?.[day] ?? (g.ifPlays != null && g.chance != null ? g.ifPlays * g.chance : null);

/**
 * What his week has given and has left. A game ruled out counts neither way, nor
 * does a played one with no points on record (a DNP), as in the matchup view.
 */
export function weekSummary(player: SourcePlayer, days: readonly WeekDay[], todayIndex: number | null): WeekSummary {
  let played = 0;
  let scored = 0;
  let left = 0;
  let projected = 0;
  let adjusted = true;
  days.forEach((_, i) => {
    const g = player.games[i];
    if (!g || g.out) return;
    if (g.status === "final" || g.status === "live") {
      if (g.fpts == null) return;
      played++;
      scored += g.fpts;
    } else if (todayIndex == null || i >= todayIndex) {
      const price = priced(player, g, i);
      left++;
      projected += price ?? player.avg;
      adjusted &&= price != null;
    }
  });
  return { played, scored, left, projected, adjusted };
}
