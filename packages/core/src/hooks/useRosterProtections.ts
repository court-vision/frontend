import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { listProtections, protectPlayer, unprotectPlayer } from "@cv/core/lib/generated/calls";
import { needsAccount, userMessage } from "@cv/core/lib/api-error";
import { unwrapWithMessage } from "@cv/core/lib/http";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { pickupKeys } from "@cv/core/hooks/useScheduledPickups";
import { laneKeys } from "@cv/core/hooks/useStreamLanes";
import { teamDeskKeys } from "@cv/core/hooks/useTeamDesk";
import { useViewer } from "@cv/core/lib/viewer";
import type { RosterProtections } from "@cv/core/types/roster-protection";

export const protectionKeys = {
  all: ["rosterProtections"] as const,
  team: (teamId: number) => [...protectionKeys.all, teamId] as const,
};

const EMPTY: RosterProtections = { players: [], cancelled: [], not_cancelled: [] };

/**
 * The team's protected players (the roster lock): never dropped, or suggested
 * as a drop, by Court Vision until the user unprotects them. Only the user sets
 * or clears one, from this desk, so the list is read when the desk opens and on
 * focus, not polled. `seen` false: mounted behind another screen, where it keeps
 * what it has and reads nothing until it is back in front.
 */
export function useRosterProtectionsQuery(teamId: number | null, seen = true): { data: RosterProtections } {
  const { getToken, isSignedIn } = useViewer();
  const query = useQuery<RosterProtections>({
    queryKey: protectionKeys.team(teamId!),
    queryFn: ({ signal }) => listProtections({ getToken, signal, path: { team_id: teamId! } }, EMPTY),
    enabled: !!teamId && isSignedIn === true,
    subscribed: seen,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    meta: { toast: false },
  });
  return { data: query.data ?? EMPTY };
}

/** Reads again what depends on who is protected. `lifted`: a player was only unprotected, which cancels nothing. */
export function invalidateProtected(queryClient: QueryClient, teamId: number, lifted = false): void {
  if (!lifted) {
    // Protecting one cancels the pickups that dropped him and the lanes on his spot.
    void queryClient.invalidateQueries({ queryKey: pickupKeys.team(teamId) });
    void queryClient.invalidateQueries({ queryKey: laneKeys.team(teamId) });
  }
  void queryClient.invalidateQueries({ queryKey: lineupKeys.actions(teamId) });
  // The streaming line never streams a protected spot
  void queryClient.invalidateQueries({ queryKey: teamDeskKeys.lines(teamId) });
  // nor does the trade finder offer a protected player
  void queryClient.invalidateQueries({ queryKey: teamDeskKeys.tradeSearches(teamId) });
}

/**
 * Protect or unprotect a player. The answer is the list then, and a toast says
 * what protecting cancelled (the pickups that dropped him, the lanes on his
 * spot), so those lists and today's moves (whose swap may have dropped him) are
 * read again.
 */
export function useSetProtectionMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();
  return useMutation<{ data: RosterProtections; message: string }, Error, { playerId: number; on: boolean }>({
    mutationKey: ["rosterProtections", "set", teamId],
    mutationFn: async ({ playerId, on }) => {
      const player = { getToken, path: { team_id: teamId, player_id: playerId } };
      return unwrapWithMessage(await (on ? protectPlayer : unprotectPlayer).whole(player), EMPTY);
    },
    meta: { toast: false },
    onSuccess: async ({ data: protections, message }, { on }) => {
      // A read still out (a focus refetch) holds the list from before: it must not land over this one.
      await queryClient.cancelQueries({ queryKey: protectionKeys.team(teamId) });
      queryClient.setQueryData(protectionKeys.team(teamId), { ...protections, cancelled: [], not_cancelled: [] });
      toast.success(message);
      invalidateProtected(queryClient, teamId, !on);
    },
    onError: (err, { on }) => {
      if (needsAccount(err)) return;
      toast.error(userMessage(err, on ? "Couldn't protect him" : "Couldn't unprotect him"));
      void queryClient.invalidateQueries({ queryKey: protectionKeys.team(teamId) });
    },
  });
}
