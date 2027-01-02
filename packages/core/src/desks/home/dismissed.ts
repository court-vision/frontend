/** Suggested moves that their person put away from Home, and for how long. Pure. */
import type { OverviewItem, TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";

/** When each was put away, by its `dismissKey`. */
export type Dismissed = Readonly<Record<string, number>>;

/** A pickup or an IR move is suggested day after day, so it stays away this long. A lineup move is one day's, by its key. */
const AWAY_MS = 7 * 86_400_000;
const LINEUP: ReadonlySet<OverviewItem["action"]["kind"]> = new Set(["start", "scratch"]);
const DEMO = "demo";

/**
 * The move itself: the same player for the same other one on the same team, and in a lineup on the same day. So it comes
 * back when it is another one, as when its starter was ruled out since. The sample teams' ids can be real teams'.
 */
export function dismissKey(team: TeamOverview, { action }: OverviewItem, demo: boolean): string {
  const day = LINEUP.has(action.kind) ? [team.nba_date, action.counterpart?.player_id ?? "open"] : [];
  return [demo ? DEMO : team.team_id, action.id, ...day].join("|");
}

export const ofDemo = (key: string) => key.startsWith(`${DEMO}|`);

/** Those that are still away. */
export const stillAway = (of: Dismissed, now: number): Dismissed => Object.fromEntries(Object.entries(of).filter(([, at]) => now - at < AWAY_MS));

export interface SortedOut {
  /** The teams as read, without the moves that were put away. */
  data: TeamsOverviewData;
  /** And those, by team. */
  away: ReadonlyMap<number, TeamOverview>;
  n: number;
}

/** What is set to be made without them stays: to put it away would look like calling it off. */
export function sortOut(data: TeamsOverviewData, dismissed: Dismissed, now: number, demo: boolean): SortedOut {
  const of = stillAway(dismissed, now);
  const away = new Map<number, TeamOverview>();
  let n = 0;
  const teams = data.teams.map((team) => {
    const gone = team.state === "cant_read" ? [] : team.items.filter((i) => i.standing !== "covered" && of[dismissKey(team, i, demo)] != null);
    if (!gone.length) return team;
    n += gone.length;
    away.set(team.team_id, { ...team, items: gone });
    return { ...team, items: team.items.filter((i) => !gone.includes(i)) };
  });
  return { data: n ? { ...data, teams } : data, away, n };
}
