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
import { dimePickFor, upToDate, withoutUndone } from "@cv/core/lib/draft-dime";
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
  /** The turn on the clock (`onClock.turn`). */
  turn: { id: number; sends: number; notBefore: number; unanswered: Unanswered | null } | null;
}

/** Who chose a player that is sent: "user" is one the user sent by hand and ESPN didn't answer about. */
export type SentBy = "dime" | "board" | "user";
/** The player ESPN gave no answer about: how many times he was sent, and when last. */
type Unanswered = { espnId: number; by: SentBy; times: number; since: number };

export const freshMemory = (): SeatMemory => ({ passed: new Set(), turn: null });
const turnOf = (memory: SeatMemory, id: number) => (memory.turn?.id === id ? memory.turn : { id, sends: 0, notBefore: 0, unanswered: null });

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
  | { kind: "send"; row: DraftBoardRow; by: SentBy }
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

/** The player this turn waits for ESPN's word on, sent by this file or by the user's own click. */
function unansweredIn(sync: SyncState, turn: SeatMemory["turn"], began: number): Unanswered | null {
  const own = turn?.unanswered ?? null;
  const last = sync.lastSend;
  if (last?.outcome !== "timeout" || last.sentAt < began || last.playerId === own?.espnId) return own;
  return { espnId: last.playerId, by: "user", times: 1, since: last.sentAt };
}

/** What to do now with the seat that Dime holds. */
export function seatMove(view: SeatView, now: number): SeatMove {
  const { sync, room, board, memory } = view;
  const clock = sync.onClock;
  // Near the end it goes by what it has, but never by Dime's choice for another of the user's turns. While
  // picks wait to be recorded the front is behind, and a pick past it is one that another tab recorded
  const undoing = view.queued.flatMap((e) => (e.kind === "undo" ? [e.pickNumber] : []));
  const front = Math.min(sync.front ?? Infinity, ...undoing);
  const session = view.queued.some((e) => e.kind === "pick") ? view.session : withoutUndone(view.session, front);
  if (!clock || session.status !== "active" || !canDraft(sync, view.paused, now).ok) return { kind: "none" };

  const turn = memory.turn?.id === clock.turn ? memory.turn : null;
  if (turn && turn.sends >= MAX_SENDS) return { kind: "stuck" };
  if (turn && now < turn.notBefore) return { kind: "wait", until: turn.notBefore };

  const until = lastCall(clock);
  const late = now >= until;
  const wait: SeatMove = { kind: "wait", until };
  if (!late && (!upToDate(sync, view.queued, view.session) || !board)) return wait;

  const rows = board?.rows ?? [];
  const gone = new Set<number>([
    ...session.picks.map((p) => p.espn_player_id).filter((id): id is number => id != null),
    ...view.queued.flatMap((e) => (e.kind === "pick" ? [e.espnPlayerId] : [])),
    ...view.keepers,
    ...memory.passed,
  ]);
  const goneHere = new Set(session.picks.map((p) => p.player_id));
  const free = (row: DraftBoardRow | undefined): row is DraftBoardRow =>
    !!row && row.espn_id != null && !row.cap_blocked && !gone.has(row.espn_id) && !goneHere.has(row.player_id);
  const rowOf = (playerId: number) => rows.find((r) => r.player_id === playerId);

  // No answer about a player: he goes once more. If ESPN has said nothing at all since, it may have him
  // already, and at two picks in a row anybody else would be the user's next pick: nobody else goes until
  // it speaks, and near the end he does again. If it speaks, but not of him, it won't have him. But a draft
  // that was paused takes nobody, so what was sent before it went on says nothing about him
  const asked = unansweredIn(sync, turn, clock.turn);
  if (asked) {
    const silent = (sync.lastFrameAt ?? 0) <= asked.since;
    const him = rows.find((r) => r.espn_id === asked.espnId);
    const beforePause = asked.since < clock.at;
    const again = asked.times < 2 || beforePause || (silent && late);
    if (again && free(him)) return { kind: "send", row: him, by: asked.by };
    // Nobody has drafted him, but the board lacks him or blocks him now: nobody else goes while there is time
    const offBoard = (!him || him.cap_blocked) && !gone.has(asked.espnId);
    if (!late && (silent || (again && offBoard))) return wait;
    gone.add(asked.espnId);
  }

  const chosen = dimePickFor(room, session);
  const his = chosen ? rowOf(chosen.playerId) : undefined;
  if (free(his)) return { kind: "send", row: his, by: "dime" };
  // Nobody has drafted him and the board lacks him: it was read before ESPN undid his pick
  const behind = chosen !== null && !his;
  if ((view.choosing || behind) && !late) return wait;

  const next =
    (board?.recommendations ?? []).map((rec) => rowOf(rec.player_id)).find(free) ??
    [...rows].sort((a, b) => (a.board_rank ?? 9999) - (b.board_rank ?? 9999)).find(free);
  return next ? { kind: "send", row: next, by: "board" } : { kind: "stuck" };
}

/** ESPN's refusals that say nothing about the player: it isn't the team's turn. */
const NOT_ABOUT_HIM = /on the clock|selection team/i;

/** The server didn't say whose seat it is: the turn waits until `until` and asks again. */
export function askAgain(memory: SeatMemory, turn: number, until: number): SeatMemory {
  return { ...memory, turn: { ...turnOf(memory, turn), notBefore: until } };
}

/** What the outcome of a send leaves to remember for the rest of the turn (and, of a refused player, of the draft). */
export function afterSend(
  memory: SeatMemory,
  turnId: number,
  { espnId, by, at }: { espnId: number; by: SentBy; at: number },
  result: SendResult,
  now: number
): SeatMemory {
  const turn = turnOf(memory, turnId);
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
      return { passed, turn: { ...turn, sends: turn.sends + 1, unanswered: { espnId, by, times: times + 1, since: at } } };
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
