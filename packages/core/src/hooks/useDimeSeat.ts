"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { holdInOneTab } from "@cv/core/platform/tab-lock";
import type { EspnDraftSync, SendResult } from "@cv/core/hooks/useEspnDraftSync";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { holdsEspnSeat } from "@cv/core/lib/draft-dime";
import { afterSend, freshMemory, seatMove, seatTrouble } from "@cv/core/lib/draft-seat";
import type { DimeDraftRoom, DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";

/** How long the room waits to hear that the seat is still Dime's before it sends anyway. */
const CONFIRM_MS = 2_500;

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
  /** Reads the seat from the server again: false once it isn't Dime's (taken back on another device). */
  stillHeld: () => Promise<boolean>;
  /** Sends the pick to ESPN and says so. `by` "board": Dime had nobody ready. */
  send: (row: DraftBoardRow, by: "dime" | "board") => Promise<SendResult>;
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
 * the seat back on their phone.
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

  /** Whether the turn that began at `clock` is still on, and Dime's to pick in, as of the last render. */
  const stillOn = useLatestCallback((clock: number) => held && here && sync?.state.onClock?.at === clock);
  const act = useLatestCallback(async (row: DraftBoardRow, by: "dime" | "board", clock: number) => {
    if (row.espn_id == null) return;
    sending.current = true;
    try {
      const timer = { id: undefined as ReturnType<typeof setTimeout> | undefined };
      const noAnswer = new Promise<boolean>((resolve) => (timer.id = setTimeout(() => resolve(true), CONFIRM_MS)));
      const yes = await Promise.race([input.stillHeld(), noAnswer]).finally(() => clearTimeout(timer.id));
      if (!yes || !stillOn(clock)) return;
      const result = await input.send(row, by);
      memory.current = afterSend(memory.current, clock, row.espn_id, result, Date.now());
    } finally {
      sending.current = false;
      look();
    }
  });

  // After every render: all it reads can change what to do, and a look costs nothing
  useEffect(() => {
    if (!held || !here || !sync || !room || sending.current) return;
    const now = Date.now();
    const move = seatMove(
      { sync: sync.state, paused: sync.paused, queued: sync.queued, session, room, board, choosing, keepers, memory: memory.current },
      now
    );
    const clock = sync.state.onClock?.at ?? 0;
    if (move.kind === "wait") {
      const timer = setTimeout(look, move.until - now);
      return () => clearTimeout(timer);
    }
    if (move.kind === "send") void act(move.row, move.by, clock);
    if (move.kind === "stuck" && stuckAt.current !== clock) {
      stuckAt.current = clock;
      input.onStuck();
    }
  });

  const gate = sync?.canDraft;
  const state = sync?.state;
  const trouble = useMemo(() => (held && gate && state ? seatTrouble(gate, state, here) : null), [held, gate, state, here]);
  return { held, trouble };
}
