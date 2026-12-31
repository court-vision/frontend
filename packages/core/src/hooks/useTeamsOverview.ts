import { useQuery } from "@tanstack/react-query";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import { getTeamsOverview } from "@cv/core/lib/generated/calls";
import { ofOpenSports, overviewPollMs } from "@cv/core/lib/home";
import { useViewer } from "@cv/core/lib/viewer";
import type { TeamsOverviewData } from "@cv/core/types/team-overview";

export const overviewKeys = {
  /** Every account's overview: what a roster or lineup write on any team invalidates, so Home reads again. */
  all: () => [...teamsKeys.lists(), "overview"] as const,
  /**
   * Under the team list's own key, which is what adding, removing, moving or re-syncing a team
   * invalidates (`teamsKeys.lists()`), so each of those reads the overview again.
   */
  mine: (userId: string | null | undefined) => [...overviewKeys.all(), userId ?? null] as const,
};

/**
 * Every team in the account at a glance (the Home desk). It costs three provider reads per team
 * on the server, which keeps an answer for 20 seconds, so it is polled only around what it is
 * for (`overviewPollMs`): every 90 seconds while a starter's game is on or a lock or deadline is
 * within the hour, every 5 minutes otherwise, and again when the tab comes back.
 */
export function useTeamsOverviewQuery() {
  const { getToken, isSignedIn, userId } = useViewer();
  return useQuery<TeamsOverviewData>({
    queryKey: overviewKeys.mine(userId),
    queryFn: ({ signal }) => getTeamsOverview({ getToken, signal }),
    select: ofOpenSports,
    enabled: isSignedIn === true,
    staleTime: 20_000,
    refetchInterval: (query) => overviewPollMs(query.state.data, Date.now()),
    refetchOnWindowFocus: true,
    // The desk shows its own failure in place.
    meta: { toast: false },
  });
}
