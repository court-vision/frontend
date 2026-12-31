import { afterEach, describe, expect, test } from "bun:test";
import { sendAiComment } from "@cv/core/hooks/useAi";
import { prose, spans } from "@cv/core/lib/ai-prose";
import { SseParser, StreamCut, streamTurn, type AiStreamEvent } from "@cv/core/lib/ai-stream";

describe("SseParser", () => {
  test("reads events split across chunks, in order", () => {
    const p = new SseParser();
    expect(p.push('event: status\ndata: {"text":"Reading your matchup","kind":"tool","tool":"get_matchup"}\n\nevent: te')).toEqual([
      { event: "status", data: { text: "Reading your matchup", kind: "tool", tool: "get_matchup" } },
    ]);
    expect(p.push('xt\ndata: {"delta":"You trail"}\n')).toEqual([]);
    expect(p.push('\nevent: text\ndata: {"delta":" in blocks."}\n\n')).toEqual([
      { event: "text", data: { delta: "You trail" } },
      { event: "text", data: { delta: " in blocks." } },
    ]);
  });

  test("skips keepalives, unknown events and unparseable data", () => {
    const p = new SseParser();
    const out = p.push(': keepalive\n\nevent: mystery\ndata: {}\n\nevent: text\ndata: {oops\n\nevent: done\ndata: {"turn_id":4}\n\n');
    expect(out).toEqual([{ event: "done", data: { turn_id: 4 } } as never]);
  });

  test("CRLF line endings work too, even split between chunks", () => {
    const p = new SseParser();
    expect(p.push('event: text\r\ndata: {"delta":"a"}\r\n\r\n')).toEqual([{ event: "text", data: { delta: "a" } }]);
    expect(p.push('event: text\r\ndata: {"delta":"b"}\r')).toEqual([]);
    expect(p.push("\n\r\n")).toEqual([{ event: "text", data: { delta: "b" } }]);
  });
});

