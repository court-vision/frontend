import { useCallback, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeskAuth, useIsDemo } from "@cv/core/lib/demo-auth";
import {
  addNote,
  agentUsage,
  approveAsk,
  cancelAsk,
  createConversation,
  decisionVerdict,
  deleteConversation,
  deleteNote,
  editNote,
  getConversation,
  getTimeline,
  listAsks,
  listCheckins,
  listConversations,
  listMoveOutcomes,
  listNotes,
  runCheckin,
  sendTurn,
  setAiSettings,
  setAutopilot,
  turnComment,
  turnFeedback,
} from "@cv/core/lib/generated/calls";
import { ApiError, toApiError, userMessage } from "@cv/core/lib/api-error";
import type { GetTokenFn } from "@cv/core/lib/http";
import { StreamCut, streamTurn } from "@cv/core/lib/ai-stream";
import { FOLLOW_MS, markRead, readStartOf, shareRead, shownTurn, unstored, voteOptions, withEvent, writing, type LiveTurn } from "@cv/core/lib/ai-live";
import { holdStream, nextKey, releaseStream, useAiLive } from "@cv/core/stores/useAiLive";
import { VerdictSaves, verdictOf, withVerdict } from "@cv/core/lib/ai-checkins";
import { askSoon, timelineVerdictOf, timelineWithVerdict } from "@cv/core/lib/ai-timeline";
import { writesOverride } from "@cv/core/lib/ai-autonomy";
import { notificationKeys } from "@cv/core/hooks/useNotificationPreferences";
import type {
  AiAsks,
  AiAutopilotChange,
  AiFeatures,
  AiCheckinRunKind,
  AiCheckins,
  AiConversation,
  AiConversationSummary,
  AiNote,
  AiTimeline,
  AiNoteCreateRequest,
  AiNoteEditRequest,
  AiUsage,
  AiVerdict,
  MoveOutcomeList,
  MoveScope,
} from "@cv/core/types/ai";

/**
 * The words for an AI desk error. The backend writes its AI_* refusals for the
 * user ("You've used this month's assistant budget; it resets on the 1st"),
 * which the generic copy for their status ("Too many requests") would hide.
 */
export function aiMessage(error: unknown, fallback?: string): string {
  const err = toApiError(error);
  if (err.code?.startsWith("AI_") && err.message) return err.message;
  return userMessage(err, fallback);
}

/**
 * Keyed by the Clerk user: another account signed in on the same page must
 * never be shown the last one's cached conversations, even for the seconds
 * they'd still count as fresh.
 */
export const aiKeys = {
  all: ["ai"] as const,
  user: (userId: string | null | undefined) => [...aiKeys.all, userId ?? "signed-out"] as const,
  usage: (userId: string | null | undefined) => [...aiKeys.user(userId), "usage"] as const,
  conversations: (userId: string | null | undefined) => [...aiKeys.user(userId), "conversations"] as const,
  conversation: (userId: string | null | undefined, id: number) => [...aiKeys.user(userId), "conversation", id] as const,
  notes: (userId: string | null | undefined) => [...aiKeys.user(userId), "notes"] as const,
  checkins: (userId: string | null | undefined) => [...aiKeys.user(userId), "checkins"] as const,
  timelines: (userId: string | null | undefined) => [...aiKeys.user(userId), "timeline"] as const,
  timeline: (userId: string | null | undefined, teamId: number, day: string | null) =>
    [...aiKeys.timelines(userId), teamId, day ?? "today"] as const,
  teamsAsks: (userId: string | null | undefined) => [...aiKeys.user(userId), "asks"] as const,
  asks: (userId: string | null | undefined, teamId: number) => [...aiKeys.teamsAsks(userId), teamId] as const,
  moves: (userId: string | null | undefined, teamId: number, scope: MoveScope) =>
    [...aiKeys.user(userId), "moves", teamId, scope] as const,
};

