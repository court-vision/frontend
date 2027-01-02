import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DEMO_KEY, DEMO_MARKET_IO, demoIo, teamIo, teamMarketIo, type MarketIo } from "@cv/core/desks/week/io";
import { NOT_YET, OVER, noDeals, noLineups, useDemoTeam, useTeamDeals, type WeekDeals } from "@cv/core/desks/week/deals";
import { marksOf } from "@cv/core/desks/week/marks";
import { readOnlyBlock } from "@cv/core/desks/week/tray";
import { DEMO_TEAM, useDemoWeek } from "@cv/core/desks/week/useDemoWeek";
import { useLineupWrites, useRosterWrites } from "@cv/core/desks/week/useTeamWrites";
import { NONE_STAGED, useAheadWeek, useAheadWeeks, type AheadWeeks } from "@cv/core/desks/week/useAheadWeeks";
import { useTray, type WeekTray } from "@cv/core/desks/week/useTray";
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
import { currentWeek, standing, weekChoices, type WeekChoice, type WeekKind, type WeekPick } from "@cv/core/lib/season-weeks";
import type { SendBlock } from "@cv/core/lib/send-block";
import { sportOf } from "@cv/core/lib/sports";
import { useViewer } from "@cv/core/lib/viewer";
import { NO_PROTECTED } from "@cv/core/lib/week-desk-link";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { ScheduledPickupList } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneList } from "@cv/core/types/stream-lane";
import type { TeamHold } from "@cv/core/types/team-hold";
import { useMayMove } from "@cv/core/platform/auth";

/** What is set to run on the week under way, beside its lineups. A later week has its protections and holds alone, a finished one none of it. */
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
  /** The later ones with something staged on them, not sent yet. */
  staged: ReadonlySet<number>;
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
  kind: WeekKind;
  /** The later weeks that have a desk of their own beside this one (`useLaterWeek`); null where none can be opened. */
  ahead: AheadWeeks | null;
  /** Everything staged on it, and sending that. */
  tray: WeekTray;
  /** What is made at once, beside the tray: lanes, protections, pickups and holds let go of. */
  deals: WeekDeals;
  /** Nothing on this team can be sent, whatever is staged: why, and the way past it. */
  readOnly: SendBlock | null;
  /** This phone may change the team. Without it all of it can still be staged. */
  mayMove: boolean;
  /** Reads again all that is on screen, or the teams where those are what couldn't be read. */
  again: () => Promise<{ error: unknown }>;
  weeks: Weeks | null;
  beside: Beside;
  /** Where the market asks; null where there is none (another week, Yahoo, a sport without one). */
  market: MarketIo | null;
  /** Where a player's averages are read. */
  lines: Pick<MarketIo, "linesKey" | "readLines">;
  /** Changes with anything the server reads of the team by itself. */
  marks: string;
  breakouts: { rows: BreakoutCandidateResp[]; loading: boolean };
  wantBreakouts: () => void;
}

const NOTHING: Beside = { pickups: { pending: [], recent: [] }, lanes: { open: [], recent: [] }, protectedIds: NO_PROTECTED, holds: [] };
const NOBODY: BreakoutCandidateResp[] = [];
const letNoneGo = { clearHold: () => {}, clearingHold: null };
/** What a week takes that isn't under way: a later one its lineups alone, a finished one nothing. */
const LATER = noDeals(NOT_YET);
const FINISHED = { lineup: noLineups(OVER), deals: { ...noDeals(OVER), ...letNoneGo } };

/** ESPN's number for a day of a week. */
function usePeriodOf({ data }: WeekDesk) {
  const periods = data?.periods;
  return useCallback((day: number) => periods?.[day] ?? null, [periods]);
}

