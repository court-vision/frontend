"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";

import { DRAFT_TAP_EXTENSION_IDS } from "@cv/core/endpoints";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { parseExtensionMessage, type SelectCommand } from "@cv/core/lib/espn-draft/protocol";
import {
  backoffDelay,
  chromeRuntimeAvailable,
  connectToAnyExtension,
  type PortHandle,
} from "@cv/core/lib/espn-draft/extension";
import {
  canDraft as canDraftGate,
  frontFromSession,
  initialState,
  madeAgain,
  madeInSnapshot,
  reduce,
  undoneLater,
  type DraftGate,
  type DraftGateReason,
  type SyncEffect,
  type SyncEvent,
  type SyncState,
} from "@cv/core/lib/espn-draft/sync-state";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import {
  draftKeys,
  useDraftInitSyncMutation,
  useDraftPickMutation,
  useEspnUndoMutation,
  useUpdateDraftSessionMutation,
} from "@cv/core/hooks/useDrafts";
import { useDraftSyncStore } from "@cv/core/stores/useDraftSyncStore";
import { connectionKeys } from "@cv/core/hooks/useConnections";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import type { DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";

/** How long a sent pick waits for ESPN's SELECTED before the room gives up on it. */
export const SEND_TIMEOUT_MS = 10_000;

/** The toast id for one player's send, so "Sending…" is replaced in place by its outcome. */
export const sendToastId = (espnPlayerId: number) => `espn-send-${espnPlayerId}`;

export type SendResult =
  | { outcome: "echoed" }
  | { outcome: "refused"; reason: DraftGateReason }
  | { outcome: "failed"; reason: string; detail: string | null }
  | { outcome: "timeout" };

export interface EspnDraftSyncInput {
  sessionId: number;
  session: DraftSession | undefined;
  board: DraftBoardResult | undefined;
  /** The ESPN draft this session is linked to, or null until a mock room links to one. */
  expectedLeagueId: number | null;
  /** True for a mock room with no link yet: the first ESPN room it sees is offered, not adopted. */
  bindable: boolean;
  enabled: boolean;
}

export interface EspnDraftSync {
  state: SyncState;
  /** ESPN's events the room hasn't recorded yet, in order: until it is empty the session is behind ESPN. */
  queued: readonly SyncEffect[];
  paused: boolean;
  setPaused: (paused: boolean) => void;
  reconnect: () => void;
  resume: () => void;
  /** Whether the feature is switched on at all (an extension id is configured). */
  configured: boolean;
  /** Whether a pick can be sent to ESPN right now — and if not, the first reason why. */
  canDraft: DraftGate;
  /** An ESPN room seen by an unlinked mock session, awaiting the user's say-so. */
  unbound: SyncState["unbound"];
  /** Link this session to the room in `unbound` and reconnect; rejects with the API error (409 when another room has it). */
  linkRoom: () => Promise<void>;
  /** Keep ignoring the room in `unbound` (its frames stay shelved). */
  ignoreRoom: () => void;
  /**
   * Send `SELECT <espn_id>` on the ESPN room's own socket. Settles when ESPN
   * echoes the pick (which the sync path then records), when something says
   * it never will, or after `SEND_TIMEOUT_MS`.
   */
  draftPlayer: (row: DraftBoardRow) => Promise<SendResult>;
}

/**
 * Drive the draft room from live ESPN frames relayed by the Draft Tap
 * extension. Owns the port lifecycle, a serialized effect queue (order matters:
 * an INIT's reconciliation must land before the picks after it), and the pick /
 * undo mutations. All the decision logic lives in the pure reducer in
 * `sync-state.ts`; this hook only runs its effects and feeds back the results.
 *
 * Every queued effect carries the generation it was queued under. The
 * generation advances when the session changes or the connection is torn down,
 * and a stale effect neither starts nor reports — so work queued for one room
 * can never post into the next, and a resync's replay starts clean.
 *
 * A send goes straight onto the port, never through the effect chain: the
 * chain may be busy reconciling an INIT, and the clock does not wait for it.
 */
export function useEspnDraftSync(input: EspnDraftSyncInput): EspnDraftSync {
  const { sessionId, expectedLeagueId, bindable, enabled } = input;
  const queryClient = useQueryClient();
  const boardSource = useDraftRoomStore((state) => state.boardSource);
  const playoffWeight = useDraftRoomStore((state) => state.playoffWeight);
  const pausedMap = useDraftSyncStore((store) => store.paused);
  const setPausedStore = useDraftSyncStore((store) => store.setPaused);
  const paused = pausedMap[String(sessionId)] ?? false;

  const syncPick = useDraftPickMutation(sessionId, { silent: true });
  const syncUndo = useEspnUndoMutation(sessionId);
  const syncInit = useDraftInitSyncMutation(sessionId);
  const updateSession = useUpdateDraftSessionMutation(sessionId);

  // State via a manual reducer: `reduce` returns effects alongside the next
  // state, which a plain useReducer cannot surface, so `dispatch` is our own.
  const [state, setState] = useReducer((_s: SyncState, next: SyncState) => next, undefined, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Latest render values the async effect runners read, so a queued effect
  // never closes over a stale mutation, board, or context.
  const refs = useRef({ paused, expectedLeagueId, bindable, syncPick, syncUndo, syncInit, updateSession });
  refs.current = { paused, expectedLeagueId, bindable, syncPick, syncUndo, syncInit, updateSession };

  const [queued, setQueued] = useState<readonly SyncEffect[]>([]);
  const queueRef = useRef(queued);
  const changeQueue = useCallback((change: (queue: readonly SyncEffect[]) => readonly SyncEffect[]) => {
    queueRef.current = change(queueRef.current);
    setQueued(queueRef.current);
  }, []);
  /** The work that waits behind `eff`, which is being done. */
  const after = useCallback((eff: SyncEffect) => queueRef.current.slice(queueRef.current.indexOf(eff) + 1), []);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const genRef = useRef(0);
  const handleRef = useRef<PortHandle | null>(null);

  // The one send that may be in flight: its promise is settled from `dispatch`
  // the moment the reducer clears `pending`, whatever cleared it.
  const sendRef = useRef<{
    requestId: string;
    resolve: (result: SendResult) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const abandonSend = useCallback((reason: string) => {
    const send = sendRef.current;
    if (!send) return;
    clearTimeout(send.timer);
    sendRef.current = null;
    send.resolve({ outcome: "failed", reason, detail: null });
  }, []);

  const cachedSession = useCallback(
    () => queryClient.getQueryData<DraftSession>(draftKeys.detail(sessionId)) ?? input.session,
    [queryClient, sessionId, input.session]
  );
  // The board on screen, not "a" board: the room caches one entry per view
  // (board source and playoff weight), and sync reads it to resolve ESPN's
  // picks against what is showing.
  const cachedBoard = useCallback(
    () =>
      queryClient.getQueryData<DraftBoardResult>(
        draftKeys.board(sessionId, boardSource, playoffWeight)
      ) ?? input.board,
    [queryClient, sessionId, boardSource, playoffWeight, input.board]
  );

  // Effects run through a ref so `dispatch` can stay stable (empty deps) while
  // the runners it schedules close over the latest render — breaking what would
  // otherwise be a dispatch ⇄ runEffect dependency cycle. The ref MUST return
  // the runner's promise: the chain serializes by awaiting it.
  const runEffectRef = useRef<(eff: SyncEffect, gen: number) => Promise<void>>(async () => {});

  // ---- dispatch: reduce, then serialize effects ----

  const dispatch = useCallback((event: SyncEvent) => {
    const ctx = {
      expectedLeagueId: refs.current.expectedLeagueId,
      bindable: refs.current.bindable,
      paused: refs.current.paused,
      now: Date.now(),
    };
    const prev = stateRef.current;
    const { state: next, effects } = reduce(prev, event, ctx);
    stateRef.current = next;
    setState(next);

    const send = sendRef.current;
    if (send && prev.pending?.requestId === send.requestId && next.pending === null) {
      clearTimeout(send.timer);
      sendRef.current = null;
      const last = next.lastSend;
      send.resolve(
        last?.outcome === "echoed"
          ? { outcome: "echoed" }
          : last?.outcome === "timeout"
            ? { outcome: "timeout" }
            : { outcome: "failed", reason: last?.reason ?? "unknown", detail: last?.detail ?? null }
      );
    }

    const gen = genRef.current;
    if (effects.length) changeQueue((q) => [...q, ...effects]);
    for (const eff of effects) {
      // A stale effect (queued under an earlier generation) is dropped unrun.
      const run = () =>
        (gen === genRef.current ? runEffectRef.current(eff, gen) : Promise.resolve()).finally(() => changeQueue((q) => q.filter((e) => e !== eff)));
      chain.current = chain.current.then(run, run);
    }
  }, [changeQueue]);

  // ---- effect runners ----

  const runSyncInit = useCallback(
    async (eff: Extract<SyncEffect, { kind: "sync-init" }>, gen: number) => {
      try {
        const result = await refs.current.syncInit.mutateAsync(eff.payload);
        if (gen !== genRef.current) return;
        // A league-pending room took its league from this INIT (or could not).
        if (result.league_adopted) {
          const got = result.league_adopted;
          const league = got.league_name ?? `ESPN league ${got.espn_league_id}`;
          toast.success(`Linked to ${league} · ${got.team_name}${got.team_created ? " added to your teams" : ""}`, { id: "draft-adopt" });
          void queryClient.invalidateQueries({ queryKey: teamsKeys.all });
          // Connection responses embed their teams, as after the add-team flow.
          void queryClient.invalidateQueries({ queryKey: connectionKeys.all });
        } else if (result.league_adoption_error) {
          toast.error(`Linked to ESPN draft ${result.espn_league_id}, but its league could not be read: ${result.league_adoption_error}`, { id: "draft-adopt" });
        }
        dispatch({
          type: "init-result",
          ok: true,
          openedAt: eff.openedAt,
          front: result.espn_front,
          made: madeInSnapshot(result),
          myTeamId: result.espn_team_id,
          draftState: result.draft_state,
        });
      } catch (error) {
        if (gen !== genRef.current) return;
        // Reconciliation failed (backend down, a league mismatch, a bad frame):
        // fall back to the session's own front so live picks still number, and
        // let the chip show the unreconciled state.
        const session = cachedSession();
        dispatch({
          type: "init-result",
          ok: false,
          openedAt: eff.openedAt,
          error: userMessage(error),
          code: toApiError(error).code ?? undefined,
          fallbackFront: session ? frontFromSession(session) : null,
        });
      }
    },
    [cachedSession, dispatch, queryClient]
  );

  const runPick = useCallback(
    async (eff: Extract<SyncEffect, { kind: "pick" }>, gen: number) => {
      // A gate may have latched after this effect was queued (a server-side
      // league refusal, a RESET). Re-check at run time; never post through it.
      if (stateRef.current.mismatch || stateRef.current.reset) {
        dispatch({ type: "pick-skipped" });
        return;
      }
      let front = stateRef.current.front;
      if (front === null) {
        const session = cachedSession();
        front = session ? frontFromSession(session) : 1;
      }
      // One that ESPN undoes further down the queue is only counted: his number
      // may be somebody else's in the room by now, and that isn't a conflict.
      if (!eff.sentRequestId && undoneLater(front, after(eff))) {
        dispatch({ type: "pick-reserve", overall: front, espnPlayerId: eff.espnPlayerId });
        return;
      }
      // A pick the session already holds needs no round trip: a replay after a
      // reload re-delivers every pick the room synced live, and posting each
      // one only to be told "already drafted" is what made catching up slow.
      // The number is still reserved, so the front stays honest. But one that
      // was made just now, at the very number the session has him at, may be the
      // same player again after an undo the session hasn't been read since.
      const held = cachedSession()?.picks.find((p) => p.espn_player_id === eff.espnPlayerId);
      if (held && !eff.sentRequestId && !(eff.live && held.overall_pick === front)) {
        // With no snapshot to go by, the front is past every pick the session has, and a replay starts over
        const past = !eff.live && stateRef.current.reconciled !== "ok";
        const overall = past ? held.overall_pick : Math.max(front, held.overall_pick);
        dispatch({ type: "pick-reserve", overall, espnPlayerId: eff.espnPlayerId });
        dispatch({ type: "pick-result", outcome: "duplicate" });
        return;
      }
      const overall = front;
      // Reserve the number synchronously, before the await, so the next queued
      // pick sees the advance (trap T1: never let the backend pick the number).
      dispatch({ type: "pick-reserve", overall, espnPlayerId: eff.espnPlayerId });

      const row = cachedBoard()?.rows.find((r) => r.espn_id === eff.espnPlayerId);
      const name = row?.name ?? `Player ${eff.espnPlayerId}`;
      const myTeamId = stateRef.current.myTeamId;
      // Our own send: its "Sending…" toast is resolved in place, whatever happens.
      const sent = eff.sentRequestId ? { id: sendToastId(eff.espnPlayerId) } : null;
      const unrecorded = () =>
        toast.error(`ESPN has ${name} at ${overall}, but the room could not record it — Resync`, sent ?? undefined);
      try {
        await refs.current.syncPick.mutateAsync({
          overall_pick: overall,
          espn_player_id: eff.espnPlayerId,
          // Who ESPN says picked: the seat is a lookup from this, not a guess
          // from the pick number, so traded picks and auctions attribute right.
          espn_team_id: eff.teamId,
          player_id: row?.player_id ?? null,
          player_name: row?.name ?? null,
          by_me: myTeamId != null && eff.teamId === myTeamId,
          source: "espn_sync",
          bid: eff.bid,
        });
        if (gen !== genRef.current) return;
        dispatch({ type: "pick-result", outcome: "inserted" });
        if (sent) {
          toast.success(`You drafted ${name} at ${overall} · ESPN`, sent);
        } else if (eff.live) {
          // Only a pick that just happened earns a toast; a late-join replay of
          // forty picks is a chip count, not forty notifications.
          toast.message(`${name} off the board at ${overall} · ESPN`, { id: `espn-pick-${overall}` });
        }
      } catch (error) {
        if (gen !== genRef.current) return;
        const api = toApiError(error);
        if (api.code === "DRAFT_PLAYER_ALREADY_DRAFTED") {
          dispatch({ type: "pick-result", outcome: "duplicate" });
          if (sent) toast.success(`You drafted ${name} · ESPN`, sent);
          return;
        }
        if (api.code === "DRAFT_PICK_ALREADY_EXISTS") {
          const held = cachedSession()?.picks.find((p) => p.overall_pick === overall);
          const sameEspn = held?.espn_player_id === eff.espnPlayerId;
          dispatch({
            type: "pick-result",
            outcome: sameEspn ? "duplicate" : "conflict",
            error: sameEspn ? undefined : `Pick ${overall} is a different player in ESPN — Resync`,
          });
          if (sent) {
            if (sameEspn) toast.success(`You drafted ${name} at ${overall} · ESPN`, sent);
            else unrecorded();
          }
          return;
        }
        dispatch({ type: "pick-result", outcome: "failed", error: userMessage(error) });
        if (sent) unrecorded();
      }
    },
    [after, cachedSession, cachedBoard, dispatch]
  );

  const runUndo = useCallback(
    async (eff: Extract<SyncEffect, { kind: "undo" }>, gen: number) => {
      const overall = eff.pickNumber;
      // ESPN names only the number, and the room may have somebody else there by now: a replay brings an old
      // undo again, and another tab may be ahead of this one. So the undo says whose pick it was. A live one that
      // no frame here told of is of whoever the room has there
      const inRoom = cachedSession()?.picks.find((p) => p.overall_pick === overall)?.espn_player_id;
      const espnPlayerId = stateRef.current.made.get(overall) ?? (eff.live ? inRoom : null);
      dispatch({ type: "undo-reserve", overall });
      if (espnPlayerId == null) {
        const error = `ESPN undid pick ${overall}, and the room doesn't know whose it was — Resync`;
        dispatch(inRoom == null ? { type: "undo-result", ok: true } : { type: "undo-result", ok: false, error });
        return;
      }
      if (madeAgain(overall, after(eff)) === espnPlayerId) {
        dispatch({ type: "undo-result", ok: true }); // the same player again: his pick stands
        return;
      }
      try {
        await refs.current.syncUndo.mutateAsync({ overall, espnPlayerId });
        if (gen !== genRef.current) return;
        dispatch({ type: "undo-result", ok: true });
      } catch (error) {
        if (gen !== genRef.current) return;
        const api = toApiError(error);
        if (api.status === 404) {
          dispatch({ type: "undo-result", ok: true }); // already gone, or another player's by now
          return;
        }
        dispatch({ type: "undo-result", ok: false, error: userMessage(error) });
      }
    },
    [after, cachedSession, dispatch]
  );

  // ESPN says the draft is over: close the session. The backend also closes a
  // room whose picks fill it, so this only matters when ESPN ends early (a
  // commissioner stopping the draft) or when the length was never known.
  const runComplete = useCallback(
    async (gen: number) => {
      const session = cachedSession();
      if (!session || session.status !== "active") return;
      try {
        await refs.current.updateSession.mutateAsync({ status: "completed" });
        if (gen !== genRef.current) return;
        toast.success("Draft complete — ESPN says the draft is over", { id: "espn-draft-complete" });
      } catch {
        // The chip still shows ESPN's state; the room can be finished from the list.
      }
    },
    [cachedSession]
  );

  runEffectRef.current = (eff: SyncEffect, gen: number) => {
    if (eff.kind === "sync-init") return runSyncInit(eff, gen);
    if (eff.kind === "pick") return runPick(eff, gen);
    if (eff.kind === "complete") return runComplete(gen);
    return runUndo(eff, gen);
  };

  // ---- the write path ----

  const draftPlayer = useCallback(
    (row: DraftBoardRow): Promise<SendResult> => {
      // Re-validate at send time on the wall clock: the button's gate ran at
      // render, on the last frame's timestamp.
      const gate = canDraftGate(stateRef.current, refs.current.paused, Date.now());
      if (!gate.ok) return Promise.resolve({ outcome: "refused", reason: gate.reason });
      const playerId = row.espn_id;
      if (playerId == null) return Promise.resolve({ outcome: "failed", reason: "no-espn-id", detail: null });
      const handle = handleRef.current;
      if (!handle) return Promise.resolve({ outcome: "refused", reason: "not-connected" });

      const requestId = crypto.randomUUID();
      const command: SelectCommand = { type: "select", playerId, requestId };
      if (!handle.send(command)) return Promise.resolve({ outcome: "failed", reason: "disconnected", detail: null });

      return new Promise<SendResult>((resolve) => {
        const timer = setTimeout(() => dispatch({ type: "draft-timeout", requestId }), SEND_TIMEOUT_MS);
        sendRef.current = { requestId, resolve, timer };
        dispatch({ type: "draft-sent", playerId, requestId });
      });
    },
    [dispatch]
  );

  // Render-time gate on the last frame's clock (pure); `draftPlayer` re-checks
  // on the wall clock before anything goes out.
  const canDraft = useMemo(() => canDraftGate(state, paused, state.lastFrameAt ?? 0), [state, paused]);

  // ---- session change: start the reducer clean, orphan any queued work ----

  useEffect(() => {
    genRef.current += 1;
    stateRef.current = initialState();
    setState(stateRef.current);
    changeQueue(() => []);
    chain.current = Promise.resolve();
    abandonSend("disconnected");
  }, [sessionId, abandonSend, changeQueue]);

  // ---- port lifecycle ----

  const [nonce, setNonce] = useState(0);
  const reconnect = useCallback(() => setNonce((n) => n + 1), []);

  // ---- linking ----

  const linkRoom = useCallback(async () => {
    const target = stateRef.current.unbound?.espnLeagueId;
    if (target == null) return;
    await refs.current.updateSession.mutateAsync({ espn_league_id: target });
    // The session now carries the link, so the reconnect's replay applies the
    // room's frames under a matching expectation — INIT and all.
    reconnect();
  }, [reconnect]);

  const ignoreRoom = useCallback(() => dispatch({ type: "dismiss-room" }), [dispatch]);
  const setPaused = useCallback(
    (p: boolean) => {
      setPausedStore(sessionId, p);
      if (!p) reconnect(); // resume replays the shelved frames on reconnect
    },
    [setPausedStore, sessionId, reconnect]
  );
  const resume = useCallback(() => {
    dispatch({ type: "resume" });
    setPaused(false);
  }, [dispatch, setPaused]);

  useEffect(() => {
    if (!enabled) {
      dispatch({ type: "port", status: "unconfigured" });
      return;
    }
    if (!DRAFT_TAP_EXTENSION_IDS.length) {
      dispatch({ type: "port", status: "unconfigured" });
      return;
    }
    if (!chromeRuntimeAvailable()) {
      dispatch({ type: "port", status: "unsupported" });
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      dispatch({ type: "port", status: "connecting" });
      // `connectToAnyExtension` reports a synchronous connect failure through
      // onDisconnect *and* returns null; only an unreported null is "unsupported".
      let reported = false;
      handleRef.current = connectToAnyExtension(DRAFT_TAP_EXTENSION_IDS, {
        onMessage: (msg) => {
          const parsed = parseExtensionMessage(msg);
          if (!parsed) return;
          if (parsed.type === "hello") {
            dispatch({ type: "port", status: "connected" });
            // A pre-0.3 extension advertises nothing: it can read, and that is all.
            dispatch({ type: "capabilities", capabilities: parsed.capabilities ?? ["read"] });
            // A pre-1.0 extension has no sharing switch: it always shares.
            dispatch({ type: "sharing", enabled: parsed.sharing ?? true });
          } else if (parsed.type === "capabilities") {
            dispatch({ type: "capabilities", capabilities: parsed.capabilities });
          } else if (parsed.type === "sharing") {
            dispatch({ type: "sharing", enabled: parsed.enabled });
          } else if (parsed.type === "replay") {
            dispatch({ type: "port", status: "connected" });
            dispatch({ type: "replay", records: parsed.records });
          } else {
            dispatch({ type: "record", record: parsed.record });
          }
        },
        onDisconnect: (reason) => {
          if (cancelled) return;
          reported = true;
          handleRef.current = null;
          if (reason === "not-installed") {
            dispatch({ type: "port", status: "not-installed" });
            timer = setTimeout(connect, 30_000); // they may install mid-session
          } else {
            dispatch({ type: "port", status: "disconnected" });
            timer = setTimeout(connect, backoffDelay(stateRef.current.attempt));
          }
        },
      });
      if (handleRef.current === null && !reported) dispatch({ type: "port", status: "unsupported" });
    };

    connect();
    return () => {
      cancelled = true;
      // Orphan whatever this connection queued: a reconnect's replay re-delivers
      // it, and a disabled room must post nothing further.
      genRef.current += 1;
      changeQueue(() => []);
      if (timer) clearTimeout(timer);
      abandonSend("disconnected");
      handleRef.current?.disconnect();
      handleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, sessionId, nonce]);

  return {
    state,
    queued,
    paused,
    setPaused,
    reconnect,
    resume,
    configured: DRAFT_TAP_EXTENSION_IDS.length > 0,
    canDraft,
    draftPlayer,
    unbound: state.unbound,
    linkRoom,
    ignoreRoom,
  };
}
