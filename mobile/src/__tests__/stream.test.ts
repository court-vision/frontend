import { afterEach, describe, expect, test } from "bun:test";
import { plugin } from "bun";

// By name, whoever asks: packages/core has neither of the two installed (mobile/tsconfig.json says where they are)
plugin({
  name: "a phone",
  setup(build) {
    build.module("react-native", () => ({ loader: "object", exports: { AppState: { currentState: "active", addEventListener: () => ({ remove: () => {} }) }, Linking: { openURL: async () => {} } } }));
    build.module("expo/fetch", () => ({ loader: "object", exports: { fetch: (url: string, init: RequestInit) => globalThis.fetch(url, init).then((res) => (arrived(), res)) } }));
  },
});
/** Runs when an answer is there and the stream hasn't been handed it yet. */
let arrived = () => {};
const { browserStream } = await import("../../../packages/core/src/platform/stream.native");

const GAVE_UP = 2; // EventSource.CLOSED
const WAITING = 0; // EventSource.CONNECTING: it comes back by itself
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The live wire: `answer` says what the nth stream asked for gets. */
let close = () => {};
afterEach(() => {
  arrived = () => {};
  close();
});
function wire(answer: (nth: number) => Response) {
  let asked = 0;
  const server = Bun.serve({ port: 0, fetch: () => answer((asked += 1)) });
  const source = browserStream().open(`http://localhost:${server.port}/v1/live/stream`);
  const seen = { opened: 0, dropped: [] as number[], heard: [] as string[] };
  source.onopen = () => (seen.opened += 1);
  source.onerror = () => seen.dropped.push(source.readyState);
  source.addEventListener("lines", (ev) => seen.heard.push(ev.data));
  close = () => {
    source.close();
    void server.stop(true);
  };
  return { source, seen, asked: () => asked };
}

/** A stream that says when to come back, sends one event and then ends as `end` has it. */
const stream = (nth: number, end: (to: ReadableStreamDefaultController) => void, type = "text/event-stream") =>
  new Response(
    new ReadableStream({
      async start(to) {
        to.enqueue(new TextEncoder().encode(`retry: 20\n\n: ping\n\nevent: lines\ndata: ${nth}\n\n`));
        await pause(10);
        end(to);
      },
    }),
    { headers: { "content-type": type } }
  );

describe("the live stream on a phone comes and goes as a browser's does", () => {
  test("one the wire ended is back after the wire's own wait", async () => {
    const { seen } = wire((n) => stream(n, (to) => to.close()));
    await pause(400);
    expect(seen.heard.slice(0, 3)).toEqual(["1", "2", "3"]);
    expect(seen.opened).toBeGreaterThanOrEqual(3);
    expect(new Set(seen.dropped)).toEqual(new Set([WAITING]));
  });

  test("so is one that broke off", async () => {
    const { seen } = wire((n) => stream(n, (to) => (n === 1 ? to.error(new Error("the network went")) : undefined)));
    await pause(300);
    expect(seen.heard).toEqual(["1", "2"]);
    expect(seen.dropped).toEqual([WAITING]);
  });

  test("a refused one is given up on, also when it was open before", async () => {
    const { source, seen, asked } = wire((n) => (n === 1 ? stream(n, (to) => to.close()) : new Response("full", { status: 503 })));
    await pause(300);
    expect(seen.dropped).toEqual([WAITING, GAVE_UP]);
    expect(source.readyState).toBe(GAVE_UP);
    expect(asked()).toBe(2);
  });

  test("and so is an answer that isn't a stream", async () => {
    const { seen, asked } = wire((n) => stream(n, (to) => to.close(), "text/html"));
    await pause(200);
    expect(seen).toEqual({ opened: 0, dropped: [GAVE_UP], heard: [] });
    expect(asked()).toBe(1);
  });

  test("closed here as its answer comes in, it stays closed", async () => {
    const { source, seen, asked } = wire((n) => stream(n, (to) => to.close()));
    arrived = () => source.close();
    await pause(200);
    expect(source.readyState).toBe(GAVE_UP);
    expect(seen).toEqual({ opened: 0, dropped: [], heard: [] });
    expect(asked()).toBe(1);
  });

  test("closed here while it waits, it stays closed", async () => {
    const { source, seen, asked } = wire((n) => stream(n, (to) => to.close()));
    source.onerror = () => source.close();
    await pause(200);
    expect(seen.opened).toBe(1);
    expect(asked()).toBe(1);
  });
});