/** Whether the caller may use the agent, and this month's spend. 503 = turned off. */
export function useAiUsageQuery() {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiUsage>({
    queryKey: aiKeys.usage(userId),
    queryFn: ({ signal }) => agentUsage({ getToken, signal }),
    enabled: isSignedIn === true,
    staleTime: 60_000,
    retry: false,
    meta: { toast: false },
  });
}

export function useAiConversationsQuery(enabled: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiConversationSummary[]>({
    queryKey: aiKeys.conversations(userId),
    queryFn: ({ signal }) => listConversations({ getToken, signal }, []),
    enabled: enabled && isSignedIn === true,
    staleTime: 30_000,
    meta: { toast: false },
  });
}

/**
 * One conversation. While a turn runs in it with no stream on this page (`live` lost, or one the
 * page never sent: `shownTurn`), it is read every FOLLOW_MS until the turn is written.
 */
export function useAiConversationQuery(id: number | null, enabled: boolean, live: LiveTurn | null = null) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiConversation>({
    queryKey: aiKeys.conversation(userId, id!),
    queryFn: async ({ signal }) => {
      const startedAt = Date.now();
      const read = await getConversation({ getToken, signal, path: { conversation_id: id! } });
      return markRead(read, startedAt);
    },
    structuralSharing: shareRead,
    enabled: enabled && id != null && isSignedIn === true,
    staleTime: 30_000,
    refetchInterval: (query) =>
      shownTurn(live, query.state.data, readStartOf(query.state.data)).follow ? FOLLOW_MS : false,
    meta: { toast: false },
  });
}

export function useCreateAiConversation() {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (teamId: number | null) => createConversation({ getToken, body: { team_id: teamId } }),
    onSuccess: (conversation) => {
      queryClient.setQueryData(aiKeys.conversation(userId, conversation.id), conversation);
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations(userId) });
    },
  });
}

export function useDeleteAiConversation() {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteConversation.whole({ getToken, path: { conversation_id: id } }),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: aiKeys.conversation(userId, id) });
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations(userId) });
      // A deleted check-in conversation leaves its check-in without one to open (the server sets it
      // to null): unlinked here at once, then read again
      queryClient.setQueryData<AiCheckins>(aiKeys.checkins(userId), (d) =>
        d ? { ...d, checkins: d.checkins.map((c) => (c.conversation_id === id ? { ...c, conversation_id: null } : c)) } : d
      );
      void queryClient.invalidateQueries({ queryKey: aiKeys.checkins(userId) });
      // The timeline's days too: a past day isn't read again on its own, and would still offer it
      queryClient.setQueriesData<AiTimeline>({ queryKey: aiKeys.timelines(userId) }, (t) =>
        t && t.checkins.some((c) => c.conversation_id === id)
          ? { ...t, checkins: t.checkins.map((c) => (c.conversation_id === id ? { ...c, conversation_id: null } : c)) }
          : t
      );
      void queryClient.invalidateQueries({ queryKey: aiKeys.timelines(userId) });
    },
  });
}

/** 👍 / 👎 on an answer, shown at once and put back if the save fails (see `voteOptions`). */
export function useAiFeedback(conversationId: number | null) {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation(
    voteOptions(queryClient, conversationId == null ? null : aiKeys.conversation(userId, conversationId), (turnId, feedback) =>
      turnFeedback.whole({ getToken, path: { turn_id: turnId }, body: { feedback } })
    )
  );
}

/** Where a turn streams from (see `streamTurn`). */
export const aiTurnUrl = (conversationId: number) => sendTurn.url({ conversation_id: conversationId });

/** Stores a free-text note on one answer (null or blank clears it) and returns what is stored then. */
export async function sendAiComment(getToken: GetTokenFn, turnId: number, comment: string | null): Promise<string | null> {
  const { data } = await turnComment.whole({ getToken, path: { turn_id: turnId }, body: { comment } });
  // A note that was sent must come back: a null here would read as "cleared" and drop it from the page
  if (comment?.trim() && data?.comment == null) throw ApiError.empty({ message: "The note wasn't saved" });
  return data?.comment ?? null;
}

