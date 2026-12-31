/**
 * Dime's seat in an ESPN draft: what the room sends, and when. A pick can't be undone, so most of this
 * is about when it holds back, and the rest about never letting ESPN's clock run out.
 */
import { describe, expect, test } from "bun:test";
import { afterSend, askAgain, freshMemory, lastCall, lastWord, MAX_SENDS, RETRY_MS, seatMove, seatTrouble, type SeatView } from "@cv/core/lib/draft-seat";
import { initialState, type SyncEffect, type SyncState } from "@cv/core/lib/espn-draft/sync-state";
import type { DimeDraftNote, DimeDraftRoom, DraftBoardResult, DraftBoardRow, DraftSession } from "@cv/core/types/draft";

const START = 1_000_000;
const CLOCK = 60_000;
const ME = 5;

/** The room on the user's clock, ready to send. */
const espn = (over: Partial<SyncState> = {}): SyncState => ({
  ...initialState(),
  connection: "connected",
  capabilities: ["read", "write"],
  room: { tab: 1, leagueId: 9, transport: "ws", openedAt: 0, closed: false },
  myTeamId: ME,
  initSeen: true,
  reconciled: "ok",
  draftState: 1,
  onClock: { teamId: ME, msRemaining: CLOCK, at: START, turn: START },
  ...over,
});

/** Players 1 to 6, ESPN ids 101 to 106, in the board's order. */
const row = (id: number, over: Partial<DraftBoardRow> = {}) =>
  ({ player_id: id, espn_id: 100 + id, name: `Mock 00${id}`, board_rank: id, cap_blocked: false, ...over }) as DraftBoardRow;
const board = (rows = [1, 2, 3, 4, 5, 6].map((id) => row(id)), calls = [2, 3]) =>
  ({ rows, recommendations: calls.map((player_id) => ({ player_id })) }) as unknown as DraftBoardResult;

const pick = (player_id: number, over: object = {}) =>
  ({ overall_pick: 10 - player_id, player_id, espn_player_id: 100 + player_id, created_at: "2026-12-31T12:00:00Z", ...over }) as unknown as DraftSession["picks"][number];
const session = (over: Partial<DraftSession> = {}) => ({ status: "active", my_next_pick: 10, picks_until_my_turn: 0, picks: [], ...over }) as DraftSession;

const chose = (player_id: number, for_pick = 10) =>
  ({ id: 1, kind: "pick", seat: false, state: "done", reason: null, for_pick, pick: { player_id, name: "x", position: "C", team: null, reason: null } }) as unknown as DimeDraftNote;
const dime = (notes: DimeDraftNote[] = [chose(4)]) =>
  ({ available: true, lead: 2, running: null, seat: { state: "drafting", reason: null, live: true, espn: true }, notes }) as unknown as DimeDraftRoom;

const view = (over: Partial<SeatView> = {}): SeatView => ({
  sync: espn(),
  paused: false,
  queued: [],
  session: session(),
  room: dime(),
  board: board(),
  choosing: false,
  keepers: new Set(),
  memory: freshMemory(),
  ...over,
});
const at = (seconds: number) => START + seconds * 1000;
const sent = (move: ReturnType<typeof seatMove>) => (move.kind === "send" ? [move.row.player_id, move.by] : move.kind);
const LAST = lastCall({ teamId: ME, msRemaining: CLOCK, at: START, turn: START });

describe("the user on the clock", () => {
  test("Dime's pick goes at once", () => {
    expect(sent(seatMove(view(), at(0)))).toEqual([4, "dime"]);
  });

  test("nothing goes while it is somebody else's turn, or the room can't send", () => {
    expect(seatMove(view({ sync: espn({ onClock: null }) }), at(0)).kind).toBe("none");
    expect(seatMove(view({ sync: espn({ onClock: { teamId: 2, msRemaining: CLOCK, at: START, turn: START } }) }), at(0)).kind).toBe("none");
    expect(seatMove(view({ sync: espn({ capabilities: ["read"] }) }), at(0)).kind).toBe("none");
    expect(seatMove(view({ sync: espn({ draftState: 3 }) }), at(0)).kind).toBe("none");
    expect(seatMove(view({ sync: espn({ pending: { playerId: 104, requestId: "r", since: START } }) }), at(0)).kind).toBe("none");
    expect(seatMove(view({ paused: true }), at(0)).kind).toBe("none");
    expect(seatMove(view({ session: session({ status: "completed" }) }), at(0)).kind).toBe("none");
  });

  test("nor on a clock from a while ago", () => {
    expect(seatMove(view(), at(70)).kind).toBe("none");
  });
});