describe("streamTurn", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function serve(...chunks: string[]) {
    globalThis.fetch = (async () =>
      new Response(
        new ReadableStream({
          start(c) {
            for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
            c.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )) as unknown as typeof fetch;
  }

  test("delivers events in order and resolves on done", async () => {
    serve('event: text\ndata: {"delta":"Hi"}\n\n', 'event: done\ndata: {"turn_id":3,"outcome":"ok"}\n\n');
    const seen: AiStreamEvent[] = [];
    await streamTurn(async () => "tok", "https://api/x", "hello", (e) => seen.push(e));
    expect(seen.map((e) => e.event)).toEqual(["text", "done"]);
  });

  test("sends the build the user has open, when the build has one", async () => {
    const bodies: unknown[] = [];
    const sent = () => {
      const done = 'event: done\ndata: {"turn_id":3,"outcome":"ok"}\n\n';
      globalThis.fetch = (async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return new Response(done, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }) as unknown as typeof fetch;
    };
    const before = process.env.NEXT_PUBLIC_BUILD_SHA;
    try {
      sent();
      process.env.NEXT_PUBLIC_BUILD_SHA = "dbe2069a0de03c0c306abcfb556e81b06ed3abf3";
      await streamTurn(async () => "tok", "https://api/x", "where are free agents?", () => {});
      process.env.NEXT_PUBLIC_BUILD_SHA = "";
      await streamTurn(async () => "tok", "https://api/x", "hello", () => {});
      process.env.NEXT_PUBLIC_BUILD_SHA = "dbe2069";
      await streamTurn(async () => "tok", "https://api/x", "short", () => {});
    } finally {
      if (before === undefined) delete process.env.NEXT_PUBLIC_BUILD_SHA;
      else process.env.NEXT_PUBLIC_BUILD_SHA = before;
    }
    expect(bodies).toEqual([
      { message: "where are free agents?", build: "dbe2069a0de03c0c306abcfb556e81b06ed3abf3" },
      { message: "hello" },
      { message: "short" },
    ]);
  });

  test("a stream that ends without done is cut, not a finished turn", async () => {
    serve('event: text\ndata: {"delta":"Hi"}\n\n');
    await expect(streamTurn(async () => "tok", "https://api/x", "hello", () => {})).rejects.toBeInstanceOf(StreamCut);
  });

  test("a connection that drops mid-answer is cut: the server took the turn", async () => {
    let reads = 0;
    globalThis.fetch = (async () =>
      new Response(
        new ReadableStream({
          pull(c) {
            // The first read gets the answer's start; the next finds the connection gone
            reads += 1;
            if (reads === 1) c.enqueue(new TextEncoder().encode('event: text\ndata: {"delta":"Hi"}\n\n'));
            else c.error(new TypeError("The network connection was lost."));
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )) as unknown as typeof fetch;
    const seen: AiStreamEvent[] = [];
    const err = await streamTurn(async () => "tok", "https://api/x", "hello", (e) => seen.push(e)).catch((e) => e);
    expect(err).toBeInstanceOf(StreamCut);
    expect(err).toMatchObject({ kind: "network" });
    expect(seen.map((e) => e.event)).toEqual(["text"]);
  });

  test("an answer that arrived whole stays whole, whatever the connection does after done", async () => {
    let reads = 0;
    globalThis.fetch = (async () =>
      new Response(
        new ReadableStream({
          pull(c) {
            reads += 1;
            if (reads === 1) c.enqueue(new TextEncoder().encode('event: text\ndata: {"delta":"Hi"}\n\nevent: done\ndata: {"turn_id":3,"outcome":"ok"}\n\n'));
            else c.error(new TypeError("The network connection was lost."));
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )) as unknown as typeof fetch;
    const seen: AiStreamEvent[] = [];
    await streamTurn(async () => "tok", "https://api/x", "hello", (e) => seen.push(e));
    expect(seen.map((e) => e.event)).toEqual(["text", "done"]);
  });

  test("a request that never reached the server is not cut: nothing was asked", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const err = await streamTurn(async () => "tok", "https://api/x", "hello", () => {}).catch((e) => e);
    expect(err).not.toBeInstanceOf(StreamCut);
    expect(err).toMatchObject({ kind: "network" });
  });

  test("a refusal before the stream is an ApiError with the server's code", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ status: "error", message: "busy", error_code: "AI_CONVERSATION_BUSY" }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      })) as unknown as typeof fetch;
    const err = await streamTurn(async () => "tok", "https://api/x", "hello", () => {}).catch((e) => e);
    expect(err).toMatchObject({ status: 409, code: "AI_CONVERSATION_BUSY" });
    expect(err).not.toBeInstanceOf(StreamCut);
  });

  test("the hooks: sent once the token is in hand, open once the server took the turn, never open on a refusal", async () => {
    const seen: string[] = [];
    const hooks = { onSend: () => seen.push("send"), onOpen: () => seen.push("open") };
    serve('event: text\ndata: {"delta":"Hi"}\n\n', 'event: done\ndata: {"turn_id":3,"outcome":"ok"}\n\n');
    await streamTurn(async () => {
      seen.push("token");
      return "tok";
    }, "https://api/x", "hello", (e) => seen.push(e.event), undefined, hooks);
    expect(seen).toEqual(["token", "send", "open", "text", "done"]);

    seen.length = 0;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ status: "error", message: "busy", error_code: "AI_CONVERSATION_BUSY" }), { status: 409 })) as unknown as typeof fetch;
    await streamTurn(async () => "tok", "https://api/x", "hello", () => {}, undefined, hooks).catch(() => {});
    expect(seen).toEqual(["send"]);
  });

  test("stopped while the token came: nothing is sent", async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    let fetched = false;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      fetched = true;
      if (init.signal?.aborted) throw new DOMException("stopped", "AbortError");
      return new Response("", { status: 200 });
    }) as unknown as typeof fetch;
    const err = await streamTurn(async () => {
      controller.abort();
      return "tok";
    }, "https://api/x", "hello", () => {}, controller.signal, { onSend: () => seen.push("send") }).catch((e) => e);
    expect(seen).toEqual([]);
    expect(err).toBeInstanceOf(DOMException);
    expect(fetched).toBe(true);
  });
});

