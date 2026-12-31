import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { cancelPickup, listPickups, schedulePickup } from "@cv/core/lib/generated/calls";
import { SCHEDULED_PICKUP_DUPLICATE, SCHEDULED_PICKUP_INVALID, needsAccount, toApiError, userMessage } from "@cv/core/lib/api-error";
import { unwrapWithMessage } from "@cv/core/lib/http";
import { cancelRefusal } from "@cv/core/lib/pickups";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { teamDeskKeys } from "@cv/core/hooks/useTeamDesk";
import { useViewer } from "@cv/core/lib/viewer";
import type { ScheduledPickup, ScheduledPickupList, SchedulePickupRequest } from "@cv/core/types/scheduled-pickup";

export const pickupKeys = {
  all: ["pickups"] as const,
  team: (teamId: number) => [...pickupKeys.all, teamId] as const,
};

const EMPTY: ScheduledPickupList = { pending: [], recent: [] };

/**
 * A team's scheduled pickups. While any is pending the list re-polls every
 * minute, and a pickup that settles as executed refreshes everything that
 * shows the roster: the executor changed it on ESPN. `seen` false: mounted behind
 * another screen, where it keeps what it has and reads nothing.
 */
export function useScheduledPickupsQuery(
  teamId: number | null,
  opts: { enabled?: boolean; seen?: boolean } = {}
): { data: ScheduledPickupList } {
  const { getToken, isSignedIn } = useViewer();
  const queryClient = useQueryClient();
  const query = useQuery<ScheduledPickupList>({
    queryKey: pickupKeys.team(teamId!),
    queryFn: ({ signal }) => listPickups({ getToken, signal, path: { team_id: teamId! } }, EMPTY),
    enabled: (opts.enabled ?? true) && !!teamId && isSignedIn === true,
    subscribed: opts.seen ?? true,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => ((q.state.data?.pending.length ?? 0) > 0 ? 60_000 : false),
    meta: { toast: false },
  });

  // Pending ids seen last time: one that comes back executed has changed the roster.
  const seen = useRef<Set<number> | null>(null);
  const data = query.data;
  useEffect(() => {
    if (!data || teamId == null) return;
    const before = seen.current;
    seen.current = new Set(data.pending.map((p) => p.id));
    if (!before) return;
    const ran = data.recent.filter((p) => before.has(p.id) && p.status === "executed");
    if (ran.length === 0) return;
    invalidateRoster(queryClient, teamId);
  }, [data, teamId, queryClient]);

  // Only the list: spreading the query would subscribe the desk to every fetch's status flips.
  return { data: data ?? EMPTY };
}

/** Everything that shows a team's roster: read again after a pickup changed it on ESPN. */
export function invalidateRoster(queryClient: ReturnType<typeof useQueryClient>, teamId: number) {
  queryClient.invalidateQueries({ queryKey: lineupKeys.state(teamId) });
  queryClient.invalidateQueries({ queryKey: lineupKeys.days(teamId) });
  queryClient.invalidateQueries({ queryKey: matchupKeys.live(teamId) });
  queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
  queryClient.invalidateQueries({ queryKey: teamDeskKeys.team(teamId) });
}

/**
 * Schedule a pickup for a later ESPN day. Reports its own outcome: success as a
 * toast (the server's sentence names the first attempt); a refusal it can
 * explain (422 SCHEDULED_PICKUP_INVALID, 409 SCHEDULED_PICKUP_DUPLICATE) stays
 * on the mutation error for the dialog; anything else is a toast too. The team
 * rides with each one, as with `useRosterTransactionMutation`.
 */
export function useSchedulePickupMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();
  return useMutation<{ data: ScheduledPickup; message: string }, Error, { teamId: number; body: SchedulePickupRequest }>({
    mutationKey: ["pickups", "schedule", teamId],
    mutationFn: async (sent) =>
      unwrapWithMessage(await schedulePickup.whole({ getToken, path: { team_id: sent.teamId }, body: sent.body })),
    meta: { toast: false },
    onSuccess: ({ data: pickup, message }, { teamId }) => {
      queryClient.setQueryData<ScheduledPickupList>(pickupKeys.team(teamId), (prev) => ({
        pending: [...(prev?.pending ?? []).filter((p) => p.id !== pickup.id), pickup].sort(
          (a, b) => a.scoring_period_id - b.scoring_period_id || a.id - b.id
        ),
        recent: prev?.recent ?? [],
      }));
      toast.success(message);
    },
    onError: (error, { teamId }) => {
      if (needsAccount(error)) return;
      // A duplicate is one the list doesn't show yet, and a request that got no
      // answer may have been stored: either way the lane must show what will run.
      queryClient.invalidateQueries({ queryKey: pickupKeys.team(teamId) });
      const err = toApiError(error);
      if (err.code === SCHEDULED_PICKUP_INVALID || err.code === SCHEDULED_PICKUP_DUPLICATE) return;
      toast.error(userMessage(err));
    },
  });
}

/**
 * Cancel a pending pickup. It leaves the list only once the server says it is
 * cancelled; a refused cancel (one being made right now, one that already
 * settled, a failed request) reads the list again and says why.
 */
export function useCancelPickupMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();
  return useMutation<ScheduledPickup, Error, number>({
    mutationKey: ["pickups", "cancel", teamId],
    mutationFn: (pickupId) => cancelPickup({ getToken, path: { team_id: teamId, pickup_id: pickupId } }),
    meta: { toast: false },
    onSuccess: (pickup) => {
      queryClient.setQueryData<ScheduledPickupList>(pickupKeys.team(teamId), (prev) => ({
        pending: (prev?.pending ?? []).filter((p) => p.id !== pickup.id),
        recent: [pickup, ...(prev?.recent ?? []).filter((p) => p.id !== pickup.id)],
      }));
      toast.success(`Pickup of ${pickup.add.name} cancelled`);
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: pickupKeys.team(teamId) });
      const { tone, message } = cancelRefusal(error);
      if (tone === "info") toast.info(message);
      else toast.error(message);
    },
  });
}
