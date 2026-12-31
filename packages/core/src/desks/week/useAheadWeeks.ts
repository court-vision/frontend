"use client";

/**
 * The weeks after the one under way, each on a desk of its own. One with something staged stays there while another
 * week is looked at: a desk lets go of what is staged on it once it is left. The website and the app keep them alike.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { teamIo } from "@cv/core/desks/week/io";
import { useLineupWrites } from "@cv/core/desks/week/useTeamWrites";
import { useWeekDesk } from "@cv/core/desks/week/useWeekDesk";
import { begun, type CurrentWeek } from "@cv/core/lib/season-weeks";
import type { Viewer } from "@cv/core/lib/viewer";
import { nothingStaged } from "@cv/core/lib/week-desk-link";
import { toast } from "@cv/core/platform/toast";

export const NONE_STAGED: ReadonlySet<number> = new Set();

export interface AheadWeeks {
  /** Those that need a desk now, in order: the one looked at, and any with something staged. */
  periods: number[];
  /** The ones with something staged on them, or about to be. */
  staged: ReadonlySet<number>;
  /** Each desk says so when that changes for it (`useAheadWeek`). */
  onStaged: (period: number, on: boolean) => void;
}

/** `shown`: the later week looked at; null while it is another one. */
export function useAheadWeeks(teamId: number | null, current: CurrentWeek | null, shown: number | null): AheadWeeks {
  const [on, setOn] = useState<{ team: number | null; periods: ReadonlySet<number> }>({ team: null, periods: NONE_STAGED });
  const staged = on.team === teamId ? on.periods : NONE_STAGED;
  const onStaged = useCallback(
    (period: number, is: boolean) =>
      setOn((prev) => {
        const had = prev.team === teamId ? prev.periods : NONE_STAGED;
        if (had.has(period) === is) return prev;
        const periods = new Set(had);
        if (is) periods.add(period);
        else periods.delete(period);
        return { team: teamId, periods };
      }),
    [teamId]
  );
  const periods = useMemo(
    () =>
      [...new Set([...staged, ...(shown != null ? [shown] : [])])]
        .filter((period) => current == null || period > current.period)
        .sort((a, b) => a - b),
    [staged, shown, current]
  );
  // A desk left open while ESPN turned to the next week: that week is the one under way now, on a desk of
  // its own, and what was staged on it as a later one goes with the desk it was staged on.
  useEffect(() => {
    for (const period of begun(staged, current)) toast.info(`Week ${period} has begun. The moves you had staged on it weren't sent, so stage them again.`);
  }, [staged, current]);
  return { periods, staged, onStaged };
}

/**
 * One of them: its own line to the server and its own lineup writes. `onStaged` hears whether anything is staged, or
 * is about to be: a press still out when the week is left would be lost with it.
 */
export function useAheadWeek(getToken: Viewer["getToken"], teamId: number, period: number, onStaged: AheadWeeks["onStaged"], seen = true) {
  const io = useMemo(() => teamIo(getToken, teamId, { period, kind: "ahead" }), [getToken, teamId, period]);
  const desk = useWeekDesk(io, seen);
  const periods = desk.data?.periods;
  const periodOf = useCallback((day: number) => periods?.[day] ?? null, [periods]);
  const lineup = useLineupWrites(teamId, null, periodOf);
  const staged = desk.pressing || !nothingStaged(desk.choices);
  useEffect(() => {
    if (!staged) return;
    onStaged(period, true);
    return () => onStaged(period, false);
  }, [onStaged, period, staged]);
  return { io, desk, lineup };
}
