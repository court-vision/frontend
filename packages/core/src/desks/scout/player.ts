/** The numbers of a player's page: the span of games it looks at, and what they come to against his season. */
import { seasonOf } from "@cv/core/lib/market";
import { ageOn, averageLine, lineFromAvg, sortLogs } from "@cv/core/lib/scout";
import { dayAt, dayIndex, gameResult, gamesIn, spanDays, spanOf, startFor, type DateSpan, type Span } from "@cv/core/lib/scout-glance";
import type { GameLog, PercentileData, PlayerStats } from "@cv/core/types/player";
import type { LivePlayerRankData, PlayerProfileDetails } from "@cv/core/types/scout";
import { nth } from "./people";
import { CELLS, averagedOf, averagedRow, changeRow, countedRow, worthRow, type Averaged, type Row } from "./rows";
import { shortDay } from "./slate";
import { windowWords, type DayValue } from "./window";

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A page opened on a player: his games oldest first, and the span his summary starts on. */
export function gamesOf(stats: PlayerStats | null | undefined, today: string): { logs: GameLog[]; first: string; opens: DateSpan } | null {
  const logs = sortLogs(stats?.game_logs ?? []);
  if (!logs.length) return null;
  const first = logs[0]!.date;
  return { logs, first, opens: { from: dayAt(first, startFor(logs, today, "default")), to: null } };
}

export interface Look {
  span: Span;
  games: GameLog[];
  /** The span: "Last 14 days", "December", "Dec 3–20", "This season". */
  name: string;
  /** The same beside a change: "In 14 days", "In December". */
  over: string;
  /** Its name too; whom he played, of one game. */
  title: string;
  /** What its line is of: "A game", or the day of the one that is picked. */
  head: string;
  /** All of his games, so there is no season beside it to hold it against. */
  whole: boolean;
  /** "5 games". */
  count: string;
  /** Null where he had no game in it. */
  row: Row | null;
  change: ReturnType<typeof changeRow> | null;
  worth: ReturnType<typeof worthRow>;
}

/** What a span of his games comes to. With one of them picked, what that game was. */
export function lookAt(stats: PlayerStats, logs: readonly GameLog[], range: DateSpan, today: string, picked: string | null): Look {
  const first = logs[0]!.date;
  const span = spanOf(range, first, today);
  const games = gamesIn(logs, span.start, span.end);
  const season = averagedOf(lineFromAvg(stats.avg_stats, stats.games_played));
  const one = picked ? games.find((g) => g.date === picked) : undefined;
  const line = averageLine(one ? [one] : games);
  const now: Averaged | null = line && averagedOf(line);
  // The whole season against itself says nothing
  const change = now && (one || games.length < logs.length) ? changeRow(now, season) : null;
  const { title: name, over } = windowWords(span, first, today);
  return {
    span,
    games,
    name,
    over,
    title: one ? opponentOf(one) : name,
    head: one ? shortDay(one.date) : "A game",
    whole: !one && games.length === logs.length,
    count: one ? (resultOf(one) ?? "1 game") : many(games.length, "game"),
    row: one ? countedRow(one) : now && averagedRow(now, 1),
    change,
    worth: worthRow(one ? [one] : games, stats.point_weights),
  };
}

/** "vs CHA", "@CHA". */
export const opponentOf = (g: Pick<GameLog, "opponent" | "home">): string => (!g.opponent ? "Game" : g.home === false ? `@${g.opponent}` : `vs ${g.opponent}`);

/** "Won 123–104". */
export function resultOf(g: GameLog): string | null {
  const r = gameResult(g);
  return r && `${r.won ? "Won" : "Lost"} ${r.us}–${r.them}`;
}

/**
 * Who he is, in a few words each, what matters most first: "22 years", "7′4″", "235 lb", "4th season", "1st pick, 2023", "France".
 * What the league doesn't tell is left out.
 */
export function aboutOf(p: PlayerProfileDetails | null | undefined, today: string): string[] {
  if (!p) return [];
  const age = ageOn(p.birthdate, today);
  const tall = /^(\d+)-(\d+)$/.exec(p.height ?? "");
  // Counted here: the years of experience that are stored go up with the calendar's year, in the middle of a season
  const season = p.from_year && Number(seasonOf(today).slice(0, 4)) - p.from_year + 1;
  const from = p.country && p.country !== "USA" ? p.country : p.school;
  return [
    age != null && `${age} years`,
    tall && `${tall[1]}′${tall[2]}″`,
    p.weight && `${p.weight} lb`,
    season != null && (season > 1 ? `${nth(season)} season` : "Rookie"),
    p.draft_year == null ? "Undrafted" : p.draft_number != null && `${nth(p.draft_number)} pick, ${p.draft_year}`,
    from && from !== "-" && from,
  ].filter((say): say is string => !!say);
}

/** A game that is still to be played, as a line of its own: every number has its place already. */
export const TO_PLAY: Row = { cells: CELLS.map(() => "–"), fg: "–", ft: "", value: "–" };

/** Why a window has no numbers: "No games in the last 7 days." */
export const noneIn = (name: string): string => `No games ${name === "Today" ? "today" : name.startsWith("Last") ? `in the ${name.toLowerCase()}` : /\d/.test(name) ? "in these days" : `in ${name}`}.`;

/** His rank on every day that ranks were stored, ours or ESPN's. */
export function ranksOf(rank: LivePlayerRankData | null | undefined, of: "points" | "espn_points"): DayValue[] {
  if (!rank) return [];
  const his = new Map(rank.history.map(({ as_of: day, [of]: value }) => [day, value]));
  return (of === "points" ? rank.board_days : rank.espn_days).map((day) => ({ day, value: his.get(day) ?? null }));
}

/** How many of the league's players he beats at each stat, of a hundred. */
export function beatsRow(p: PercentileData | null | undefined): Row | null {
  if (!p) return null;
  const say = (n: number | null | undefined) => (n == null ? "–" : String(Math.round(n)));
  return { cells: [p.avg_minutes, p.avg_points, p.avg_rebounds, p.avg_assists, p.avg_steals, p.avg_blocks, p.avg_fg3m, p.avg_turnovers].map(say), fg: say(p.avg_fg_pct), ft: say(p.avg_ft_pct), value: say(p.avg_fpts) };
}

/** Where each of his games lies on the days of the span's slider, from 0 to 1. */
export const ticksOf = (logs: readonly GameLog[], today: string): number[] => {
  const days = spanDays(logs[0]!.date, today);
  return logs.map((g) => (days > 1 ? dayIndex(logs[0]!.date, g.date) / (days - 1) : 0));
};
