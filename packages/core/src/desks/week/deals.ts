"use client";

/**
 * What the Week desk makes beside its tray: stream lanes, protections, scheduled pickups let go of, and Dime's holds
 * cleared. A team's go to its own routes, the demo's to its made-up week, and a week that takes none refuses them.
 */
import { useCallback, useMemo, useState } from "react";
import { toast } from "@cv/core/platform/toast";
import { useCancelPickupMutation } from "@cv/core/hooks/useScheduledPickups";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { useSetProtectionMutation } from "@cv/core/hooks/useRosterProtections";
import { useStartStreamLaneMutation, useStopStreamLaneMutation, useUpdateStreamLaneMutation } from "@cv/core/hooks/useStreamLanes";
import { useClearHoldMutation } from "@cv/core/hooks/useTeamHolds";
import { userMessage } from "@cv/core/lib/api-error";
import { planStreamLane, postSampleLanePlan } from "@cv/core/lib/generated/calls";
import { useViewer } from "@cv/core/lib/viewer";
import { demoSend, useDemoWeek, useDemoWrites } from "@cv/core/desks/week/useDemoWeek";
import { refusedDays, type LineupWrites, type RosterWrites } from "@cv/core/desks/week/useTeamWrites";
import type { WeekDesk } from "@cv/core/desks/week/useWeekDesk";
import type { LaneNotify, StreamLanePlan, StreamLaneUpdateRequest } from "@cv/core/types/stream-lane";
import type { SampleSent } from "@cv/core/types/week-desk";

type Outcome = Promise<"ok" | "refused">;

export interface WeekDeals {
  cancelPickup: (id: number) => void;
  /** The pickup being cancelled, while that request is out. */
  cancelling: number | null;
  /** What a lane on this player's spot would do (a dry run). */
  planLane: (playerId: number) => Promise<StreamLanePlan>;
  /** Start one. Resolves "ok", or "refused" with `laneError` set. */
  startLane: (playerId: number, notify: LaneNotify, plan: StreamLanePlan) => Outcome;
  startingLane: boolean;
  laneError: string | null;
  clearLaneError: () => void;
  /** Pause, resume, or change how it tells you. */
  updateLane: (laneId: number, body: StreamLaneUpdateRequest) => void;
  stopLane: (laneId: number) => Outcome;
  /** A lane change (pause, resume, notify, stop) while that request is out. */
  laneBusy: boolean;
  clearHold: (holdId: number) => void;
  /** The hold being cleared, while that request is out. */
  clearingHold: number | null;
  /** Protect or unprotect him. Protecting cancels the pickups dropping him and stops the lanes on his spot. */
  setProtected: (playerId: number, on: boolean) => Outcome;
  /** The player being protected or unprotected, while that request is out. */
  protecting: number | null;
}

// ---- weeks that take none of it ----

export const OVER = "A finished week can't be changed";
export const NOT_YET = "Adds, drops and lanes are made on the week under way";

const refused = () => Promise.resolve("refused" as const);

/** A week whose lineups take no changes. */
export const noLineups = (why: string): LineupWrites => ({
  send: async (days) => refusedDays(days, new Error(why)),
  refresh: async () => null,
});

/** Nothing is made of free agents here (adds, drops, pickups, lanes): each is refused with `why`. */
export const noDeals = (why: string): Omit<WeekDeals, "clearHold" | "clearingHold"> & RosterWrites => ({
  transact: () => Promise.resolve({ status: "refused", message: why }),
  schedulePickup: refused,
  scheduleError: null,
  clearScheduleError: () => {},
  cancelPickup: () => {},
  cancelling: null,
  planLane: () => Promise.reject(new Error(why)),
  startLane: refused,
  startingLane: false,
  laneError: null,
  clearLaneError: () => {},
  updateLane: () => {},
  stopLane: refused,
  laneBusy: false,
  setProtected: refused,
  protecting: null,
});

// ---- a team's ----

const outcome = (made: Promise<unknown>): Outcome =>
  made.then(
    () => "ok" as const,
    // Why is said by the mutation: in a toast, or where it was asked.
    () => "refused" as const
  );

