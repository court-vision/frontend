import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { getLeagueTeams, getUserLeagues } from "@cv/core/lib/generated/calls";
import type { YahooLeague, YahooTeam } from "@cv/core/types/yahoo";

export const yahooKeys = {
  all: ["yahoo"] as const,
  leagues: (connectionId: string) =>
    [...yahooKeys.all, "leagues", connectionId] as const,
  teams: (connectionId: string, leagueKey: string) =>
    [...yahooKeys.all, "teams", connectionId, leagueKey] as const,
};

export function useYahooLeagues(connectionId: number | null) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery<YahooLeague[]>({
    queryKey: yahooKeys.leagues(String(connectionId ?? "")),
    queryFn: async () => {
      const answer = await getUserLeagues.whole({ getToken, query: { connection_id: connectionId! } });
      return answer.leagues ?? [];
    },
    enabled: !!connectionId && isSignedIn === true,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}

export function useYahooTeams(
  connectionId: number | null,
  leagueKey: string | null
) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery<YahooTeam[]>({
    queryKey: yahooKeys.teams(String(connectionId ?? ""), leagueKey || ""),
    queryFn: async () => {
      const query = { connection_id: connectionId!, league_key: leagueKey! };
      return (await getLeagueTeams.whole({ getToken, query })).teams ?? [];
    },
    enabled: !!connectionId && !!leagueKey && isSignedIn === true,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}