/** Reads a week again, and what is set to run beside it on a team that has any of it (`from`). */
function useAgain({ refetch }: WeekDesk, from: number | null): WeekModel["again"] {
  const client = useQueryClient();
  return async () => {
    const keys = from != null ? [pickupKeys, laneKeys, protectionKeys, holdKeys].map((k) => k.team(from)) : [];
    const [read] = await Promise.all([refetch(), ...keys.map((queryKey) => client.invalidateQueries({ queryKey }))]);
    return read;
  };
}

/** The team's week under way, or a finished one picked. A later one goes over it (`useLaterWeek`). `seen`: the tab is in front. Behind another it keeps its week and reads nothing. */
export function useLiveWeek(seen: boolean): WeekModel {
  const { getToken } = useViewer();
  const { teamId: saved, teams, isLoading, teamsError } = useSelectedTeam();
  const { refetch: readTeams } = useTeamsQuery();
  // Teams read before stay good when reading them again fails
  const noTeams = teams.length ? null : teamsError;
  const selectTeam = useUIStore((s) => s.setSelectedTeam);
  const team = teams.find((t) => t.team_id === saved) ?? teams[0] ?? null;
  const teamId = team?.team_id ?? null;
  const sport = sportOf(team?.league_info?.sport);
  const espn = (team?.league_info?.provider ?? "espn") === "espn";
  const deals = espn && sport.does.moves;
  const browses = espn && sport.does.weeks;

  const now = useWeekDesk(useMemo(() => (teamId != null ? teamIo(getToken, teamId) : null), [getToken, teamId]), seen);
  const current = useMemo(() => (now.data ? currentWeek(now.data.desk.source) : null), [now.data]);
  // Another week belongs to the team it was picked on
  const [asked, setAsked] = useState<(WeekPick & { team: number }) | null>(null);
  const picked = useMemo(() => (browses && asked?.team === teamId ? standing({ period: asked.period, kind: asked.kind }, current) : null), [browses, asked, teamId, current]);
  const over = picked?.kind === "past";
  // By its number: `picked` is a new one whenever the week under way is read again
  const pastPeriod = over ? picked.period : null;
  const past = useWeekDesk(useMemo(() => (teamId != null && pastPeriod != null ? teamIo(getToken, teamId, { period: pastPeriod, kind: "past" }) : null), [getToken, teamId, pastPeriod]), seen);
  const ahead = useAheadWeeks(teamId, current, picked?.kind === "ahead" ? picked.period : null);
  const desk = over ? past : now;
  const today = now.data?.today_day ?? null;

  const periodOf = usePeriodOf(now);
  const made = useTeamDeals(teamId);
  // Its tray stands while another week is looked at, with all that is staged in it or on its way out
  const tray = useTray({ desk: now, lineup: useLineupWrites(teamId, today, periodOf), roster: { ...useRosterWrites(teamId, periodOf), setProtected: made.setProtected }, demo: false });
  const pastTray = useTray({ desk: past, lineup: FINISHED.lineup, roster: FINISHED.deals, demo: false });
  const mayMove = useMayMove();

  const [wantWeeks, setWantWeeks] = useState(false);
  const finished = usePastWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const coming = useUpcomingWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const choices = useMemo(() => weekChoices(current, finished.data?.weeks ?? [], coming.data?.weeks ?? []), [current, finished.data, coming.data]);
  const weeksError = finished.error ?? coming.error;

  const from = deals ? teamId : null;
  const pickups = useScheduledPickupsQuery(from, { seen }).data;
  const lanes = useStreamLanesQuery(from, seen).data;
  const { players } = useRosterProtectionsQuery(from, seen).data;
  const { holds } = useTeamHoldsQuery(from, seen).data;
  const beside = useMemo<Beside>(() => ({ pickups, lanes, protectedIds: players.length ? new Set(players.map((p) => p.espn_id)) : NO_PROTECTED, holds }), [pickups, lanes, players, holds]);

  const again = useAgain(desk, from);
  const lines = useMemo(() => teamMarketIo(getToken, teamId ?? 0), [getToken, teamId]);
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
    kind: over ? "past" : "current",
    ahead: browses ? ahead : null,
    tray: over ? pastTray : tray,
    deals: over ? FINISHED.deals : made,
    readOnly: readOnlyBlock(today != null ? (now.data?.boards?.[today] ?? null) : null, teamId),
    mayMove,
    again: noTeams ? readTeams : again,
    weeks: browses
      ? {
          choices,
          reading: finished.isLoading || coming.isLoading,
          error: weeksError ? userMessage(weeksError, "The other weeks couldn't be read.") : null,
          want: () => {
            setWantWeeks(true);
            for (const list of [finished, coming]) if (list.isError) void list.refetch();
          },
          picked,
          pick: (week) => setAsked(week && teamId != null ? { ...week, team: teamId } : null),
          staged: ahead.staged,
        }
      : null,
    beside: over ? NOTHING : beside,
    market: espn && sport.does.market && !over && teamId != null ? lines : null,
    lines,
    marks: useMemo(() => marksOf(beside), [beside]),
    breakouts: { rows: breakouts.data?.candidates ?? NOBODY, loading: wantsBreakouts && breakouts.isLoading },
    wantBreakouts: useCallback(() => setWantsBreakouts(true), []),
  };
}

