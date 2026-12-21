"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { lineupKeys } from "@/hooks/useLineupEditor";
import { matchupKeys, useLiveMatchupQuery, useMatchupQuery, useWeeklyMatchupQuery } from "@/hooks/useMatchup";
import { useRosterTransactionMutation } from "@/hooks/useRosterTransaction";
import { useSchedulePickupMutation, useScheduledPickupsQuery } from "@/hooks/useScheduledPickups";
import { useRosterProtectionsQuery } from "@/hooks/useRosterProtections";
import { useStreamLanesQuery } from "@/hooks/useStreamLanes";
import { useStreamersQuery } from "@/hooks/useStreamers";
import { useTeamAvailabilityQuery } from "@/hooks/useTeamAvailability";
import { useSelectedTeam } from "@/hooks/useSelectedTeam";
import { verdictAsk, withVerdicts } from "@/lib/availability";
import { userMessage } from "@/lib/api-error";
import { staleLineup } from "@/lib/lineup-editor";
import { currentFallback, sourceFromApi, weekBehindBoard, weekDaysFromApi } from "@/lib/week-source";
import { liveSpan } from "@/lib/week-polling";
import type { WeekSource } from "@/lib/week-grid";
import type { LineupState } from "@/types/lineup-editor";
import type { ScheduledPickupList } from "@/types/scheduled-pickup";
import type { StreamLaneList } from "@/types/stream-lane";
import type { StreamerPlayer } from "@/types/streamer";
import { useDayBoards, type DayLineups } from "./useDayBoards";

export type TerminalStatus = "ready" | "loading" | "signed-out" | "no-team" | "error" | "empty";

/**
 * How an add and/or drop went: made; refused, with the server's (or ESPN's)
 * sentence; or stale, the board it was pinned to having moved on ESPN (the
 * fresh one is cached, and nothing was made).
 */
/** `verified: false`: ESPN took the write but the re-read hasn't shown it yet. */
export type TransactOutcome = { status: "ok"; verified?: boolean } | { status: "stale" } | { status: "refused"; message: string };

/**
 * One team's week and the writes that change it: what the Week desk draws and what the terminal
 * reads, from the same queries (TanStack's cache serves both, so nothing is read twice).
 */
export interface TeamCore {
  demo: boolean;
  status: TerminalStatus;
  message: string | null;
  teamId: number | null;
  /** The week, given today's ESPN lineup and each day's (who is on the roster that day). */
  makeSource: (board: LineupState | null, boards?: ReadonlyArray<LineupState | undefined>) => WeekSource | null;
  /** Each day's ESPN lineup and the lineup writes (ESPN teams). */
  lineup: DayLineups;
  /** Add and/or drop on the provider, pinned to `board`. */
  transact: (add: number | null, drop: number | null, board: LineupState) => Promise<TransactOutcome>;
  transacting: boolean;
  transactError: string | null;
  clearTransactError: () => void;
  /** Scheduled pickups (ESPN teams): pending, soonest first, and those settled in the last week. */
  pickups: ScheduledPickupList;
  /** Schedule an add (with a drop, or into an open spot) for a later day of the week. */
  schedulePickup: (add: StreamerPlayer, drop: number | null, day: number) => Promise<"ok" | "refused">;
  scheduling: boolean;
  scheduleError: string | null;
  clearScheduleError: () => void;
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
  const transaction = useRosterTransactionMutation(teamId ?? 0);
  const pickups = useScheduledPickupsQuery(espn ? teamId : null);
  const pickupSchedule = useSchedulePickupMutation(teamId ?? 0);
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

  const mutateAsync = transaction.mutateAsync;
  const transact = useCallback(
    async (add: number | null, drop: number | null, board: LineupState) => {
      if (board.scoring_period_id == null || teamId == null) {
        return { status: "refused", message: "This day can't be edited" } as const;
      }
      // The later days' lineups hold the roster too; the shared mutation only refreshes today's.
      const rereadLaterDays = () => void queryClient.invalidateQueries({ queryKey: lineupKeys.days(teamId) });
      try {
        const data = await mutateAsync({
          add_player_id: add,
          drop_player_id: drop,
          expected_scoring_period_id: board.scoring_period_id,
          roster_version: board.roster_version,
        });
        rereadLaterDays();
        return { status: "ok", verified: data.verified } as const;
      } catch (err) {
        if (!staleLineup(err)) return { status: "refused", message: userMessage(err) } as const;
        // A stale board was swapped in by the mutation; the preview no longer applies.
        rereadLaterDays();
        return { status: "stale" } as const;
      }
    },
    [mutateAsync, queryClient, teamId]
  );

  const { periodOf } = lineup;
  const scheduleAsync = pickupSchedule.mutateAsync;
  const schedulePickup = useCallback(
    async (add: StreamerPlayer, drop: number | null, day: number) => {
      const period = periodOf(day);
      if (period == null) return "refused" as const;
      try {
        await scheduleAsync({ add_player_id: add.player_id, drop_player_id: drop, scoring_period_id: period });
        return "ok" as const;
      } catch {
        return "refused" as const;
      }
    },
    [periodOf, scheduleAsync]
  );

  const core: TeamCore = {
    demo: false,
    status,
    message,
    teamId,
    makeSource,
    lineup,
    transact,
    transacting: transaction.isPending,
    transactError: transaction.error ? userMessage(transaction.error) : null,
    clearTransactError: transaction.reset,
    pickups: pickups.data,
    schedulePickup,
    scheduling: pickupSchedule.isPending,
    scheduleError: pickupSchedule.error ? userMessage(pickupSchedule.error) : null,
    clearScheduleError: pickupSchedule.reset,
    lanes: lanes.data,
    protectedIds: espn ? protectedIds : NO_PROTECTED,
    streamers: streamers.data?.streamers ?? NO_STREAMERS,
    streamersLoading: wantStreamers && streamers.isLoading,
    requestStreamers,
  };
  return { core, selected, week, weekDays, lineup, todayBoard, live, matchup, liveFailed };
}