/** A note on an answer: saved, then written into the cached conversation. */
export function useAiComment(conversationId: number | null) {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ turnId, comment }: { turnId: number; comment: string | null }) =>
      sendAiComment(getToken, turnId, comment),
    onSuccess: (stored, { turnId }) => {
      if (conversationId == null) return;
      queryClient.setQueryData<AiConversation>(aiKeys.conversation(userId, conversationId), (c) =>
        c ? { ...c, history: c.history.map((t) => (t.id === turnId ? { ...t, comment: stored } : t)) } : c
      );
    },
  });
}

// ---- Dime's check-ins

/**
 * The teams Dime runs check-ins on and what it ran. A check-in runs for a few
 * minutes after it starts, so the list is read every 15 seconds while one is
 * running, and every 5 minutes otherwise (the schedule starts them on its own).
 */
export function useAiCheckinsQuery(enabled: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiCheckins>({
    queryKey: aiKeys.checkins(userId),
    queryFn: ({ signal }) => listCheckins({ getToken, signal }),
    enabled: enabled && isSignedIn === true,
    staleTime: 15_000,
    refetchInterval: (query) => (query.state.data?.checkins.some((c) => c.state === "running") ? 15_000 : 5 * 60_000),
    refetchOnWindowFocus: true,
    retry: false,
    meta: { toast: false },
  });
}

export function useRunAiCheckin() {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, kind }: { teamId: number; kind?: AiCheckinRunKind }) =>
      runCheckin({ getToken, body: { team_id: teamId, kind } }),
    onSuccess: async (checkin) => {
      queryClient.setQueryData<AiCheckins>(aiKeys.checkins(userId), (d) =>
        d ? { ...d, checkins: [checkin, ...d.checkins.filter((c) => c.checkin_id !== checkin.checkin_id)] } : d
      );
      void queryClient.invalidateQueries({ queryKey: aiKeys.checkins(userId) });
      // Pending until the timeline has read the running check-in, so its Run now stays off in between
      // (the server refuses a second run on a team with one running all the same)
      await queryClient.invalidateQueries({ queryKey: aiKeys.timelines(userId) });
    },
  });
}

/**
 * A team's check-ins, its autopilot switch or some automations' levels. The team comes back with its
 * table; a lineup, daily actions or late-scratch level writes the team's notification override, and
 * autopilot turns the features on, so those are read again.
 */
export function useSetAiAutopilot() {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, change }: { teamId: number; change: AiAutopilotChange }) =>
      setAutopilot({ getToken, path: { team_id: teamId }, body: change }),
    onSuccess: async (team, { change }) => {
      // A poll that read the list before the switch would land after this and show the old state
      await queryClient.cancelQueries({ queryKey: aiKeys.checkins(userId) });
      queryClient.setQueryData<AiCheckins>(aiKeys.checkins(userId), (d) =>
        d ? { ...d, teams: d.teams.map((t) => (t.team_id === team.team_id ? team : t)) } : d
      );
      // Below AI, the lineup, daily actions and late-scratch rows are written to the team's notification override.
      // The save is over once they are read again, so nothing shows the levels of one beside the alerts of the other.
      if (writesOverride(change)) await queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      if (change.autopilot) void queryClient.invalidateQueries({ queryKey: aiKeys.checkins(userId) });
    },
  });
}

/** The account's AI features: memory and Dime's side of the Draft desk. */
export function useSetAiFeatures() {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: Partial<AiFeatures>) => setAiSettings({ getToken, body: change }),
    onSuccess: (features) => {
      queryClient.setQueryData<AiCheckins>(aiKeys.checkins(userId), (d) => (d ? { ...d, features } : d));
    },
  });
}

/**
 * One team's fantasy day on the timeline (null `day`: today's). Today is read again every 15
 * seconds while a check-in runs and every 2 minutes otherwise (the schedule starts them on its
 * own); a past day doesn't change, so it isn't polled.
 */
