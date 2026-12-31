/**
 * A turn of Dime's while it runs, as the chat shows it (the AI desk and a draft room's chat).
 *
 * The page streams the turn it sent (`POST …/turns`, lib/ai-stream.ts). The server runs the turn to
 * the end and writes it whether or not anyone still reads the stream, and until then the
 * conversation carries it as `pending`, as the stream had it about a second ago (backend migration
 * 0060). So a turn outlives the page that sent it:
 *
 * - the stream is kept in a store (stores/useAiLive.ts), not in the desk: leaving the desk for
 *   another one leaves it running, and coming back finds it, still streaming or done;
 * - a stream cut after the server took the turn (a phone that dropped the connection) is `lost`,
 *   not failed: the chat follows the turn from the conversation's `pending` instead;
 * - a page that never had the stream (a reload, another device) shows `pending` the same way.
 */
import { hashKey, replaceEqualDeep, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { VerdictSaves } from "@cv/core/lib/ai-checkins";
import type { AiStreamEvent } from "@cv/core/lib/ai-stream";
import type { AiBlock, AiConversation, AiFeedback, AiPendingTurn, AiTurnDone } from "@cv/core/types/ai";

export type LivePart = { kind: "text"; text: string } | { kind: "block"; block: AiBlock };

export interface LiveTurn {
  /** This send's own number: a stream only ever writes into its own turn. */
  key: number;
  conversationId: number;
  message: string;
  parts: LivePart[];
  /** What the agent is doing right now; null once it is writing or finished. */
  status: string | null;
  /**
   * `lost`: the stream was cut after the server took the turn, which goes on there; the chat
   * follows it from the conversation until it is written.
   */
  phase: "sending" | "streaming" | "done" | "failed" | "lost";
  error: { code: string; message: string } | null;
  done: AiTurnDone | null;
  /** When the stream was lost (ms), so a read of the conversation made after it can settle the turn. */
  lostAt: number | null;
  /** The desk that sent it: the AI desk reopens its own turns, never a draft room's. */
  desk: "ai" | "draft";
}

/** How often a conversation is read again while the chat follows a turn it has no stream for. */
export const FOLLOW_MS = 2_000;

/** Still being answered: the composer waits, and the chat shows what the agent is doing. */
export function writing(turn: LiveTurn): boolean {
  return turn.phase === "sending" || turn.phase === "streaming" || turn.phase === "lost";
}

/** The turn after one more event from its stream. */
export function withEvent(turn: LiveTurn, e: AiStreamEvent): LiveTurn {
  switch (e.event) {
    case "status":
      return { ...turn, phase: "streaming", status: e.data.text };
    case "text": {
      const parts = [...turn.parts];
      const last = parts[parts.length - 1];
      if (last?.kind === "text") parts[parts.length - 1] = { kind: "text", text: last.text + e.data.delta };
      else parts.push({ kind: "text", text: e.data.delta });
      return { ...turn, phase: "streaming", status: null, parts };
    }
    case "block":
      return { ...turn, phase: "streaming", parts: [...turn.parts, { kind: "block", block: e.data }] };
    case "error":
      return { ...turn, error: e.data };
    case "done":
      return { ...turn, status: null, done: e.data, phase: turn.error || e.data.outcome !== "ok" ? "failed" : "done" };
  }
}

/** Whether the turn ended without a stored row to replace it (refused before it began, or not written). */
export function unstored(turn: LiveTurn): boolean {
  return (turn.phase === "failed" || turn.phase === "done") && turn.done?.turn_id == null;
}

/** The server's saved progress, as a turn the chat shows like its own. */
export function fromPending(conversationId: number, pending: AiPendingTurn, desk: LiveTurn["desk"]): LiveTurn {
  return {
    key: -1,
    conversationId,
    message: pending.message,
    parts: pending.parts,
    status: pending.status,
    phase: "streaming",
    error: null,
    done: null,
    lostAt: null,
    desk,
  };
}

export interface Shown {
  /** The turn under the stored ones; null for none. */
  turn: LiveTurn | null;
  /** Read the conversation again every FOLLOW_MS: the turn runs with no stream here. */
  follow: boolean;
  /** The page's own turn can go: the conversation holds it now. */
  settled: boolean;
}

/**
 * What the chat shows for the turn running (or just run) in a conversation, from the page's own
 * turn (`live`), the conversation as last read and when it was read (`readAt`, ms):
 *
 * - the page's own stream while it runs, and once finished until the stored copy arrives;
 * - else the conversation's `pending` (a lost stream, or a turn this page never streamed),
 *   followed until the turn is written;
 * - a lost stream with no `pending` yet: the page's own copy, followed, until a read made after
 *   the loss shows no running turn (the turn is written by then);
 * - a send refused as busy (another tab or device has a turn running) gives way to that turn's
 *   `pending` once the conversation is read again, and is dropped. Other refusals (budget,
 *   invite) stay, with their reason.
 *
 * `readAt` is when the read that gave `conversation` started (`readStartOf`): only a read begun
 * after the stream was lost can say its turn is done.
 */
export function shownTurn(live: LiveTurn | null, conversation: AiConversation | undefined, readAt: number): Shown {
  const pending = conversation?.pending ?? null;
  if (live && live.phase !== "lost") {
    if (conversation && pending && live.phase === "failed" && live.error?.code === "AI_CONVERSATION_BUSY") {
      return { turn: fromPending(conversation.id, pending, live.desk), follow: true, settled: true };
    }
    const id = live.done?.turn_id;
    const stored = id != null && !!conversation?.history.some((t) => t.id === id);
    return stored ? { turn: null, follow: false, settled: true } : { turn: live, follow: false, settled: false };
  }
  if (conversation && pending) {
    return { turn: fromPending(conversation.id, pending, live?.desk ?? "ai"), follow: true, settled: false };
  }
  if (live) {
    if (conversation && live.lostAt != null && readAt > live.lostAt) return { turn: null, follow: false, settled: true };
    return { turn: live, follow: true, settled: false };
  }
  return { turn: null, follow: false, settled: false };
}

// ---- when a conversation was read

/**
 * When the read that gave each conversation snapshot started (ms). The query cache also holds
 * copies the page wrote itself (an optimistic vote, its rollback, a new conversation): those
 * carry no read, or the read of the copy they restore, so they never settle a lost turn.
 */
const readStarts = new WeakMap<object, number>();

/** `conversation` as read by a request that started at `startedAt`. */
export function markRead<T extends object>(conversation: T, startedAt: number): T {
  readStarts.set(conversation, startedAt);
  return conversation;
}

/** When the read that gave `conversation` started; 0 for a copy no read gave. */
export function readStartOf(conversation: AiConversation | undefined): number {
  return conversation ? (readStarts.get(conversation) ?? 0) : 0;
}

/**
 * The query's structural sharing, keeping the read: a read that finds the conversation unchanged
 * hands its start to the snapshot the cache keeps.
 */
export function shareRead(previous: unknown, next: unknown): unknown {
  const out = replaceEqualDeep(previous, next);
  const at = next !== null && typeof next === "object" ? readStarts.get(next) : undefined;
  if (at != null && out !== null && typeof out === "object") readStarts.set(out, at);
  return out;
}

/**
 * `conversation` with one answer's vote set. The page's vote and its undo both write this over the
 * conversation as it is now, never over an older copy, so a running turn (`pending`) or a turn
 * written meanwhile stays in view.
 */
export function withFeedback(conversation: AiConversation, turnId: number, feedback: AiConversation["history"][number]["feedback"]): AiConversation {
  return { ...conversation, history: conversation.history.map((t) => (t.id === turnId ? { ...t, feedback } : t)) };
}

// Votes on answers in flight, counted across every conversation (keyed by turn id), and the
// conversations they were cast in, each read again once none is left in flight
const voteSaves = new VerdictSaves();
const votedIn = new Map<string, QueryKey>();

/**
 * The vote mutation on the conversation cached at `key`: shown at once; a save that fails puts the
 * answer's vote back only while it is still the newest vote on that answer, so Up then Down, with
 * Up failing last, keeps Down. Once no vote is in flight anywhere, every conversation voted in is
 * read again, so the stored turns settle which vote was kept.
 */
export function voteOptions(client: QueryClient, key: QueryKey | null, send: (turnId: number, feedback: AiFeedback | null) => Promise<unknown>) {
  return {
    mutationFn: ({ turnId, feedback }: { turnId: number; feedback: AiFeedback | null }) => send(turnId, feedback),
    onMutate: ({ turnId, feedback }: { turnId: number; feedback: AiFeedback | null }) => {
      const save = voteSaves.start(turnId);
      if (key) votedIn.set(hashKey(key), key);
      const before = key ? client.getQueryData<AiConversation>(key)?.history.find((t) => t.id === turnId) : undefined;
      if (!key || !before) return { save, undo: undefined };
      client.setQueryData<AiConversation>(key, (c) => (c ? withFeedback(c, turnId, feedback) : c));
      return { save, undo: { turnId, feedback: before.feedback } };
    },
    onError: (_err: unknown, { turnId }: { turnId: number }, ctx: { save: number; undo?: { turnId: number; feedback: AiFeedback | null } } | undefined) => {
      // Only the vote goes back: the conversation as read since (a turn running in another tab) stays
      const undo = ctx?.undo;
      if (!key || !ctx || !undo || !voteSaves.isNewest(turnId, ctx.save)) return;
      client.setQueryData<AiConversation>(key, (c) => (c ? withFeedback(c, undo.turnId, undo.feedback) : c));
    },
    onSettled: () => {
      // Reading sooner could show an earlier vote over a newer one still on its way. Every
      // conversation voted in is read, not only this one: the last vote to end may be elsewhere
      if (!voteSaves.settle()) return;
      for (const k of votedIn.values()) void client.invalidateQueries({ queryKey: k });
      votedIn.clear();
    },
  };
}
