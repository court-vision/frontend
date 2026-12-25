import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { call } from "@/lib/api";
import type { YahooLeague, YahooTeam } from "@/types/yahoo";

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
      const answer = await call("GET /v1/internal/yahoo/leagues", { getToken, query: { connection_id: connectionId! } });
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
      return (await call("GET /v1/internal/yahoo/teams", { getToken, query })).teams ?? [];
    },
    enabled: !!connectionId && !!leagueKey && isSignedIn === true,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}
