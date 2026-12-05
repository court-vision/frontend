/**
 * The matchup week so far, player by player: each side's players ranked by the
 * fantasy points that counted for them (scored in an active spot), with what
 * they scored on the bench or IR, which didn't count, kept apart.
 *
 * Built from the days already played and today (`buildMatchupDay`), so a
 * finished day sits each side as it stood when its lineup is on record, and in
 * today's spots when it isn't. Pass the week as ESPN holds it (no staged moves,
 * no previewed add): a move not yet sent never counted.
 */
import { buildMatchupDay, type DuelSide, type MatchupDay } from "./matchup-day";
import type { SeatGroup, WeekGrid, WeekSource } from "./week-grid";

export interface WeekScorer {
  id: number;
  name: string;
  team: string;
  nbaId: number | null;
  /** Points scored in an active spot, a game under way included. */
  counted: number;
  /** Games that counted, finished or under way. */
  games: number;
  /** Points scored on the bench or IR: shown, never counted. */
  benched: number;
  benchGames: number;
  /** A game that counts is under way. */
  live: boolean;
  /** Off the roster since (dropped this week). */
  gone: boolean;
}

export interface WeekSide {
  /** Best first: counted points, then bench points, then name. */
  players: WeekScorer[];
  counted: number;
  benched: number;
}

export interface WeekSummary {
  you: WeekSide;
  opp: WeekSide;
  /** Some day has been played or is under way. */
  started: boolean;
  /** Finished days whose spots are today's (no lineup on record), so who counted there is approximate. */
  approximate: number[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function tally(into: Map<number, WeekScorer>, side: DuelSide | null, group: SeatGroup, gone: ReadonlySet<number>) {
  // A previewed free agent never scored for the team, and the player he'd drop is in his own spot.
  if (!side || side.incoming || side.outgoing || group === "drop") return;
  let p = into.get(side.id);
  if (!p) {
    p = {
      id: side.id,
      name: side.name,
      team: side.team,
      nbaId: side.nbaId,
      counted: 0,
      games: 0,
      benched: 0,
      benchGames: 0,
      live: false,
      gone: gone.has(side.id),
    };
    into.set(side.id, p);
  }
  // `projected` is a game still to come (or none): nothing scored.
  if (side.projected || side.fpts == null || !side.game) return;
  // An active spot's game counts (even under a stale "out"); a bench or IR spot's never does. A
  // finished day with no lineup on record sits in today's spots, and is split by them too, though
  // its day total counts every game.
  if (group === "active") {
    p.counted += side.fpts;
    p.games += 1;
    if (side.game.status === "live") p.live = true;
  } else {
    p.benched += side.fpts;
    p.benchGames += 1;
  }
}

function ranked(players: Map<number, WeekScorer>): WeekSide {
  const list = [...players.values()].map((p) => ({ ...p, counted: round1(p.counted), benched: round1(p.benched) }));
  list.sort((a, b) => b.counted - a.counted || b.benched - a.benched || a.name.localeCompare(b.name));
  return {
    players: list,
    counted: round1(list.reduce((s, p) => s + p.counted, 0)),
    benched: round1(list.reduce((s, p) => s + p.benched, 0)),
  };
}

/** The week so far for both sides. `days` are the matchup's days already built from the same grid, when at hand. */
export function weekSummary(source: WeekSource, grid: WeekGrid, days?: readonly MatchupDay[]): WeekSummary {
  const built = days ?? source.days.map((d) => buildMatchupDay(source, grid, d.index));
  const goneYou = new Set((source.gone?.mine ?? []).map((p) => p.id));
  const goneOpp = new Set((source.gone?.opp ?? []).map((p) => p.id));
  const you = new Map<number, WeekScorer>();
  const opp = new Map<number, WeekScorer>();
  const approximate: number[] = [];
  let started = false;
  for (const md of built) {
    if (md.kind === "future") continue;
    started = true;
    if (md.kind === "past" && (md.spotsAsToday.you || md.spotsAsToday.opp)) approximate.push(md.day);
    for (const r of md.rows) {
      tally(you, r.you, r.group, goneYou);
      tally(opp, r.opp, r.group, goneOpp);
    }
  }
  return { you: ranked(you), opp: ranked(opp), started, approximate };
}
