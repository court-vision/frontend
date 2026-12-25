import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ask, call } from "@/lib/api";
import { needsAccount, userMessage } from "@/lib/api-error";
import { unwrapWithMessage } from "@/lib/http";
import { lineupKeys } from "@/hooks/useLineupEditor";
import { pickupKeys } from "@/hooks/useScheduledPickups";
import { laneKeys } from "@/hooks/useStreamLanes";
import { teamDeskKeys } from "@/hooks/useTeamDesk";
import { useViewer } from "@/lib/viewer";
import type { RosterProtections } from "@/types/roster-protection";

export const protectionKeys = {
  all: ["rosterProtections"] as const,
  team: (teamId: number) => [...protectionKeys.all, teamId] as const,
};

const EMPTY: RosterProtections = { players: [], cancelled: [], not_cancelled: [] };

/**
 * The team's protected players (the roster lock): never dropped, or suggested
 * as a drop, by Court Vision until the user unprotects them. Only the user sets
 * or clears one, from this desk, so the list is read when the desk opens and on
 * focus, not polled.
 */
export function useRosterProtectionsQuery(teamId: number | null): { data: RosterProtections } {
  const { getToken, isSignedIn } = useViewer();
  const query = useQuery<RosterProtections>({
    queryKey: protectionKeys.team(teamId!),
    queryFn: ({ signal }) => ask("GET /v1/internal/teams/{team_id}/protections", { getToken, signal, path: { team_id: teamId! } }, EMPTY),
    enabled: !!teamId && isSignedIn === true,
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
      const path = { team_id: teamId, player_id: playerId };
      const how = on ? "PUT" : "DELETE";
      return unwrapWithMessage(await call(`${how} /v1/internal/teams/{team_id}/protections/{player_id}`, { getToken, path }), EMPTY);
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
