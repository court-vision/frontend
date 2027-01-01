import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  getTeamLeagueProjections,
  getTeamLeagueTrades,
  getTeamLeagueValues,
  getTeamStreamingLine,
  testTeamLeagueMove,
} from "@cv/core/lib/generated/calls";
import { useViewer } from "@cv/core/lib/viewer";
import type { LeagueMoveReq, LeagueMoveTestData, LeagueProjectionData, LeagueTradesData, LeagueValuesData, StreamingLineData, ValueWindowKey } from "@cv/core/types/team-desk";

export const teamDeskKeys = {
  all: ["team-desk"] as const,
  /** Every read of one team: invalidated when its roster changes (`invalidateRoster`, a transaction). */
  team: (teamId: number) => [...teamDeskKeys.all, teamId] as const,
  projections: (teamId: number) => [...teamDeskKeys.team(teamId), "projections"] as const,
  values: (teamId: number, window: ValueWindowKey) => [...teamDeskKeys.team(teamId), "values", window] as const,
  /** Every window's streaming line: invalidated when a protection changes which spots it may stream. */
  lines: (teamId: number) => [...teamDeskKeys.team(teamId), "line"] as const,
  line: (teamId: number, window: ValueWindowKey) => [...teamDeskKeys.lines(teamId), window] as const,
  /** Every trade search: invalidated when a protection changes which players may be offered. */
  tradeSearches: (teamId: number) => [...teamDeskKeys.team(teamId), "trades"] as const,
  trades: (teamId: number, window: ValueWindowKey, partner: number | null) => [...teamDeskKeys.tradeSearches(teamId), window, partner ?? "all"] as const,
  test: (teamId: number, move: LeagueMoveReq) => [...teamDeskKeys.team(teamId), "test", move] as const,
};

/**
 * The Team desk's reads. Each one works out the whole league (about a second, the line a second or
 * two more per matchup) and none of it moves faster than the night's games, so they are kept for
 * minutes and not read again when the tab comes back. A league that has changed reads what is on
 * screen again (`useLeagueWire`), and the server hears of a change at once only while somebody has
 * the league open: so the projections, which the desk always has, are read every five minutes. A
 * window change keeps the last window's answer on screen until the new one lands.
 */
const KEEP_MS = 10 * 60_000;

export function useLeagueProjectionsQuery(teamId: number | null, enabled = true) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery<LeagueProjectionData>({
    queryKey: teamDeskKeys.projections(teamId!),
    queryFn: ({ signal }) => getTeamLeagueProjections({ getToken, signal, path: { team_id: teamId! } }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    gcTime: KEEP_MS,
    // The desk shows its own failure in place.
    meta: { toast: false },
  });
}

export function useLeagueValuesQuery(teamId: number | null, window: ValueWindowKey, enabled = true) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery<LeagueValuesData>({
    queryKey: teamDeskKeys.values(teamId!, window),
    queryFn: ({ signal }) => getTeamLeagueValues({ getToken, signal, path: { team_id: teamId! }, query: { window } }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: KEEP_MS,
    gcTime: KEEP_MS,
    placeholderData: (prev, query) => (query?.queryKey[1] === teamId ? keepPreviousData(prev) : undefined),
    meta: { toast: false },
  });
}

export function useStreamingLineQuery(teamId: number | null, window: ValueWindowKey | null, enabled = true) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery<StreamingLineData>({
    queryKey: teamDeskKeys.line(teamId!, window!),
    queryFn: ({ signal }) =>
      getTeamStreamingLine({ getToken, signal, path: { team_id: teamId! }, query: { window: window! } }),
    enabled: enabled && !!teamId && !!window && isSignedIn === true,
    staleTime: KEEP_MS,
    gcTime: KEEP_MS,
    placeholderData: (prev, query) => (query?.queryKey[1] === teamId ? keepPreviousData(prev) : undefined),
    meta: { toast: false },
  });
}

/** The trades both teams gain from over a window, with every team or one (`partner`). */
export function useLeagueTradesQuery(teamId: number | null, window: ValueWindowKey, partner: number | null, enabled = true) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery<LeagueTradesData>({
    queryKey: teamDeskKeys.trades(teamId!, window, partner),
    queryFn: ({ signal }) =>
      getTeamLeagueTrades({ getToken, signal, path: { team_id: teamId! }, query: { window, partner } }),
    enabled: enabled && !!teamId && isSignedIn === true,
    staleTime: KEEP_MS,
    gcTime: KEEP_MS,
    placeholderData: (prev, query) => (query?.queryKey[1] === teamId ? keepPreviousData(prev) : undefined),
    meta: { toast: false },
  });
}

/** What a move would do to your team and to the other one in it, with the league's season played out on both. Nothing is sent. */
export function useMoveTestQuery(teamId: number | null, move: LeagueMoveReq | null) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery<LeagueMoveTestData>({
    queryKey: teamDeskKeys.test(teamId!, move!),
    queryFn: ({ signal }) => testTeamLeagueMove({ getToken, signal, path: { team_id: teamId! }, body: move! }),
    enabled: !!teamId && !!move && isSignedIn === true,
    staleTime: KEEP_MS,
    gcTime: KEEP_MS,
    retry: false,
    meta: { toast: false },
  });
}