export function useAiTimelineQuery(teamId: number | null, day: string | null, enabled: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiTimeline>({
    queryKey: aiKeys.timeline(userId, teamId ?? 0, day),
    queryFn: ({ signal }) => getTimeline({ getToken, signal, query: { team_id: teamId!, date: day } }),
    enabled: enabled && teamId != null && isSignedIn === true,
    staleTime: 15_000,
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d || d.date < d.today) return false;
      return d.checkins.some((c) => c.state === "running") || askSoon(d.asks, Date.now()) ? 15_000 : 2 * 60_000;
    },
    retry: false,
    meta: { toast: false },
  });
}

/**
 * A team's asks (the Dime desk redesign, step 2): the ones still to run and the others due in the last
 * day. Read while the team has no timeline (its Scheduled strip); polled while one is due or running.
 */
export function useAiAsksQuery(teamId: number | null, enabled: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiAsks>({
    queryKey: aiKeys.asks(userId, teamId ?? 0),
    queryFn: ({ signal }) => listAsks({ getToken, signal, query: { team_id: teamId! } }),
    enabled: enabled && teamId != null && isSignedIn === true,
    staleTime: 15_000,
    refetchInterval: (query) => {
      const d = query.state.data;
      return askSoon(d ? [...d.waiting, ...d.recent] : null, Date.now()) ? 15_000 : 2 * 60_000;
    },
    retry: false,
    meta: { toast: false },
  });
}

/**
 * Whatever shows an ask, read again: the team's asks, the timeline, and the chats (an ask's block reads as it stands).
 * A first read of the asks or the timeline still on its way may hold the ask as it was, and would be kept: it is dropped.
 */
