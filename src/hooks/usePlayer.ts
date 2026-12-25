import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { find } from "@/lib/api";

export type PlayerIdType = "espn" | "nba";

// Query keys
export const playerKeys = {
  all: ["players"] as const,
  stats: (playerId: number, idType: PlayerIdType, window: string = "season") =>
    [...playerKeys.all, "stats", idType, playerId, window] as const,
  percentiles: (playerId: number) =>
    [...playerKeys.all, "percentiles", playerId] as const,
};

/** One player's stats over one window ("season", "l7"...), by either of his ids. Null for one without any. */
export function readPlayerStats(id: number, idType: PlayerIdType, window: string = "season") {
  const who = idType === "espn" ? { espn_id: id } : { player_id: id };
  return find("GET /v1/players/stats", { query: { ...who, window: window === "season" ? undefined : window } });
}

/** One player's stats over one window: the hook's query, and what a prefetch asks so it fills the same cache entry. */
export function playerStatsQuery(playerId: number, idType: PlayerIdType = "espn", window: string = "season") {
  return queryOptions({
    queryKey: playerKeys.stats(playerId, idType, window),
    queryFn: () => readPlayerStats(playerId, idType, window),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

// Hooks
export function usePlayerStatsQuery(
  playerId: number | null,
  idType: PlayerIdType = "espn",
  window: string = "season"
) {
  return useQuery({
    ...playerStatsQuery(playerId!, idType, window),
    enabled: !!playerId,
    // Switching windows swaps the numbers in place instead of blanking the card.
    placeholderData: keepPreviousData,
  });
}

export function usePlayerPercentilesQuery(playerId: number | null) {
  return useQuery({
    queryKey: playerKeys.percentiles(playerId!),
    queryFn: () => find("GET /v1/players/{player_id}/percentiles", { path: { player_id: playerId! } }),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 15, // 15 minutes - percentiles change slowly
  });
}

