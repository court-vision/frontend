import { useQuery } from "@tanstack/react-query";
import { getGame, getGamesOnDate } from "@cv/core/lib/generated/calls";
import { onLiveBeat, pipelineWriting } from "@cv/core/lib/live-beat";
import { useLiveWire } from "@cv/core/hooks/useLiveWire";
import { getTodayDate } from "@cv/core/lib/nba-date";
import { gameDetailPollMs } from "@cv/core/lib/scout";
import type { GamesOnDateData } from "@cv/core/types/games";

export { getTodayDate };

// Query keys
export const gamesKeys = {
  all: ["games"] as const,
  onDate: (date: string) => [...gamesKeys.all, "date", date] as const,
  detail: (date: string, gameId: string) => [...gamesKeys.all, "detail", date, gameId] as const,
  plays: (date: string, gameId: string) => [...gamesKeys.all, "plays", date, gameId] as const,
};

/**
 * Today's slate's own timer: a second after each write of its scores and
 * clocks while the live pipeline is writing them (every 15 s: `liveReadMs`),
 * every minute otherwise, and every minute while the live wire pushes them.
 */
export const todaySlatePollMs = onLiveBeat<GamesOnDateData | null>((slate) => slate?.live_age_ms, 60 * 1000);

// Hooks
export function useGamesOnDateQuery(date: string) {
  const isToday = date === getTodayDate();

  const query = useQuery({
    queryKey: gamesKeys.onDate(date),
    queryFn: ({ signal }) => getGamesOnDate.orNull({ signal, path: { game_date: date } }),
    staleTime: isToday ? 0 : 1000 * 60 * 5,
    refetchInterval: isToday ? todaySlatePollMs : false,
    enabled: !!date,
    // Live polling: the next poll is the retry, and the panel shows its own badge
    ...(isToday ? { retry: false, meta: { toast: false } } : {}),
  });
  // While the pipeline writes, the live wire pushes the scores here instead (packages/core/src/lib/live-wire.ts).
  useLiveWire(isToday && pipelineWriting(query.data?.live_age_ms, query.dataUpdatedAt));
  return query;
}

/**
 * One game of a night, frozen at the final buzzer once it is over: the score
 * by period, the score through the game and every line. Asked only for a
 * game that is over, which barely moves: an open sheet reads it again every
 * five minutes only until the game log replaces its live lines and the period
 * line is in (`gameDetailPollMs`).
 */
export function useGameDetailQuery(date: string, gameId: string, enabled: boolean = true) {
  return useQuery({
    queryKey: gamesKeys.detail(date, gameId),
    queryFn: ({ signal }) => getGame.orNull({ signal, path: { game_date: date, game_id: gameId } }),
    enabled: enabled && !!date && /^\d{10}$/.test(gameId),
    staleTime: 1000 * 60 * 30,
    refetchInterval: (query) => gameDetailPollMs(query.state.data),
    meta: { toast: false },
  });
}
