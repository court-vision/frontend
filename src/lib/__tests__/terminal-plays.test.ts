import { describe, expect, test } from "bun:test";
import type { PlaysChange } from "typestry/data-platform";
import { followPlays, followScores, type FollowDeps, type PlaysEvent, type ScoresEvent } from "../terminal-plays";
import { WIRE_GRACE, WIRE_RETRY, type WireSource } from "../wire-stream";

const SPURS = "0022600400";
const HEAT = "0022600401";

class FakeSource implements WireSource {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  private listeners = new Map<string, (ev: MessageEvent) => void>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  drop(refused: boolean) {
    this.readyState = refused ? 2 : 0;
    this.onerror?.(new Event("error"));
  }
  emit(type: string, data: string) {
    this.listeners.get(type)?.({ data } as MessageEvent);
  }
}

type Told = PlaysEvent | ScoresEvent;

const spursAndHeat = (deps: FollowDeps, tell: (event: Told) => void, stop: AbortSignal) => followPlays(deps, [SPURS, HEAT], tell, stop);

function harness(follow = spursAndHeat) {
  const h = {
    sources: [] as FakeSource[],
    timers: [] as { fn: () => void; ms: number; cleared: boolean }[],
    told: [] as Told[],
    stop: new AbortController(),
    followed: 0,
    ended: false,
  };
  const done = follow(
    {
      url: "https://wire.test",
      open: (url) => {
        const s = new FakeSource(url);
        h.sources.push(s);
        return s;
      },
      visible: () => true,
      setTimer: (fn, ms) => h.timers.push({ fn, ms, cleared: false }) - 1,
      clearTimer: (t) => {
        h.timers[t as number].cleared = true;
      },
      follow: () => {
        h.followed++;
        return () => h.followed--;
      },
    },
    (e) => h.told.push(e),
    h.stop.signal
  ).then(() => {
    h.ended = true;
  });
  return { ...h, h, done };
}

const change = (rev: number): PlaysChange => ({ game_id: SPURS as PlaysChange["game_id"], game_date: "2026-12-22", rev, final: false, plays: [], gone: [7] });

describe("the terminal's stream of plays", () => {
  test("one stream on the games' topics, each change handed over as it was sent", () => {
    const { h } = harness();
    expect(h.sources.map((s) => s.url)).toEqual([`https://wire.test/v1/live/stream?topics=plays:${SPURS},plays:${HEAT}`]);
    h.sources[0].open();
    h.sources[0].emit("plays", JSON.stringify(change(41)));
    h.sources[0].emit("plays", "not json");
    // A wire that knows no topics sends the night's sheet: nothing for the shell.
    h.sources[0].emit("snapshot", "{}");
    expect(h.told).toEqual([{ event: "_up" }, { event: "plays", data: change(41) }]);
  });

  test("a dropped stream says so once it has been away a while, and says when it is back", () => {
    const { h } = harness();
    h.sources[0].open();
    h.sources[0].drop(false);
    expect(h.told).toEqual([{ event: "_up" }]);
    h.timers.find((t) => t.ms === WIRE_GRACE)!.fn();
    h.sources[0].open();
    expect(h.told).toEqual([{ event: "_up" }, { event: "_lost" }, { event: "_up" }]);
  });

  test("a refused stream is asked for again", () => {
    const { h } = harness();
    h.sources[0].drop(true);
    h.timers.find((t) => t.ms === WIRE_RETRY)!.fn();
    expect(h.sources).toHaveLength(2);
    h.sources[1].open();
    expect(h.told).toEqual([{ event: "_up" }]);
  });

  test("stopping closes the stream and ends the call", async () => {
    const { h, done } = harness();
    h.sources[0].open();
    expect(h.followed).toBe(1);
    h.stop.abort();
    await done;
    expect(h.ended).toBe(true);
    expect(h.sources[0].readyState).toBe(2);
    expect(h.followed).toBe(0);
  });
});

test("the night's box scores: what changed and each game's end, without the sheet a stream opens with", () => {
  const { h } = harness(followScores);
  expect(h.sources.map((s) => s.url)).toEqual(["https://wire.test/v1/live/stream"]);
  h.sources[0].open();
  h.sources[0].emit("snapshot", "{}");
  const lines = { games: [], lines: [{ player_id: 1641705, fpts: 41.5 }] };
  h.sources[0].emit("lines", JSON.stringify(lines));
  h.sources[0].emit("final", JSON.stringify({ games: [] }));
  expect(h.told).toEqual([{ event: "_up" }, { event: "lines", data: lines }, { event: "final", data: { games: [] } }]);
});
