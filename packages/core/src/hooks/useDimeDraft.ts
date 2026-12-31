import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";

import { apiFault } from "@cv/core/lib/api-error";
import { askDime, getDime, openChat, setSeat } from "@cv/core/lib/generated/calls";
import { holdsEspnSeat, roomSignature, shouldPoll } from "@cv/core/lib/draft-dime";
import { draftKeys } from "@cv/core/hooks/useDrafts";
import { aiKeys, aiMessage } from "@cv/core/hooks/useAi";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { AiConversation } from "@cv/core/types/ai";
import type { DimeDraftNote, DimeDraftNoteKind, DimeDraftRoom, DraftSession } from "@cv/core/types/draft";

/** Keyed by the Clerk user too: another account on the same page never sees the last one's notes. */
export const dimeDraftKey = (userId: string | null | undefined, sessionId: number) =>
  [...draftKeys.all, "dime", userId ?? "signed-out", sessionId] as const;

/**
 * Dime in a draft room: its notes (its pick for each of the user's picks, a
 * recap) and the user's seat. A note is written in a few seconds and a mock's
 * seat drafts a pick at a time, so the view is read every 2.5 seconds while either
 * runs, behind another tab too (the user may be looking at ESPN's room), and
 * left alone otherwise (the room asks when the draft moves). The GET never refuses for a server or user without Dime, so a
 * failure here is a real one and stays quiet: the room just shows no Dime. When it was the first read and the API's fault, it
 * reads again: until it has, nobody drafts from a seat that Dime holds.
 */
export function useDimeDraftQuery(sessionId: number | null, enabled: boolean) {
  const { getToken, isSignedIn, userId } = useAuth();
  return useQuery<DimeDraftRoom>({
    queryKey: dimeDraftKey(userId, sessionId ?? 0),
    queryFn: ({ signal }) => getDime({ getToken, signal, path: { session_id: sessionId! } }),
    enabled: enabled && !!sessionId && isSignedIn === true,
    staleTime: 15_000,
    refetchInterval: (query) => (shouldPoll(query.state.data) ? 2_500 : !query.state.data && apiFault(query.state.error) ? 5_000 : false),
    refetchIntervalInBackground: true,
    retry: false,
    meta: { toast: false },
  });
}

function useDimeWrite<TVars, TResult>(sessionId: number, fn: (vars: TVars) => Promise<TResult>, apply: (d: DimeDraftRoom, r: TResult) => DimeDraftRoom) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TVars>({
    mutationFn: fn,
    // The room says why in its own words (the refusals are written for the user)
    meta: { toast: false },
    onSuccess: (result) => {
      queryClient.setQueryData<DimeDraftRoom>(dimeDraftKey(userId, sessionId), (d) => (d ? apply(d, result) : d));
      void queryClient.invalidateQueries({ queryKey: dimeDraftKey(userId, sessionId) });
    },
    // A refusal often means that something moved (another tab asked first), so the write isn't over
    // until the room has read what
    onError: () => queryClient.invalidateQueries({ queryKey: dimeDraftKey(userId, sessionId) }),
  });
}

/**
 * Ask Dime for its pick for the coming pick, or a recap (a plan too, though the room no longer asks for
 * one). A pick's answer comes once Dime has chosen: in a tab behind ESPN's the browser holds timers back,
 * so reading the view until it is there could take a minute of the user's clock.
 */
export function useAskDimeDraft(sessionId: number) {
  const { getToken } = useAuth();
  return useDimeWrite<DimeDraftNoteKind, DimeDraftNote>(
    sessionId,
    (kind) => askDime({ getToken, path: { session_id: sessionId }, body: { kind, wait: kind === "pick" } }),
    (d, note) => ({
      ...d,
      running: note.state === "running" ? note.id : d.running,
      notes: [note, ...d.notes.filter((n) => n.id !== note.id)],
    })
  );
}

export function useSetDimeDraftSeat(sessionId: number) {
  const { getToken } = useAuth();
  return useDimeWrite<boolean, DimeDraftRoom>(
    sessionId,
    (on) => setSeat({ getToken, path: { session_id: sessionId }, body: { on } }),
    (_, room) => room
  );
}

/**
 * A seat pick adds a pick: everything that reads the draft reads it again then, as after the
 * room's own writes (the session, every board view, the recap, the lobby).
 */
export function useReadAsDimePicks(sessionId: number, room: DimeDraftRoom | null) {
  const queryClient = useQueryClient();
  const signature = roomSignature(room);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!signature) return;
    if (seen.current !== null && seen.current !== signature) {
      void queryClient.invalidateQueries({ queryKey: draftKeys.detail(sessionId) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.recap(sessionId) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    }
    seen.current = signature;
  }, [signature, sessionId, queryClient]);
}

/**
 * Whether Dime can hold the seat follows the room's seat, shape, link and state, and which picks
 * Dime made on ESPN follow the user's: its view is read again when one of them changes (the view
 * doesn't poll while nothing runs). A change during the first read counts too, once that is in: ESPN's
 * room often gives this one its draft order in that very second.
 */
export function useReadDimeAsRoomChanges({ data, refetch }: Pick<UseQueryResult<DimeDraftRoom>, "data" | "refetch">, session: DraftSession) {
  const mine = data?.available && holdsEspnSeat(data) ? session.picks.filter((p) => p.by_me && p.created_at !== null).length : 0;
  const shape = [session.my_slot, session.status, session.espn_league_id, session.pick_order.length, session.rounds, session.draft_type, mine].join(":");
  const seen = useRef<string | null>(null);
  const read = useLatestCallback(() => void refetch());
  useEffect(() => {
    if (seen.current !== null && (seen.current === shape || !data)) return;
    if (seen.current !== null) read();
    seen.current = shape;
  }, [shape, data, read]);
}

/** Gives Dime the user's seat or takes it back, and says what comes of it. */
export function useDimeSeatSwitch(sessionId: number) {
  const seat = useSetDimeDraftSeat(sessionId);
  return {
    set: (on: boolean) =>
      seat.mutate(on, {
        onSuccess: (view) =>
          toast.success(
            view.seat.espn
              ? on
                ? "Dime has your seat: its picks go to ESPN when you're on the clock"
                : "Your seat is yours again"
              : on
                ? "Dime has your seat: it drafts to the end"
                : "Dime hands your seat back after this pick"
          ),
        onError: (err) => toast.error(aiMessage(err, on ? "Dime couldn't take your seat" : "Couldn't take your seat back")),
      }),
    setting: seat.isPending,
    /** The user has asked for the seat back, and the server hasn't answered yet. */
    leaving: seat.isPending && seat.variables === false,
  };
}

/**
 * The room's Dime chat: opened (started if the room has none) when its first message is sent,
 * or with `fresh` started over in place of a full one. The conversation goes in the AI desk's
 * cache, so the chat reads it from there like any other.
 */
export function useOpenDimeChat(sessionId: number) {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<AiConversation, Error, boolean>({
    mutationFn: (fresh) => openChat({ getToken, path: { session_id: sessionId }, body: { fresh } }),
    meta: { toast: false },
    onSuccess: (conversation) => {
      queryClient.setQueryData(aiKeys.conversation(userId, conversation.id), conversation);
      queryClient.setQueryData<DimeDraftRoom>(dimeDraftKey(userId, sessionId), (d) => (d ? { ...d, chat_id: conversation.id } : d));
    },
  });
}
