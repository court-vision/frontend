"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { holdInOneTab } from "@cv/core/platform/tab-lock";
import type { EspnDraftSync, SendResult } from "@cv/core/hooks/useEspnDraftSync";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { holdsEspnSeat } from "@cv/core/lib/draft-dime";
import { afterSend, ASK_AGAIN_MS, askAgain, freshMemory, lastWord, seatMove, seatTrouble, type SeatMove, type SentBy } from "@cv/core/lib/draft-seat";
import type { SyncState } from "@cv/core/lib/espn-draft/sync-state";
import type { DimeDraftRoom, DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";

/** How long one read of whose seat it is may take: less once the clock is nearly out. */
const ANSWER_MS = { most: 8_000, least: 2_000 };

/** What `asked` answers within `ms`, or null. */
async function within<T>(asked: Promise<T | null>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const none = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)));
  return Promise.race([asked, none]).finally(() => clearTimeout(timer));
}

type OnClock = NonNullable<SyncState["onClock"]>;

export interface DimeSeatInput {
  /** The Draft Tap, for a room that follows an ESPN draft; null where there is none (the demo). */
  sync: EspnDraftSync | null;
  session: DraftSession;
  board: DraftBoardResult | null;
  room: DimeDraftRoom | null;
  /** Dime is choosing now, or is about to be asked. */
  choosing: boolean;
  /** The user is taking the seat back: nothing goes out from here on. */
  leaving: boolean;
  /** ESPN ids of the user's keepers that aren't recorded yet. */
  keepers: ReadonlySet<number>;
  /** Reads Dime's view from the server again, with whose seat it is; null when the server didn't say. */
  readAgain: () => Promise<DimeDraftRoom | null>;
  /** Sends the pick to ESPN and says so. `by` "board": Dime had nobody ready. */
  send: (row: DraftBoardRow, by: SentBy) => Promise<SendResult>;
  /** Nobody could be sent this turn: the user has to pick. */
  onStuck: () => void;
}

export interface DimeSeat {
  /** Dime holds the seat of this ESPN draft. */
  held: boolean;
  /** Why it couldn't draft from this tab right now, in a line. */
  trouble: string | null;
}

/**
 * While Dime holds the seat in a room that follows an ESPN draft, sends its pick when the user is on the
 * clock. `seatMove` decides from what the room shows; this looks again whenever that changes and when a
 * wait is up. One tab of the browser sends (the others would send the same pick again), and right before
 * a pick goes out the seat is read once more, since a pick can't be undone and the user may have taken
 * the seat back on their phone. A server that doesn't answer is asked again until the clock is nearly
 * out; only then the pick goes without a word from it.
 */
export function useDimeSeat(input: DimeSeatInput): DimeSeat {
  const { sync, session, board, room, choosing, leaving, keepers } = input;
  const held = holdsEspnSeat(room) && !leaving;
  const connected = sync?.state.connection === "connected";

  const [here, setHere] = useState(false);
  useEffect(() => {
    if (!held || !connected) return;
    const letGo = holdInOneTab(`cv-dime-seat-${session.id}`, () => setHere(true));
    return () => {
      letGo();
      setHere(false);
    };
  }, [held, connected, session.id]);

  const memory = useRef(freshMemory());
  const sending = useRef(false);
  const stuckAt = useRef<number | null>(null);
  const [, look] = useReducer((n: number) => n + 1, 0);

  // Another room's refusals say nothing about this one's
  useEffect(() => {
    memory.current = freshMemory();
  }, [session.id]);

  /** Whether the same clock still runs, and it is Dime's to pick, as of the last render. */
  const stillOn = useLatestCallback((clock: OnClock) => held && here && sync?.state.onClock?.at === clock.at);
  /** What to do now, as of the last render. `seen`: Dime's view when it was read since. */
  const plan = useLatestCallback((seen: DimeDraftRoom | null = null): SeatMove => {
    const view = seen ?? room;
    if (!sync || !view) return { kind: "none" };
    return seatMove(
      { sync: sync.state, paused: sync.paused, queued: sync.queued, session, room: view, board, choosing, keepers, memory: memory.current },
      Date.now()
    );
  });
  const act = useLatestCallback(async (clock: OnClock) => {
    sending.current = true;
    try {
      const until = lastWord(clock);
      const seen = await within(input.readAgain(), Math.min(ANSWER_MS.most, Math.max(ANSWER_MS.least, until - Date.now())));
      if ((seen && !holdsEspnSeat(seen)) || !stillOn(clock)) return;
      const at = Date.now();
      if (!seen && at < until) {
        memory.current = askAgain(memory.current, clock.turn, at + ASK_AGAIN_MS);
        return;
      }
      // Decided again: while the server answered, Dime may have chosen or a pick been undone
      const move = plan(seen);
      if (move.kind !== "send" || move.row.espn_id == null) return;
      const result = await input.send(move.row, move.by);
      memory.current = afterSend(memory.current, clock.turn, { espnId: move.row.espn_id, by: move.by, at }, result, Date.now());
    } finally {
      sending.current = false;
      look();
    }
  });

  // After every render: all it reads can change what to do, and a look costs nothing
  useEffect(() => {
    const clock = sync?.state.onClock;
    if (!held || !here || !clock || sending.current) return;
    const move = plan();
    if (move.kind === "wait") {
      const timer = setTimeout(look, move.until - Date.now());
      return () => clearTimeout(timer);
    }
    if (move.kind === "send") void act(clock);
    if (move.kind === "stuck" && stuckAt.current !== clock.turn) {
      stuckAt.current = clock.turn;
      input.onStuck();
    }
  });

  const gate = sync?.canDraft;
  const state = sync?.state;
  const trouble = useMemo(() => (held && gate && state ? seatTrouble(gate, state, here) : null), [held, gate, state, here]);
  return { held, trouble };
}