describe("holding back while there is time", () => {
  const heard: SyncEffect[] = [{ kind: "pick", espnPlayerId: 104, teamId: 2, bid: null, live: true }];

  test("waits for the picks it has heard of to be recorded, and for the session to be read again", () => {
    expect(seatMove(view({ queued: heard }), at(1))).toEqual({ kind: "wait", until: LAST });
    expect(seatMove(view({ sync: espn({ reconciled: "pending" }) }), at(1)).kind).toBe("wait");
    expect(seatMove(view({ session: session({ picks: [pick(9, { created_at: null })] }) }), at(1)).kind).toBe("wait");
    expect(seatMove(view({ board: null }), at(1)).kind).toBe("wait");
  });

  test("waits while the session lacks the last pick ESPN made: another tab recorded it, and this one's row was taken back", () => {
    // Pick 9 was the user's own a moment ago; without it in the session, its player looks free
    const behind = view({ sync: espn({ front: 10 }), session: session({ picks: [pick(2, { overall_pick: 8 })] }) });
    expect(seatMove(behind, at(1))).toEqual({ kind: "wait", until: LAST });
    expect(sent(seatMove({ ...behind, session: session({ picks: [pick(2, { overall_pick: 8 }), pick(1, { overall_pick: 9 })] }) }, at(1)))).toEqual([4, "dime"]);
    // The first pick of the draft has none before it
    expect(sent(seatMove(view({ sync: espn({ front: 1 }) }), at(1)))).toEqual([4, "dime"]);
    // Never read again: near the end he goes all the same
    expect(sent(seatMove(behind, LAST))).toEqual([4, "dime"]);
  });

  test("a server that doesn't say whose seat it is: asks again, and by the last word still has time to send", () => {
    const waiting = askAgain(freshMemory(), START, at(5));
    expect(seatMove(view({ memory: waiting }), at(4))).toEqual({ kind: "wait", until: at(5) });
    expect(sent(seatMove(view({ memory: waiting }), at(5)))).toEqual([4, "dime"]);
    // It keeps what the turn has tried
    const once = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(0) }, { outcome: "timeout" }, at(10));
    expect(askAgain(once, START, at(12)).turn).toEqual({ ...once.turn!, notBefore: at(12) });
    expect(lastWord({ teamId: ME, msRemaining: CLOCK, at: START, turn: START })).toBe(at(52));
  });

  test("waits for Dime while it is choosing, and takes the board's call once it won't", () => {
    expect(seatMove(view({ room: dime([]), choosing: true }), at(1))).toEqual({ kind: "wait", until: LAST });
    expect(sent(seatMove(view({ room: dime([]) }), at(1)))).toEqual([2, "board"]);
  });

  test("near the end the best it knows goes", () => {
    expect(LAST).toBe(at(48));
    expect(sent(seatMove(view({ room: dime([]), choosing: true }), LAST))).toEqual([2, "board"]);
    expect(sent(seatMove(view({ sync: espn({ reconciled: "pending" }) }), LAST))).toEqual([4, "dime"]);
    // A pick it has only heard of counts as made
    expect(sent(seatMove(view({ queued: heard }), LAST))).toEqual([2, "board"]);
    expect(seatMove(view({ board: null }), LAST).kind).toBe("stuck");
  });

  test("a short clock keeps two thirds for Dime", () => {
    expect(lastCall({ teamId: ME, msRemaining: 30_000, at: START, turn: START })).toBe(at(20));
  });
});

