import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { clearHold, listHolds } from "@cv/core/lib/generated/calls";
import { userMessage } from "@cv/core/lib/api-error";
import { laneKeys } from "@cv/core/hooks/useStreamLanes";
import { holdsCanChange } from "@cv/core/lib/steering";
import { useViewer } from "@cv/core/lib/viewer";
import type { TeamHolds } from "@cv/core/types/team-hold";

export const holdKeys = {
  all: ["teamHolds"] as const,
  team: (teamId: number) => [...holdKeys.all, teamId] as const,
};

const EMPTY: TeamHolds = { enabled: false, holds: [] };
/** What a change to the holds leaves, when its answer lists none. */
export const NO_HOLDS: TeamHolds = { enabled: true, holds: [] };

/**
 * Dime's live holds on a team (the Dime autopilot plan, step 4): what it set,
 * applied from the AI desk, for auto-lineup's fill and the stream lanes to read.
 * `enabled` is whether Dime can set holds for this account (it is on the AI
 * desk). Then Dime can set and clear holds from a check-in with the desk open, so
 * the list is read again every minute (as the lanes and the scheduled pickups
 * are), and so is a list that still has a hold on it, which can be cleared from
 * another tab or end. For any other account nothing adds one, and an empty list
 * isn't polled. `seen` false: mounted behind another screen, where it keeps what
 * it has and reads nothing.
 */
export function useTeamHoldsQuery(teamId: number | null, seen = true): { data: TeamHolds } {
  const { getToken, isSignedIn } = useViewer();
  const query = useQuery<TeamHolds>({
    queryKey: holdKeys.team(teamId!),
    queryFn: ({ signal }) => listHolds({ getToken, signal, path: { team_id: teamId! } }, EMPTY),
    enabled: !!teamId && isSignedIn === true,
    subscribed: seen,
    staleTime: 60_000,
    refetchInterval: (q) => (holdsCanChange(q.state.data) ? 60_000 : false),
    refetchOnWindowFocus: true,
    meta: { toast: false },
  });
  return { data: query.data ?? EMPTY };
}

/**
 * Clear one hold. The lanes plan with the holds, so their projections are read
 * again; the list comes back with the answer.
 */
export function useClearHoldMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();
  return useMutation<TeamHolds, Error, number>({
    mutationKey: ["teamHolds", "clear", teamId],
    mutationFn: (holdId) => clearHold({ getToken, path: { team_id: teamId, hold_id: holdId } }, NO_HOLDS),
    meta: { toast: false },
    onSuccess: (holds) => {
      queryClient.setQueryData(holdKeys.team(teamId), holds);
      void queryClient.invalidateQueries({ queryKey: laneKeys.team(teamId) });
    },
    onError: (err) => {
      toast.error(userMessage(err, "Couldn't clear the hold"));
      void queryClient.invalidateQueries({ queryKey: holdKeys.team(teamId) });
    },
  });
}
