"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { userMessage } from "@cv/core/lib/api-error";
import { LIVE_TICK, pipelineWriting } from "@cv/core/lib/live-beat";
import { NO_CHOICES, WeekDeskLink, type DeskIo, type MarketAnswer } from "@cv/core/lib/week-desk-link";
import { useLiveWire } from "@cv/core/hooks/useLiveWire";
import type { WeekDeskData, WeekMarketAsk } from "@cv/core/types/week-desk";

/** Coming back to the tab after this long reads the whole week again, ESPN's lineups included. */
const AWAY_MS = 60_000;

const NOWHERE: DeskIo = { key: ["matchups", "week", null, "desk"], desk: async () => null, market: async () => null };

/**
 * The Week desk's line to the server (`WeekDeskLink`): what it last answered, and the presses that
 * change it. `io` null: signed out, or no team. `seen` false: mounted behind another screen, where it
 * keeps what it has and reads nothing until it is back in front.
 */
export function useWeekDesk(io: DeskIo | null, seen = true) {
  const client = useQueryClient();
  const to = io ?? NOWHERE;
  const link = useMemo(() => new WeekDeskLink(client, to), [client, to]);
  // In front again after a while: the whole week, as on coming back to the tab. It stands before the query, whose own read then takes it.
  useEffect(() => {
    if (seen && to.changes !== "never") link.wantsAfter(AWAY_MS);
  }, [seen, link, to]);
  const query = useQuery<WeekDeskData | null>({
    queryKey: to.key,
    queryFn: ({ signal }) => link.read(signal),
    enabled: io != null,
    subscribed: seen,
    staleTime: to.changes === "never" ? Infinity : LIVE_TICK,
    refetchInterval: () => link.nextMs(),
    refetchOnWindowFocus: () => (to.changes === "never" ? false : link.wantsAfter(AWAY_MS) ? "always" : true),
    // The status line says how old the week is; a first read that fails has the desk to itself.
    meta: { toast: false },
  });
  const data = query.data ?? null;
  // While box scores are written, a pushed line of one of its players reads it (packages/core/src/lib/live-wire.ts).
  useLiveWire(seen && query.isEnabled && !to.changes && pipelineWriting(data?.live_age_ms, query.dataUpdatedAt));
  useEffect(() => {
    link.enter();
    return () => link.leave();
  }, [link]);
  const switched = useSyncExternalStore(link.watch, () => link.switched, () => link.switched);
  const pressing = useSyncExternalStore(link.watch, () => link.pressing, () => link.pressing);
  const undrawn = useSyncExternalStore(link.watch, () => link.undrawn, () => link.undrawn);
  const agents = useSyncExternalStore(link.watch, () => link.agents, () => link.agents);
  const choices = data?.desk.choices ?? NO_CHOICES;
  const refetch = useCallback(async () => {
    await link.free();
    link.wants("all");
    return query.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, query.refetch]);
  return {
    link,
    data,
    choices,
    /** A press is still out: what it stages isn't in `choices` yet. */
    pressing,
    /** The view as last switched, before the answer that shows it is here. */
    mode: switched.mode ?? choices.mode,
    viewDay: switched.view_day !== undefined ? switched.view_day : choices.view_day,
    /** Every free agent the desk has loaded, by ESPN id. */
    agents,
    /** There is no answer yet, good or bad. */
    loading: io != null && query.isPending,
    error: query.data === undefined ? query.error : null,
    /** Why what is looked at now isn't in the answer: drawing it failed. `link.redraw()` tries again. */
    undrawn,
    refetch,
  };
}

export type WeekDesk = ReturnType<typeof useWeekDesk>;

/** Where a desk's first read stands, once there is a team to read; "empty": the team has no week to show. */
export function deskStatus(desk: WeekDesk): { status: "loading" | "error" | "empty" | "ready"; message: string | null } {
  if (desk.loading) return { status: "loading", message: null };
  if (desk.error) return { status: "error", message: userMessage(desk.error, "Couldn't load this week") };
  return { status: desk.data?.desk.source.days.length ? "ready" : "empty", message: null };
}

/** An ask of the market that failed, and how to make it again. */
export interface MarketFailed {
  why: string;
  again: () => void;
}

export interface MarketRead {
  data: MarketAnswer | null;
  loading: boolean;
  failed: MarketFailed | null;
}

/**
 * One of the market's questions about the desk's week, asked again whenever the week (or what is
 * staged on it) changes. The last answer stands until the next one is in. `ask` null: nothing to ask.
 */
export function useWeekMarket(desk: WeekDesk, key: QueryKey, ask: WeekMarketAsk | null, marks: string): MarketRead {
  const { link, data } = desk;
  // How the week is looked at changes nothing here, but for the lineups it is measured in.
  const { view_day: _view, ...choices } = desk.choices;
  const query = useQuery({
    queryKey: [...key, ask, { ...choices, mode: desk.mode }, data?.read_at, data?.boards_id, marks],
    queryFn: ({ signal }) => link.market(ask!, signal),
    enabled: ask != null && data != null,
    staleTime: Infinity,
    gcTime: 60_000,
    // Standing in only for the same question: another player's answer, or another day's, is not his.
    placeholderData: (last, from) => (JSON.stringify(from?.queryKey[key.length]) === JSON.stringify(ask) ? last : undefined),
    // Where the free agents would be, the desk says why there are none.
    meta: { toast: false },
  });
  const { refetch, data: answer } = query;
  // Kept from the desk's last visit, or this one's own: either way its free agents are known.
  useEffect(() => {
    if (answer) link.recall(answer);
  }, [link, answer]);
  const again = useCallback(() => void refetch(), [refetch]);
  const why = query.isError && !query.data ? userMessage(query.error, "Couldn't weigh the free agents") : null;
  const failed = useMemo(() => (why ? { why, again } : null), [why, again]);
  return { data: query.data ?? null, loading: ask != null && query.isPending, failed };
}
