/** The numbers of a player's page: the span of games it looks at, and what they come to against his season. */
import { averageLine, lineFromAvg, sortLogs } from "@cv/core/lib/scout";
import { dayAt, dayIndex, gameResult, gamesIn, rangeOf, spanDays, spanOf, startFor, type DateSpan, type Span } from "@cv/core/lib/scout-glance";
import type { GameLog, PercentileData, PlayerStats } from "@cv/core/types/player";
import { averagedOf, averagedRow, changeRow, countedRow, worthRow, type Averaged, type Row } from "./rows";
import { shortDay } from "./slate";

/** The spans to pick at a touch: how many days back, or the whole season. */
export const SPANS = [
  { key: 7, label: "7 days" },
  { key: 14, label: "14 days" },
  { key: 30, label: "30 days" },
  { key: 0, label: "Season" },
] as const;
export type SpanKey = (typeof SPANS)[number]["key"];

/** A quick span as dates. */
export function quickSpan(key: SpanKey, first: string, today: string): DateSpan {
  const last = spanDays(first, today) - 1;
  return rangeOf({ start: key ? Math.max(0, last - key + 1) : 0, end: last }, first, today);
}

/** The quick span that a pair of handles stands on, if any. */
export function quickOf(span: Span, first: string, today: string): SpanKey | null {
  const last = spanDays(first, today) - 1;
  if (span.end < last) return null;
  if (span.start === 0) return 0;
  return SPANS.find((s) => s.key && s.key === last - span.start + 1)?.key ?? null;
}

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
  /** "Last 14 days", "Dec 3–20", "This season"; whom he played, of one game. */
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

/** "Dec 3–20", "Nov 28–Dec 5". */
const fromTo = (a: string, b: string): string => (a === b ? shortDay(a) : `${shortDay(a)}–${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : shortDay(b)}`);

/** What a span of his games comes to. With one of them picked, what that game was. */
export function lookAt(stats: PlayerStats, logs: readonly GameLog[], range: DateSpan, today: string, picked: string | null): Look {
  const first = logs[0]!.date;
  const span = spanOf(range, first, today);
  const last = spanDays(first, today) - 1;
  const games = gamesIn(logs, span.start, span.end);
  const season = averagedOf(lineFromAvg(stats.avg_stats, stats.games_played));
  const one = picked ? games.find((g) => g.date === picked) : undefined;
  const line = averageLine(one ? [one] : games);
  const now: Averaged | null = line && averagedOf(line);
  // The whole season against itself says nothing
  const change = now && (one || games.length < logs.length) ? changeRow(now, season) : null;
  const quick = quickOf(span, first, today);
  const title = one ? opponentOf(one) : quick === 0 ? "This season" : span.end >= last ? `Last ${many(last - span.start + 1, "day")}` : fromTo(dayAt(first, span.start), dayAt(first, span.end));
  return {
    span,
    games,
    title,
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
