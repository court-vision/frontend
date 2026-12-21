import { describe, expect, test } from "bun:test";
import type { AiStreamEvent } from "../ai-stream";
import {
  DIME_PLACE_MAX,
  askDime,
  dimeCost,
  dimeDemo,
  dimeEvent,
  dimeKey,
  dimeLive,
  dimeParagraphs,
  dimePlace,
  dimeSpans,
  dimeTable,
  newDimeRun,
  parseDime,
  type DimeIO,
  type DimeRun,
} from "../terminal-dime";
import type { AiTable } from "@/types/ai";

const start = () => newDimeRun({ question: "what is the page telling me", follow: false, label: "Week · Paint Beasts · Tue 11/10", demo: false });
const play = (events: AiStreamEvent[], run: DimeRun = start()) => events.reduce(dimeEvent, run);
const done = (outcome = "ok"): AiStreamEvent => ({
  event: "done",
  data: { turn_id: 9, outcome, cost_usd: 0.0412, model_calls: 3, duration_ms: 12_345, spend: { month_usd: 3.1, cap_usd: 20 } },
});

describe("dime's question", () => {
  test("a new chat, with or without the shell's quotes; an apostrophe stays", () => {
    expect(parseDime(' "what is the page telling me"')).toEqual({ follow: false, question: "what is the page telling me" });
    expect(parseDime(" should I start Wemby's backup tonight")).toEqual({ follow: false, question: "should I start Wemby's backup tonight" });
    expect(parseDime(" 'who sits'")).toEqual({ follow: false, question: "who sits" });
  });

  test("-c and --continue follow up; a word that only starts with -c is the question", () => {
    expect(parseDime(' -c "what about tomorrow"')).toEqual({ follow: true, question: "what about tomorrow" });
    expect(parseDime(" --continue and Thursday?")).toEqual({ follow: true, question: "and Thursday?" });
    expect(parseDime(" -classic question")).toEqual({ follow: false, question: "-classic question" });
  });

  test("nothing to ask, or more than the server reads, is refused before anything is sent", () => {
    expect(parseDime("")).toEqual({ error: "ask something: dime what is the page telling me" });
    expect(parseDime(' -c ""')).toEqual({ error: "ask the follow-up: dime -c what about tomorrow" });
    expect("error" in parseDime(` ${"x".repeat(2001)}`)).toBe(true);
    expect(parseDime(` ${"x".repeat(2000)}`)).toEqual({ follow: false, question: "x".repeat(2000) });
    // Characters as the server counts them: an emoji is one, not two
    expect(parseDime(` ${"🏀".repeat(2000)}`)).toEqual({ follow: false, question: "🏀".repeat(2000) });
    expect("error" in parseDime(` ${"🏀".repeat(2001)}`)).toBe(true);
  });
});

describe("where it was asked from", () => {
  test("the cwd and what it reads there first, then the page behind it", () => {
    expect(
      dimePlace({
        cwd: "/week/paint-beasts/tue",
        here: "team 23 (Paint Beasts), week 4, Tue 2026-11-10 (today)",
        page: "the Week desk: team 23, the whole week",
      })
    ).toBe("the terminal pane at /week/paint-beasts/tue (team 23 (Paint Beasts), week 4, Tue 2026-11-10 (today)); the page behind it is the Week desk: team 23, the whole week");
    expect(dimePlace({ cwd: "/scout", page: "Scout" })).toBe("the terminal pane at /scout; the page behind it is Scout");
    expect(dimePlace({ cwd: "/week" })).toBe("the terminal pane at /week");
  });

  test("cut at the server's limit by characters, never inside one", () => {
    const long = dimePlace({ cwd: "/week", page: "é".repeat(400) });
    expect(Array.from(long).length).toBe(DIME_PLACE_MAX);
    const astral = dimePlace({ cwd: "/week", page: "🏀".repeat(400) });
    expect(Array.from(astral).length).toBe(DIME_PLACE_MAX);
    // No half of a surrogate pair at the end
    expect(/[\uD800-\uDBFF]$/.test(astral)).toBe(false);
  });

  test("-c follows the account's last chat from the same team, or from ~", () => {
    expect(dimeKey("user_1", 23)).toBe("user_1:23");
    expect(dimeKey("user_1", null)).toBe("user_1:~");
    expect(dimeKey("user_2", 23)).not.toBe(dimeKey("user_1", 23));
  });
});

