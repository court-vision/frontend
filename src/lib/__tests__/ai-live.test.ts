import { beforeEach, describe, expect, test } from "bun:test";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { FOLLOW_MS, fromPending, markRead, readStartOf, shareRead, shownTurn, unstored, voteOptions, withEvent, writing, type LiveTurn } from "@cv/core/lib/ai-live";
import { nextKey, turnToReopen, useAiLive } from "@cv/core/stores/useAiLive";
import { useDimeAsk } from "@cv/core/stores/useDimeAsk";
import type { AiConversation, AiPendingTurn, AiTurn } from "@cv/core/types/ai";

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
    let t = withEvent(live(), { event: "status", data: { text: "Reading your matchup", kind: "tool", tool: "get_matchup" } });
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

describe("votes on an answer", () => {
  const KEY = ["ai", "conversation", 7] as const;

  const OTHER = ["ai", "conversation", 8] as const;

  /**
   * Cached conversations 7 (answer 31) and 8 (answer 41), and votes whose saves each wait for the
   * test to end them.
   */
  function votes() {
    const client = new QueryClient();
    client.setQueryData<AiConversation>(KEY, conversation({ history: [stored(31)] }));
    client.setQueryData<AiConversation>(OTHER, conversation({ id: 8, history: [stored(41)] }));
    const saves: Array<{ ok: () => void; fail: () => void }> = [];
    const send = () =>
      new Promise<void>((ok, fail) => {
        saves.push({ ok: () => ok(), fail: () => fail(new Error("Couldn't save that")) });
      });
    const vote = (feedback: "up" | "down" | null, key: typeof KEY | typeof OTHER = KEY) =>
      new MutationObserver(client, voteOptions(client, key, send))
        .mutate({ turnId: key === KEY ? 31 : 41, feedback })
        .catch(() => undefined);
    const shown = () => client.getQueryData<AiConversation>(KEY)!;
    return { client, saves, vote, shown };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  test("a vote that fails goes back on the conversation as read since: another tab's running turn stays followed", async () => {
    const { client, saves, vote, shown } = votes();
    const up = vote("up");
    await tick();
    expect(shown().history[0].feedback).toBe("up");
    // A read lands meanwhile and finds a turn another tab started
    client.setQueryData<AiConversation>(KEY, (c) => ({ ...c!, pending: PENDING }));
    saves[0].fail();
    await up;
    expect(shown().history[0].feedback).toBeNull();
    expect(shown().pending).toEqual(PENDING);
    expect(shownTurn(null, shown(), readStartOf(shown()))).toMatchObject({ follow: true, settled: false });
  });

  test("Up then Down, with Up failing after Down saved, keeps Down and reads the conversation again", async () => {
    const { client, saves, vote, shown } = votes();
    const up = vote("up");
    await tick();
    const down = vote("down");
    await tick();
    expect(shown().history[0].feedback).toBe("down");
    saves[1].ok();
    await down;
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(false);   // Up is still on its way
    saves[0].fail();
    await up;
    expect(shown().history[0].feedback).toBe("down");
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
  });

  test("the newest vote failing puts back the vote it replaced", async () => {
    const { saves, vote, shown } = votes();
    const up = vote("up");
    await tick();
    saves[0].ok();
    await up;
    const down = vote("down");
    await tick();
    saves[1].fail();
    await down;
    expect(shown().history[0].feedback).toBe("up");
  });

  test("both votes failing in one conversation while the last vote ends in another reads both again", async () => {
    const { client, saves, vote, shown } = votes();
    const up = vote("up");
    await tick();
    const down = vote("down");
    await tick();
    const other = vote("up", OTHER);
    await tick();
    saves[0].fail();
    await up;
    saves[1].fail();
    await down;
    // Down put back the Up it replaced, which the server never took: only a read can settle it
    expect(shown().history[0].feedback).toBe("up");
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(false);   // a vote is still on its way
    saves[2].ok();
    await other;
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
    expect(client.getQueryState(OTHER)?.isInvalidated).toBe(true);
  });
});
