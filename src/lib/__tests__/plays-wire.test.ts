import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import type { PlaysChange } from "typestry/data-platform";
import type { GamePlaysData } from "@/types/games";
import { PlaysWire } from "../plays-wire";
import { WIRE_GRACE, WIRE_RETRY, type WireSource } from "../wire-stream";

const SPURS = "0022600400";
const KEY = ["games", "plays", "2026-12-22", SPURS];

class FakeSource implements WireSource {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  closed = false;
  private listeners = new Map<string, (ev: MessageEvent) => void>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  emit(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: typeof data === "string" ? data : JSON.stringify(data) } as MessageEvent);
  }
  drop(fatal = false) {
    this.readyState = fatal ? 2 : 0;
    this.onerror?.(new Event("error"));
  }
}

const plays = (rev: number): GamePlaysData => ({ game_id: SPURS, rev, final: false, plays: [] });
const change = (rev: number, over: Partial<PlaysChange> = {}): PlaysChange => ({ game_id: SPURS as PlaysChange["game_id"], game_date: "2026-12-22", rev, final: false, plays: [], gone: [], ...over });
const settle = () => new Promise((r) => setTimeout(r, 0));

/** A sheet on the game: `server` is the revision the API has, `held` what the screen starts with. */
function harness({ server, held }: { server: number; held?: number }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sources: FakeSource[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const pushed: boolean[] = [];
  const h = { client, sources, timers, pushed, server, reads: 0, visible: true, rev: () => client.getQueryData<GamePlaysData>(KEY)?.rev };
  if (held != null) client.setQueryData(KEY, plays(held));
  new QueryObserver(client, {
    queryKey: KEY,
    queryFn: async () => {
      h.reads++;
      const rev = h.server; // what it was as the read left
      await settle();
      return plays(rev);
    },
    staleTime: Infinity,
  }).subscribe(() => {});
  const wire = new PlaysWire({
    url: "https://wire.test",
    client,
    queryKey: KEY,
    gameId: SPURS,
    onPushed: (on) => pushed.push(on),
    open: (url) => {
      const s = new FakeSource(url);
      sources.push(s);
      return s;
    },
    visible: () => h.visible,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { cleared: boolean }).cleared = true;
    },
  });
  return Object.assign(h, { wire });
}
const settled = async () => {
  for (let i = 0; i < 6; i++) await settle();
};

describe("PlaysWire", () => {
  test("a stream of its own on the game's topic, closed with the sheet", () => {
    const h = harness({ server: 3, held: 3 });
    h.wire.start();
    expect(h.sources.map((s) => s.url)).toEqual([`https://wire.test/v1/live/stream?topics=plays:${SPURS}`]);
    h.wire.stop();
    expect(h.sources[0].closed).toBe(true);
  });

  test("the next change is laid over with no read; one already held is not", async () => {
    const h = harness({ server: 3, held: 3 });
    h.wire.start();
    h.sources[0].emit("plays", change(4));
    h.sources[0].emit("plays", change(4));
    h.sources[0].emit("plays", change(5, { final: true }));
    await settled();
    expect([h.rev(), h.reads]).toEqual([5, 0]);
    expect(h.client.getQueryData<GamePlaysData>(KEY)!.final).toBe(true);
    expect(h.pushed.at(-1)).toBe(true);
  });

  test("a missed change reads the game again", async () => {
    const h = harness({ server: 6, held: 3 });
    h.wire.start();
    h.sources[0].emit("plays", change(6));
    await settled();
    expect([h.rev(), h.reads]).toEqual([6, 1]);
  });

  test("a change that comes while the first read is out goes on it once it is in", async () => {
    const h = harness({ server: 3 }); // the observer's own first read has left
    h.wire.start();
    h.sources[0].emit("plays", change(4));
    expect(h.rev()).toBeUndefined();
    await settled();
    expect([h.rev(), h.reads]).toEqual([4, 1]);
  });

  test("each time the stream comes up the game is read: nothing says what was missed", async () => {
    const h = harness({ server: 3, held: 3 });
    h.wire.start();
    h.server = 5;
    h.sources[0].open();
    await settled();
    expect([h.rev(), h.reads]).toEqual([5, 1]);

    h.visible = false;
    h.wire.visibilityChanged();
    expect(h.sources[0].closed).toBe(true);
    expect(h.pushed.at(-1)).toBe(false);
    h.visible = true;
    h.wire.visibilityChanged();
    h.server = 9;
    h.sources[1].open();
    await settled();
    expect(h.rev()).toBe(9);
  });

  test("a stream that stays down hands the screen back to its timer, with a read now", async () => {
    const h = harness({ server: 4, held: 3 });
    h.wire.start();
    h.sources[0].emit("plays", change(4));
    h.server = 7;
    h.sources[0].drop();
    expect(h.timers.at(-1)!.ms).toBe(WIRE_GRACE);
    h.timers.at(-1)!.fn();
    await settled();
    expect(h.pushed).toEqual([true, false]);
    expect([h.rev(), h.reads]).toEqual([7, 1]);
  });

  test("a refused stream is asked for again, but not once the sheet has gone", async () => {
    const h = harness({ server: 3, held: 3 });
    h.wire.start();
    h.sources[0].drop(true);
    h.timers.find((t) => t.ms === WIRE_RETRY)!.fn();
    expect(h.sources).toHaveLength(2);
    h.sources[1].drop(true);
    h.wire.stop();
    for (const t of h.timers) t.fn();
    await settled();
    expect(h.sources).toHaveLength(2);
    expect([h.pushed.length, h.reads]).toEqual([0, 0]);
  });

  test("a wire that knows no topics sends the night's sheet: the screen stays on its timer", async () => {
    const h = harness({ server: 3, held: 3 });
    h.wire.start();
    h.sources[0].emit("snapshot", { game_date: "2026-12-22", written_at: null, games: [], lines: [] });
    h.sources[0].emit("plays", "not json");
    h.sources[0].emit("plays", change(4, { game_id: "0022600401" as PlaysChange["game_id"] }));
    await settled();
    expect([h.rev(), h.pushed.length]).toEqual([3, 0]);
  });
});
