/** Every team against the others: its place in its conference, and where its ratings stand in the league. */
import { standings, type StandingRow } from "@cv/core/lib/scout";
import type { NBATeamStatsData } from "@cv/core/types/nba-team";
import { nth } from "./people";

export interface League {
  byTeam: ReadonlyMap<string, NBATeamStatsData>;
  standings: Record<"East" | "West", StandingRow[]>;
}

export const leagueOf = (teams: readonly NBATeamStatsData[]): League => ({
  byTeam: new Map(teams.map((t) => [t.team, t])),
  standings: standings(teams.map((t) => ({ abbrev: t.team, name: t.team_name, conference: t.conference, w: t.w, l: t.l, net: t.net_rating, off: t.off_rating, def: t.def_rating, pace: t.pace, pts: t.pts }))),
});

/** "29–6". */
export function recordOf(league: League | null, team: string): string | null {
  const t = league?.byTeam.get(team);
  return t?.w == null || t.l == null ? null : `${t.w}–${t.l}`;
}

/** "1st in the West". */
export function placeOf(league: League | null, team: string): string | null {
  for (const conf of ["East", "West"] as const) {
    const i = league?.standings[conf].findIndex((r) => r.abbrev === team) ?? -1;
    if (i >= 0) return `${nth(i + 1)} in the ${conf}`;
  }
  return null;
}

type Rating = "off_rating" | "def_rating" | "net_rating" | "pace";

/** Where a team stands in the league by a rating: a low defensive rating is the best one. */
export function rankOf(league: League | null, team: string, by: Rating): number | null {
  const mine = league?.byTeam.get(team)?.[by];
  if (league == null || mine == null) return null;
  const better = (v: number | null) => v != null && (by === "def_rating" ? v < mine : v > mine);
  return 1 + [...league.byTeam.values()].filter((t) => better(t[by])).length;
}