/** A later week of the same team: its own desk and tray, with its lineups to set. What is staged on it stands while another week is looked at. */
export function useLaterWeek(base: WeekModel & { team: object; ahead: object }, period: number): WeekModel {
  const { getToken } = useViewer();
  const { desk, lineup } = useAheadWeek(getToken, base.team.id, period, base.ahead.onStaged, base.seen);
  const tray = useTray({ desk, lineup, roster: LATER, demo: false });
  const { clearHold, clearingHold } = base.deals;
  const { protectedIds, holds } = base.beside;
  return {
    ...base,
    ...deskStatus(desk),
    sport: desk.data?.desk.source.sport ?? base.sport,
    desk,
    kind: "ahead",
    tray,
    deals: { ...LATER, clearHold, clearingHold },
    again: useAgain(desk, base.market && sportOf(base.sport).does.moves ? base.team.id : null),
    beside: useMemo(() => ({ ...NOTHING, protectedIds, holds }), [protectedIds, holds]),
    market: null,
  };
}

const SAMPLE = demoIo();

/** The website's made-up week. It takes everything a team's does, and nothing of it goes to ESPN. */
export function useSampleWeek(seen: boolean): WeekModel {
  const now = useWeekDesk(SAMPLE, seen);
  const { lineup, roster, deals } = useDemoTeam(now);
  const tray = useTray({ desk: now, lineup, roster: { ...roster, setProtected: deals.setProtected }, demo: true });
  const { pickups, lanes, protectedIds, sent } = useDemoWeek();
  const beside = useMemo<Beside>(() => ({ pickups: { pending: pickups, recent: [] }, lanes, protectedIds, holds: [] }), [pickups, lanes, protectedIds]);
  const [picked, pick] = useState<WeekPick | null>(null);
  const past = useWeekDesk(useMemo(() => (picked ? demoIo(picked.period) : null), [picked]), seen);
  const pastTray = useTray({ desk: past, lineup: FINISHED.lineup, roster: FINISHED.deals, demo: true });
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
    kind: picked?.kind ?? "current",
    ahead: null,
    tray: picked ? pastTray : tray,
    deals: picked ? FINISHED.deals : deals,
    readOnly: null,
    mayMove: true,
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
      staged: NONE_STAGED,
    },
    beside: picked ? NOTHING : beside,
    market: picked ? null : DEMO_MARKET_IO,
    lines: DEMO_MARKET_IO,
    marks: String(sent.length),
    breakouts: { rows: about.data?.breakouts ?? NOBODY, loading: about.isLoading },
    wantBreakouts: () => {},
  };
}
