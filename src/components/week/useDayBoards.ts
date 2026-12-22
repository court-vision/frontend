"use client";

import { useCallback, useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { userMessage } from "@/lib/api-error";
import { shareLineup } from "@/lib/lineup-sharing";
import { lineupKeys, useTeamLineupQuery } from "@/hooks/useLineupEditor";
import type { WeekDay } from "@/lib/week-grid";
import type { FantasyProvider } from "@/types/team";
import type { LineupPlanData, LineupState } from "@/types/lineup-editor";
import { useLineupWrites, type LineupWrites } from "./useTeamWrites";

/**
 * Every day's ESPN lineup in the matchup week, and the writes that change one.
 *
 * ESPN keeps one lineup per day (its "scoring period", 1 = opening night). An
 * edit carries forward to later days until the next day that has its own edit,
 * so a write to one day re-reads every later day. Past days can't be read.
 */
export interface DayLineups extends LineupWrites {
  /** Per day index: that day's lineup, undefined while loading or when it can't be read. */
  boards: Array<LineupState | undefined>;
  /** The day index of ESPN's today, if it falls in this week (day 1 before the season). */
  todayDay: number | null;
  /** ESPN's today as the board names it (YYYY-MM-DD), in this week or not; null until it loads. */
  boardDate: string | null;
  /** ESPN's day number for a day index. */
  periodOf: (day: number) => number | null;
  loading: boolean;
  /** Today's fill-only plan from the server (today only). */
  planToday: () => Promise<LineupPlanData | null>;
}

/** Whole days from `a` to `b` (YYYY-MM-DD), calendar dates without timezones. */
export function dayDiff(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** Maps day indexes to ESPN day numbers from a board that knows its own day and date. */
export function periodMapper(anchor: LineupState | null | undefined, days: WeekDay[]) {
  const period = anchor?.scoring_period_id ?? null;
  const date = anchor?.nba_date ?? null;
  return (day: number): number | null => {
    if (period == null || !date || !days[day]) return null;
    return period + dayDiff(date, days[day].date);
  };
}

/** The later days' reads, as one value that keeps its identity while no day's lineup changes. */
export function combineDays(results: ReadonlyArray<{ data?: LineupState | null; isLoading: boolean }>) {
  return {
    data: results.map((r) => r.data ?? undefined),
    loading: results.some((r) => r.isLoading),
  };
}

export function useDayBoards(
  teamId: number | null,
  provider: FantasyProvider | null | undefined,
  days: WeekDay[] | null
): DayLineups {
  const { getToken, isSignedIn } = useAuth();
  const today = useTeamLineupQuery(teamId, provider);
  const anchor = today.data ?? null;
  const weekDays = useMemo(() => days ?? [], [days]);
  const periodOf = useMemo(() => periodMapper(anchor, weekDays), [anchor, weekDays]);
  const todayDay = anchor?.nba_date ? weekDays.findIndex((d) => d.date === anchor.nba_date) : -1;

  // Later days of the week that ESPN will answer for: after today, up to the season's last day.
  const later = useMemo(
    () =>
      weekDays
        .map((d) => d.index)
        .filter((i) => {
          const p = periodOf(i);
          const current = anchor?.current_scoring_period_id ?? anchor?.scoring_period_id ?? null;
          const final = anchor?.final_scoring_period_id ?? null;
          return p != null && current != null && p > current && (final == null || p <= final);
        }),
    [weekDays, periodOf, anchor]
  );

  // `combine` hands back the same value until a day's lineup actually changes, so a
  // refetch that reads the same lineups doesn't rebuild the week below. That holds
  // only because each read keeps its cached board when nothing but the server's
  // read stamp moved (`shareLineup`): every read is stamped anew.
  const laterDays = useQueries({
    queries: later.map((i) => {
      const period = periodOf(i)!;
      return {
        queryKey: lineupKeys.day(teamId!, period),
        queryFn: ({ signal }: { signal: AbortSignal }) => apiClient.getTeamLineup(getToken, teamId!, { signal }, period),
        enabled: !!teamId && isSignedIn === true && provider === "espn",
        staleTime: 60_000,
        refetchOnWindowFocus: true,
        structuralSharing: shareLineup,
      };
    }),
    combine: combineDays,
  });

  // One array for as long as its lineups stand: the terminal derives every grid,
  // the market's ranking included, from this identity.
  const laterData = laterDays.data;
  const boards = useMemo<Array<LineupState | undefined>>(
    () =>
      weekDays.map((d) => {
        if (d.index === todayDay) return anchor ?? undefined;
        const at = later.indexOf(d.index);
        return at >= 0 ? laterData[at] : undefined;
      }),
    [weekDays, todayDay, anchor, later, laterData]
  );

  const { apply, settle, refresh, applying } = useLineupWrites(teamId, todayDay, periodOf);

  const planToday = useCallback(async () => {
    if (!teamId) return null;
    try {
      return await apiClient.getTeamLineupPlan(getToken, teamId);
    } catch (err) {
      toast.error(userMessage(err, "Couldn't plan today's moves"));
      return null;
    }
  }, [teamId, getToken]);

  const loading = today.isLoading || laterDays.loading;
  const boardDate = anchor?.nba_date ?? null;
  return useMemo(
    () => ({ boards, todayDay: todayDay >= 0 ? todayDay : null, boardDate, periodOf, loading, apply, settle, refresh, planToday, applying }),
    [boards, todayDay, boardDate, periodOf, loading, apply, settle, refresh, planToday, applying]
  );
}
