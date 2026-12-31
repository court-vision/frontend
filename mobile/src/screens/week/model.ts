import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DEMO_KEY, DEMO_MARKET_IO, demoIo, teamIo, teamMarketIo, type MarketIo } from "@cv/core/desks/week/io";
import { marksOf } from "@cv/core/desks/week/marks";
import { DEMO_TEAM } from "@cv/core/desks/week/useDemoWeek";
import { deskStatus, useWeekDesk, type WeekDesk } from "@cv/core/desks/week/useWeekDesk";
import { useBreakoutStreamersQuery } from "@cv/core/hooks/useBreakoutStreamers";
import { usePastWeeksQuery, useUpcomingWeeksQuery } from "@cv/core/hooks/useMatchup";
import { protectionKeys, useRosterProtectionsQuery } from "@cv/core/hooks/useRosterProtections";
import { pickupKeys, useScheduledPickupsQuery } from "@cv/core/hooks/useScheduledPickups";
import { useSelectedTeam } from "@cv/core/hooks/useSelectedTeam";
import { laneKeys, useStreamLanesQuery } from "@cv/core/hooks/useStreamLanes";
import { holdKeys, useTeamHoldsQuery } from "@cv/core/hooks/useTeamHolds";
import { useTeamsQuery } from "@cv/core/hooks/useTeams";
import { teamName, teamTag } from "@cv/core/lib/account";
import { userMessage } from "@cv/core/lib/api-error";
import { getSampleWeek } from "@cv/core/lib/generated/calls";
import { currentWeek, standing, weekChoices, type WeekChoice, type WeekPick } from "@cv/core/lib/season-weeks";
import { sportOf } from "@cv/core/lib/sports";
import { useViewer } from "@cv/core/lib/viewer";
import { NO_PROTECTED } from "@cv/core/lib/week-desk-link";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { ScheduledPickupList } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneList } from "@cv/core/types/stream-lane";
import type { TeamHold } from "@cv/core/types/team-hold";

/** What is set to run on the week under way, beside its lineups. Another week has none of it. */
export interface Beside {
  pickups: ScheduledPickupList;
  lanes: StreamLaneList;
  protectedIds: ReadonlySet<number>;
  holds: readonly TeamHold[];
}

/** The season's weeks, to open another one. */
export interface Weeks {
  /** In the season's order; the week under way alone until the others are read. */
  choices: WeekChoice[];
  reading: boolean;
  error: string | null;
  /** The list is opened: read them, again if that failed the last time. */
  want: () => void;
  picked: WeekPick | null;
  pick: (week: WeekPick | null) => void;
}

export interface WeekModel {
  demo: boolean;
  /** The tab is in front. */
  seen: boolean;
  status: "loading" | "no-team" | "error" | "empty" | "ready";
  message: string | null;
  sport: string;
  team: { id: number; name: string } | null;
  teams: Array<{ id: number; name: string; tag: string }>;
  selectTeam: (id: number) => void;
  /** The week on screen: the one under way, or the one picked. */
  desk: WeekDesk;
  /** Reads again all that is on screen, or the teams where those are what couldn't be read. */
  again: () => Promise<{ error: unknown }>;
  weeks: Weeks | null;
  beside: Beside;
  /** Where the market asks; null where there is none (another week, Yahoo, a sport without one). */
  market: MarketIo | null;
  /** Changes with anything the server reads of the team by itself. */
  marks: string;
  breakouts: { rows: BreakoutCandidateResp[]; loading: boolean };
  wantBreakouts: () => void;
}

const NOTHING: Beside = { pickups: { pending: [], recent: [] }, lanes: { open: [], recent: [] }, protectedIds: NO_PROTECTED, holds: [] };
const NOBODY: BreakoutCandidateResp[] = [];