export function useTeamDeals(teamId: number | null): WeekDeals {
  const { getToken } = useViewer();
  const pickupCancel = useCancelPickupMutation(teamId ?? 0);
  const holdClear = useClearHoldMutation(teamId ?? 0);
  const protect = useSetProtectionMutation(teamId ?? 0);
  const laneStart = useStartStreamLaneMutation(teamId ?? 0);
  const laneUpdate = useUpdateStreamLaneMutation(teamId ?? 0);
  const laneStop = useStopStreamLaneMutation(teamId ?? 0);
  const { mutate: cancelMutate } = pickupCancel;
  const { mutate: clearMutate } = holdClear;
  const { mutate: updateMutate } = laneUpdate;
  const { mutateAsync: startAsync } = laneStart;
  const { mutateAsync: stopAsync } = laneStop;
  const { mutateAsync: protectAsync } = protect;
  return {
    cancelPickup: useCallback((id) => cancelMutate(id), [cancelMutate]),
    cancelling: pickupCancel.isPending ? pickupCancel.variables ?? null : null,
    planLane: useCallback(
      async (playerId) => {
        if (teamId == null) throw new Error("No team");
        return planStreamLane({ getToken, path: { team_id: teamId }, body: { player_id: playerId } });
      },
      [getToken, teamId]
    ),
    startLane: useCallback((playerId, notify) => outcome(startAsync({ player_id: playerId, notify })), [startAsync]),
    startingLane: laneStart.isPending,
    laneError: laneStart.error ? userMessage(laneStart.error) : null,
    clearLaneError: laneStart.reset,
    updateLane: useCallback((laneId, body) => updateMutate({ laneId, body }), [updateMutate]),
    stopLane: useCallback((laneId) => outcome(stopAsync(laneId)), [stopAsync]),
    laneBusy: laneUpdate.isPending || laneStop.isPending,
    clearHold: useCallback((holdId) => clearMutate(holdId), [clearMutate]),
    clearingHold: holdClear.isPending ? holdClear.variables ?? null : null,
    setProtected: useCallback((playerId, on) => outcome(protectAsync({ playerId, on })), [protectAsync]),
    protecting: protect.isPending ? protect.variables?.playerId ?? null : null,
  };
}

// ---- the demo's ----

/** Everything the demo's week takes, said as it is made. `desk` is its week under way. */
export function useDemoTeam(desk: WeekDesk): { lineup: LineupWrites; roster: RosterWrites; deals: WeekDeals } {
  const { lineup, roster } = useDemoWrites();
  const { transact, schedulePickup: schedule, scheduleError, clearScheduleError } = roster;
  const pickups = useDemoWeek((s) => s.pickups);
  const lanes = useDemoWeek((s) => s.lanes);
  const [laneOut, setLaneOut] = useState(false);
  const [laneError, setLaneError] = useState<string | null>(null);
  const dayName = useLatestCallback((day: number) => desk.data?.desk.source.days[day]?.dow ?? "that day");
  const nameOf = useLatestCallback((player: number) => desk.data?.desk.source.mine.find((p) => p.id === player)?.name ?? "the player");

  const schedulePickup = useCallback<RosterWrites["schedulePickup"]>(
    async (add, drop, day, start) => {
      const r = await schedule(add, drop, day, start);
      if (r === "ok") toast.success(`Pickup of ${add.name} scheduled for ${dayName(day)} (demo)`);
      return r;
    },
    [schedule, dayName]
  );
  /** Send something that isn't the tray's, and say how it went. */
  const send = useCallback(async (what: SampleSent, done: string) => {
    try {
      await demoSend(what);
      toast.success(`${done} (demo)`);
      return "ok" as const;
    } catch (err) {
      toast.error(userMessage(err));
      return "refused" as const;
    }
  }, []);
  const startLane = useCallback<WeekDeals["startLane"]>(async (player, notify, plan) => {
    setLaneOut(true);
    setLaneError(null);
    try {
      await demoSend({ do: "lane", player, notify, plan: { ...plan } });
      toast.success(`Streaming ${plan.holder.name}'s spot (demo: nothing runs)`);
      return "ok" as const;
    } catch (err) {
      setLaneError(userMessage(err));
      return "refused" as const;
    } finally {
      setLaneOut(false);
    }
  }, []);
  // The roster lock, as the server does it: protecting cancels his pickups and stops the lanes on his spot.
  const setProtected = useCallback<WeekDeals["setProtected"]>(
    (player, on) => {
      const name = nameOf(player);
      const gone = on
        ? [
            ...lanes.open.filter((l) => l.holder.player_id === player).map(() => `the stream lane on ${name}'s spot`),
            ...pickups.filter((p) => p.drop?.player_id === player && p.lane_id == null).map((p) => `the pickup of ${p.add.name}`),
          ]
        : [];
      return send(
        { do: on ? "protect" : "unprotect", player },
        on ? `Protected ${name}${gone.length ? `; cancelled ${gone.join(" and ")}` : ""}` : `${name} is no longer protected`
      );
    },
    [nameOf, lanes.open, pickups, send]
  );
  return {
    lineup,
    roster: useMemo(() => ({ transact, schedulePickup, scheduleError, clearScheduleError }), [transact, schedulePickup, scheduleError, clearScheduleError]),
    deals: {
      cancelPickup: useCallback((id) => void send({ do: "cancel_pickup", id }, "Pickup cancelled"), [send]),
      cancelling: null,
      planLane: useCallback((player) => postSampleLanePlan({ body: { player_id: player, sent: useDemoWeek.getState().sent } }), []),
      startLane,
      startingLane: laneOut,
      laneError,
      clearLaneError: useCallback(() => setLaneError(null), []),
      updateLane: useCallback(
        (id, body) =>
          void send(
            { do: "update_lane", id, status: body.status, notify: body.notify },
            body.status === "paused" ? "Stream lane paused" : body.status === "active" ? "Stream lane resumed" : "Stream lane updated"
          ),
        [send]
      ),
      stopLane: useCallback((id) => send({ do: "stop_lane", id }, "Stream lane stopped"), [send]),
      laneBusy: false,
      // The demo has no Dime to set holds.
      clearHold: () => {},
      clearingHold: null,
      setProtected,
      protecting: null,
    },
  };
}