describe("a run as its stream arrives", () => {
  test("a line per lookup, a note, then the answer as one text; a step adds no line", () => {
    const run = play([
      { event: "status", data: { text: "Reading your matchup", kind: "tool", tool: "get_matchup" } },
      { event: "status", data: { text: "Checking the bench first", kind: "note" } },
      { event: "status", data: { text: "Reading projections", kind: "tool", tool: "get_projections" } },
      { event: "status", data: { text: "Thinking", kind: "step" } },
      { event: "text", data: { delta: "You're down " } },
      { event: "text", data: { delta: "tonight." } },
    ]);
    expect(run.items).toEqual([
      { kind: "tool", tool: "get_matchup", text: "Reading your matchup" },
      { kind: "note", text: "Checking the bench first" },
      { kind: "tool", tool: "get_projections", text: "Reading projections" },
      { kind: "text", text: "You're down tonight." },
    ]);
    expect(run.status).toBeNull();
    expect(run.phase).toBe("streaming");
    expect(dimeLive(run)).toBe(true);
  });

  test("text, a block, more text: each keeps its place", () => {
    const table = { type: "table", id: "t1", title: "Tonight", result_ids: [], tools: [], columns: [], rows: [], total_rows: 0 } as AiTable;
    const run = play([
      { event: "text", data: { delta: "Here:" } },
      { event: "block", data: table },
      { event: "text", data: { delta: "That's all." } },
    ]);
    expect(run.items.map((i) => i.kind)).toEqual(["text", "block", "text"]);
  });

  test("done ends it; an error or an outcome other than ok fails it", () => {
    expect(play([{ event: "text", data: { delta: "ok" } }, done()]).phase).toBe("done");
    const failed = play([{ event: "error", data: { code: "AI_TIMEOUT", message: "Dime ran out of time" } }, done("AI_TIMEOUT")]);
    expect(failed.phase).toBe("failed");
    expect(failed.error).toEqual({ code: "AI_TIMEOUT", message: "Dime ran out of time" });
    expect(dimeLive(failed)).toBe(false);
  });

  test("the end line: the answer's cost and time, and the month so far", () => {
    const d = done();
    if (d.event !== "done") throw new Error("not done");
    expect(dimeCost(d.data)).toBe("$0.041 · 12.3 s · $3.10 of $20.00 this month");
    expect(dimeCost({ ...d.data, cost_usd: 0.25, spend: null })).toBe("$0.25 · 12.3 s");
  });
});

describe("the answer's prose", () => {
  test("paragraphs part on blank lines; a lone break stays inside", () => {
    expect(dimeParagraphs("One.\nStill one.\n\n\nTwo.\n")).toEqual(["One.\nStill one.", "Two."]);
    expect(dimeParagraphs("")).toEqual([]);
  });

  test("`code` and **bold** are marked; anything else stays as written", () => {
    expect(dimeSpans("Run `swap wemby kessler` now, **tonight** *only*")).toEqual([
      { kind: "plain", text: "Run " },
      { kind: "code", text: "swap wemby kessler" },
      { kind: "plain", text: " now, " },
      { kind: "bold", text: "tonight" },
      { kind: "plain", text: " *only*" },
    ]);
    expect(dimeSpans("a lone ` stays")).toEqual([{ kind: "plain", text: "a lone ` stays" }]);
  });
});