describe("whom it sends", () => {
  test("Dime's player gone, blocked by a cap or without an ESPN id: the board's first call that can be drafted", () => {
    expect(sent(seatMove(view({ session: session({ picks: [pick(4)] }) }), at(1)))).toEqual([2, "board"]);
    expect(sent(seatMove(view({ board: board([row(2), row(3), row(4, { cap_blocked: true })]) }), at(1)))).toEqual([2, "board"]);
    expect(sent(seatMove(view({ board: board([row(2, { espn_id: null }), row(3), row(4, { espn_id: null })]) }), at(1)))).toEqual([3, "board"]);
  });

  test("Dime's player missing from the board, though nobody drafted him: waits for the board to be read after an undo", () => {
    const behind = view({ board: board([row(2), row(3)]) });
    expect(seatMove(behind, at(1))).toEqual({ kind: "wait", until: LAST });
    expect(sent(seatMove(behind, LAST))).toEqual([2, "board"]);
  });

  test("never one of the user's keepers, nor a player ESPN already refused", () => {
    expect(sent(seatMove(view({ keepers: new Set([104, 102]) }), at(1)))).toEqual([3, "board"]);
    expect(sent(seatMove(view({ memory: { ...freshMemory(), passed: new Set([104]) } }), at(1)))).toEqual([2, "board"]);
  });

  test("past the board's calls it goes down the board, and says so when nobody is left", () => {
    const memory = { ...freshMemory(), passed: new Set([104, 102, 103]) };
    expect(sent(seatMove(view({ memory }), at(1)))).toEqual([1, "board"]);
    expect(seatMove(view({ board: board([]) }), LAST).kind).toBe("stuck");
  });

  test("a choice for another pick isn't this one's", () => {
    expect(sent(seatMove(view({ room: dime([chose(4, 3)]) }), at(1)))).toEqual([2, "board"]);
  });
});