describe("prose", () => {
  test("bold spans; an unclosed ** stays as written", () => {
    expect(spans("Add **Edgecombe** now")).toEqual([
      { text: "Add ", bold: false },
      { text: "Edgecombe", bold: true },
      { text: " now", bold: false },
    ]);
    expect(spans("2 ** 3")).toEqual([{ text: "2 ** 3", bold: false }]);
  });

  test("paragraphs and bullet lists", () => {
    expect(prose("First line\nsame paragraph.\n\n- **A** one\n- B two\nAfter.")).toEqual([
      { kind: "p", spans: [{ text: "First line same paragraph.", bold: false }] },
      {
        kind: "ul",
        items: [
          [
            { text: "A", bold: true },
            { text: " one", bold: false },
          ],
          [{ text: "B two", bold: false }],
        ],
      },
      { kind: "p", spans: [{ text: "After.", bold: false }] },
    ]);
  });

  test("markup in the text is only text", () => {
    expect(prose("<img src=x onerror=alert(1)>")).toEqual([
      { kind: "p", spans: [{ text: "<img src=x onerror=alert(1)>", bold: false }] },
    ]);
  });
});

describe("drafts", () => {
  const hadWindow = "window" in globalThis;
  const realWindow = (globalThis as { window?: unknown }).window;
  afterEach(() => {
    if (hadWindow) (globalThis as { window?: unknown }).window = realWindow;
    else delete (globalThis as { window?: unknown }).window;
  });

  function fakeStorage(fail = false) {
    const store = new Map<string, string>();
    const storage = {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => {
        if (fail) throw new Error("blocked");
        return store.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (fail) throw new Error("blocked");
        store.set(k, v);
      },
      removeItem: (k: string) => void store.delete(k),
    };
    (globalThis as unknown as { window: unknown }).window = { localStorage: storage };
    return store;
  }

  test("one per conversation and user; blank removes it", async () => {
    const { draftKey, loadDraft, saveDraft } = await import("@cv/core/lib/ai-drafts");
    fakeStorage();
    expect(draftKey(null, 3)).toBeNull();
    const a = draftKey("user_1", 3);
    const fresh = draftKey("user_1", null);
    expect(fresh).toBe("cv.ai.draft.user_1.new");
    expect(saveDraft(a, "who should I drop")).toBe(true);
    expect(saveDraft(null, "nowhere to keep it")).toBe(false);
    saveDraft(fresh, "new one");
    expect(loadDraft(a)).toBe("who should I drop");
    expect(loadDraft(fresh)).toBe("new one");
    expect(loadDraft(draftKey("user_2", 3))).toBe("");
    saveDraft(a, "   ");
    expect(loadDraft(a)).toBe("");
  });

  test("keeps only the newest drafts", async () => {
    const { draftKey, saveDraft } = await import("@cv/core/lib/ai-drafts");
    const store = fakeStorage();
    for (let i = 1; i <= 45; i++) saveDraft(draftKey("u", i), `draft ${i}`);
    expect(store.size).toBe(40);
  });

  test("blocked storage loses the draft, never the page", async () => {
    const { draftKey, loadDraft, saveDraft } = await import("@cv/core/lib/ai-drafts");
    fakeStorage(true);
    expect(() => saveDraft(draftKey("u", 1), "x")).not.toThrow();
    // and says so, so whoever asked can keep the words another way
    expect(saveDraft(draftKey("u", 1), "x")).toBe(false);
    expect(loadDraft(draftKey("u", 1))).toBe("");
  });
});

describe("sendAiComment", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function stored(comment: string | null) {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ status: "success", message: "Note saved", data: { turn_id: 7, comment } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as unknown as typeof fetch;
  }

  test("returns what the server stored", async () => {
    stored("Missed his injury");
    expect(await sendAiComment(async () => "tok", 7, "Missed his injury")).toBe("Missed his injury");
  });

  test("a clear comes back null", async () => {
    stored(null);
    expect(await sendAiComment(async () => "tok", 7, null)).toBeNull();
    expect(await sendAiComment(async () => "tok", 7, "   ")).toBeNull();
  });

  test("a note that was sent but not stored is an error, not a clear", async () => {
    stored(null);
    await expect(sendAiComment(async () => "tok", 7, "Missed his injury")).rejects.toMatchObject({ code: "EMPTY_RESULT" });
  });
});
