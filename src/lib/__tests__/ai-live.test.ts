import { beforeEach, describe, expect, test } from "bun:test";
import { FOLLOW_MS, fromPending, markRead, readStartOf, shareRead, shownTurn, unstored, withEvent, withFeedback, writing, type LiveTurn } from "../ai-live";
import { nextKey, turnToReopen, useAiLive } from "@/stores/useAiLive";
import { useDimeAsk } from "@/stores/useDimeAsk";
import type { AiConversation, AiPendingTurn, AiTurn } from "@/types/ai";

function live(over: Partial<LiveTurn> = {}): LiveTurn {
  return {
    key: 1,
    conversationId: 7,
    message: "Who should I stream?",
    parts: [],
    status: "Thinking",
    phase: "sending",
    error: null,
    done: null,
    lostAt: null,
    desk: "ai",
    ...over,
  };
}

const DONE = { turn_id: 31, outcome: "ok", cost_usd: 0.04, model_calls: 2, duration_ms: 9000, spend: null };

function stored(id: number): AiTurn {
  return {
    id,
    created_at: "2026-12-04T09:41:00Z",
    message: "Who should I stream?",
    parts: [{ kind: "text", text: "Duren." }],
    outcome: "ok",
    feedback: null,
    comment: null,
    cost_usd: 0.04,
  };
}

function conversation(over: Partial<AiConversation> = {}): AiConversation {
  return {
    id: 7,
    title: "Who should I stream?",
    team_id: 22,
    kind: "chat",
    created_at: "2026-12-04T09:00:00Z",
    updated_at: "2026-12-04T09:40:00Z",
    turns: 0,
    full: false,
    history: [],
    checkin: null,
    pending: null,
    ...over,
  };
}

const PENDING: AiPendingTurn = {
  message: "Who should I stream?",
  started_at: "2026-12-04T09:40:00Z",
  status: "Reading your matchup",
  parts: [{ kind: "text", text: "Let me look." }],
};

describe("withEvent", () => {
  test("statuses, text and blocks build the turn as the stream says", () => {
    let t = withEvent(live(), { event: "status", data: { text: "Reading your matchup", kind: "tool" } });
    expect(t).toMatchObject({ phase: "streaming", status: "Reading your matchup" });
    t = withEvent(t, { event: "text", data: { delta: "Dur" } });
    t = withEvent(t, { event: "text", data: { delta: "en." } });
    expect(t.parts).toEqual([{ kind: "text", text: "Duren." }]);
    expect(t.status).toBeNull();
    t = withEvent(t, { event: "done", data: DONE });
    expect(t).toMatchObject({ phase: "done", done: DONE });
  });

  test("an error event or a failed outcome ends it failed", () => {
    const t = withEvent(live(), { event: "error", data: { code: "AI_TIMEOUT", message: "took too long" } });
    expect(withEvent(t, { event: "done", data: { ...DONE, outcome: "AI_TIMEOUT" } }).phase).toBe("failed");
  });
});

