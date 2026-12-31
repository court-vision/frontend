import { useEffect, useMemo } from "react";
import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { teamDeskKeys } from "@cv/core/hooks/useTeamDesk";
import { teamsKeys, useTeamsQuery } from "@cv/core/hooks/useTeams";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { LeagueWire } from "@cv/core/lib/league-wire";
import { useViewer } from "@cv/core/lib/viewer";
import { LIVE_WIRE_URL, browserStream, canStream, followVisibility } from "@cv/core/lib/wire-stream";
import type { TeamResponseData } from "@cv/core/types/team";

/** What is drawn from a league that these teams are in. Home's own key has every team's row and the open team's log under it. */
export const drawnFromLeague = (teamIds: readonly number[]): QueryKey[] => [
  ...teamIds.flatMap((teamId): QueryKey[] => [
    lineupKeys.state(teamId),
    lineupKeys.days(teamId),
    lineupKeys.actions(teamId),
    matchupKeys.live(teamId),
    matchupKeys.week(teamId),
    teamDeskKeys.team(teamId),
  ]),
  overviewKeys.all(),
];

/**
 * Reads again what is on screen under `queryKey`; the rest is read when its page is next opened. A read
 * that is out already is let finish, so a page that is still loading isn't started over, and followed by
 * another: it may have left before the change.
 */
export function readAgain(client: QueryClient, queryKey: QueryKey): void {
  for (const query of client.getQueryCache().findAll({ queryKey })) {
    const out = query.state.fetchStatus === "fetching";
    const read = () => client.invalidateQueries({ queryKey: query.queryKey, exact: true }, { cancelRefetch: false });
    void read().then(() => (out ? read() : undefined));
  }
}

/** The leagues the server keeps a copy of: ESPN's. One of a season that is over is never heard of, which costs nothing. */
export function leaguesOf(teams: readonly TeamResponseData[] | undefined): number[] {
  const ids = (teams ?? []).flatMap((team) => (team.league?.provider === "espn" ? [team.league.id] : []));
  return [...new Set(ids)].sort((a, b) => a - b);
}

/** Holds the tab's stream of its leagues open (packages/core/src/lib/league-wire.ts), on every desk. No copy is kept for a guest. */
export function useLeagueWire(): void {
  const client = useQueryClient();
  const { guest } = useViewer();
  const { data: teams } = useTeamsQuery();
  const leagues = useMemo(() => (guest ? "" : leaguesOf(teams).join(",")), [guest, teams]);
  useEffect(() => {
    if (!leagues || !canStream()) return;
    const wire = new LeagueWire({
      ...browserStream(),
      url: LIVE_WIRE_URL,
      leagues: leagues.split(",").map(Number),
      changed: (leagueId) => {
        const mine = (client.getQueryData<TeamResponseData[]>(teamsKeys.lists()) ?? []).filter((team) => team.league?.id === leagueId);
        for (const key of drawnFromLeague(mine.map((team) => team.team_id))) readAgain(client, key);
      },
    });
    wire.start();
    const unfollow = followVisibility(wire);
    return () => {
      unfollow();
      wire.stop();
    };
  }, [client, leagues]);
}
