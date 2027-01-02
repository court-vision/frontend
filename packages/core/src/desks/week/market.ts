/**
 * The Week desk's market as both apps show it: what is asked, which free agents the filters and the sort leave,
 * and what is said of each. What an add is worth is the server's (`useWeekMarket`).
 */
import { useMemo, useState } from "react";
import { monthDay, pts } from "@cv/core/desks/week/format";
import type { MarketStats } from "@cv/core/desks/week/usePlayerLines";
import {
  DEFAULT_FILTERS,
  byStat,
  isInjured,
  joinBreakouts,
  marketCols,
  matchesFilters,
  positionLabel,
  type BreakoutRow,
  type MarketCol,
  type MarketFilters,
} from "@cv/core/lib/market";
import { returnText } from "@cv/core/lib/injury-report";
import type { Sport } from "@cv/core/lib/sports";
import { windowGames, type StatWindow } from "@cv/core/lib/statWindow";
import { chanceSay, turnOf, turnsSay } from "@cv/core/lib/turns";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { PositionFilter } from "@cv/core/types/draft";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { Gain, MarketAnswer, MarketRow } from "@cv/core/types/week-desk";

export type MarketMode = "week" | "day" | "breakouts";

const MARKET_MODES: ReadonlyArray<{ id: MarketMode; label: string; title: string }> = [
  { id: "week", label: "WEEK", title: "Held for the rest of the week: every remaining game counts" },
  { id: "day", label: "ONE DAY", title: "A pickup for one day's games" },
  { id: "breakouts", label: "BREAKOUTS", title: "A starter is out and his minutes go to someone" },
];
/** The ways the sport's market can be asked. */
export const marketModes = ({ market }: Sport): typeof MARKET_MODES => MARKET_MODES.filter((m) => m.id !== "breakouts" || market.breakouts);
/** What its list can be cut to. */
export const marketPositions = ({ draft }: Sport): readonly PositionFilter[] => ["all", ...draft.positions];

/** A free agent of the list, and what the server says he adds. */
export interface Ranked {
  fa: StreamerPlayer;
  row: MarketRow;
}

interface MarketListAsk {
  mode: MarketMode;
  /** The list as ranked for the week (or the day), best first; null until it is in. */
  answer: MarketAnswer | null;
  /** The free agents the answer names. */
  pool: StreamerPlayer[];
  /** Their averages over the window picked, which the list can be sorted by. */
  lines: MarketStats["lines"];
  /** Category leagues: fantasy points aren't the measure, so the stats leave them out. */
  categories: boolean;
  sport: Sport;
  breakouts: BreakoutCandidateResp[];
}

/** The list on screen: the server's order, narrowed by the filters and put in order of a stat when one is picked. */
export function useMarketList({ mode, answer, pool, lines, categories, sport, breakouts }: MarketListAsk) {
  const [filters, setFilters] = useState<MarketFilters>(DEFAULT_FILTERS);
  const ranked = useMemo<Ranked[]>(() => {
    const byId = new Map(pool.map((fa) => [fa.player_id, fa]));
    return (answer?.rows ?? []).flatMap((row) => {
      const fa = byId.get(row.player);
      return fa ? [{ fa, row }] : [];
    });
  }, [answer, pool]);
  const rowOf = useMemo(() => new Map(ranked.map((r) => [r.fa.player_id, r.row])), [ranked]);
  // The stat the list is in order of; null is the order it came in, by what each adds.
  const cols = marketCols(categories, sport);
  const [sortKey, setSortKey] = useState<MarketCol["key"] | null>(null);
  const sort = mode === "breakouts" ? null : (cols.find((c) => c.key === sortKey) ?? null);
  const shown = useMemo(() => {
    if (mode === "breakouts") return [];
    const found = ranked.filter((r) => matchesFilters(r.fa, filters));
    return sort ? byStat(found, lines, sort) : found;
  }, [mode, ranked, filters, sort, lines]);
  const breakoutRows = useMemo<BreakoutRow[]>(() => (mode === "breakouts" ? joinBreakouts(breakouts, pool) : []), [mode, breakouts, pool]);
  return {
    filters,
    setFilters: (patch: Partial<MarketFilters>) => setFilters((f) => ({ ...f, ...patch })),
    /** Everyone ranked, whatever the filters leave of them. */
    ranked,
    /** What the server says of a free agent, by ESPN id. */
    rowOf,
    cols,
    sort,
    setSort: setSortKey,
    shown,
    breakoutRows,
  };
}

// ---- in words ----

/** What the market holds, in words: its head's line, and a phone's market row. */
export function marketSummary({ mode, found, breakouts, room }: { mode: MarketMode; found: number; breakouts: BreakoutCandidateResp[]; room: number }): string {
  return (
    (mode === "breakouts" ? `${breakouts.length} candidates` : `${found} free agents`) +
    (room > 0 ? ` · ${room} open roster spot${room === 1 ? "" : "s"}` : "")
  );
}

/** Why the list has nobody in it. */
export function emptySay({ mode, day, ranked }: { mode: MarketMode; day: number | null; ranked: number }): string {
  if (mode === "breakouts") return "No breakout candidates right now.";
  if (ranked) return "Nobody matches these filters.";
  if (mode !== "day") return "No free agents to show.";
  return day == null ? "No day left this week to pick up for." : "No free agent plays that day.";
}

