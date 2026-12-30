"use client";

import { useMemo } from "react";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { useTeamsQuery } from "@cv/core/hooks/useTeams";
import { sportOf, type Sport } from "@cv/core/lib/sports";
import type { FantasyProvider, TeamResponseData } from "@cv/core/types/team";

export interface SelectedTeamState {
  teamId: number | null;
  teams: TeamResponseData[];
  provider: FantasyProvider;
  /** What the team's league plays (basketball until the teams are in). */
  sport: Sport;
  isLoading: boolean;
  /** Set when the teams query failed — "couldn't load teams" is not "no teams". */
  teamsError: Error | null;
}

/** The selected team (from the UI store) resolved against the teams query. */
export function useSelectedTeam(): SelectedTeamState {
  const teamId = useUIStore((s) => s.selectedTeam);
  const { data: teams, isLoading, error: teamsError } = useTeamsQuery();

  return useMemo(() => {
    const list = teams ?? [];
    const info = list.find((t) => t.team_id === teamId)?.league_info;
    return { teamId, teams: list, provider: info?.provider ?? "espn", sport: sportOf(info?.sport), isLoading, teamsError };
  }, [teamId, teams, isLoading, teamsError]);
}