describe("after a send", () => {
  const next = (memory: ReturnType<typeof freshMemory>, seconds: number) => sent(seatMove(view({ memory }), at(seconds)));

  test("a player ESPN refuses is passed over at once", () => {
    const refused = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, { outcome: "failed", reason: "espn-error", detail: "Invalid Selection." }, at(1));
    expect(next(refused, 1)).toEqual([2, "board"]);
    const taken = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, { outcome: "failed", reason: "taken", detail: null }, at(1));
    expect(next(taken, 1)).toEqual([2, "board"]);
  });

  test("a refusal about the turn or the connection sends him again a little later", () => {
    for (const result of [
      { outcome: "failed", reason: "espn-error", detail: "Invalid selection team (1); team 3 is currently on the clock" },
      { outcome: "failed", reason: "no-socket", detail: null },
      { outcome: "refused", reason: "not-on-clock" },
    ] as const) {
      const memory = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, result, at(1));
      expect(seatMove(view({ memory }), at(1))).toEqual({ kind: "wait", until: at(1) + RETRY_MS });
      expect(next(memory, 3)).toEqual([4, "dime"]);
    }
  });

  test("no answer about him while ESPN talks: the same player once more, then somebody else", () => {
    const heard = (memory: ReturnType<typeof freshMemory>, seconds: number) =>
      sent(seatMove(view({ memory, sync: espn({ lastFrameAt: at(seconds - 1) }) }), at(seconds)));
    const once = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, { outcome: "timeout" }, at(11));
    expect(heard(once, 11)).toEqual([4, "dime"]);
    const twice = afterSend(once, START, { espnId: 104, by: "dime", at: at(11) }, { outcome: "timeout" }, at(21));
    expect(heard(twice, 21)).toEqual([2, "board"]);
    // Nor does it come back to him once somebody else went
    const other = afterSend(twice, START, { espnId: 102, by: "board", at: at(21) }, { outcome: "timeout" }, at(31));
    expect(heard(other, 31)).toEqual([2, "board"]);
    expect(other.passed.has(104)).toBe(true);
  });

  test("ESPN silent since a send may have him already: nobody but him goes, or it would be the user's next pick", () => {
    const quiet = (memory: ReturnType<typeof freshMemory>, now: number, notes = [chose(4)]) =>
      seatMove(view({ memory, room: dime(notes), sync: espn({ lastFrameAt: at(0) }) }), now);
    const once = afterSend(freshMemory(), START, { espnId: 102, by: "board", at: at(1) }, { outcome: "timeout" }, at(11));
    // Dime has chosen since the board's call went: he waits for ESPN's word on that one
    expect(sent(quiet(once, at(11)))).toEqual([2, "board"]);
    const twice = afterSend(once, START, { espnId: 102, by: "board", at: at(11) }, { outcome: "timeout" }, at(21));
    expect(quiet(twice, at(21))).toEqual({ kind: "wait", until: LAST });
    expect(sent(quiet(twice, LAST))).toEqual([2, "board"]);
    // A word between the two sends says nothing of the second
    expect(seatMove(view({ memory: twice, sync: espn({ lastFrameAt: at(5) }) }), at(21)).kind).toBe("wait");
  });

  test("a player the user sent by hand and ESPN didn't answer about goes again, not Dime's", () => {
    const byHand = (over: object = {}) => ({ requestId: "r", playerId: 103, outcome: "timeout", reason: "timeout", detail: null, sentAt: at(2), at: at(12), ...over }) as SyncState["lastSend"];
    const move = (now: number, lastSend = byHand(), over: Partial<SyncState> = {}, memory = freshMemory()) =>
      seatMove(view({ memory, sync: espn({ lastSend, lastFrameAt: at(1), ...over }) }), now);
    expect(sent(move(at(12)))).toEqual([3, "user"]);
    // Dime's tab sent him again, and ESPN is still silent: nobody goes
    const again = afterSend(freshMemory(), START, { espnId: 103, by: "user", at: at(12) }, { outcome: "timeout" }, at(22));
    expect(sent(move(at(22), byHand({ sentAt: at(12) }), {}, again))).toEqual([3, "user"]);
    const twice = afterSend(again, START, { espnId: 103, by: "user", at: at(22) }, { outcome: "timeout" }, at(32));
    expect(move(at(32), byHand({ sentAt: at(22) }), {}, twice)).toEqual({ kind: "wait", until: LAST });
    // ESPN talks, but not of him
    expect(sent(move(at(32), byHand({ sentAt: at(22) }), { lastFrameAt: at(30) }, twice))).toEqual([4, "dime"]);
    // One of an earlier turn, or one that ESPN did answer, says nothing here
    expect(sent(move(at(1), byHand({ sentAt: at(-30) })))).toEqual([4, "dime"]);
    expect(sent(move(at(12), byHand({ outcome: "failed", reason: "taken" })))).toEqual([4, "dime"]);
  });

  test("a pause moves the clock and not the turn: what was tried in it still counts", () => {
    let memory = freshMemory();
    for (let i = 0; i < MAX_SENDS; i++) memory = afterSend(memory, START, { espnId: 104, by: "dime", at: at(0) }, { outcome: "failed", reason: "no-socket", detail: null }, at(0));
    const goneOn = espn({ onClock: { teamId: ME, msRemaining: 40_000, at: at(300), turn: START } });
    expect(seatMove(view({ memory, sync: goneOn }), at(301)).kind).toBe("stuck");
  });

  test("a paused draft takes nobody: who was sent before it went on goes again, and nobody else", () => {
    const once = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, { outcome: "timeout" }, at(11));
    const twice = afterSend(once, START, { espnId: 104, by: "dime", at: at(11) }, { outcome: "timeout" }, at(21));
    // The pause and the resume are words from ESPN, though not of him
    const goneOn = (heard: number) => espn({ lastFrameAt: at(heard), onClock: { teamId: ME, msRemaining: 40_000, at: at(300), turn: START } });
    expect(sent(seatMove(view({ memory: twice, sync: goneOn(300) }), at(301)))).toEqual([4, "dime"]);
    // Sent since, and ESPN talks but not of him: somebody else
    const since = afterSend(twice, START, { espnId: 104, by: "dime", at: at(301) }, { outcome: "timeout" }, at(311));
    expect(sent(seatMove(view({ memory: since, sync: goneOn(310) }), at(311)))).toEqual([2, "board"]);
  });

  test("nobody else goes either while the board lacks him or blocks him, until the clock runs out", () => {
    const once = afterSend(freshMemory(), START, { espnId: 104, by: "dime", at: at(1) }, { outcome: "timeout" }, at(11));
    const twice = afterSend(once, START, { espnId: 104, by: "dime", at: at(11) }, { outcome: "timeout" }, at(21));
    const goneOn = espn({ lastFrameAt: at(300), onClock: { teamId: ME, msRemaining: CLOCK, at: at(300), turn: START } });
    const without = [1, 2, 3, 5, 6].map((id) => row(id));
    for (const rows of [without, [...without, row(4, { cap_blocked: true })]]) {
      const left = view({ memory: twice, sync: goneOn, board: board(rows) });
      expect(seatMove(left, at(301)).kind).toBe("wait");
      expect(sent(seatMove(left, at(350)))).toEqual([2, "board"]);
      // Drafted in the meantime: there is no pick of his left to wait for
      expect(sent(seatMove({ ...left, session: session({ picks: [pick(4)] }) }, at(301)))).toEqual([2, "board"]);
    }
  });

  test("a turn has only so many sends, and the next one starts over", () => {
    let memory = freshMemory();
    for (let i = 0; i < MAX_SENDS; i++) memory = afterSend(memory, START, { espnId: 104, by: "dime", at: at(0) }, { outcome: "failed", reason: "no-socket", detail: null }, at(0) - RETRY_MS);
    expect(next(memory, 1)).toBe("stuck");
    const later = view({ memory, sync: espn({ onClock: { teamId: ME, msRemaining: CLOCK, at: at(200), turn: at(200) } }) });
    expect(sent(seatMove(later, at(200)))).toEqual([4, "dime"]);
  });
});

