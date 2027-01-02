import { useCallback } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";

import { apiFault } from "@cv/core/lib/api-error";
import {
  addDraftPick,
  advanceMockDraft,
  createDraftSession,
  deleteDraftSession,
  getDraftRecap,
  getDraftSession,
  getDraftSessionBoard,
  importDraft,
  listDraftSessions,
  removeDraftPick,
  syncDraftInit,
  updateDraftSession,
} from "@cv/core/lib/generated/calls";
import { rosterEntryOf } from "@cv/core/lib/draft-roster";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import type {
  DraftBoardResult,
  DraftBoardRow,
  DraftImport,
  DraftInitSync,
  DraftRecapResult,
  MockAdvance,
  MockUntil,
  DraftPick,
  DraftPickCreate,
  DraftSession,
  DraftSessionCreate,
  DraftSessionUpdate,
  BoardSource,
} from "@cv/core/types/draft";

// Query keys
export const draftKeys = {
  all: ["drafts"] as const,
  lists: () => [...draftKeys.all, "list"] as const,
  details: () => [...draftKeys.all, "detail"] as const,
  detail: (sessionId: number) => [...draftKeys.details(), sessionId] as const,
  boards: () => [...draftKeys.all, "board"] as const,
  // The view — whose board, and at what playoff weight — is the last segment,
  // so `board(sessionId)` still prefix-matches every view: an invalidation
  // after a pick must clear them all, while a read or an optimistic write has
  // to name the one on screen.
  board: (sessionId: number, boardSource?: BoardSource, playoffWeight: number | null = null) =>
    boardSource
      ? ([...draftKeys.boards(), sessionId, boardSource, playoffWeight] as const)
      : ([...draftKeys.boards(), sessionId] as const),
  recaps: () => [...draftKeys.all, "recap"] as const,
  recap: (sessionId: number) => [...draftKeys.recaps(), sessionId] as const,
};