describe("shownTurn", () => {
  test("the page's own stream shows until the conversation holds its turn", () => {
    const streaming = live({ phase: "streaming" });
    expect(shownTurn(streaming, conversation(), 0)).toEqual({ turn: streaming, follow: false, settled: false });
    // Its own stream wins over the saved progress of the same turn, which is older
    expect(shownTurn(streaming, conversation({ pending: PENDING }), 0).turn).toBe(streaming);
    const done = live({ phase: "done", done: DONE });
    expect(shownTurn(done, conversation(), 0).turn).toBe(done);
    expect(shownTurn(done, conversation({ history: [stored(31)] }), 0)).toEqual({ turn: null, follow: false, settled: true });
  });

  test("a turn this page never streamed (a reload) is followed from the conversation", () => {
    const shown = shownTurn(null, conversation({ pending: PENDING }), 0);
    expect(shown.follow).toBe(true);
    expect(shown.turn).toMatchObject({ message: "Who should I stream?", status: "Reading your matchup", phase: "streaming" });
    expect(shown.turn?.parts).toEqual([{ kind: "text", text: "Let me look." }]);
    expect(writing(shown.turn!)).toBe(true);
    expect(shownTurn(null, conversation(), 0)).toEqual({ turn: null, follow: false, settled: false });
  });

  test("a lost stream is followed until a read made after the loss shows the turn written", () => {
    const lost = live({ phase: "lost", status: "Still answering", lostAt: 1_000, parts: [{ kind: "text", text: "Let" }] });
    // Read before the loss, with no saved progress: the page's own copy, followed
    expect(shownTurn(lost, conversation(), 900)).toEqual({ turn: lost, follow: true, settled: false });
    // The server's progress replaces it while the turn runs
    const following = shownTurn(lost, conversation({ pending: PENDING }), 2_000);
    expect(following.follow).toBe(true);
    expect(following.turn?.parts).toEqual(PENDING.parts);
    // Written: the stored turn shows, and the page's copy goes
    expect(shownTurn(lost, conversation({ history: [stored(31)] }), 4_000)).toEqual({ turn: null, follow: false, settled: true });
  });

  test("a refusal stays where it was sent and never follows", () => {
    const refused = live({ phase: "failed", status: null, error: { code: "AI_CONVERSATION_BUSY", message: "busy" } });
    expect(shownTurn(refused, conversation(), 0)).toEqual({ turn: refused, follow: false, settled: false });
    expect(unstored(refused)).toBe(true);
    expect(writing(refused)).toBe(false);
  });

  test("refused as busy: the turn another tab or device is running shows instead, and is followed", () => {
    const refused = live({ phase: "failed", status: null, desk: "draft", error: { code: "AI_CONVERSATION_BUSY", message: "busy" } });
    const shown = shownTurn(refused, conversation({ pending: PENDING }), 0);
    expect(shown.turn).toMatchObject({ message: PENDING.message, phase: "streaming", desk: "draft" });
    expect(shown).toMatchObject({ follow: true, settled: true });
    expect(writing(shown.turn!)).toBe(true);
    // A turn that ran here and failed is its own answer, not another's
    const failed = live({ phase: "failed", status: null, error: { code: "AI_ERROR", message: "x" }, done: { ...DONE, turn_id: null, outcome: "error" } });
    expect(shownTurn(failed, conversation({ pending: PENDING }), 0).turn).toBe(failed);
    // Another refusal keeps its reason, even next to a stale read of a turn that ran before it
    const budget = live({ phase: "failed", status: null, error: { code: "AI_USER_BUDGET_REACHED", message: "spent" } });
    expect(shownTurn(budget, conversation({ pending: PENDING }), 0)).toEqual({ turn: budget, follow: false, settled: false });
  });

  test("only a read begun after the loss settles a lost turn: never the page's own copies", () => {
    const lost = live({ phase: "lost", status: "Still answering", lostAt: 1_000 });
    // A read sent before the loss that answers after it (the cut joins a read already on its way)
    const early = markRead(conversation(), 900);
    expect(readStartOf(early)).toBe(900);
    expect(shownTurn(lost, early, readStartOf(early))).toEqual({ turn: lost, follow: true, settled: false });
    // A copy the page wrote (an optimistic vote) carries no read
    const optimistic = { ...early, title: "voted" };
    expect(readStartOf(optimistic)).toBe(0);
    expect(readStartOf(undefined)).toBe(0);
    // A rollback restores a copy with the read it came from
    const following = markRead(conversation({ pending: PENDING }), 1_500);
    const rolledBack = shareRead(following, early) as AiConversation;
    expect(readStartOf(rolledBack)).toBe(900);
    expect(shownTurn(lost, rolledBack, readStartOf(rolledBack)).settled).toBe(false);
    // A later read that finds the conversation unchanged keeps the cached snapshot and dates it anew
    const again = markRead(conversation(), 2_000);
    const shared = shareRead(early, again) as AiConversation;
    expect(shared).toBe(early);
    expect(readStartOf(shared)).toBe(2_000);
    expect(shownTurn(lost, shared, readStartOf(shared))).toEqual({ turn: null, follow: false, settled: true });
  });

  test("a vote that fails goes back on the conversation as read since: another tab's running turn stays followed", () => {
    // Voted while nothing ran; a read then found a turn another tab started; the vote failed
    const voted = withFeedback(conversation({ history: [stored(31)] }), 31, "up");
    expect(voted.history[0].feedback).toBe("up");
    const readSince = { ...voted, pending: PENDING };
    const undone = withFeedback(readSince, 31, null);
    expect(undone.history[0].feedback).toBeNull();
    expect(undone.pending).toEqual(PENDING);
    expect(shownTurn(null, undone, readStartOf(undone))).toMatchObject({ follow: true, settled: false });
  });

  test("a question from the Home desk holds back the reopen only while it can still be asked", () => {
    useDimeAsk.getState().put(21, "who do I drop?", 1_000);
    expect(useDimeAsk.getState().waiting(21, 30_000)).toBe(true);
    // No team picked yet is not another team
    expect(useDimeAsk.getState().waiting(null, 30_000)).toBe(true);
    // Opened on another team: that team's desk can't ask it, so its running turn reopens
    expect(useDimeAsk.getState().waiting(22, 30_000)).toBe(false);
    expect(useDimeAsk.getState().waiting(21, 1_000 + 61_000)).toBe(false);
    useDimeAsk.setState({ pending: null });
    expect(useDimeAsk.getState().waiting()).toBe(false);
  });

  test("FOLLOW_MS reads often enough to watch the answer arrive", () => {
    expect(FOLLOW_MS).toBeLessThanOrEqual(3_000);
  });

  test("saved progress carries the desk that sent it on", () => {
    expect(fromPending(7, PENDING, "draft").desk).toBe("draft");
  });
});

