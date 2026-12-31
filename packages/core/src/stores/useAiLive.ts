import { create } from "zustand";
import { unstored, type LiveTurn } from "@cv/core/lib/ai-live";

interface AiLive {
  /** The signed-in user the turns belong to. */
  owner: string | null;
  /** The page's own turns, by conversation: at most one each (the server runs one at a time). */
  turns: Record<number, LiveTurn>;
  /** A new turn, in place of any earlier one of its conversation. */
  put: (turn: LiveTurn) => void;
  /** A change to a turn, only while it is still the one its conversation shows (`key`). */
  update: (conversationId: number, key: number, fn: (turn: LiveTurn) => LiveTurn) => void;
  clear: (conversationId: number) => void;
  /** Drop the turns that ended with no stored row (a refusal): they are shown only where they were sent. */
  dropUnstored: () => void;
  /** Another account signed in (or none): the last one's turns go, and their streams stop. */
  own: (owner: string | null) => void;
}

/** The streams of the turns in the store, by key, so a change of account can stop them. */
const streams = new Map<number, AbortController>();
let lastKey = 0;

export function nextKey(): number {
  lastKey += 1;
  return lastKey;
}

export function holdStream(key: number, controller: AbortController): void {
  streams.set(key, controller);
}

export function releaseStream(key: number): void {
  streams.delete(key);
}

/**
 * Dime's turns while they run, kept outside the desk that sent them: leaving the AI desk (or a draft
 * room) for another desk leaves the stream running, and coming back finds it (lib/ai-live.ts). Never
 * stored: a reload drops it, and the chat then follows the server's saved progress instead.
 */
export const useAiLive = create<AiLive>()((set, get) => ({
  owner: null,
  turns: {},
  put: (turn) => set((s) => ({ turns: { ...s.turns, [turn.conversationId]: turn } })),
  update: (conversationId, key, fn) =>
    set((s) => {
      const turn = s.turns[conversationId];
      return turn && turn.key === key ? { turns: { ...s.turns, [conversationId]: fn(turn) } } : s;
    }),
  clear: (conversationId) =>
    set((s) => {
      if (!(conversationId in s.turns)) return s;
      const turns = { ...s.turns };
      delete turns[conversationId];
      return { turns };
    }),
  dropUnstored: () =>
    set((s) => {
      const kept = Object.values(s.turns).filter((t) => !unstored(t));
      return kept.length === Object.keys(s.turns).length
        ? s
        : { turns: Object.fromEntries(kept.map((t) => [t.conversationId, t])) };
    }),
  own: (owner) => {
    if (get().owner === owner) return;
    for (const controller of streams.values()) controller.abort();
    streams.clear();
    set({ owner, turns: {} });
  },
}));

/** The AI desk's turn to come back to: the newest it sent that the chat hasn't shown settled. */
export function turnToReopen(state: Pick<AiLive, "owner" | "turns">, owner: string | null | undefined): number | null {
  if (owner == null || state.owner !== owner) return null;
  const mine = Object.values(state.turns).filter((t) => t.desk === "ai" && !unstored(t));
  if (mine.length === 0) return null;
  return mine.reduce((a, b) => (b.key > a.key ? b : a)).conversationId;
}
