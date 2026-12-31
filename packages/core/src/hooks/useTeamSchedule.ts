import { useQuery } from "@tanstack/react-query";
import { getTeamSchedule } from "@cv/core/lib/generated/calls";
import type { TeamScheduleData } from "@cv/core/types/games";

export const teamScheduleKeys = {
  all: ["teams", "schedule"] as const,
  byTeam: (team: string, upcoming: boolean, limit: number) =>
    [...teamScheduleKeys.all, team, upcoming, limit] as const,
};

export function useTeamScheduleQuery(
  teamAbbrev: string | null | undefined,
  upcoming: boolean = false,
  limit: number = 12
) {
  return useQuery<TeamScheduleData | null>({
    queryKey: teamScheduleKeys.byTeam(teamAbbrev!, upcoming, limit),
    queryFn: () => getTeamSchedule.orNull({ path: { team_abbrev: teamAbbrev! }, query: { upcoming, limit } }),
    enabled: !!teamAbbrev,
    staleTime: 1000 * 60 * 30, // 30 minutes - schedule changes infrequently
  });
}
