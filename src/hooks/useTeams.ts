import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ask, call } from "@/lib/api";
import { scoringLabel } from "@/lib/category-format";
import { useViewer } from "@/lib/viewer";
import { useUIStore } from "@/stores/useUIStore";
import { connectionKeys } from "@/hooks/useConnections";
import { matchupKeys } from "@/hooks/useMatchup";
import { rankingsKeys } from "@/hooks/useRankings";
import type { LeagueInfoRequest } from "@/types/team";


// Query keys
export const teamsKeys = {
  all: ["teams"] as const,
  lists: () => [...teamsKeys.all, "list"] as const,
  league: (teamId: number) => [...teamsKeys.all, "league", teamId] as const,
};

// Hooks
export function useTeamsQuery() {
  const { getToken, isSignedIn } = useViewer();

  return useQuery({
    queryKey: teamsKeys.lists(),
    queryFn: () => ask("GET /v1/internal/teams/", { getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

/** Full provider-detected league settings (null until the league has been synced). */
export function useTeamLeagueQuery(teamId: number | null) {
  const { getToken, isSignedIn } = useViewer();

  return useQuery({
    queryKey: teamsKeys.league(teamId!),
    queryFn: () => ask("GET /v1/internal/teams/{team_id}/league", { getToken, path: { team_id: teamId! } }, null),
    enabled: !!teamId && isSignedIn === true,
    staleTime: 1000 * 60 * 5,
  });
}

// Mutations
/**
 * Add a team. With `silent` the caller reports the result and picks the team
 * itself: nothing is toasted (the add tray shows a refusal inline, where the
 * fix is: a wrong team name lists the league's teams to pick from) and the
 * selection is left alone until the caller has the refreshed list.
 */
export function useAddTeamMutation(opts: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();

  return useMutation({
    mutationFn: (teamData: LeagueInfoRequest) =>
      call("POST /v1/internal/teams/add", { getToken, body: { league_info: teamData }, raw: true }),
    meta: opts.silent ? { toast: false } : undefined,
    onSuccess: (response) => {
      if (response.status === "success") {
        const league = response.data?.league ?? null;
        const format = league?.settings_synced ? scoringLabel(league) : null;
        if (opts.silent) {
          // The caller says what happened.
        } else if (response.already_exists) {
          toast.info("Team already exists in your account.");
        } else if (response.moved_from_season != null) {
          toast.success("Team rolled over to this season.");
        } else {
          toast.success(
            format
              ? `Team added — detected ${format}.`
              : "Team added successfully!"
          );
        }
        const newTeamId = response.team_id ?? response.data?.team_id ?? null;
        if (newTeamId && !opts.silent) {
          useUIStore.getState().setSelectedTeam(newTeamId);
        }
        queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
        // The team joins a connection's team list (and leaves the "to add" picker)
        queryClient.invalidateQueries({ queryKey: connectionKeys.all });
        // A team that moved season keeps its id, so everything cached under it
        // (matchup, lineups, lanes, league rankings) is last season's
        if (response.moved_from_season != null) queryClient.invalidateQueries();
      } else if (!opts.silent) {
        toast.error(response.message || "Failed to add team.");
      }
    },
    onError: (error) => {
      console.error("Add team error:", error);
    },
  });
}

export function useUpdateTeamMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();

  return useMutation({
    mutationFn: ({
      teamId,
      teamData,
    }: {
      teamId: number;
      teamData: LeagueInfoRequest;
    }) => call("PUT /v1/internal/teams/update", { getToken, body: { team_id: teamId, league_info: teamData }, raw: true }),
    onSuccess: (response, { teamId }) => {
      if (response.status === "success") {
        toast.success("Team updated successfully!");
        queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
        queryClient.invalidateQueries({ queryKey: teamsKeys.league(teamId) });
        // New cookies pasted on a team land in (or create) its account's connection
        queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      } else {
        toast.error(response.message || "Failed to update team.");
      }
    },
    onError: (error) => {
      console.error("Update team error:", error);
    },
  });
}

export function useDeleteTeamMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();

  return useMutation({
    mutationFn: (teamId: number) => call("DELETE /v1/internal/teams/remove", { getToken, query: { team_id: teamId }, raw: true }),
    onSuccess: (response, teamId) => {
      if (response.status === "success") {
        toast.success("Team removed successfully!");
        if (useUIStore.getState().selectedTeam === teamId) {
          useUIStore.getState().setSelectedTeam(null);
        }
        queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
        queryClient.invalidateQueries({ queryKey: connectionKeys.all });
        queryClient.removeQueries({ queryKey: teamsKeys.league(teamId) });
      } else {
        toast.error(response.message || "Failed to remove team.");
      }
    },
    onError: (error) => {
      console.error("Delete team error:", error);
    },
  });
}

/** Re-sync a team's league settings from ESPN/Yahoo. */
export function useSyncTeamLeagueMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();

  return useMutation({
    mutationFn: (teamId: number) =>
      call("POST /v1/internal/teams/{team_id}/league/sync", { getToken, path: { team_id: teamId }, raw: true }),
    onSuccess: (response, teamId) => {
      if (response.status === "success" && response.data) {
        toast.success(`League settings synced — ${scoringLabel(response.data)}.`);
      } else {
        toast.warning(response.message || "Could not sync league settings.");
      }
      queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
      queryClient.invalidateQueries({ queryKey: teamsKeys.league(teamId) });
      queryClient.invalidateQueries({ queryKey: matchupKeys.all });
      // A re-sync changes the weights and categories league-scored rankings are
      // computed from, so the cached ones are now wrong rather than merely stale.
      queryClient.invalidateQueries({ queryKey: rankingsKeys.all });
    },
    onError: (error) => {
      console.error("Sync league error:", error);
    },
  });
}