describe("a pick that ESPN undid and the session still has", () => {
  // The user had 10 and 11 in a row, Dime chose 4 and then 5, and ESPN undid pick 10
  const undone = (over: Partial<SeatView> = {}) =>
    view({
      sync: espn({ front: 10 }),
      session: session({ my_next_pick: 11, picks: [pick(1, { overall_pick: 9 }), pick(4, { overall_pick: 10 })] }),
      room: dime([chose(5, 11), chose(4, 10)]),
      ...over,
    });

  test("holds everything back while there is time", () => {
    expect(seatMove(undone(), at(1))).toEqual({ kind: "wait", until: LAST });
  });

  test("near the end Dime's player for this pick goes, never the one for the next", () => {
    expect(sent(seatMove(undone(), LAST))).toEqual([4, "dime"]);
    // The board was read before the undo, so it lacks him: its top call goes
    expect(sent(seatMove(undone({ board: board([2, 3, 5, 6].map((id) => row(id))) }), LAST))).toEqual([2, "board"]);
  });

  test("nor while the undo still waits its turn", () => {
    const queued: SyncEffect[] = [{ kind: "undo", pickNumber: 10, live: true }];
    expect(sent(seatMove(undone({ queued, sync: espn({ front: 11 }) }), LAST))).toEqual([4, "dime"]);
  });

  test("nor while the pick itself is still being recorded, with its undo behind it", () => {
    const queued: SyncEffect[] = [
      { kind: "pick", espnPlayerId: 104, teamId: ME, bid: null, live: true },
      { kind: "undo", pickNumber: 10, live: true },
    ];
    // Before the pick has its number, and once it has it
    for (const sync of [espn({ front: 10 }), espn({ front: 11, made: new Map([[10, 104]]) })]) {
      expect(sent(seatMove(undone({ queued, sync }), LAST))).toEqual([4, "dime"]);
    }
  });

  test("a pick that another tab recorded first isn't one of those", () => {
    const queued: SyncEffect[] = [{ kind: "pick", espnPlayerId: 104, teamId: ME, bid: null, live: true }];
    expect(sent(seatMove(undone({ queued }), LAST))).toEqual([5, "dime"]);
  });
});

describe("what stands in the way", () => {
  const on = { ok: true } as const;
  test("says what the browser needs, and nothing between the user's turns", () => {
    expect(seatTrouble({ ok: false, reason: "no-write" }, espn(), true)).toContain("Allow drafting from Court Vision");
    expect(seatTrouble({ ok: false, reason: "no-room" }, espn(), true)).toContain("Open your ESPN draft room");
    expect(seatTrouble({ ok: false, reason: "not-on-clock" }, espn(), true)).toBeNull();
    expect(seatTrouble(on, espn(), true)).toBeNull();
  });

  test("ESPN's autodraft on the user's own team, and another tab", () => {
    expect(seatTrouble(on, espn({ autodraft: [ME] }), true)).toContain("autodraft is on");
    expect(seatTrouble(on, espn({ autodraft: [2] }), true)).toBeNull();
    expect(seatTrouble(on, espn(), false)).toContain("Another tab");
  });
});
