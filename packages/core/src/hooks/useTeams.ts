import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { addTeam, getTeamLeague, getTeams, removeTeam, syncTeamLeague, updateTeam } from "@cv/core/lib/generated/calls";
import { scoringLabel } from "@cv/core/lib/category-format";
import { useViewer } from "@cv/core/lib/viewer";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { connectionKeys } from "@cv/core/hooks/useConnections";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { rankingsKeys } from "@cv/core/hooks/useRankings";
import { isOpen } from "@cv/core/lib/sports";
import type { LeagueInfoRequest, TeamResponseData } from "@cv/core/types/team";

// Query keys
export const teamsKeys = {
  all: ["teams"] as const,
  lists: () => [...teamsKeys.all, "list"] as const,
  league: (teamId: number) => [...teamsKeys.all, "league", teamId] as const,
};

const openTeams = (teams: TeamResponseData[]) => teams.filter((t) => isOpen(t.league_info?.sport));

// Hooks
/** The user's teams, of the sports that are open. */
export function useTeamsQuery() {
  const { getToken, isSignedIn } = useViewer();

  return useQuery({
    queryKey: teamsKeys.lists(),
    queryFn: () => getTeams({ getToken }, []),
    select: openTeams,
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

/** Full provider-detected league settings (null until the league has been synced). */
export function useTeamLeagueQuery(teamId: number | null) {
  const { getToken, isSignedIn } = useViewer();

  return useQuery({
    queryKey: teamsKeys.league(teamId!),
    queryFn: () => getTeamLeague({ getToken, path: { team_id: teamId! } }, null),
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
      addTeam.whole({ getToken, body: { league_info: teamData }, raw: true }),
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
    }) => updateTeam.whole({ getToken, body: { team_id: teamId, league_info: teamData }, raw: true }),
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
    mutationFn: (teamId: number) => removeTeam.whole({ getToken, query: { team_id: teamId }, raw: true }),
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
    mutationFn: (teamId: number) => syncTeamLeague.whole({ getToken, path: { team_id: teamId }, raw: true }),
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