describe("the live store", () => {
  beforeEach(() => {
    useAiLive.setState({ owner: null, turns: {} });
    useAiLive.getState().own("user_a");
  });

  test("a stream writes only into its own turn", () => {
    const store = useAiLive.getState();
    const first = nextKey();
    store.put(live({ key: first }));
    const second = nextKey();
    store.put(live({ key: second, message: "Again?" }));
    store.update(7, first, (t) => ({ ...t, status: "stale" }));
    expect(useAiLive.getState().turns[7]).toMatchObject({ key: second, status: "Thinking" });
    store.update(7, second, (t) => ({ ...t, status: "Reading" }));
    expect(useAiLive.getState().turns[7].status).toBe("Reading");
  });

  test("coming back reopens the newest AI desk turn that hasn't settled, never a refusal or a draft room's", () => {
    const store = useAiLive.getState();
    store.put(live({ key: nextKey(), conversationId: 5, phase: "done", done: DONE }));
    store.put(live({ key: nextKey(), conversationId: 7, phase: "lost", lostAt: 1 }));
    store.put(live({ key: nextKey(), conversationId: 9, desk: "draft" }));
    store.put(live({ key: nextKey(), conversationId: 11, phase: "failed", error: { code: "AI_USER_BUDGET_REACHED", message: "spent" } }));
    expect(turnToReopen(useAiLive.getState(), "user_a")).toBe(7);
    expect(turnToReopen(useAiLive.getState(), "user_b")).toBeNull();
    expect(turnToReopen(useAiLive.getState(), undefined)).toBeNull();
    store.clear(7);
    expect(turnToReopen(useAiLive.getState(), "user_a")).toBe(5);
    // Leaving the desk drops the refusal; the turns the server has stay
    store.dropUnstored();
    expect(Object.keys(useAiLive.getState().turns).map(Number).sort((a, b) => a - b)).toEqual([5, 9]);
  });

  test("another account signed in: the last one's turns go and their streams stop", () => {
    const store = useAiLive.getState();
    store.put(live({ key: nextKey() }));
    store.own("user_a");
    expect(Object.keys(useAiLive.getState().turns)).toHaveLength(1);
    store.own("user_b");
    expect(useAiLive.getState()).toMatchObject({ owner: "user_b", turns: {} });
  });
});
