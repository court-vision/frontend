import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getLiveMatchup, getPastWeeks, getUpcomingWeeks } from "@cv/core/lib/generated/calls";
import { LIVE_TICK, pipelineWriting } from "@cv/core/lib/live-beat";
import { useLiveWire } from "@cv/core/hooks/useLiveWire";
import { retryPassing } from "@cv/core/lib/query-defaults";
import { useViewer } from "@cv/core/lib/viewer";
import { liveNextMs, readLiveMatchup, type Span } from "@cv/core/lib/week-polling";
import type { LiveMatchupData } from "@cv/core/types/matchup";

// Query keys
export const matchupKeys = {
  all: ["matchups"] as const,
  live: (teamId: number) => [...matchupKeys.all, "live", teamId] as const,
  week: (teamId: number) => [...matchupKeys.all, "week", teamId] as const,
  /** The Week desk: everything it draws, from the server. Under the week's key, so what makes the week out of date does it too. */
  desk: (teamId: number) => [...matchupKeys.week(teamId), "desk"] as const,
  /** A later week's desk. Under the week's key too: what changes a roster or a lineup now changes the weeks ahead. */
  aheadDesk: (teamId: number, matchupPeriod: number) => [...matchupKeys.week(teamId), "ahead", matchupPeriod] as const,
  /** Its market: the free agents weighed against that week. Read again when the week has been, not beside it. */
  deskMarket: (teamId: number) => [...matchupKeys.all, "desk-market", teamId] as const,
  /** Players' averages over a stat window, under this team's league's scoring. */
  playerLines: (teamId: number) => [...matchupKeys.all, "player-lines", teamId] as const,
  pastWeek: (teamId: number, matchupPeriod: number) => [...matchupKeys.all, "past-week", teamId, matchupPeriod] as const,
  pastDesk: (teamId: number, matchupPeriod: number) => [...matchupKeys.pastWeek(teamId, matchupPeriod), "desk"] as const,
  pastWeeks: (teamId: number, currentPeriod: number | null) =>
    [...matchupKeys.all, "past-weeks", teamId, currentPeriod] as const,
  upcomingWeeks: (teamId: number, currentPeriod: number | null) =>
    [...matchupKeys.all, "upcoming-weeks", teamId, currentPeriod] as const,
};

// Hooks
/**
 * The current matchup with tonight's box scores on top. While rostered box
 * scores are being written it reads a second after each write (every 15 s),
 * asking the provider only every other time; around rostered games without
 * one (`span`, from today's board, and any live box score in its own answer)
 * every 30 s, and every few minutes otherwise. See `liveNextMs` and
 * `readLiveMatchup`. A return to the tab reads it again once it is a write old.
 * While the live wire is up, a pushed line of one of its players reads it
 * instead of the beat.
 */
export function useLiveMatchupQuery(teamId: number | null, span: Span | null = null) {
  const { getToken, isSignedIn } = useViewer();
  const queryClient = useQueryClient();

  const query = useQuery<LiveMatchupData>({
    queryKey: matchupKeys.live(teamId!),
    queryFn: ({ signal }) =>
      readLiveMatchup(queryClient, matchupKeys.live(teamId!), (reuseFrom) =>
        getLiveMatchup({ getToken, signal, path: { team_id: teamId! }, query: { reuse_from: reuseFrom } })
      ),
    enabled: !!teamId && isSignedIn === true,
    staleTime: LIVE_TICK,
    refetchInterval: (query) => liveNextMs(span, query.state, Date.now()),
    refetchOnWindowFocus: true,
    // With an answer on screen the next poll is the retry. The first read has none to show meanwhile.
    retry: (failures, error) => queryClient.getQueryData(matchupKeys.live(teamId!)) === undefined && retryPassing(failures, error),
    meta: { toast: false },
  });
  // While box scores are written, a pushed line of one of its players reads it (packages/core/src/lib/live-wire.ts).
  useLiveWire(query.isEnabled && pipelineWriting(query.data?.live_age_ms, query.dataUpdatedAt));
  return query;
}

/**
 * The team's finished weeks, for the Week desk's week picker: read when the picker
 * first opens (`enabled`), and again whenever the week under way (`currentPeriod`)
 * moves on, since that is when a week finishes. The last list stands in meanwhile.
 */
export function usePastWeeksQuery(teamId: number | null, currentPeriod: number | null, enabled: boolean) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery({
    queryKey: matchupKeys.pastWeeks(teamId!, currentPeriod),
    queryFn: ({ signal }) => getPastWeeks({ getToken, signal, path: { team_id: teamId! } }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === teamId ? previous : undefined,
    meta: { toast: false },
  });
}

/**
 * The team's weeks still to come, for the same picker, read as the finished ones are. The regular
 * season's are all known from the start; a playoff round gets its opponent when ESPN seeds it.
 */
export function useUpcomingWeeksQuery(teamId: number | null, currentPeriod: number | null, enabled: boolean) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery({
    queryKey: matchupKeys.upcomingWeeks(teamId!, currentPeriod),
    queryFn: ({ signal }) => getUpcomingWeeks({ getToken, signal, path: { team_id: teamId! } }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === teamId ? previous : undefined,
    meta: { toast: false },
  });
}
