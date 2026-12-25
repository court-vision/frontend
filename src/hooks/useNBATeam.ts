import { useQuery } from "@tanstack/react-query";
import { find } from "@/lib/api";
import type { NBATeamStatsData, NBATeamRosterData } from "@/types/nba-team";
import type { NBATeamLiveGameData } from "@/types/games";

export const nbaTeamKeys = {
  all: ["nba-team"] as const,
  stats: (abbrev: string) => [...nbaTeamKeys.all, "stats", abbrev] as const,
  roster: (abbrev: string) => [...nbaTeamKeys.all, "roster", abbrev] as const,
  liveGame: (abbrev: string) => [...nbaTeamKeys.all, "live-game", abbrev] as const,
};

export function useNBATeamStatsQuery(abbrev: string | null) {
  return useQuery<NBATeamStatsData | null>({
    queryKey: nbaTeamKeys.stats(abbrev!),
    queryFn: () => find("GET /v1/teams/{team_abbrev}/stats", { path: { team_abbrev: abbrev! } }),
    enabled: !!abbrev,
    staleTime: 1000 * 60 * 30, // 30 minutes — stats update post-game
  });
}

export function useNBATeamRosterQuery(abbrev: string | null) {
  return useQuery<NBATeamRosterData | null>({
    queryKey: nbaTeamKeys.roster(abbrev!),
    queryFn: () => find("GET /v1/teams/{team_abbrev}/roster", { path: { team_abbrev: abbrev! } }),
    enabled: !!abbrev,
    staleTime: 1000 * 60 * 30, // 30 minutes
  });
}

export function useNBATeamLiveGameQuery(abbrev: string | null) {
  return useQuery<NBATeamLiveGameData | null>({
    queryKey: nbaTeamKeys.liveGame(abbrev!),
    queryFn: ({ signal }) => find("GET /v1/teams/{team_abbrev}/live-game", { signal, path: { team_abbrev: abbrev! } }),
    enabled: !!abbrev,
    staleTime: 0,
    // Not on the 15 s beat (`liveReadMs`): the server asks the NBA for this game's box score on every read.
    refetchInterval: 30 * 1000,
    refetchOnWindowFocus: true,
    // Live polling: the next poll is the retry, and the panel shows its own badge
    retry: false,
    meta: { toast: false },
  });
}