function useAsksAgain() {
  const { userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return async () => {
    const shown = [aiKeys.teamsAsks(userId), aiKeys.timelines(userId)];
    await Promise.all(shown.map((queryKey) => queryClient.cancelQueries({ queryKey })));
    await Promise.all([...shown, [...aiKeys.user(userId), "conversation"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
}

/** Cancel an ask that hasn't run. */
export function useCancelAiAsk() {
  const { getToken } = useDeskAuth();
  const again = useAsksAgain();
  return useMutation({
    mutationFn: (askId: number) => cancelAsk({ getToken, path: { ask_id: askId } }),
    onSettled: again,
    meta: { toast: false },
  });
}

/** Let Dime send the one move a waiting ask names, or take that back. */
export function useApproveAiAsk() {
  const { getToken } = useDeskAuth();
  const again = useAsksAgain();
  return useMutation({
    mutationFn: ({ askId, approved }: { askId: number; approved: boolean }) => approveAsk({ getToken, path: { ask_id: askId }, body: { approved } }),
    onSettled: again,
    meta: { toast: false },
  });
}

// Shared by every verdict control, so a save started in one conversation is still counted after
// the user opens another
const verdictSaves = new VerdictSaves();

/**
 * Agree / disagree with one of a check-in's calls: shown at once, and if the save fails only that
 * call goes back to what it was (another call rated meanwhile keeps its own, saved or not), in the
 * conversation it was rated in, and only while no newer save on that call has started.
 */
export function useAiDecisionVerdict(conversationId: number | null) {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ decisionId, verdict }: { decisionId: number; verdict: AiVerdict | null }) =>
      decisionVerdict.whole({ getToken, path: { decision_id: decisionId }, body: { verdict } }),
    onMutate: async ({ decisionId, verdict }) => {
      const save = verdictSaves.start(decisionId);
      // The timeline's days hold the same call: every cached day shows the new verdict at once, so
      // both panes agree. A read of a day already on its way would land after this with the old one
      const days = aiKeys.timelines(userId);
      await queryClient.cancelQueries({ queryKey: days });
      const dayBefore = queryClient
        .getQueriesData<AiTimeline>({ queryKey: days })
        .map(([, t]) => (t ? timelineVerdictOf(t, decisionId) : undefined))
        .find((v) => v !== undefined);
      queryClient.setQueriesData<AiTimeline>({ queryKey: days }, (t) => (t ? timelineWithVerdict(t, decisionId, verdict) : t));
      if (conversationId == null) return { save, key: null, previous: undefined, dayBefore };
      const key = aiKeys.conversation(userId, conversationId);
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<AiConversation>(key);
      const previous = before ? verdictOf(before, decisionId) : undefined;
      if (before) queryClient.setQueryData<AiConversation>(key, withVerdict(before, decisionId, verdict));
      return { save, key, previous, dayBefore };
    },
    onError: (_err, { decisionId }, ctx) => {
      if (!ctx || !verdictSaves.isNewest(decisionId, ctx.save)) return;
      const { key, previous, dayBefore } = ctx;
      if (dayBefore !== undefined) {
        queryClient.setQueriesData<AiTimeline>({ queryKey: aiKeys.timelines(userId) }, (t) =>
          t ? timelineWithVerdict(t, decisionId, dayBefore) : t
        );
      }
      if (key && previous !== undefined) {
        queryClient.setQueryData<AiConversation>(key, (c) => (c ? withVerdict(c, decisionId, previous) : c));
      }
    },
    onSettled: () => {
      // Once no save is in flight, the stored rows say which verdicts were kept: the inbox's agree /
      // disagree tallies, the timeline's calls and the conversations. Reading them sooner could show
      // an earlier save's verdict over a newer one still on its way
      if (verdictSaves.settle()) {
        void queryClient.invalidateQueries({ queryKey: aiKeys.checkins(userId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.timelines(userId) });
        void queryClient.invalidateQueries({ queryKey: [...aiKeys.user(userId), "conversation"] });
      }
    },
  });
}

// ---- Dime's notes (its Memory view) and the move ledger (Move results)

/** Every note Dime keeps for the user, live ones first; with `includeRetired`, the retired ones too. */
export function useAiNotesQuery(enabled: boolean, includeRetired: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<AiNote[]>({
    queryKey: [...aiKeys.notes(userId), includeRetired],
    queryFn: ({ signal }) =>
      listNotes({ getToken, signal, query: { include_retired: includeRetired || undefined } }, []),
    enabled: enabled && isSignedIn === true,
    staleTime: 30_000,
    meta: { toast: false },
  });
}

function useNoteMutation<V>(fn: (getToken: GetTokenFn, vars: V) => Promise<unknown>) {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => fn(getToken, vars),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: aiKeys.notes(userId) }),
  });
}

export function useCreateAiNote() {
  return useNoteMutation((getToken, note: AiNoteCreateRequest) => addNote({ getToken, body: note }));
}

export function useEditAiNote() {
  return useNoteMutation((getToken, { noteId, edit }: { noteId: number; edit: AiNoteEditRequest }) =>
    editNote({ getToken, path: { note_id: noteId }, body: edit })
  );
}

export function useDeleteAiNote() {
  return useNoteMutation((getToken, noteId: number) => deleteNote.whole({ getToken, path: { note_id: noteId } })
  );
}

/** A team's moves (or its league's) and what they earned; the ledger changes once a night. */
export function useMoveOutcomesQuery(teamId: number | null, scope: MoveScope, enabled: boolean) {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  return useQuery<MoveOutcomeList>({
    queryKey: aiKeys.moves(userId, teamId ?? 0, scope),
    queryFn: ({ signal }) =>
      listMoveOutcomes({ getToken, signal, path: { team_id: teamId! }, query: { scope, limit: 200 } }),
    enabled: enabled && teamId != null && isSignedIn === true,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { toast: false },
  });
}

// ---- the live turn (lib/ai-live.ts)