/** The window in words, for one player ("his last 10 games") or for all of them. */
export function windowWords(window: StatWindow, whose: "his" | "each player's"): string {
  const n = windowGames(window);
  return n == null ? "this season" : `${whose} last ${n === 1 ? "game" : `${n} games`}`;
}

/** What a move does: to the day asked for, or to the week. */
export const gainFor = (g: Gain, day: number | null): number => (day != null ? (g.byDay[day] ?? 0) : g.week);

/** Which way a gain goes: level when it rounds to nothing. */
export const gainSign = (gain: number | null): "none" | "up" | "down" | "flat" =>
  gain == null ? "none" : gain > 0.05 ? "up" : gain < -0.05 ? "down" : "flat";

export interface AgentSay {
  sport: Sport;
  /** A category league: a price is his value over all of its categories. */
  byStats: boolean;
  /** The one day the list is for, or null for what is left of the week. */
  day: number | null;
}

/**
 * "LAL · PG/SG · 24.1 exp": the price his gain is built on, or his recent average when no live projection has him.
 * In a category league (`byStats`) both are his value over all of its categories, "31.4 val": no points, and no
 * longer than those, since his injury and waivers tags share the line. Where players take turns the price is one of
 * them, so how many he is expected to have goes before it, "SEA · SP · 1.4 starts at 9.8", or how likely he is to have
 * one that day, "97% to start, 13.6".
 */
export function agentFacts(fa: StreamerPlayer, { worth, turns }: MarketRow, { sport, byStats, day }: AgentSay): string {
  const price = pts(worth.value);
  const said = turns
    ? Math.max(...turns.days) < 0.005
      ? "not expected to play"
      : day != null
        ? `${chanceSay(turns, day)}, ${price}${byStats ? " val" : ""}`
        : `${turnsSay(turns)} at ${price}${byStats ? " val" : ""}`
    : `${price}${byStats ? " val" : worth.live ? " exp" : "/g"}`;
  return `${fa.team} · ${positionLabel(fa, sport)} · ${said}`;
}

/** The same price in full: `over` says of which games, "a game over his games left this week". */
export function worthTitle({ live }: Pick<MarketRow["worth"], "live">, over: string, byStats: boolean): string {
  if (byStats) return `${live ? `Expected value ${over}` : "Value a game: his recent average"}. Value is how much he helps over all of your league's categories at once`;
  return live ? `Expected points ${over}` : "Points a game: his recent average";
}

/** What `agentFacts` says, in full. */
export function agentTitle({ worth, turns }: MarketRow, { byStats, day }: Omit<AgentSay, "sport">): string {
  if (!turns) return worthTitle(worth, `${day != null ? "that day" : "a game over his games left this week"}: his role and his chance of playing counted`, byStats);
  const turn = turnOf(turns);
  return day != null
    ? `How likely he is to ${turn === "start" ? "start" : "play"} that day, and ${byStats ? "his value" : "the points expected of him"} if he does`
    : worthTitle(worth, `a ${turn}, after how many ${turn}s he is likely to have on your team this week`, byStats);
}

/**
 * What dropping a player gives up a game: over the rest of the season ("24.1 ROS"), or his average when nothing prices
 * that ("24.1/g"). Where players take turns it is a day's, "2.7 a day ROS", so that nobody reads it against a start.
 */
export function dropFacts({ season, avg }: { season: number | null; avg: number | null }, { sport, byStats }: Omit<AgentSay, "day">): string {
  const [price, over] = season != null ? [season, sport.takesTurns ? " a day ROS" : " ROS"] : [avg, byStats ? "" : "/g"];
  return `${pts(price)}${byStats ? " value" : ""}${over}`;
}

/** The season's price in full. */
export const dropTitle = ({ sport, byStats }: Omit<AgentSay, "day">): string =>
  worthTitle(
    { live: true },
    sport.takesTurns ? "a day over the rest of the season, the days he doesn't play counted" : "a game over the rest of the season, the games he is expected to miss counted",
    byStats
  );

/** "WAIVERS 11/12": he is on waivers, and until when. Null when he is free now. */
export const waiversTag = (fa: StreamerPlayer): string | null =>
  fa.acquisition_status === "waivers" ? `WAIVERS${fa.waivers_until ? ` ${monthDay(fa.waivers_until)}` : ""}` : null;

/** "DTD", "OUT": his injury tag, if he has one. */
export const injuryTag = (fa: StreamerPlayer): string | null => (isInjured(fa) ? (fa.injury_status ?? "INJ").replace("DAY_TO_DAY", "DTD") : null);

/** Whose minutes a breakout candidate gets: "Victor Wembanyama · 31 min · back about Nov 20". */
export function breakoutWhy({ injured_player: p }: BreakoutCandidateResp, seasonEnd: string): string {
  return `${p.name} · ${p.avg_min.toFixed(0)} min · ${returnText(p.expected_return, seasonEnd) ?? "no return date"}`;
}

/** What says that he does: "#2 on the depth chart · +6.1 min · 24.0 FP/g in 5 games without him". A category league (`byStats`) has no use for the points. */
export function breakoutSignals({ signals: g }: BreakoutCandidateResp, byStats: boolean = false): string {
  return `#${g.depth_rank} on the depth chart · +${g.projected_min_boost.toFixed(1)} min${g.opp_fpts_avg != null && !byStats ? ` · ${g.opp_fpts_avg.toFixed(1)} FP/g in ${g.opp_game_count} games without him` : ""}`;
}