describe("a table in the pane", () => {
  const table = (rows: unknown[][], total = rows.length): AiTable =>
    ({
      type: "table",
      id: "t1",
      title: "Tonight",
      result_ids: [],
      tools: [],
      columns: [
        { key: "name", label: "Player" },
        { key: "fpts", label: "FPTS" },
      ],
      rows,
      total_rows: total,
    }) as AiTable;

  test("numbers right-align, a blank is a dot, widths fit the longest cell", () => {
    const out = dimeTable(table([["Victor Wembanyama", 52.456], ["Kessler", null]]));
    expect(out.head).toEqual(["Player", ">FPTS"]);
    expect(out.rows).toEqual([["Victor Wembanyama", "52.46"], ["Kessler", "·"]]);
    expect(out.widths).toEqual([17, 5]);
    expect(out.more).toBe(0);
  });

  test("the first rows show; the rest are counted for the AI desk", () => {
    const rows = Array.from({ length: 20 }, (_, i) => [`P${i}`, i]);
    const out = dimeTable(table(rows, 30), 12);
    expect(out.rows.length).toBe(12);
    expect(out.more).toBe(18);
  });
});

describe("the demo's sample", () => {
  test("lookups, an answer with no numbers in it, the roster as a table, then done; nothing is spent", () => {
    const beats = dimeDemo("Week · Paint Beasts · Tue 11/10", [{ name: "Victor Wembanyama", team: "SAS", pos: "C" }]);
    const run = play(beats.map((b) => b.event));
    expect(run.phase).toBe("done");
    expect(run.items.filter((i) => i.kind === "tool").length).toBe(4);
    const text = run.items.find((i) => i.kind === "text");
    expect(text && text.kind === "text" && /\d/.test(text.text.replace("11/10", ""))).toBe(false);
    expect(run.items.some((i) => i.kind === "block")).toBe(true);
    expect(run.done?.cost_usd).toBe(0);
  });
});