export function useDraftSessionsQuery() {
  const { getToken, isSignedIn } = useAuth();

  return useQuery<DraftSession[]>({
    queryKey: draftKeys.lists(),
    queryFn: () => listDraftSessions({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 2, // 2 minutes — a room in progress changes often
  });
}

/**
 * A room under way is read again when the API failed (a deploy cuts a read now and then): nothing else
 * reads it until the next pick, and Dime may hold the seat with nobody there to press Refresh.
 */
const againOnFault = (failures: number, error: Error) => failures < 2 && apiFault(error);

export function useDraftSessionQuery(sessionId: number | null) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery<DraftSession>({
    queryKey: draftKeys.detail(sessionId!),
    queryFn: () => getDraftSession({ getToken, path: { session_id: sessionId! } }),
    enabled: !!sessionId && isSignedIn === true,
    staleTime: 1000 * 30,
    retry: againOnFault,
  });
}

/**
 * The room's board. Every pick invalidates it, so it is deliberately short-lived
 * rather than polled: the draft moves when the user says it moves.
 */
export function useDraftBoardQuery(sessionId: number | null) {
  const { getToken, isSignedIn } = useAuth();
  const boardSource = useDraftRoomStore((state) => state.boardSource);
  const playoffWeight = useDraftRoomStore((state) => state.playoffWeight);

  return useQuery<DraftBoardResult>({
    queryKey: draftKeys.board(sessionId!, boardSource, playoffWeight),
    queryFn: async ({ signal }) => {
      const { data, recommendations, roster, meta, message } = await getDraftSessionBoard.whole({
        getToken,
        signal,
        path: { session_id: sessionId! },
        // Without a weight the server uses its default; one that is sent is snapped to an offered step.
        query: { board: boardSource, playoff_weight: playoffWeight },
      });
      return { rows: data, recommendations, roster, meta, message };
    },
    // Switching the board or the playoff weight is a new key. The board on
    // screen stays there while the next one loads: a skeleton would take the
    // room's scroll position and the highlighted row with it.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === sessionId ? previous : undefined,
    enabled: !!sessionId && isSignedIn === true,
    staleTime: 1000 * 30,
    retry: againOnFault,
  });
}

type GetToken = ReturnType<typeof useAuth>["getToken"];

const recapQuery = (getToken: GetToken, sessionId: number) =>
  queryOptions<DraftRecapResult>({
    queryKey: draftKeys.recap(sessionId),
    queryFn: async ({ signal }) => {
      const recap = await getDraftRecap.whole({ getToken, signal, path: { session_id: sessionId } });
      return { picks: recap.data, seats: recap.seats, standings: recap.standings, meta: recap.meta, message: recap.message };
    },
    staleTime: 1000 * 60 * 5,
  });

/**
 * The finished draft read back. Every write path invalidates it, so it can sit
 * for a while between reads: the page is a report, not a live board.
 */
export function useDraftRecapQuery(sessionId: number | null) {
  const { getToken, isSignedIn } = useAuth();
  return useQuery({ ...recapQuery(getToken, sessionId!), enabled: !!sessionId && isSignedIn === true });
}

/** Reads the recap of a draft that is over, and nothing of one that isn't (why: `useReadRecap`). */
function readIfOver(queryClient: QueryClient, getToken: GetToken, session: DraftSession | undefined): void {
  if (session?.status === "completed") void queryClient.prefetchQuery(recapQuery(getToken, session.id));
}

/**
 * The room was saved, so its recap is out of date, and so is one still on its way, which the next to ask would be
 * handed. Called by the save and not by the screen: whoever presses "Sim to end" may leave before the picks are in.
 */
export function renewRecap(queryClient: QueryClient, getToken: GetToken, session: DraftSession): void {
  const recap = { queryKey: draftKeys.recap(session.id) };
  void queryClient.cancelQueries(recap);
  void queryClient.invalidateQueries(recap);
  readIfOver(queryClient, getToken, session);
}

/**
 * Reads a room's recap as its draft ends, before anybody opens it. In a sport whose projections are only ever
 * today's, the server keeps the first recap it gives: read a week later, a draft would be graded on that week's numbers.
 */
export function useReadRecap(): (sessionId: number) => void {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  return useCallback((sessionId) => void queryClient.prefetchQuery(recapQuery(getToken, sessionId)), [getToken, queryClient]);
}

/**
 * Fold a completed ESPN draft into a session. Silent: the import dialog reads
 * the refusal (not finished, not an ESPN team, already followed by another
 * room) and says it in place. The response carries the whole session, so it
 * is written straight into the cache; the board, the recap and the list
 * refetch behind it.
 */
export function useDraftImportMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<DraftImport, Error, number>({
    mutationKey: ["drafts", "import"],
    mutationFn: (sessionId) => importDraft({ getToken, path: { session_id: sessionId } }),
    meta: { toast: false },
    onSuccess: (result, sessionId) => {
      queryClient.setQueryData(draftKeys.detail(sessionId), result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      renewRecap(queryClient, getToken, result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    },
    onError: (error) => {
      console.error("Draft import error:", error);
    },
  });
}

/**
 * Open a room. `silent` is for a flow that reports on its own: the import
 * dialog creates a room only to fill it, and says so once, at the end.
 */
export function useCreateDraftSessionMutation(opts: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<DraftSession, Error, DraftSessionCreate>({
    mutationKey: ["drafts", "create"],
    mutationFn: (body) => createDraftSession({ getToken, body }),
    meta: opts.silent ? { toast: false } : undefined,
    onSuccess: (session) => {
      if (!opts.silent) toast.success("Draft room created");
      queryClient.setQueryData(draftKeys.detail(session.id), session);
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    },
    onError: (error) => {
      console.error("Create draft session error:", error);
    },
  });
}

export function useUpdateDraftSessionMutation(sessionId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<DraftSession, Error, DraftSessionUpdate>({
    mutationKey: ["drafts", "update", sessionId],
    mutationFn: (body) => updateDraftSession({ getToken, path: { session_id: sessionId }, body }),
    onSuccess: (session) => {
      queryClient.setQueryData(draftKeys.detail(sessionId), session);
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
      // my_slot and rounds change what the board recommends, and whose seat
      // the recap calls mine.
      queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      renewRecap(queryClient, getToken, session);
    },
    onError: (error) => {
      console.error("Update draft session error:", error);
    },
  });
}

export function useDeleteDraftSessionMutation(opts: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<number, Error, number>({
    mutationKey: ["drafts", "delete"],
    mutationFn: (sessionId) => deleteDraftSession({ getToken, path: { session_id: sessionId } }),
    meta: opts.silent ? { toast: false } : undefined,
    onSuccess: (sessionId) => {
      if (!opts.silent) toast.success("Draft room deleted");
      // Gone for good: drop its caches rather than refetching a 404.
      queryClient.removeQueries({ queryKey: draftKeys.detail(sessionId) });
      queryClient.removeQueries({ queryKey: draftKeys.board(sessionId) });
      queryClient.removeQueries({ queryKey: draftKeys.recap(sessionId) });
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    },
    onError: (error) => {
      console.error("Delete draft session error:", error);
    },
  });
}

/** What `onMutate` snapshots so `onError` can put the cache back exactly. */
interface PickContext {
  board: DraftBoardResult | undefined;
  session: DraftSession | undefined;
  // The key the board snapshot was read from: the room can switch boards
  // while a pick is pending, and a rollback belongs to the board it came from.
  boardKey: ReturnType<typeof draftKeys.board>;
}

/**
 * Record a pick, optimistically.
 *
 * Draft day is the one place in the app where a round-trip between clicking a
 * player and seeing him leave the board is felt, so the row is removed before
 * the request lands and put back if it fails. It is deliberately not a
 * `raw: true` mutation: the route answers 409/400/422 for real, so a rejected
 * pick actually reaches `onError` and rolls back.
 */
export function useDraftPickMutation(sessionId: number, opts: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  const boardSource = useDraftRoomStore((state) => state.boardSource);
  const playoffWeight = useDraftRoomStore((state) => state.playoffWeight);

  return useMutation<DraftPick, Error, DraftPickCreate, PickContext>({
    mutationKey: ["drafts", "pick", sessionId],
    mutationFn: (body) => addDraftPick({ getToken, path: { session_id: sessionId }, body }),
    // The live-sync feeder handles its own errors (a duplicate frame is a 409
    // it treats as success) and reports them in the sync chip, so it opts out
    // of the global mutation-error toast.
    meta: opts.silent ? { toast: false } : undefined,
    // It also sends a pick again that the API failed to take: nobody presses anything for it, a pick left
    // out stays out until a resync, and one that did arrive is only refused as a duplicate
    retry: (failures, error) => !!opts.silent && againOnFault(failures, error),
    retryDelay: 1_000,

    onMutate: async (pick) => {
      const boardKey = draftKeys.board(sessionId, boardSource, playoffWeight);
      const sessionKey = draftKeys.detail(sessionId);
      // Both, or an in-flight refetch lands on top of the optimistic state.
      await queryClient.cancelQueries({ queryKey: boardKey });
      await queryClient.cancelQueries({ queryKey: sessionKey });

      const board = queryClient.getQueryData<DraftBoardResult>(boardKey);
      const session = queryClient.getQueryData<DraftSession>(sessionKey);

      if (board && pick.player_id != null) {
        const drafted = board.rows.find((row) => row.player_id === pick.player_id);
        const rows = board.rows.filter((row) => row.player_id !== pick.player_id);
        // A pick of mine lands on the roster at once — the lineup slots and
        // cap counts are read from it — provided the row is known here.
        const roster =
          pick.by_me && drafted && !board.roster.some((r) => r.player_id === drafted.player_id)
            ? [...board.roster, rosterEntryOf(drafted)]
            : board.roster;
        queryClient.setQueryData<DraftBoardResult>(boardKey, {
          ...board,
          rows,
          // Recommendations are re-ranked server-side; dropping the drafted
          // player is the honest half of that we can do here.
          recommendations: board.recommendations.filter(
            (rec) => rec.player_id !== pick.player_id
          ),
          roster,
          meta: board.meta ? { ...board.meta, available: rows.length } : board.meta,
        });
      }

      if (session) {
        const overall = pick.overall_pick ?? session.next_overall_pick;
        const optimistic: DraftPick = {
          overall_pick: overall,
          round: null,
          slot: null,
          player_id: pick.player_id ?? null,
          espn_player_id: pick.espn_player_id ?? null,
          espn_team_id: pick.espn_team_id ?? null,
          player_name: pick.player_name ?? null,
          position: board?.rows.find((row) => row.player_id === pick.player_id)?.primary_position ?? null,
          // Only ESPN can say which team made a pick; an optimistic row has no
          // answer until the server replies with one.
          by_me: pick.by_me ?? false,
          source: pick.source ?? "manual",
          bid: pick.bid ?? null,
          created_at: null,
        };
        queryClient.setQueryData<DraftSession>(sessionKey, {
          ...session,
          pick_count: session.pick_count + 1,
          next_overall_pick: Math.max(session.next_overall_pick, overall + 1),
          picks: [...session.picks.filter((p) => p.overall_pick !== overall), optimistic],
        });
      }

      return { board, session, boardKey };
    },

    onError: (error, _pick, context) => {
      console.error("Add draft pick error:", error);
      // A snapshot of `undefined` means nothing was cached — leave it alone
      // rather than writing undefined over a query that has since loaded.
      if (context?.board !== undefined) {
        queryClient.setQueryData(context.boardKey, context.board);
      }
      if (context?.session !== undefined) {
        queryClient.setQueryData(draftKeys.detail(sessionId), context.session);
      }
    },

    // In onSettled, not onSuccess: a rolled-back cache still has to be
    // reconciled with the server.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      queryClient.invalidateQueries({ queryKey: draftKeys.recap(sessionId) });
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
      // The answer doesn't say whether that was the last pick, so the room is read for it even when its screen is gone
      void queryClient
        .invalidateQueries({ queryKey: draftKeys.detail(sessionId), refetchType: "all" })
        .then(() => readIfOver(queryClient, getToken, queryClient.getQueryData<DraftSession>(draftKeys.detail(sessionId))));
    },
  });
}

/**
 * Reconcile a session with an ESPN INIT snapshot. Silent (the sync chip reports
 * results, not a toast); the reconciled session comes back on the response, so
 * it is written straight into the cache and the board is invalidated.
 */
export function useDraftInitSyncMutation(sessionId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<DraftInitSync, Error, string>({
    mutationKey: ["drafts", "sync-init", sessionId],
    mutationFn: (payload) => syncDraftInit({ getToken, path: { session_id: sessionId }, body: { payload } }),
    meta: { toast: false },
    // Every pick after it goes by its numbers, and the same snapshot twice changes nothing
    retry: againOnFault,
    retryDelay: 1_000,
    onSuccess: (result) => {
      queryClient.setQueryData(draftKeys.detail(sessionId), result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      renewRecap(queryClient, getToken, result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    },
    onError: (error) => {
      console.error("Draft INIT sync error:", error);
    },
  });
}

/**
 * Run the mock autopicker forward.
 *
 * The response carries the whole session, so it goes straight into the cache
 * and the board is invalidated beside it — "board and session invalidate as
 * one", because a board scored against a roster the session has already moved
 * past is worse than a blank one.
 *
 * Unlike the INIT sync this keeps the global error toast: the refusals (not a
 * mock, already following an ESPN draft, no pick order) answer something the
 * user just asked for, and the backend's own copy says it better than anything
 * written here would.
 */
export function useMockAdvanceMutation(sessionId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<MockAdvance, Error, MockUntil>({
    mutationKey: ["drafts", "mock-advance", sessionId],
    mutationFn: (until) => advanceMockDraft({ getToken, path: { session_id: sessionId }, body: { until } }),
    // A read that was out before it would put back the room as it was
    onMutate: () => queryClient.cancelQueries({ queryKey: draftKeys.detail(sessionId) }),
    onSuccess: (result) => {
      queryClient.setQueryData(draftKeys.detail(sessionId), result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
      renewRecap(queryClient, getToken, result.session);
      queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
    },
    onError: (error) => {
      console.error("Mock advance error:", error);
      // The read that onMutate stopped still has to come, and the picks may be in with only the answer lost
      void queryClient.invalidateQueries({ queryKey: draftKeys.detail(sessionId) });
      void queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
    },
  });
}

/** What an undo changes: read again, never `removeQueries`, since the board row has to come *back*. Done once the room is read. */
export function readAfterUndo(queryClient: QueryClient, sessionId: number): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: draftKeys.board(sessionId) });
  // A recap still on its way has graded the pick that is out now, and the next to ask would be handed it
  void queryClient.cancelQueries({ queryKey: draftKeys.recap(sessionId) });
  void queryClient.invalidateQueries({ queryKey: draftKeys.recap(sessionId) });
  void queryClient.invalidateQueries({ queryKey: draftKeys.lists() });
  return queryClient.invalidateQueries({ queryKey: draftKeys.detail(sessionId) });
}

/** Undo a pick the room recorded itself, and with `andLater` every one made after it. */
export function useUndoDraftPickMutation(sessionId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<number, Error, { overall: number; andLater?: boolean }>({
    mutationKey: ["drafts", "undo-pick", sessionId],
    mutationFn: ({ overall, andLater }) =>
      removeDraftPick({ getToken, path: { session_id: sessionId, overall_pick: overall }, query: andLater ? { and_later: true } : undefined }),
    onSuccess: (overall, { andLater }) => {
      toast.success(andLater ? `Back to pick ${overall}` : `Pick ${overall} undone`);
    },
    onError: (error) => {
      console.error("Undo draft pick error:", error);
    },
    // It lasts until the room is read, or the next pick would go by the numbers from before it. After an error too:
    // the pick may be out with only the answer lost.
    onSettled: () => readAfterUndo(queryClient, sessionId),
  });
}

/**
 * Follow an undo that ESPN's commissioner made, for the live feeder. It names the player, and the server
 * takes the pick out only while it is still his: a 404 says that it is gone, or another player's by now.
 * Silent, and sent again when the API failed: a pick that stays in keeps the room behind ESPN.
 */
export function useEspnUndoMutation(sessionId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<number, Error, { overall: number; espnPlayerId: number }>({
    mutationKey: ["drafts", "espn-undo", sessionId],
    mutationFn: ({ overall, espnPlayerId }) =>
      removeDraftPick({
        getToken,
        path: { session_id: sessionId, overall_pick: overall },
        query: { undone_on_espn: espnPlayerId },
      }),
    meta: { toast: false },
    retry: againOnFault,
    retryDelay: 1_000,
    // After a 404 too: the room may still show him there
    onSettled: () => void readAfterUndo(queryClient, sessionId),
  });
}
