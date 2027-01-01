import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { draftKeys } from "@cv/core/hooks/useDrafts";
import { useDimeDraftQuery, useDimeSeatSwitch, useReadAsDimePicks, useReadDimeAsRoomChanges } from "@cv/core/hooks/useDimeDraft";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { userMessage } from "@cv/core/lib/api-error";
import { dimePickFor, holdsEspnSeat, seatBusy, settled } from "@cv/core/lib/draft-dime";
import { mockAdvanceToast, mockMyTurnBlocker } from "@cv/core/lib/draft-mock";
import { lastPick } from "@cv/core/lib/draft-roster";
import { followsEspnDraft, undoBlocker } from "@cv/core/lib/draft-undo";
import { toast } from "@cv/core/platform/toast";
import type { DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";
import type { RoomModel } from "./model";
import { inOrder, isMyTurn, lastMade, othersNext, pickToMake, topCall, undrafted } from "./tables";
import { sessionAt } from "./wall";

/** The other seats' picks come in this far apart, and all of them within the second. */
const [STEP_MS, ALL_MS] = [350, 4_000];
/** A room that follows ESPN is read again this often while it is on the screen. */
const FOLLOW_MS = 5_000;
const UNREAD = "The draft couldn't be read again.";

export interface PlayAsk {
  /** The room is on the screen: its clock runs, and the other seats go on. */
  seen: boolean;
  /** Your clock in a mock, in seconds; null for none. */
  seconds: number | null;
  /** This phone can change the room. */
  mayMove: boolean;
}

export interface RoomPlay {
  /** The draft as it is shown: while the other seats' picks come in, not all of them are in it yet. */
  session: DraftSession;
  board: DraftBoardResult | null;
  /** Whoever can still be drafted, in the board's order. */
  rows: DraftBoardRow[];
  /** The other seats are picking. */
  running: boolean;
  /** Why nobody picks: they stopped, or the room couldn't be read again. */
  stuck: string | null;
  goOn: () => void;
  /** What is left of your clock. */
  left: number | null;
  /** Yours, or in a draft entered by hand whoever is up. */
  draft: (row: DraftBoardRow) => Promise<boolean>;
  drafting: boolean;
  /** Null where there is nothing to take back, or it isn't the room's to take back. */
  undo: (() => void) | null;
  /** It follows ESPN's own draft room, where the picks are made. */
  follows: boolean;
  dime: {
    /** Dime drafts from your seat. */
    holds: boolean;
    /** The seat can be handed to it in this room. */
    can: boolean;
    /** Whom it would take next. */
    next: string | null;
    set: (on: boolean) => void;
    setting: boolean;
  };
}

/**
 * A draft room as it is played on a phone. In a mock the other seats pick by themselves until it is your turn, one after
 * the other on the screen though the server makes them in one go. Your clock is the phone's own, and when it runs out the
 * board's first player is drafted. A room that follows ESPN is only read.
 */
export function useRoomPlay(model: RoomModel, whole: DraftSession, { seen, seconds, mayMove }: PlayAsk): RoomPlay {
  const { board } = model;
  const session = useMemo(() => inOrder(whole), [whole]);
  const follows = followsEspnDraft(session) || session.kind === "live";

  // ---- Dime in your seat ----
  const query = useDimeDraftQuery(session.id, !model.demo && seen);
  const dimeRoom = query.data?.available ? query.data : null;
  useReadAsDimePicks(session.id, dimeRoom);
  useReadDimeAsRoomChanges(query, session);
  const seat = useDimeSeatSwitch(session.id);
  const inMock = seatBusy(dimeRoom);
  const holds = inMock || holdsEspnSeat(dimeRoom);
  const next = useMemo(() => (holds ? (dimePickFor(dimeRoom, session)?.name ?? null) : null), [holds, dimeRoom, session]);

  // ---- a room that follows ESPN ----
  const queryClient = useQueryClient();
  const following = seen && !model.demo && session.status === "active" && follows;
  useEffect(() => {
    if (!following) return;
    const read = setInterval(() => void queryClient.invalidateQueries({ queryKey: draftKeys.detail(session.id) }), FOLLOW_MS);
    return () => clearInterval(read);
  }, [following, queryClient, session.id]);
  const count = useRef(session.pick_count);
  useEffect(() => {
    if (count.current === session.pick_count) return;
    count.current = session.pick_count;
    if (follows) void queryClient.invalidateQueries({ queryKey: draftKeys.board(session.id) });
  }, [follows, session.pick_count, session.id, queryClient]);

  // ---- the other seats' picks, one by one ----
  const [show, setShow] = useState<{ upTo: number; last: number | null; step: number; board: DraftBoardResult | null } | null>(null);
  const [stuck, setStuck] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const busy = useRef(false);
  const known = model.demo || settled(session);
  // The last read failed, so the room may have moved on
  const unread = model.status === "error";
  const shown = useMemo(
    // Until the server has a pick of yours, its session still says that you are up
    () => (show ? sessionAt(session, show.upTo) : known ? session : sessionAt(session, lastMade(session.picks))),
    [show, known, session]
  );
  const plays = mayMove && !follows && !inMock && mockMyTurnBlocker(session) === null;

  const advance = useLatestCallback(async (from: number) => {
    setStuck(null);
    setShow({ upTo: from - 1, last: null, step: STEP_MS, board });
    try {
      const result = await model.advance("my_turn");
      const last = Math.max(from - 1, lastMade(result.session.picks));
      setShow((s) => s && { ...s, last, step: Math.min(STEP_MS, ALL_MS / Math.max(1, last - from + 1)) });
      const stopped = result.stopped_reason === "pool_exhausted" || result.stopped_reason === "cap_blocked";
      // With no pick made they would be asked again at once, without end
      if (stopped || (result.picks_made === 0 && othersNext(result.session))) setStuck(mockAdvanceToast(result).description);
    } catch (error) {
      busy.current = false;
      setShow(null);
      setStuck(userMessage(error, "The other seats couldn't pick."));
    }
  });
  useEffect(() => {
    if (!show || show.last == null) return;
    if (show.upTo >= show.last) {
      busy.current = false;
      setShow(null);
      return;
    }
    const timer = setTimeout(() => setShow((s) => s && { ...s, upTo: s.upTo + 1 }), show.step);
    return () => clearTimeout(timer);
  }, [show]);
  const start = useLatestCallback((from: number) => {
    if (busy.current) return;
    busy.current = true;
    void advance(from);
  });

  // They go on by themselves whenever it isn't your turn: as the room opens, and after your pick
  const undoing = model.undoing;
  const others = othersNext(session);
  const due = seen && plays && known && !unread && !reading && !model.picking && !undoing && !stuck && !show && others;
  useEffect(() => {
    if (due) start(session.next_overall_pick);
  }, [due, start, session.next_overall_pick]);
  // Only the answer was lost: the room, read again, says that they did pick
  const over = stuck != null && known && !unread && !others;
  useEffect(() => {
    if (over) setStuck(null);
  }, [over]);
  const goOn = useCallback(() => {
    setStuck(null);
    model.refetch();
  }, [model]);

  // Back on the screen: the draft may have gone on meanwhile on the website, and Dime may have the seat there
  const wasSeen = useRef(seen);
  const readAgain = useLatestCallback(async () => {
    if (model.demo) return;
    const seatRead = query.refetch();
    // What is under way reads the room itself
    if (busy.current || model.picking || undoing) return;
    setReading(true);
    void queryClient.invalidateQueries({ queryKey: draftKeys.board(session.id) });
    await Promise.all([queryClient.invalidateQueries({ queryKey: draftKeys.detail(session.id) }), seatRead]);
    setReading(false);
  });
  useEffect(() => {
    if (seen && !wasSeen.current) void readAgain();
    wasSeen.current = seen;
  }, [seen, readAgain]);

  // ---- picks ----
  const draft = useLatestCallback(async (row: DraftBoardRow): Promise<boolean> => {
    if (busy.current || model.picking || undoing || reading || follows) return false;
    if (unread) {
      toast.error(UNREAD);
      return false;
    }
    const mine = isMyTurn(shown);
    if (session.kind === "mock" && !mine) return false;
    if (mine && row.cap_blocked) {
      toast.error(`${row.name} would break your ${row.primary_position ?? "position"} cap`);
      return false;
    }
    const number = pickToMake(shown);
    const last = lastMade(shown.picks);
    busy.current = true;
    try {
      await model.pick({ player_id: row.player_id, espn_player_id: row.espn_id, player_name: row.name, by_me: mine, source: "manual", overall_pick: number, bid: null });
    } catch {
      // The model has said why
      busy.current = false;
      return false;
    }
    busy.current = false;
    if (plays && number > last && number < (session.total_picks ?? 0)) start(number + 1);
    return true;
  });

  const [clock, setClock] = useState<{ turn: number; left: number } | null>(null);
  const back = session.kind === "mock" ? lastPick(session.picks.filter((p) => p.by_me && p.source !== "keeper")) : lastPick(session.picks.filter((p) => p.source !== "keeper"));
  const canUndo = mayMove && !follows && !holds && back != null && !show && !model.picking && !undoing && !reading && undoBlocker(session, back) === null;
  const undo = useCallback(() => {
    if (!back) return;
    setClock(null);
    setStuck(null);
    void model.undo(back.overall_pick, session.kind === "mock").catch(() => undefined);
  }, [back, model, session.kind]);

  // ---- who is left ----
  const read = show ? show.board : board;
  const rows = useMemo(() => undrafted(read?.rows ?? [], shown), [read, shown]);

  // ---- your clock ----
  const turn = plays && !show && known && !unread && !undoing && isMyTurn(session) ? session.my_next_pick : null;
  const left = turn == null || !seconds ? null : clock?.turn === turn ? clock.left : seconds;
  const call = useMemo(() => (turn != null ? topCall(rows) : null), [turn, rows]);
  const timeUp = useLatestCallback(async (row: DraftBoardRow) => {
    if (await draft(row)) toast.message(`Time ran out: ${row.name} is yours`);
    else if (seconds && turn != null) setClock({ turn, left: seconds });
  });
  const picking = model.picking;
  useEffect(() => {
    if (left == null || turn == null || !seen || picking) return;
    if (left <= 0) {
      if (call) void timeUp(call);
      return;
    }
    const tick = setTimeout(() => setClock({ turn, left: left - 1 }), 1_000);
    return () => clearTimeout(tick);
  }, [left, turn, seen, picking, call, timeUp]);

  // An undo that ended on the same turn, or a room left and opened again, starts it anew
  useEffect(() => {
    if (turn == null) setClock(null);
  }, [turn]);

  return {
    session: shown,
    board: read,
    rows,
    running: show != null,
    stuck: unread ? UNREAD : stuck,
    goOn,
    left,
    draft,
    drafting: picking || undoing || reading,
    undo: canUndo ? undo : null,
    follows,
    dime: {
      holds,
      can: dimeRoom != null && dimeRoom.can_seat === true && dimeRoom.seat.state === "off",
      next,
      set: seat.set,
      setting: seat.setting,
    },
  };
}