/** `seen`: the tab is in front. Behind another it keeps its week and reads nothing. */
export function useLiveWeek(seen: boolean): WeekModel {
  const { getToken } = useViewer();
  const client = useQueryClient();
  const { teamId: saved, teams, isLoading, teamsError } = useSelectedTeam();
  const { refetch: readTeams } = useTeamsQuery();
  // Teams read before stay good when reading them again fails
  const noTeams = teams.length ? null : teamsError;
  const selectTeam = useUIStore((s) => s.setSelectedTeam);
  const team = teams.find((t) => t.team_id === saved) ?? teams[0] ?? null;
  const teamId = team?.team_id ?? null;
  const sport = sportOf(team?.league_info?.sport);
  const espn = (team?.league_info?.provider ?? "espn") === "espn";
  const deals = espn && sport.does.market;
  const browses = espn && sport.does.weeks;

  const now = useWeekDesk(useMemo(() => (teamId != null ? teamIo(getToken, teamId) : null), [getToken, teamId]), seen);
  const current = useMemo(() => (now.data ? currentWeek(now.data.desk.source) : null), [now.data]);
  // Another week belongs to the team it was picked on
  const [asked, setAsked] = useState<(WeekPick & { team: number }) | null>(null);
  const picked = useMemo(() => (browses && asked?.team === teamId ? standing({ period: asked.period, kind: asked.kind }, current) : null), [browses, asked, teamId, current]);
  const other = useWeekDesk(useMemo(() => (teamId != null && picked ? teamIo(getToken, teamId, picked) : null), [getToken, teamId, picked]), seen);
  const desk = picked ? other : now;

  const [wantWeeks, setWantWeeks] = useState(false);
  const past = usePastWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const ahead = useUpcomingWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const choices = useMemo(() => weekChoices(current, past.data?.weeks ?? [], ahead.data?.weeks ?? []), [current, past.data, ahead.data]);
  const weeksError = past.error ?? ahead.error;

  const from = deals ? teamId : null;
  const pickups = useScheduledPickupsQuery(from, { seen }).data;
  const lanes = useStreamLanesQuery(from, seen).data;
  const { players } = useRosterProtectionsQuery(from).data;
  const { holds } = useTeamHoldsQuery(from, seen).data;
  const beside = useMemo<Beside>(() => ({ pickups, lanes, protectedIds: players.length ? new Set(players.map((p) => p.espn_id)) : NO_PROTECTED, holds }), [pickups, lanes, players, holds]);

  const { refetch: readDesk } = desk;
  const again = async () => {
    const keys = from != null ? [pickupKeys, laneKeys, protectionKeys, holdKeys].map((k) => k.team(from)) : [];
    const [read] = await Promise.all([readDesk(), ...keys.map((queryKey) => client.invalidateQueries({ queryKey }))]);
    return read;
  };

  const [wantsBreakouts, setWantsBreakouts] = useState(false);
  const breakouts = useBreakoutStreamersQuery(30, wantsBreakouts);
  const read = deskStatus(desk);
  return {
    demo: false,
    seen,
    ...(isLoading
      ? { status: "loading", message: null }
      : noTeams
        ? { status: "error", message: userMessage(noTeams, "Your teams could not be read.") }
        : teamId == null
          ? { status: "no-team", message: null }
          : read),
    sport: desk.data?.desk.source.sport ?? sport.key,
    team: team && { id: team.team_id, name: teamName(team) },
    teams: useMemo(() => teams.map((t) => ({ id: t.team_id, name: teamName(t), tag: teamTag(t) })), [teams]),
    selectTeam,
    desk,
    again: noTeams ? readTeams : again,
    weeks: browses
      ? {
          choices,
          reading: past.isLoading || ahead.isLoading,
          error: weeksError ? userMessage(weeksError, "The other weeks couldn't be read.") : null,
          want: () => {
            setWantWeeks(true);
            for (const list of [past, ahead]) if (list.isError) void list.refetch();
          },
          picked,
          pick: (week) => setAsked(week && teamId != null ? { ...week, team: teamId } : null),
        }
      : null,
    beside: picked ? NOTHING : beside,
    market: useMemo(() => (deals && !picked && teamId != null ? teamMarketIo(getToken, teamId) : null), [deals, picked, teamId, getToken]),
    marks: useMemo(() => marksOf(beside), [beside]),
    breakouts: { rows: breakouts.data?.candidates ?? NOBODY, loading: wantsBreakouts && breakouts.isLoading },
    wantBreakouts: useCallback(() => setWantsBreakouts(true), []),
  };
}

const SAMPLE = demoIo();

/** The website's made-up week, to look at. */
export function useSampleWeek(seen: boolean): WeekModel {
  const now = useWeekDesk(SAMPLE, seen);
  const [picked, pick] = useState<WeekPick | null>(null);
  const past = useWeekDesk(useMemo(() => (picked ? demoIo(picked.period) : null), [picked]), seen);
  const desk = picked ? past : now;
  // What never changes about it: its finished weeks and its breakouts
  const about = useQuery({ queryKey: [...DEMO_KEY, "about"], queryFn: ({ signal }) => getSampleWeek({ signal }), staleTime: Infinity, meta: { toast: false } });
  const current = useMemo(() => (now.data ? currentWeek(now.data.desk.source) : null), [now.data]);
  return {
    demo: true,
    seen,
    ...deskStatus(desk),
    sport: "nba",
    team: DEMO_TEAM,
    teams: [DEMO_TEAM],
    selectTeam: () => {},
    desk,
    again: desk.refetch,
    weeks: {
      choices: useMemo(() => weekChoices(current, about.data?.past_weeks ?? []), [current, about.data]),
      reading: about.isLoading,
      error: about.error ? userMessage(about.error, "The other weeks couldn't be read.") : null,
      want: () => {
        if (about.isError) void about.refetch();
      },
      picked,
      pick,
    },
    beside: NOTHING,
    market: picked ? null : DEMO_MARKET_IO,
    marks: "",
    breakouts: { rows: about.data?.breakouts ?? NOBODY, loading: about.isLoading },
    wantBreakouts: () => {},
  };
}
