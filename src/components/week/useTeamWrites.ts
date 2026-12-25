"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { lineupKeys } from "@/hooks/useLineupEditor";
import { useRosterTransactionMutation } from "@/hooks/useRosterTransaction";
import { useSchedulePickupMutation } from "@/hooks/useScheduledPickups";
import { ask } from "@/lib/api";
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@/lib/api-error";
import { staleLineup } from "@/lib/lineup-editor";
import { shareLineup } from "@/lib/lineup-sharing";
import { useViewer } from "@/lib/viewer";
import type { ApplyLineupMovesData, ApplyLineupMovesRequest, LineupMove, LineupState } from "@/types/lineup-editor";
import type { StreamerPlayer } from "@/types/streamer";
import { settleLineupWrites, writeLineupDay, type SentDay } from "./lineup-send";

/** The writes that change a team's lineups, day by day. */
export interface LineupWrites {
  /**
   * Send one day's moves and cache the board the write returns; reads nothing
   * again (`settle` does, once per send). Rejects with the API error; a stale
   * board is swapped in first.
   */
  apply: (day: number, board: LineupState, moves: LineupMove[]) => Promise<SentDay>;
  /** After a send of one or more days, once: read again what its writes may have changed. */
  settle: (sent: SentDay[], failed?: unknown) => void;
  /** Read a day's lineup again (after an earlier day's write may have changed it). */
  refresh: (day: number) => Promise<LineupState | null>;
}

/**
 * The lineup writes for a team. `todayDay` is ESPN's today as a day index and `periodOf` its number
 * for a day: today's lineup is cached apart from the later days'.
 */
export function useLineupWrites(teamId: number | null, todayDay: number | null, periodOf: (day: number) => number | null): LineupWrites {
  const { getToken } = useViewer();
  const queryClient = useQueryClient();

  // The team rides with each write. A mutation's options are the latest
  // render's, so a team read from them would be whichever team is on screen
  // now: a send still working through its days when the team changes would
  // write its later days to the new team.
  const { mutateAsync } = useMutation<ApplyLineupMovesData, Error, { teamId: number; body: ApplyLineupMovesRequest }>({
    mutationKey: ["lineup", "apply-day", teamId],
    mutationFn: (vars) =>
      ask("POST /v1/internal/teams/{team_id}/lineup/moves", { getToken, path: { team_id: vars.teamId }, body: vars.body }),
    meta: { toast: false },
  });

  const apply = useCallback(
    async (day: number, board: LineupState, moves: LineupMove[]) => {
      if (!teamId || board.scoring_period_id == null) throw new Error("This day can't be edited");
      try {
        const sent = await writeLineupDay(queryClient, teamId, (body) => mutateAsync({ teamId, body }), board, moves);
        if (!sent.verified) toast.warning(`Sent to ESPN for ${board.nba_date ?? "that day"} — not confirmed yet`);
        return sent;
      } catch (err) {
        if (!staleLineup(err) && toApiError(err).code !== ROSTER_MOVE_INVALID) {
          console.error("Apply lineup moves error:", err);
        }
        throw err;
      }
    },
    [teamId, mutateAsync, queryClient]
  );

  const settle = useCallback(
    (sent: SentDay[], failed?: unknown) => {
      if (teamId) settleLineupWrites(queryClient, teamId, sent, failed);
    },
    [teamId, queryClient]
  );

  const refresh = useCallback(
    async (day: number) => {
      if (!teamId) return null;
      if (day === todayDay) {
        return queryClient.fetchQuery({
          queryKey: lineupKeys.state(teamId),
          queryFn: ({ signal }) => ask("GET /v1/internal/teams/{team_id}/lineup", { getToken, signal, path: { team_id: teamId } }, null),
          staleTime: 0,
          structuralSharing: shareLineup,
        });
      }
      const period = periodOf(day);
      if (period == null) return null;
      return queryClient.fetchQuery({
        queryKey: lineupKeys.day(teamId, period),
        queryFn: ({ signal }) =>
          ask(
            "GET /v1/internal/teams/{team_id}/lineup",
            { getToken, signal, path: { team_id: teamId }, query: { scoring_period_id: period } },
            null
          ),
        staleTime: 0,
        structuralSharing: shareLineup,
      });
    },
    [teamId, todayDay, periodOf, queryClient, getToken]
  );

  return useMemo(() => ({ apply, settle, refresh }), [apply, settle, refresh]);
}

/**
 * How an add and/or drop went: made; refused, with the server's (or ESPN's)
 * sentence; or stale, the board it was pinned to having moved on ESPN (the
 * fresh one is cached, and nothing was made).
 */
export type TransactOutcome = { status: "ok" } | { status: "stale" } | { status: "refused"; message: string };

/** The writes that change who is on a team: an add and/or drop made now, or a pickup scheduled for a later day. */
export interface RosterWrites {
  /** Add and/or drop on the provider, pinned to `board`. */
  transact: (add: number | null, drop: number | null, board: LineupState) => Promise<TransactOutcome>;
  /** Schedule an add (with a drop, or into an open spot) for a later day of the week. */
  schedulePickup: (add: StreamerPlayer, drop: number | null, day: number) => Promise<"ok" | "refused">;
  scheduleError: string | null;
  clearScheduleError: () => void;
}

export function useRosterWrites(teamId: number | null, periodOf: (day: number) => number | null): RosterWrites {
  const queryClient = useQueryClient();
  const { mutateAsync } = useRosterTransactionMutation(teamId ?? 0);
  const pickupSchedule = useSchedulePickupMutation(teamId ?? 0);

  const transact = useCallback(
    async (add: number | null, drop: number | null, board: LineupState) => {
      if (board.scoring_period_id == null || teamId == null) {
        return { status: "refused", message: "This day can't be edited" } as const;
      }
      // The later days' lineups hold the roster too; the shared mutation only refreshes today's.
      const rereadLaterDays = () => void queryClient.invalidateQueries({ queryKey: lineupKeys.days(teamId) });
      try {
        await mutateAsync({
          add_player_id: add,
          drop_player_id: drop,
          expected_scoring_period_id: board.scoring_period_id,
          roster_version: board.roster_version,
        });
        rereadLaterDays();
        return { status: "ok" } as const;
      } catch (err) {
        if (!staleLineup(err)) return { status: "refused", message: userMessage(err) } as const;
        // A stale board was swapped in by the mutation; the preview no longer applies.
        rereadLaterDays();
        return { status: "stale" } as const;
      }
    },
    [mutateAsync, queryClient, teamId]
  );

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

  return {
    transact,
    schedulePickup,
    scheduleError: pickupSchedule.error ? userMessage(pickupSchedule.error) : null,
    clearScheduleError: pickupSchedule.reset,
  };
}
