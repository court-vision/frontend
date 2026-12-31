import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import {
  getEspnMarketMovement,
  getEspnRankings,
  getLivePlayerRanking,
  getLivePlayersToday,
  getLiveRankings,
  getPlayerProfile,
  getPlayerProjection,
  getPlayerTrends,
  searchPlayers,
} from "@cv/core/lib/generated/calls";
import { getTodayDate } from "@cv/core/hooks/useGames";
import { onLiveBeat, pipelineWriting } from "@cv/core/lib/live-beat";
import { useLiveWire } from "@cv/core/hooks/useLiveWire";
import { addDays } from "@cv/core/lib/calendar-day";
import type { ESPNMarketPlayer, MarketDirection, MarketSort } from "@cv/core/types/scout";

/**
 * The Scout desk's own queries: the player directory, and the per-player
 * extras beyond stats (profile, trends, projection, ESPN market line) plus
 * the ESPN market's movers. All public.
 */
export const scoutKeys = {
  search: (q: string) => ["players", "search", q] as const,
  profile: (id: number) => ["players", "profile", id] as const,
  trends: (id: number) => ["players", "trends", id] as const,
  projection: (id: number) => ["players", "projection", id] as const,
  market: (name: string) => ["market", "espn", "by-name", name] as const,
  movers: (from: string, to: string, metric: MarketSort, direction: MarketDirection, limit: number) =>
    ["market", "espn", "movement", from, to, metric, direction, limit] as const,
  liveBoard: () => ["rankings", "live"] as const,
  liveRank: (id: number) => ["players", "live-rank", id] as const,
};

/**
 * Name search over the player dimension; two characters before it asks. The
 * last answer stays as placeholder data while the next term is asked for, so
 * the list doesn't blank between terms (`directoryMatches` trims it to what
 * still matches).
 */
export function playerSearchQuery(q: string) {
  const term = q.trim();
  return queryOptions({
    queryKey: scoutKeys.search(term),
    queryFn: ({ signal }) => searchPlayers({ signal, query: { q: term, limit: 12 } }, null),
    enabled: term.length >= 2,
    staleTime: 1000 * 60 * 10,
    placeholderData: keepPreviousData,
    meta: { toast: false },
  });
}

export function usePlayerSearchQuery(q: string) {
  return useQuery(playerSearchQuery(q));
}

export function usePlayerProfileQuery(playerId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.profile(playerId!),
    queryFn: ({ signal }) => getPlayerProfile.orNull({ signal, path: { player_id: playerId! } }),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 60,
    meta: { toast: false },
  });
}

export function usePlayerTrendsQuery(playerId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.trends(playerId!),
    queryFn: ({ signal }) => getPlayerTrends.orNull({ signal, path: { player_id: playerId! } }),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 15,
    meta: { toast: false },
  });
}

export function usePlayerProjectionQuery(playerId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.projection(playerId!),
    queryFn: ({ signal }) => getPlayerProjection.orNull({ signal, path: { player_id: playerId! } }),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 60,
    meta: { toast: false },
  });
}

/**
 * A player's ESPN market line. The market has no per-player route, so this
 * searches it by name and keeps the row with his NBA id.
 */
export function useEspnMarketLineQuery(name: string | null, playerId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.market(name ?? ""),
    queryFn: ({ signal }) => getEspnRankings({ signal, query: { name: name!, limit: 10 } }, null),
    enabled: !!name && !!playerId && enabled,
    staleTime: 1000 * 60 * 60,
    select: (data): ESPNMarketPlayer | null => data?.players.find((p) => p.player_id === playerId) ?? null,
    meta: { toast: false },
  });
}

/** Who moved most in the ESPN market over the last `days` days, by `metric`. */
export function useEspnMarketMoversQuery(
  days: number,
  metric: MarketSort,
  direction: MarketDirection = "both",
  limit: number = 40,
  enabled: boolean = true
) {
  const to = getTodayDate();
  const from = addDays(to, -days);
  return useQuery({
    queryKey: scoutKeys.movers(from, to, metric, direction, limit),
    queryFn: ({ signal }) =>
      getEspnMarketMovement({ signal, query: { from_as_of: from, to_as_of: to, metric, direction, limit } }, null),
    enabled,
    staleTime: 1000 * 60 * 30,
    meta: { toast: false },
  });
}

/**
 * Court Vision's two rest-of-season boards as stored this morning: everyone
 * ranked, his move over a day and a week, and ESPN's rank beside him. One
 * body for both boards, rebuilt once a morning, so it is asked for once and
 * kept; the Rankings board, the front sheet's movers and a board switch all
 * read the same copy.
 */
export function useLiveRankingsQuery(enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.liveBoard(),
    queryFn: ({ signal }) => getLiveRankings({ signal }, null),
    enabled,
    staleTime: 1000 * 60 * 10,
    meta: { toast: false },
  });
}

/** One player's place on this morning's boards and his rank on every stored day. */
export function useLivePlayerRankQuery(playerId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: scoutKeys.liveRank(playerId!),
    queryFn: ({ signal }) => getLivePlayerRanking.orNull({ signal, path: { player_id: playerId! } }),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 10,
    meta: { toast: false },
  });
}

/**
 * Today's live box-score lines for everyone who has played. While the live
 * pipeline is writing them it is read a second after each write (every 15 s:
 * `liveReadMs`), or pushed each write by the live wire when it is up; every
 * minute otherwise. Off while nothing on the desk shows them.
 */
export function useLiveLeadersQuery(enabled: boolean = true) {
  const query = useQuery({
    queryKey: ["live", "players", "today", "scout"],
    queryFn: async ({ signal }) => {
      const data = await getLivePlayersToday({ signal });
      return {
        gameDate: data.game_date,
        players: [...data.players].sort((a, b) => b.fpts - a.fpts),
        liveAgeMs: data.live_age_ms ?? null,
      };
    },
    enabled,
    staleTime: 0,
    refetchInterval: onLiveBeat<{ liveAgeMs: number | null }>((data) => data?.liveAgeMs, 60 * 1000),
    refetchOnWindowFocus: true,
    // Live polling: the next poll is the retry, and the sheet shows its own badge
    retry: false,
    meta: { toast: false },
  });
  // While the pipeline writes, the live wire pushes the lines here instead (packages/core/src/lib/live-wire.ts).
  useLiveWire(enabled && pipelineWriting(query.data?.liveAgeMs, query.dataUpdatedAt));
  return query;
}
