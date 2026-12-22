"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { matchupKeys, useLiveMatchupQuery, useMatchupQuery, useWeeklyMatchupQuery } from "@/hooks/useMatchup";
import { useScheduledPickupsQuery } from "@/hooks/useScheduledPickups";
import { useRosterProtectionsQuery } from "@/hooks/useRosterProtections";
import { useStreamLanesQuery } from "@/hooks/useStreamLanes";
import { useStreamersQuery } from "@/hooks/useStreamers";
import { useTeamAvailabilityQuery } from "@/hooks/useTeamAvailability";
import { useSelectedTeam } from "@/hooks/useSelectedTeam";
import { verdictAsk, withVerdicts } from "@/lib/availability";
import { userMessage } from "@/lib/api-error";
import { currentFallback, sourceFromApi, weekBehindBoard, weekDaysFromApi } from "@/lib/week-source";
import { liveSpan } from "@/lib/week-polling";
import type { WeekSource } from "@/lib/week-grid";
import type { LineupState } from "@/types/lineup-editor";
import type { ScheduledPickupList } from "@/types/scheduled-pickup";
import type { StreamLaneList } from "@/types/stream-lane";
import type { StreamerPlayer } from "@/types/streamer";
import { useDayBoards, type DayLineups } from "./useDayBoards";
import { useRosterWrites, type RosterWrites } from "./useTeamWrites";

export type TerminalStatus = "ready" | "loading" | "signed-out" | "no-team" | "error" | "empty";

/**
 * One team's week and the writes that change it: what the Week desk draws and what the terminal
 * reads, from the same queries (TanStack's cache serves both, so nothing is read twice).
 */
export interface TeamCore extends RosterWrites {
  demo: boolean;
  status: TerminalStatus;
  message: string | null;
  teamId: number | null;
  /** The week, given today's ESPN lineup and each day's (who is on the roster that day). */
  makeSource: (board: LineupState | null, boards?: ReadonlyArray<LineupState | undefined>) => WeekSource | null;
  /** Each day's ESPN lineup and the lineup writes (ESPN teams). */
  lineup: DayLineups;
  /** Scheduled pickups (ESPN teams): pending, soonest first, and those settled in the last week. */
  pickups: ScheduledPickupList;
  /** Stream lanes (ESPN teams): the open ones (up to four, one per spot, oldest first) and those ended this week. */
  lanes: StreamLaneList;
  /**
   * The players the user protected (ESPN ids; ESPN teams): never dropped, or suggested as a
   * drop, by anything here or by Dime (the roster lock).
   */
  protectedIds: ReadonlySet<number>;
  /** The rest-of-week free agents, once asked for. */
  streamers: StreamerPlayer[];
  streamersLoading: boolean;
  requestStreamers: () => void;
}

/** A team with no protected players (and one whose provider can't have them). */
export const NO_PROTECTED: ReadonlySet<number> = new Set();
// Stable stand-ins for lists not loaded yet: a fresh [] each render would re-rank the market.
export const NO_STREAMERS: StreamerPlayer[] = [];

/** Re-reads of a week still behind the board: at once, then 30 s, 60 s and 90 s after each answer. */
const REREADS = 4;
const REREAD_STEP_MS = 30_000;
/**
 * Each team's re-reads for the board's day, shared by everything that reads the team (the Week desk
 * and the terminal), so a try one of them made isn't made again by the other.
 */
const REREAD_TRIES = new Map<number, { day: string; tries: number }>();

/**
 * A team's week from the API: the week, each day's lineup, the live score, our verdicts on who is
 * out, the free agents (once asked for), the pickups, lanes and protections, and the writes. The
 * Week desk adds what only it shows (today's moves, the race, holds, the finished weeks); the
 * terminal reads this for whichever team its cwd is in.
 */
