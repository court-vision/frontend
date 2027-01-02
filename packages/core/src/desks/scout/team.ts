/** The numbers of a team's page: the stretch of its season it looks at, and what its games and its players came to over it. */
import { gameState } from "@cv/core/lib/scout";
import { dayAt, gamesIn, spanOf, startFor, type DateSpan, type Span } from "@cv/core/lib/scout-glance";
import type { ScheduleGame } from "@cv/core/types/games";
import type { TeamPlayerLines } from "@cv/core/types/nba-team";
import { signedOr } from "./people";
import { averagedRow, countedRow, eachOf, totalRow, type Row } from "./rows";
import { nickOf, shortDay } from "./slate";
import { windowWords } from "./window";

/** A game that is over. */
export type Played = ScheduleGame & { team_score: number; opponent_score: number };
export const marginOf = (g: Played) => g.team_score - g.opponent_score;

/** "vs Hornets", "at Hornets". */
export const againstOf = (g: Pick<ScheduleGame, "home" | "opponent">) => `${g.home ? "vs" : "at"} ${nickOf(g.opponent)}`;

/** A page opened on a team: its finished games, oldest first, and the span the page starts on. Null before the first one. */
export function playedOf(schedule: readonly ScheduleGame[], today: string): { games: Played[]; first: string; opens: DateSpan } | null {
  const games = schedule
    .filter((g): g is Played => gameState(g.status) === "final" && g.date <= today && g.team_score != null && g.opponent_score != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!games.length) return null;
  const first = games[0]!.date;
  return { games, first, opens: { from: dayAt(first, startFor(games, today, "default")), to: null } };
}

export interface TeamLook {
  span: Span;
  games: Played[];
  /** The days that its numbers are of: all of those games', or the one's that is picked. */
  days: ReadonlySet<string>;
  /** The span: "Last 14 days", "December", "This season". */
  name: string;
  /** What its players' numbers are of: "Players, a game", or the game that is picked. */
  head: string;
  facts: { label: string; say: string }[];
}

/** What a span of a team's games comes to. With one of them picked, what that game was. */
export function lookAtTeam(all: readonly Played[], range: DateSpan, today: string, picked: string | null): TeamLook {
  const first = all[0]!.date;
  const span = spanOf(range, first, today);
  const games = gamesIn(all, span.start, span.end);
  const one = picked ? games.find((g) => g.date === picked) : undefined;
  // The NBA Cup final is in no team's record
  const counted = games.filter((g) => !g.cup_final);
  const won = counted.filter((g) => marginOf(g) > 0).length;
  const each = (of: (g: Played) => number) => (one ? of(one) : games.length ? games.reduce((n, g) => n + of(g), 0) / games.length : null);
  const [digits, points, allowed, margin] = [one ? 0 : 1, each((g) => g.team_score), each((g) => g.opponent_score), each(marginOf)] as const;
  const say = (n: number | null) => n?.toFixed(digits) ?? "–";
  return {
    span,
    games,
    days: new Set((one ? [one] : games).map((g) => g.date)),
    name: windowWords(span, first, today).title,
    head: one ? `${againstOf(one)}, ${shortDay(one.date)}` : "Players, a game",
    facts: [
      one ? { label: "Result", say: marginOf(one) > 0 ? "Won" : "Lost" } : { label: "Record", say: counted.length ? `${won}–${counted.length - won}` : "–" },
      { label: "Points", say: say(points) },
      { label: "Allowed", say: say(allowed) },
      { label: "Margin", say: signedOr(margin, digits, digits ? "0.0" : "0") },
    ],
  };
}

export interface Averages {
  /** Most fantasy points first. */
  players: { id: number; name: string; position: string | null; games: number; row: Row }[];
  /** The team as a whole; null where nobody played. */
  total: Row | null;
}

/** What a team's players did on those days, a game: each over the games he played, the team over its own. */
export function averagesOf(players: readonly TeamPlayerLines[], days: ReadonlySet<string>): Averages {
  const over = players.map((p) => ({ ...p, games: p.games.filter((g) => days.has(g.date)) })).filter((p) => p.games.length);
  const all = over.flatMap((p) => p.games);
  const games = new Set(all.map((g) => g.date)).size;
  const one = days.size === 1;
  const team = averagedRow(eachOf(all, games || 1));
  return {
    players: over
      .map((p) => ({ p, each: eachOf(p.games) }))
      .sort((a, b) => b.each.fpts! - a.each.fpts! || b.each.min - a.each.min)
      .map(({ p, each }) => ({ id: p.nba_player_id, name: p.name, position: p.position, games: p.games.length, row: one ? countedRow(p.games[0]!) : averagedRow(each) })),
    // Minutes added up say nothing
    total: !all.length ? null : one ? totalRow(all) : { ...team, cells: team.cells.map((v, i) => (i ? v : "")) },
  };
}
