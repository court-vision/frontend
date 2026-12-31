import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAiCheckinsQuery, useAiUsageQuery } from "@cv/core/hooks/useAi";
import { useGamesOnDateQuery } from "@cv/core/hooks/useGames";
import { useLiveMatchupQuery } from "@cv/core/hooks/useMatchup";
import { useNow } from "@cv/core/hooks/useNow";
import { useTeamActivityQuery } from "@cv/core/hooks/useTeamActivity";
import { overviewKeys, useTeamsOverviewQuery } from "@cv/core/hooks/useTeamsOverview";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { duelOf, isOld, latestCheckins, type Duel, type LastCheckin } from "@cv/core/lib/home";
import { demoActivity } from "@cv/core/lib/home-activity-demo";
import { HOME_DEMO_CHECKINS, HOME_DEMO_NOW, HOME_DEMO_SLATE, demoLiveMatchup, homeDemo } from "@cv/core/lib/home-demo";
import { gamesOf, type MoveGame } from "@cv/core/lib/home-moves";
import { sportOf, type SportKey } from "@cv/core/lib/sports";
import { useViewer } from "@cv/core/lib/viewer";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { TeamActivityData } from "@cv/core/types/team-activity";
import type { TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";

/**
 * The Home desk's model: the live account, or the demo's sample teams. The website's page and the app's screen
 * each draw it their own way.
 */

/** A team's activity log as the page has it: the read, or why there is none to show. */
export interface ActivityRead {
  data: TeamActivityData | null;
  /** The first read is still out. */
  loading: boolean;
}

export interface DuelRead {
  duel: Duel | null;
  /** The opponent's lineup is still being read. */
  loading: boolean;
}

export interface HomeModel {
  /** The sport the sample teams were opened on; null for the account's own. */
  demo: SportKey | null;
  /** Looking without an account: one team, nothing on it runs by itself, and there is no Account desk to send them to. */
  guest: boolean;
  status: "signed-out" | "loading" | "error" | "ready";
  message: string | null;
  data: TeamsOverviewData | null;
  /** What is shown is the last visit's: this one's first read isn't in yet. */
  kept: boolean;
  /** A read is under way behind what is shown. */
  fetching: boolean;
  /** What is shown is old enough to say so while it is read again: the last visit's, or a tab's that was left alone. */
  syncing: boolean;
  /** The last read failed; what is shown is the one before it. */
  stale: boolean;
  refetch: () => Promise<{ error: unknown }>;
  now: number;
  /** Each team's last check-in by Dime. */
  lasts: Map<number, LastCheckin>;
  /** Dime answers on this account: the ask line asks it. */
  dime: boolean;
  /** The picked team's id: the team every desk is on. */
  picked: number | null;
  pick: (teamId: number) => void;
  /** Tonight's matchup for the picked team, seat against seat. */
  useDuel: (team: TeamOverview | null) => DuelRead;
  /** The picked team's own log; null where there is none to read. */
  useActivity: (team: TeamOverview | null) => ActivityRead | null;
  /** The night's games by NBA team, for a free agent a move picks up; null until the slate is read. */
  useGames: (date: string) => Map<string, MoveGame> | null;
}

/** The day's games are read by date: one the team's own lineup day names, in a sport that has them. */
export const hasSlate = (team: TeamOverview): boolean => sportOf(team.sport).does.slate;

/** The picked team's opponent comes from the Week desk's live matchup read, the tips from the day's slate. */
function useLiveDuel(team: TeamOverview | null): DuelRead {
  const live = useLiveMatchupQuery(team?.tonight && team.matchup ? team.team_id : null);
  const slate = useGamesOnDateQuery(team && hasSlate(team) ? (team.nba_date ?? "") : "");
  const { userId } = useViewer();
  const board = useQueryClient().getQueryState(overviewKeys.mine(userId));
  // One failed read is made good by the next, seconds later: only a board read since the last good one is newer
  const behind = live.isError && (board?.dataUpdatedAt ?? 0) > live.dataUpdatedAt;
  const duel = useMemo(() => (team ? duelOf(team, live.data, slate.data, behind) : null), [team, live.data, slate.data, behind]);
  // Pending, not loading: with the last visit's teams on screen the read waits for Clerk before it starts
  return { duel, loading: live.isPending && !!team?.tonight && !!team.matchup };
}

/**
 * The picked team's log. An API that doesn't have the read yet (a page deployed ahead of it)
 * answers 404: the page then shows no log at all instead of a failure that isn't the team's.
 */
function useLiveActivity(team: TeamOverview | null): ActivityRead | null {
  const read = useTeamActivityQuery(team?.team_id ?? null);
  if (!read.data && read.error && toApiError(read.error).status === 404) return null;
  return { data: read.data ?? null, loading: read.isPending };
}

/** The same slate the picked team's matchup reads: one request between them. */
function useLiveGames(date: string): Map<string, MoveGame> | null {
  const slate = useGamesOnDateQuery(date);
  return useMemo(() => (slate.data ? gamesOf(slate.data) : null), [slate.data]);
}

/**
 * The numbers of the last visit, for the time this one has none of its own (`fresh`), or null. The website keeps them
 * in the browser (`src/hooks/useLastVisit.ts`).
 */
export type UseLastVisit = (fresh: TeamsOverviewData | undefined, now: number) => { data: TeamsOverviewData; guest: boolean } | null;
const nothingKept: UseLastVisit = () => null;

export function useLiveHome(useLastVisit: UseLastVisit = nothingKept): HomeModel {
  const { isLoaded, isSignedIn, guest } = useViewer();
  const overview = useTeamsOverviewQuery();
  const usage = useAiUsageQuery();
  const dime = usage.data?.access === true;
  const checkins = useAiCheckinsQuery(dime);
  const lasts = useMemo(() => latestCheckins(checkins.data?.checkins), [checkins.data]);
  const now = useNow(30_000);
  const selected = useUIStore((st) => st.selectedTeam);
  const pick = useUIStore((st) => st.setSelectedTeam);
  const { data: fresh, error, isFetching, refetch } = overview;
  const last = useLastVisit(fresh, now);
  const data = fresh ?? last?.data;
  const teams = data?.teams;
  const picked = teams?.length ? (teams.some((t) => t.team_id === selected) ? selected : teams[0].team_id) : null;
  return {
    demo: null,
    guest: guest || last?.guest === true,
    status: !isLoaded ? (data ? "ready" : "loading") : !isSignedIn ? "signed-out" : data ? "ready" : error ? "error" : "loading",
    message: error ? userMessage(error, "Your teams could not be read.") : null,
    data: data ?? null,
    kept: last != null,
    fetching: isFetching,
    syncing: last ? !error : !!data && isFetching && isOld(data, now),
    stale: !!error && !!data,
    refetch: () => refetch(),
    now,
    lasts,
    dime,
    picked,
    pick,
    useDuel: useLiveDuel,
    useActivity: useLiveActivity,
    useGames: useLiveGames,
  };
}

function useDemoDuel(team: TeamOverview | null): DuelRead {
  return useMemo(() => ({ duel: team ? duelOf(team, demoLiveMatchup(team.team_id), HOME_DEMO_SLATE) : null, loading: false }), [team]);
}

function useDemoActivity(team: TeamOverview | null): ActivityRead | null {
  return useMemo(() => ({ data: demoActivity(team?.team_id ?? null), loading: false }), [team?.team_id]);
}

const DEMO_GAMES = gamesOf(HOME_DEMO_SLATE);
const useDemoGames = () => DEMO_GAMES;

/** The demo's picked team, kept for the visit so coming back from a desk lands on the same row. */
let demoPicked: number | null = null;

export function useDemoHome(sport: SportKey): HomeModel {
  const data = homeDemo(sport);
  const [kept, setPicked] = useState<number | null>(() => demoPicked);
  // The page opens on the sport it was asked for
  const opens = data.teams.find((t) => t.team_id === DEMO_TEAMS[sport].id) ?? data.teams[0];
  const picked = data.teams.some((t) => t.team_id === kept) ? kept : opens.team_id;
  const pick = useCallback((teamId: number) => {
    demoPicked = teamId;
    setPicked(teamId);
  }, []);
  return {
    demo: sport,
    guest: false,
    status: "ready",
    message: null,
    data,
    kept: false,
    fetching: false,
    syncing: false,
    stale: false,
    refetch: async () => ({ error: null }),
    now: HOME_DEMO_NOW,
    lasts: HOME_DEMO_CHECKINS,
    dime: true,
    picked,
    pick,
    useDuel: useDemoDuel,
    useActivity: useDemoActivity,
    useGames: useDemoGames,
  };
}
