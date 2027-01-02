import { useQuery } from "@tanstack/react-query";
import { getTeamLines } from "@cv/core/lib/generated/calls";

/** Every line of an NBA team's players this season, which a page averages over the days it looks at. */
export function useTeamLinesQuery(team: string) {
  return useQuery({
    queryKey: ["teams", "lines", team],
    queryFn: ({ signal }) => getTeamLines.orNull({ signal, path: { team_abbrev: team } }),
    // A night's lines come once it is over
    staleTime: 10 * 60_000,
    meta: { toast: false },
  });
}
