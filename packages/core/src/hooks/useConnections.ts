import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import {
  connectEspn,
  deleteConnection,
  espnAccountTeams,
  listConnections,
  verifyConnection,
} from "@cv/core/lib/generated/calls";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import { OPEN_SPORTS } from "@cv/core/lib/sports";
import type { EspnConnectRequest } from "@cv/core/types/connections";

// Keyed by the Clerk user too: the QueryClient outlives a sign-out that keeps
// client-side routing, and connections are one user's accounts, so a cached
// list must not be shown to whoever signs in next.
export const connectionKeys = {
  all: ["connections"] as const,
  lists: () => [...connectionKeys.all, "list"] as const,
  list: (userId: string | null | undefined) => [...connectionKeys.lists(), userId ?? null] as const,
  espnTeams: (userId: string | null | undefined, connectionId: number) =>
    [...connectionKeys.all, "espn-teams", userId ?? null, connectionId] as const,
};

/** The user's provider connections (ESPN accounts, Yahoo), without credentials. */
export function useConnectionsQuery() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: connectionKeys.list(userId),
    queryFn: () => listConnections({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5,
  });
}

/** The teams on a connected ESPN account, as ESPN lists them. */
export function useEspnAccountTeamsQuery(connectionId: number | null) {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: connectionKeys.espnTeams(userId, connectionId ?? 0),
    // Of every sport a team can be added of
    queryFn: () => espnAccountTeams({ getToken, path: { connection_id: connectionId! }, query: { sports: OPEN_SPORTS.map((s) => s.key) } }, []),
    enabled: connectionId !== null && isSignedIn === true,
    staleTime: 1000 * 60 * 2,
    // The picker renders its own error state
    meta: { toast: false },
  });
}

/**
 * Connect an ESPN account, or refresh the cookies of one already connected.
 * ESPN's refusal is shown in the form, so it is not also toasted; with `silent`, neither is what it found.
 */
export function useConnectEspnMutation(opts: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (body: EspnConnectRequest) => connectEspn.whole({ getToken, body }),
    meta: { toast: false },
    // It holds the sign-in, so it is gone from memory a second after the screen that asked. Not 0: left while it waits for
    // its answer, a mutation sets that timer over and over
    gcTime: 1000,
    onSuccess: (response) => {
      // Saved but unconfirmed (only public leagues to check against) is not a success to celebrate
      if (opts.silent) {
        // The caller says what happened.
      } else if (response.data?.status === "ok") toast.success(response.message);
      else toast.info(response.message);
      queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      // Every team on the account reads ESPN with the new cookies
      queryClient.invalidateQueries({ queryKey: teamsKeys.all });
    },
  });
}

/** Ask ESPN whether a stored connection's cookies still work. */
export function useVerifyConnectionMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (connectionId: number) => verifyConnection.whole({ getToken, path: { connection_id: connectionId } }),
    onSuccess: (response) => {
      const status = response.data?.status;
      if (status === "ok") toast.success(response.message);
      else if (status === "expired") toast.error(response.message);
      else toast.info(response.message);
      queryClient.invalidateQueries({ queryKey: connectionKeys.lists() });
    },
  });
}

/** Remove a connection. Its teams are unlinked, not deleted. */
export function useDeleteConnectionMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (connectionId: number) => deleteConnection.whole({ getToken, path: { connection_id: connectionId } }),
    onSuccess: (response) => {
      toast.success(response.message || "Connection removed");
      queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
    },
  });
}
