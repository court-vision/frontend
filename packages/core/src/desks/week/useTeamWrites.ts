"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { useRosterTransactionMutation } from "@cv/core/hooks/useRosterTransaction";
import { useSchedulePickupMutation } from "@cv/core/hooks/useScheduledPickups";
import { getLineup, sendLineups } from "@cv/core/lib/generated/calls";
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@cv/core/lib/api-error";
import { staleLineup } from "@cv/core/lib/lineup-editor";
import { shareLineup } from "@cv/core/lib/lineup-sharing";
import { useViewer } from "@cv/core/lib/viewer";
import type { DaySent, LineupState, SendLineupsData, SendLineupsRequest } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { Staged } from "@cv/core/types/week-desk";
import { irLater, refusalOf, sendLineupDays, settleLineups, slotsOf } from "@cv/core/desks/week/lineup-send";

/** A day's staged lineup: who goes where on it, by ESPN player id. */
export interface DayStaged {
  day: number;
  slots: Readonly<Staged>;
  /** The board on screen for the day, checked until something is made; null when the roster has just been changed. */
  version: string | null;
}

/** How a day of a send went, and why it wasn't made. */
export interface DayWent {
  day: number;
  outcome: DaySent["outcome"];
  error: unknown;
}

/** Every day refused for one reason: the first with it, the rest never sent. */
export const refusedDays = (days: readonly Pick<DayStaged, "day">[], error: unknown): DayWent[] =>
  days.map(({ day }, i) => ({ day, outcome: i === 0 ? "refused" : "not_sent", error: i === 0 ? error : null }));

/** The writes that change a team's lineups. */
export interface LineupWrites {
  /**
   * Send the days, soonest first, in one request, and say how each went. The first that is refused ends
   * it. With `leaveFullDays` a day that is only short of a place is left, and the days after it still go.
   */
  send: (days: DayStaged[], leaveFullDays: boolean) => Promise<DayWent[]>;
  /** Read a day's lineup again (after a move of the roster may have changed it). */
  refresh: (day: number) => Promise<LineupState | null>;
}

/**
 * The lineup writes for a team. `todayDay` is ESPN's today as a day index and `periodOf` its number
 * for a day: today's lineup is cached apart from the later days'.
 */
export function useLineupWrites(teamId: number | null, todayDay: number | null, periodOf: (day: number) => number | null): LineupWrites {
  const { getToken } = useViewer();
  const queryClient = useQueryClient();

  // The team rides with the write. A mutation's options are the latest render's, so a team read from
  // them would be whichever team is on screen by then.
  const { mutateAsync } = useMutation<SendLineupsData, Error, { teamId: number; body: SendLineupsRequest }>({
    mutationKey: ["lineup", "send", teamId],
    mutationFn: (vars) => sendLineups({ getToken, path: { team_id: vars.teamId }, body: vars.body }),
    meta: { toast: false },
  });

  const send = useCallback(
    async (days: DayStaged[], leaveFullDays: boolean) => {
      const asked = days.flatMap(({ day, slots, version }) => {
        const period = periodOf(day);
        return period == null ? [] : [{ scoring_period_id: period, slots: slotsOf(slots), roster_version: version }];
      });
      if (!teamId || asked.length < days.length) return refusedDays(days, new Error("This day can't be edited"));
      let sent: DaySent[];
      try {
        sent = await sendLineupDays(queryClient, teamId, (body) => mutateAsync({ teamId, body }), { days: asked, leave_full_days: leaveFullDays });
      } catch (err) {
        if (!staleLineup(err) && toApiError(err).code !== ROSTER_MOVE_INVALID) console.error("Send lineups error:", err);
        settleLineups(queryClient, teamId, [], err);
        return refusedDays(days, err);
      }
      settleLineups(queryClient, teamId, sent);
      const unseen = sent.filter((d) => d.outcome === "sent" && !d.verified).map((d) => d.lineup?.nba_date ?? "that day");
      if (unseen.length > 0) toast.warning(`Sent to ESPN for ${unseen.join(", ")} — not confirmed yet`);
      const later = irLater(sent);
      if (later) toast.info(later);
      return days.map(({ day }, i) => ({ day, outcome: sent[i]?.outcome ?? "not_sent", error: refusalOf(sent[i]) }));
    },
    [teamId, periodOf, mutateAsync, queryClient]
  );

  const refresh = useCallback(
    async (day: number) => {
      if (!teamId) return null;
      if (day === todayDay) {
        return queryClient.fetchQuery({
          queryKey: lineupKeys.state(teamId),
          queryFn: ({ signal }) => getLineup({ getToken, signal, path: { team_id: teamId } }, null),
          staleTime: 0,
          structuralSharing: shareLineup,
        });
      }
      const period = periodOf(day);
      if (period == null) return null;
      return queryClient.fetchQuery({
        queryKey: lineupKeys.day(teamId, period),
        queryFn: ({ signal }) =>
          getLineup({ getToken, signal, path: { team_id: teamId }, query: { scoring_period_id: period } }, null),
        staleTime: 0,
        structuralSharing: shareLineup,
      });
    },
    [teamId, todayDay, periodOf, queryClient, getToken]
  );

  return useMemo(() => ({ send, refresh }), [send, refresh]);
}

/**
 * How an add and/or drop went: made; refused, with the server's (or ESPN's)
 * sentence; or stale, the board it was pinned to having moved on ESPN (the
 * fresh one is cached, and nothing was made).
 */
export type TransactOutcome = { status: "ok" } | { status: "stale" } | { status: "refused"; message: string };

export interface PickupBoxes {
  /** On a full lineup he starts over a starter with no game. */
  start: boolean;
  /** He is claimed if he is still on waivers on the evening before. */
  claim: boolean;
}

/** The writes that change who is on a team: an add and/or drop made now, or a pickup scheduled for a later day. */
export interface RosterWrites {
  /** Add and/or drop on the provider, pinned to `board`. */
  transact: (add: number | null, drop: number | null, board: LineupState) => Promise<TransactOutcome>;
  /** Schedule an add (with a drop, or into an open spot) for a later day of the week, as the tray's boxes say. */
  schedulePickup: (add: StreamerPlayer, drop: number | null, day: number, as: PickupBoxes) => Promise<"ok" | "refused">;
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
          teamId,
          body: {
            add_player_id: add,
            drop_player_id: drop,
            expected_scoring_period_id: board.scoring_period_id,
            roster_version: board.roster_version,
          },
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
    async (add: StreamerPlayer, drop: number | null, day: number, { start, claim }: PickupBoxes) => {
      const period = periodOf(day);
      if (period == null || teamId == null) return "refused" as const;
      try {
        await scheduleAsync({ teamId, body: { add_player_id: add.player_id, drop_player_id: drop, scoring_period_id: period, start_over_idle: start, claim_on_waivers: claim } });
        return "ok" as const;
      } catch {
        return "refused" as const;
      }
    },
    [periodOf, scheduleAsync, teamId]
  );

  return {
    transact,
    schedulePickup,
    scheduleError: pickupSchedule.error ? userMessage(pickupSchedule.error) : null,
    clearScheduleError: pickupSchedule.reset,
  };
}