describe("asking", () => {
  /** A fake server: chats it made, turns it took, and what the run became. */
  function fake(o: { last?: number | null; stream?: DimeIO["stream"]; create?: DimeIO["create"] } = {}) {
    let run = start();
    let last = o.last ?? null;
    const made: number[] = [];
    const turns: number[] = [];
    const io: DimeIO = {
      last: () => last,
      remember: (id) => {
        last = id;
      },
      create:
        o.create ??
        (async () => {
          made.push(41 + made.length);
          return made[made.length - 1];
        }),
      stream:
        o.stream ??
        (async (id, onEvent, _signal, hooks) => {
          hooks.onSend();
          hooks.onOpen();
          turns.push(id);
          onEvent({ event: "status", data: { text: "Reading your matchup", kind: "tool", tool: "get_matchup" } });
          onEvent({ event: "text", data: { delta: "Down 28.0 now." } });
          onEvent(done());
        }),
      update: (fn) => {
        run = fn(run);
      },
      failure: (err) => {
        const e = err as { code?: string; message?: string; cut?: boolean };
        return { cut: !!e.cut, code: e.code ?? "ERROR", message: e.message ?? "failed" };
      },
    };
    return { io, made, turns, run: () => run, last: () => last };
  }

  test("a new chat each time, remembered for -c; the turn streams into the run", async () => {
    const f = fake({ last: 7 });
    expect(await askDime({ follow: false, question: "q" }, f.io, new AbortController().signal)).toBe(41);
    expect(f.made).toEqual([41]);
    expect(f.turns).toEqual([41]);
    expect(f.last()).toBe(41);
    expect(f.run().conversationId).toBe(41);
    expect(f.run().phase).toBe("done");
    expect(f.run().items.map((i) => i.kind)).toEqual(["tool", "text"]);
  });

  test("-c asks in the last chat from here; with none it starts one and says so", async () => {
    const follow = fake({ last: 7 });
    await askDime({ follow: true, question: "and tomorrow?" }, follow.io, new AbortController().signal);
    expect(follow.made).toEqual([]);
    expect(follow.turns).toEqual([7]);
    expect(follow.run().note).toBeNull();

    const none = fake();
    await askDime({ follow: true, question: "and tomorrow?" }, none.io, new AbortController().signal);
    expect(none.made).toEqual([41]);
    expect(none.run().note).toBe("no earlier chat from here, so this starts one");
  });

  test("a refusal before the stream fails the run with the server's words; -c keeps the chat it had", async () => {
    const f = fake({
      last: 7,
      stream: async (_id, _onEvent, _signal, hooks) => {
        hooks.onSend();
        throw { code: "AI_USER_BUDGET_REACHED", message: "You've used this month's AI budget" };
      },
    });
    await askDime({ follow: false, question: "q" }, f.io, new AbortController().signal);
    expect(f.run().phase).toBe("failed");
    expect(f.run().error).toEqual({ code: "AI_USER_BUDGET_REACHED", message: "You've used this month's AI budget" });
    expect(f.run().taken).toBe(false);
    expect(f.last()).toBe(7);
  });

  test("-c to a chat deleted on the AI desk forgets it", async () => {
    const f = fake({
      last: 7,
      stream: async () => {
        throw { code: "AI_CONVERSATION_NOT_FOUND", message: "Conversation not found" };
      },
    });
    await askDime({ follow: true, question: "q" }, f.io, new AbortController().signal);
    expect(f.last()).toBeNull();
    expect(f.run().error?.message).toBe("that chat is gone (deleted on the AI desk): dime without -c starts a new one");
  });

  test("a deleted chat's refusal leaves a newer chat remembered meanwhile", async () => {
    const f = fake({
      last: 7,
      stream: async () => {
        f.io.remember(41); // another dime took a new chat while this one waited
        throw { code: "AI_CONVERSATION_NOT_FOUND", message: "Conversation not found" };
      },
    });
    await askDime({ follow: true, question: "q" }, f.io, new AbortController().signal);
    expect(f.last()).toBe(41);
  });

  test("a stream cut after the server took the turn is cut, not failed: the answer lands on the AI desk", async () => {
    const f = fake({
      stream: async (_id, onEvent, _signal, hooks) => {
        hooks.onSend();
        hooks.onOpen();
        onEvent({ event: "text", data: { delta: "Half an ans" } });
        throw { cut: true };
      },
    });
    await askDime({ follow: false, question: "q" }, f.io, new AbortController().signal);
    expect(f.run().phase).toBe("cut");
    expect(f.run().error).toBeNull();
  });

  test("⌃C while the chat is made: nothing is asked, and -c keeps the chat it had", async () => {
    const controller = new AbortController();
    const f = fake({
      last: 7,
      create: async () => {
        controller.abort();
        return 42;
      },
    });
    await askDime({ follow: false, question: "q" }, f.io, controller.signal);
    expect(f.turns).toEqual([]);
    expect(f.run().asked).toBe(false);
    expect(f.last()).toBe(7);
  });

  test("a question the server took is asked and taken, so a stop after it still lands on the AI desk", async () => {
    const f = fake();
    await askDime({ follow: false, question: "q" }, f.io, new AbortController().signal);
    expect(f.run().asked).toBe(true);
    expect(f.run().taken).toBe(true);
  });

  test("⌃C while the token comes: the request never goes, nothing is asked, and -c keeps the chat it had", async () => {
    const controller = new AbortController();
    const f = fake({
      last: 7,
      // streamTurn skips onSend when the signal stopped first, and fetch refuses an aborted signal
      stream: async () => {
        controller.abort();
        throw new DOMException("stopped", "AbortError");
      },
    });
    await askDime({ follow: false, question: "q" }, f.io, controller.signal);
    expect(f.run().asked).toBe(false);
    expect(f.run().taken).toBe(false);
    expect(f.last()).toBe(7);
  });

  test("⌃C: nothing more reaches the run, and the stopper's phase stands", async () => {
    const controller = new AbortController();
    const f = fake({
      stream: async (_id, onEvent, signal, hooks) => {
        hooks.onSend();
        hooks.onOpen();
        onEvent({ event: "text", data: { delta: "Before. " } });
        controller.abort();
        onEvent({ event: "text", data: { delta: "After." } });
        if (signal.aborted) throw new DOMException("stopped", "AbortError");
      },
    });
    await askDime({ follow: false, question: "q" }, f.io, controller.signal);
    expect(f.run().items).toEqual([{ kind: "text", text: "Before. " }]);
    expect(f.run().taken).toBe(true);
    expect(f.run().phase).toBe("streaming");
    expect(f.run().error).toBeNull();
  });
});
