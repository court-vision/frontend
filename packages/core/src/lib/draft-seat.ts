/**
 * Dime drafting the user's seat in a room that follows an ESPN draft (James,
 * 2026-12-31: "let dime draft a team by itself").
 *
 * ESPN takes a pick only from the user's own draft room, so the server says
 * whose seat it is and Dime chooses the player there, and the room in the
 * user's browser sends him to ESPN through the Draft Tap when the user is on
 * the clock. This file decides what to do at any moment of that; the hook
 * (`useDimeSeat`) does it.
 *
 * A pick can't be undone, so nothing goes out on a guess while there is time:
 * the room waits until every pick it has heard of is recorded, and for Dime
 * while it is choosing. But a clock that runs out makes ESPN pick, so near the
 * end (`lastCall`) the best the room knows goes: Dime's pick, or, when it has
 * nobody ready, the board's top call.
 */
import type { SendResult } from "@cv/core/hooks/useEspnDraftSync";
import { dimePickFor, upToDate } from "@cv/core/lib/draft-dime";
import { canDraft, canDraftLabel, type DraftGate, type SyncEffect, type SyncState } from "@cv/core/lib/espn-draft/sync-state";
import type { DimeDraftRoom, DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";

/** How long before ESPN's clock runs out the room stops waiting (a third of a short clock). */
export const LAST_CALL_MS = 12_000;
/** How many picks may be sent in one turn before the room says that the user has to pick. */
export const MAX_SENDS = 6;
/** How long the room lets pass after a refusal that had nothing to do with the player. */
export const RETRY_MS = 2_000;
/** How long until it asks the server again whose seat it is, after a read that failed. */
export const ASK_AGAIN_MS = 500;

/** What this tab has tried: who ESPN won't have, and how the turn on the clock is going. */
export interface SeatMemory {
  /** ESPN ids of the players ESPN refused or somebody else has. */
  passed: ReadonlySet<number>;
  /** The turn on the clock, by when its clock started. */
  turn: {
    clock: number;
    sends: number;
    notBefore: number;
    /** The player ESPN gave no answer about: how many times he was sent, and when last. */
    unanswered: { espnId: number; times: number; since: number } | null;
  } | null;
}

export const freshMemory = (): SeatMemory => ({ passed: new Set(), turn: null });
const turnOf = (memory: SeatMemory, clock: number) =>
  memory.turn?.clock === clock ? memory.turn : { clock, sends: 0, notBefore: 0, unanswered: null };

export interface SeatView {
  sync: SyncState;
  paused: boolean;
  /** The sync's work that isn't done yet: picks among it are drafted already, though the session doesn't say so. */
  queued: readonly SyncEffect[];
  session: DraftSession;
  room: DimeDraftRoom;
  board: DraftBoardResult | null;
  /** Dime is choosing now, or is about to be asked. */
  choosing: boolean;
  /** ESPN ids of the user's keepers that aren't recorded yet. */
  keepers: ReadonlySet<number>;
  memory: SeatMemory;
}

export type SeatMove =
  /** Not the user's turn, or nothing can be sent: the next thing that changes says more. */
  | { kind: "none" }
  /** Look again when something changes, and at `until` in any case. */
  | { kind: "wait"; until: number }
  | { kind: "send"; row: DraftBoardRow; by: "dime" | "board" }
  /** Nobody to send, or ESPN refused too many: the user has to pick. */
  | { kind: "stuck" };

/** When the room stops waiting for a better answer. */
export function lastCall(clock: NonNullable<SyncState["onClock"]>): number {
  return clock.at + clock.msRemaining - Math.min(LAST_CALL_MS, clock.msRemaining / 3);
}

/**
 * When a pick goes out though the server didn't say whose seat it is: a third into what `lastCall` leaves,
 * so that a read that failed gets another try or two.
 */
export function lastWord(clock: NonNullable<SyncState["onClock"]>): number {
  const until = lastCall(clock);
  return until + (clock.at + clock.msRemaining - until) / 3;
}

/** What to do now with the seat that Dime holds. */
export function seatMove(view: SeatView, now: number): SeatMove {
  const { sync, session, room, board, memory } = view;
  const clock = sync.onClock;
  if (!clock || session.status !== "active" || !canDraft(sync, view.paused, now).ok) return { kind: "none" };

  const turn = memory.turn?.clock === clock.at ? memory.turn : null;
  if (turn && turn.sends >= MAX_SENDS) return { kind: "stuck" };
  if (turn && now < turn.notBefore) return { kind: "wait", until: turn.notBefore };

  const until = lastCall(clock);
  const late = now >= until;
  const wait: SeatMove = { kind: "wait", until };
  if (!late && (!upToDate(sync, view.queued, session) || !board)) return wait;

  const rows = board?.rows ?? [];
  const chosen = dimePickFor(room, session);

  // A player was sent and ESPN has said nothing at all since: it may have him already, and at two picks in
  // a row anybody else would be the user's next pick. So only he goes again, once now and then near the end
  const asked = turn?.unanswered ?? null;
  const him = asked && (sync.lastFrameAt ?? 0) <= asked.since ? rows.find((r) => r.espn_id === asked.espnId) : undefined;
  if (asked && him) return asked.times < 2 || late ? { kind: "send", row: him, by: him.player_id === chosen?.playerId ? "dime" : "board" } : wait;

  const gone = new Set<number>([
    ...session.picks.map((p) => p.espn_player_id).filter((id): id is number => id != null),
    ...view.queued.flatMap((e) => (e.kind === "pick" ? [e.espnPlayerId] : [])),
    ...view.keepers,
    ...memory.passed,
    // ESPN talks, but not about him, twice: it won't have him
    ...(asked && asked.times >= 2 ? [asked.espnId] : []),
  ]);
  const goneHere = new Set(session.picks.map((p) => p.player_id));
  const free = (row: DraftBoardRow | undefined): row is DraftBoardRow =>
    !!row && row.espn_id != null && !row.cap_blocked && !gone.has(row.espn_id) && !goneHere.has(row.player_id);
  const rowOf = (playerId: number) => rows.find((r) => r.player_id === playerId);

  const his = chosen ? rowOf(chosen.playerId) : undefined;
  if (free(his)) return { kind: "send", row: his, by: "dime" };
  if (view.choosing && !late) return wait;

  const next =
    (board?.recommendations ?? []).map((rec) => rowOf(rec.player_id)).find(free) ??
    [...rows].sort((a, b) => (a.board_rank ?? 9999) - (b.board_rank ?? 9999)).find(free);
  return next ? { kind: "send", row: next, by: "board" } : { kind: "stuck" };
}

/** ESPN's refusals that say nothing about the player: it isn't the team's turn. */
const NOT_ABOUT_HIM = /on the clock|selection team/i;

/** The server didn't say whose seat it is: the turn waits until `until` and asks again. */
export function askAgain(memory: SeatMemory, clock: number, until: number): SeatMemory {
  return { ...memory, turn: { ...turnOf(memory, clock), notBefore: until } };
}

/** What the outcome of a send (made at `sentAt`) leaves to remember for the rest of the turn (and, of a refused player, of the draft). */
export function afterSend(memory: SeatMemory, clock: number, espnId: number, sentAt: number, result: SendResult, now: number): SeatMemory {
  const turn = turnOf(memory, clock);
  // Somebody else went after ESPN ignored a player: don't come back to that one
  const ignored = turn.unanswered && turn.unanswered.times >= 2 && turn.unanswered.espnId !== espnId ? [turn.unanswered.espnId] : [];
  const passed = new Set([...memory.passed, ...ignored]);
  switch (result.outcome) {
    case "echoed":
      return { passed, turn };
    case "refused":
      // The room's own gate: nothing went out
      return { passed, turn: { ...turn, notBefore: now + RETRY_MS } };
    case "timeout": {
      const times = turn.unanswered?.espnId === espnId ? turn.unanswered.times : 0;
      return { passed, turn: { ...turn, sends: turn.sends + 1, unanswered: { espnId, times: times + 1, since: sentAt } } };
    }
    case "failed": {
      const sent = { ...turn, sends: turn.sends + 1 };
      const his = result.reason === "taken" || (result.reason === "espn-error" && !NOT_ABOUT_HIM.test(result.detail ?? ""));
      return his ? { passed: passed.add(espnId), turn: sent } : { passed, turn: { ...sent, notBefore: now + RETRY_MS } };
    }
  }
}

/** Why Dime couldn't draft from this tab right now, in a line; null while all is well. */
export function seatTrouble(gate: DraftGate, sync: Pick<SyncState, "autodraft" | "myTeamId">, here: boolean): string | null {
  // Between the user's turns the gate is shut too, and that is as it should be
  if (!gate.ok && gate.reason !== "not-on-clock" && gate.reason !== "pending" && gate.reason !== "clock-stale") return canDraftLabel(gate.reason);
  if (sync.myTeamId != null && sync.autodraft.includes(sync.myTeamId)) {
    return "ESPN's autodraft is on for your team, so ESPN picks before Dime can: turn it off in ESPN's room";
  }
  return here ? null : "Another tab has this room open and sends Dime's picks";
}