/**
 * The page's own turn in a conversation, streamed into the store as it arrives (stores/useAiLive.ts),
 * so leaving the desk leaves it running. When it ends, the conversation, the list, the month's spend
 * and the team's asks are read again; the chat shows the stored turn in place of the live one once the
 * conversation has it. A stream cut after the server took the turn is `lost`, not failed: the turn
 * goes on there, and the chat follows it from the conversation (`shownTurn`).
 */
export function useAiTurn(conversationId: number | null, desk: LiveTurn["desk"]) {
  const { getToken, userId } = useDeskAuth();
  const demo = useIsDemo();
  const queryClient = useQueryClient();
  const live = useAiLive((s) =>
    conversationId != null && userId != null && s.owner === userId ? (s.turns[conversationId] ?? null) : null
  );

  // Another account signed in, or none: the last one's turns are not theirs to see. A demo's nobody
  // is not a sign-out: the account's own turns keep running behind it
  useEffect(() => {
    if (!demo && userId !== undefined) useAiLive.getState().own(userId);
  }, [demo, userId]);
  // A refusal is shown where it was sent, not on coming back: dropped when the chat goes, and a send
  // that ends unstored after it went (refused late) is dropped as it ends
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      useAiLive.getState().dropUnstored();
    };
  }, []);

  const send = useCallback(
    async (conversationId: number, message: string): Promise<boolean> => {
      const store = useAiLive.getState();
      if (userId != null) store.own(userId);
      const key = nextKey();
      const controller = new AbortController();
      holdStream(key, controller);
      store.put({
        key,
        conversationId,
        message,
        parts: [],
        status: "Thinking",
        phase: "sending",
        error: null,
        done: null,
        lostAt: null,
        desk,
      });
      const update = (fn: (t: LiveTurn) => LiveTurn) => useAiLive.getState().update(conversationId, key, fn);
      try {
        await streamTurn(getToken, aiTurnUrl(conversationId), message, (e) => update((t) => withEvent(t, e)), controller.signal);
        return true;
      } catch (err) {
        if (controller.signal.aborted) return false;
        if (err instanceof StreamCut) {
          // The server has the turn and finishes it: the chat follows it from the conversation
          update((t) => ({ ...t, phase: "lost", status: "Still answering", lostAt: Date.now() }));
          return true;
        }
        const apiError = toApiError(err);
        update((t) => ({
          ...t,
          status: null,
          phase: "failed",
          error: { code: apiError.code ?? "ERROR", message: aiMessage(apiError) },
        }));
        // Refused before it started (busy, budget, invite): nothing was stored
        return false;
      } finally {
        releaseStream(key);
        const ended = useAiLive.getState().turns[conversationId];
        if (!here.current && ended?.key === key && unstored(ended)) useAiLive.getState().clear(conversationId);
        void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(userId, conversationId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.conversations(userId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.usage(userId) });
        // It may have saved or cancelled asks, and the list read while it did may hold one without its move
        void queryClient.invalidateQueries({ queryKey: aiKeys.teamsAsks(userId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.timelines(userId) });
      }
    },
    [getToken, queryClient, userId, desk]
  );

  const clear = useCallback((conversationId: number) => useAiLive.getState().clear(conversationId), []);
  return { live, send, clear };
}

/**
 * The turn a chat shows under the stored ones (`shownTurn`), with the page's own copy dropped once
 * the conversation holds it, and whether the chat waits on it.
 */
export function useShownTurn(live: LiveTurn | null, conversation: AiConversation | undefined) {
  const shown = shownTurn(live, conversation, readStartOf(conversation));
  const settledId = shown.settled && live ? live.conversationId : null;
  const settledKey = shown.settled && live ? live.key : null;
  useEffect(() => {
    if (settledId == null || settledKey == null) return;
    // Only the turn that settled: a newer one sent meanwhile stays
    const turn = useAiLive.getState().turns[settledId];
    if (turn?.key === settledKey) useAiLive.getState().clear(settledId);
  }, [settledId, settledKey]);
  return { turn: shown.turn, follow: shown.follow, running: shown.turn != null && writing(shown.turn) };
}