export function useWeekCore(teamId: number | null) {
  const { isSignedIn, isLoaded } = useAuth();
  const selected = useSelectedTeam(teamId);
  const espn = selected.provider === "espn";
  const queryClient = useQueryClient();

  const week = useWeeklyMatchupQuery(teamId);
  const weekDays = useMemo(() => (week.data ? weekDaysFromApi(week.data) : null), [week.data]);
  const lineup = useDayBoards(teamId, selected.provider, weekDays);
  const todayBoard = lineup.todayDay != null ? lineup.boards[lineup.todayDay] ?? null : null;
  // Your games tonight, from today's board: the live poll runs fast around them
  // (and while any rostered player's box score is live).
  const span = useMemo(() => liveSpan(todayBoard), [todayBoard]);
  const live = useLiveMatchupQuery(teamId, span);
  // The current matchup is live without tonight's overlay: read only as live's stand-in.
  const liveFailed = currentFallback(live);
  const matchup = useMatchupQuery(teamId, "season", { enabled: liveFailed });
  // ESPN rolls its day at 3 AM ET and the board's poll follows it; the week,
  // read only on arrival and focus, would go on calling the day just played
  // today. Read it again when the board's day passes the week's, and a few
  // times more, further apart, while a read fails or still comes back behind.
  const weekBehind = weekBehindBoard(week.data, lineup.boardDate);
  const refetchWeek = week.refetch;
  const weekSettled = Math.max(week.dataUpdatedAt, week.errorUpdatedAt);
  const boardDate = lineup.boardDate;
  useEffect(() => {
    if (!weekBehind || teamId == null || boardDate == null) return;
    let entry = REREAD_TRIES.get(teamId);
    if (!entry || entry.day !== boardDate) {
      entry = { day: boardDate, tries: 0 };
      REREAD_TRIES.set(teamId, entry);
    }
    const mine = entry;
    const { tries } = mine;
    if (tries >= REREADS) return;
    const timer = setTimeout(() => {
      // The other reader of this team may have made this try already.
      if (REREAD_TRIES.get(teamId) !== mine || mine.tries !== tries) return;
      mine.tries = tries + 1;
      void refetchWeek();
      void queryClient.invalidateQueries({ queryKey: matchupKeys.live(teamId) });
    }, tries * REREAD_STEP_MS);
    return () => clearTimeout(timer);
  }, [weekBehind, teamId, boardDate, weekSettled, refetchWeek, queryClient]);

  const [wantStreamers, setWantStreamers] = useState(false);
  const streamers = useStreamersQuery(wantStreamers ? teamId : null, {
    mode: "week",
    faCount: 150,
    excludeInjured: true,
  });
  const requestStreamers = useCallback(() => setWantStreamers(true), []);
  const pickups = useScheduledPickupsQuery(espn ? teamId : null);
  const lanes = useStreamLanesQuery(espn ? teamId : null);
  const protections = useRosterProtectionsQuery(espn ? teamId : null);
  const protectionPlayers = protections.data.players;
  const protectedIds = useMemo(
    () => (protectionPlayers.length ? new Set(protectionPlayers.map((p) => p.espn_id)) : NO_PROTECTED),
    [protectionPlayers]
  );

  const weekData = week.data;
  const liveData = live.data;
  const matchupData = matchup.data;
  // Our verdicts on both rosters over the days left: they decide who is out, ESPN's status where we have none.
  const ask = useMemo(
    () => (weekData ? verdictAsk({ week: weekData, live: liveData, matchup: matchupData, board: todayBoard, boards: lineup.boards }) : null),
    [weekData, liveData, matchupData, todayBoard, lineup.boards]
  );
  // Keyed by the ask's contents, so a poll that names the same players reads the same query.
  const availability = useTeamAvailabilityQuery(teamId, ask);
  const verdicts = availability.data?.verdicts;
  const makeSource = useCallback(
    (board: LineupState | null, boards?: ReadonlyArray<LineupState | undefined>) =>
      weekData
        ? withVerdicts(sourceFromApi({ week: weekData, live: liveData, matchup: matchupData, board, boards }), verdicts)
        : null,
    [weekData, liveData, matchupData, verdicts]
  );

  let status: TerminalStatus = "ready";
  let message: string | null = null;
  if (!isLoaded) status = "loading";
  else if (!isSignedIn) status = "signed-out";
  else if (selected.isLoading) status = "loading";
  else if (teamId == null) status = "no-team";
  else if (week.isLoading) status = "loading";
  else if (week.error) {
    status = "error";
    message = userMessage(week.error, "Couldn't load this week");
  } else if (!weekData || weekData.days.length === 0) status = "empty";

  const writes = useRosterWrites(teamId, lineup.periodOf);
  const core: TeamCore = {
    demo: false,
    status,
    message,
    teamId,
    makeSource,
    lineup,
    ...writes,
    pickups: pickups.data,
    lanes: lanes.data,
    protectedIds: espn ? protectedIds : NO_PROTECTED,
    streamers: streamers.data?.streamers ?? NO_STREAMERS,
    streamersLoading: wantStreamers && streamers.isLoading,
    requestStreamers,
  };
  return { core, selected, week, weekDays, lineup, todayBoard, live, matchup, liveFailed };
}
