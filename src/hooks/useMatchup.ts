import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { apiClient } from "@/lib/api";
import { LIVE_TICK, pipelineWriting } from "@/lib/live-beat";
import { useLiveWire } from "@/hooks/useLiveWire";
import { livePollMs, readLiveMatchup, type Span } from "@/lib/week-polling";
import type { AvgWindow, LiveMatchupData } from "@/types/matchup";

// Query keys
export const matchupKeys = {
  all: ["matchups"] as const,
  details: () => [...matchupKeys.all, "detail"] as const,
  detail: (teamId: number, avgWindow: AvgWindow) =>
    [...matchupKeys.details(), teamId, avgWindow] as const,
  history: () => [...matchupKeys.all, "history"] as const,
  historyDetail: (teamId: number, matchupPeriod?: number) =>
    [...matchupKeys.history(), teamId, matchupPeriod] as const,
  live: (teamId: number) => [...matchupKeys.all, "live", teamId] as const,
  daily: (teamId: number, date: string) =>
    [...matchupKeys.all, "daily", teamId, date] as const,
  week: (teamId: number) => [...matchupKeys.all, "week", teamId] as const,
  /** The Week desk: everything it draws, from the server. Under the week's key, so what makes the week out of date does it too. */
  desk: (teamId: number) => [...matchupKeys.week(teamId), "desk"] as const,
  /** Its market: the free agents weighed against that week. Read again when the week has been, not beside it. */
  deskMarket: (teamId: number) => [...matchupKeys.all, "desk-market", teamId] as const,
  /** Players' averages over a stat window, under this team's league's scoring. */
  playerLines: (teamId: number) => [...matchupKeys.all, "player-lines", teamId] as const,
  pastWeek: (teamId: number, matchupPeriod: number) => [...matchupKeys.all, "past-week", teamId, matchupPeriod] as const,
  pastDesk: (teamId: number, matchupPeriod: number) => [...matchupKeys.pastWeek(teamId, matchupPeriod), "desk"] as const,
  pastWeeks: (teamId: number, currentPeriod: number | null) =>
    [...matchupKeys.all, "past-weeks", teamId, currentPeriod] as const,
  seasonSummary: (teamId: number) => [...matchupKeys.all, "season-summary", teamId] as const,
};

// Hooks
/**
 * The current matchup with tonight's box scores on top. While rostered box
 * scores are being written it reads a second after each write (every 15 s),
 * asking the provider only every other time; around rostered games without
 * one (`span`, from today's board, and any live box score in its own answer)
 * every 30 s, and every few minutes otherwise. See `livePollMs` and
 * `readLiveMatchup`. A return to the tab reads it again once it is a write old.
 * While the live wire is up, a pushed line of one of its players reads it
 * instead of the beat.
 */
export function useLiveMatchupQuery(teamId: number | null, span: Span | null = null) {
  const { getToken, isSignedIn } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery<LiveMatchupData>({
    queryKey: matchupKeys.live(teamId!),
    queryFn: ({ signal }) =>
      readLiveMatchup(queryClient, matchupKeys.live(teamId!), (reuseFrom) =>
        apiClient.getLiveMatchup(getToken, teamId!, { signal, reuseFrom })
      ),
    enabled: !!teamId && isSignedIn === true,
    staleTime: LIVE_TICK,
    refetchInterval: (query) => livePollMs(span, query.state.data, Date.now(), query.state.dataUpdatedAt),
    refetchOnWindowFocus: true,
    // Live polling: the next poll is the retry (the Week desk reads /matchups/current
    // meanwhile), and the panel shows its own badge
    retry: false,
    meta: { toast: false },
  });
  // While box scores are written, a pushed line of one of its players reads it (src/lib/live-wire.ts).
  useLiveWire(query.isEnabled && pipelineWriting(query.data?.live_age_ms, query.dataUpdatedAt));
  return query;
}

/**
 * The team's finished weeks, for the Week desk's week picker: read when the picker
 * first opens (`enabled`), and again whenever the week under way (`currentPeriod`)
 * moves on, since that is when a week finishes. The last list stands in meanwhile.
 */
export function usePastWeeksQuery(teamId: number | null, currentPeriod: number | null, enabled: boolean) {
  const { getToken, isSignedIn } = useAuth();
  return useQuery({
    queryKey: matchupKeys.pastWeeks(teamId!, currentPeriod),
    queryFn: ({ signal }) => apiClient.getPastWeeks(getToken, teamId!, { signal }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === teamId ? previous : undefined,
    meta: { toast: false },
  });
}
