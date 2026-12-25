import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";

import { ask } from "@/lib/api";
import { shouldPoll } from "@/lib/draft-dime";
import { draftKeys } from "@/hooks/useDrafts";
import { aiKeys } from "@/hooks/useAi";
import type { AiConversation } from "@/types/ai";
import type { DimeDraftNote, DimeDraftNoteKind, DimeDraftRoom } from "@/types/draft";

/** Keyed by the Clerk user too: another account on the same page never sees the last one's notes. */
export const dimeDraftKey = (userId: string | null | undefined, sessionId: number) =>
  [...draftKeys.all, "dime", userId ?? "signed-out", sessionId] as const;

/**
 * Dime in a draft room: its notes (its pick for each of the user's picks, a
 * recap) and the mock seat. A note is written in a few seconds and the seat
 * drafts a pick at a time, so the view is read every 2.5 seconds while either
 * runs and left alone otherwise (the room asks when the draft moves). The GET never refuses for a server or user without Dime, so a
 * failure here is a real one and stays quiet: the room just shows no Dime.
 */
export function useDimeDraftQuery(sessionId: number | null, enabled: boolean) {
  const { getToken, isSignedIn, userId } = useAuth();
  return useQuery<DimeDraftRoom>({
    queryKey: dimeDraftKey(userId, sessionId ?? 0),
    queryFn: ({ signal }) => ask("GET /v1/internal/drafts/{session_id}/dime", { getToken, signal, path: { session_id: sessionId! } }),
    enabled: enabled && !!sessionId && isSignedIn === true,
    staleTime: 15_000,
    refetchInterval: (query) => (shouldPoll(query.state.data) ? 2_500 : false),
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
  });
}

/** Ask Dime for its pick for the coming pick, or a recap (a plan too, though the room no longer asks for one). */
export function useAskDimeDraft(sessionId: number) {
  const { getToken } = useAuth();
  return useDimeWrite<DimeDraftNoteKind, DimeDraftNote>(
    sessionId,
    (kind) => ask("POST /v1/internal/drafts/{session_id}/dime/notes", { getToken, path: { session_id: sessionId }, body: { kind } }),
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
    (on) => ask("POST /v1/internal/drafts/{session_id}/dime/seat", { getToken, path: { session_id: sessionId }, body: { on } }),
    (_, room) => room
  );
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
    mutationFn: (fresh) =>
      ask("POST /v1/internal/drafts/{session_id}/dime/chat", { getToken, path: { session_id: sessionId }, body: { fresh } }),
    meta: { toast: false },
    onSuccess: (conversation) => {
      queryClient.setQueryData(aiKeys.conversation(userId, conversation.id), conversation);
      queryClient.setQueryData<DimeDraftRoom>(dimeDraftKey(userId, sessionId), (d) => (d ? { ...d, chat_id: conversation.id } : d));
    },
  });
}
