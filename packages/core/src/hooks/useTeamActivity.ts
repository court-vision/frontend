import { useQuery } from "@tanstack/react-query";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { teamActivity } from "@cv/core/lib/generated/calls";
import { useViewer } from "@cv/core/lib/viewer";
import type { TeamActivityData } from "@cv/core/types/team-activity";

export const activityKeys = {
  /**
   * Under the overview's own key, so whatever makes Home read again (a lineup or roster write on
   * any team, a team added or removed) reads the open team's log again too.
   */
  team: (userId: string | null | undefined, teamId: number | null) => [...overviewKeys.all(), "activity", userId ?? null, teamId] as const,
};

/**
 * One team's activity log, for the team's page on Home. The server reads rows it already keeps
 * and ESPN's own list of the team's moves, which it keeps for a minute, so it stays cheap: read
 * when a team's page opens, again when the league has changed (`useLeagueWire`) and when the tab
 * comes back, and every five minutes while it stays open.
 */
export function useTeamActivityQuery(teamId: number | null) {
  const { getToken, isSignedIn, userId } = useViewer();
  return useQuery<TeamActivityData>({
    queryKey: activityKeys.team(userId, teamId),
    queryFn: ({ signal }) => teamActivity({ getToken, signal, path: { team_id: teamId! }, query: { espn: true } }),
    enabled: isSignedIn === true && teamId != null,
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
    // The team's page says so in place.
    meta: { toast: false },
  });
}
