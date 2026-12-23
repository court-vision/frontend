/**
 * The terminal's streams off the live wire, handed to the shell as they come: the games' plays (its
 * `plays` command) and the night's box scores (`matchup --watch`). Nothing is worked out here: the
 * shell lays each change over the plays it holds, and reads from the API when a stream comes up, when a
 * change was missed or when one of its players scored (features/terminal/src/shell/plays.rs and
 * watch.rs). A stream reconnects itself (wire-stream.ts).
 */
import type { PlaysChange } from "typestry/data-platform";
import { WireStream, type StreamDeps } from "@/lib/wire-stream";

/** The stream itself: it is up (again), it dropped. */
type StreamEvent = { event: "_up" } | { event: "_lost" };

/** What the shell is told of the plays: a game's changed. */
export type PlaysEvent = StreamEvent | { event: "plays"; data: PlaysChange };

/** What the shell is told of the box scores: players' lines changed, a game ended. */
export type ScoresEvent = StreamEvent | { event: "lines" | "final"; data: unknown };

export interface FollowDeps extends StreamDeps {
  /** The live wire's origin. */
  url: string;
  /** Calls back each time the tab is shown or hidden, until the function it returns is called. */
  follow: (stream: WireStream) => () => void;
}

/** Holds one stream on these games' plays until `signal` stops it. */
export function followPlays(deps: FollowDeps, games: readonly string[], tell: (event: PlaysEvent) => void, signal: AbortSignal): Promise<void> {
  const topics = games.map((id) => `plays:${encodeURIComponent(id)}`).join(",");
  return followWire(deps, `?topics=${topics}`, ["plays"], (event, data) => tell({ event, data: data as PlaysChange }), tell, signal);
}

/** Holds one stream on the night's box scores until `signal` stops it. The whole sheet each stream
 *  opens with is left out: the shell has just read what it shows, and reads it again on `_up`. */
export function followScores(deps: FollowDeps, tell: (event: ScoresEvent) => void, signal: AbortSignal): Promise<void> {
  return followWire(deps, "", ["lines", "final"], (event, data) => tell({ event, data }), tell, signal);
}

/** Holds one stream until `signal` stops it, each of `kinds` read as JSON and handed on. */
function followWire<K extends string>(
  deps: FollowDeps,
  query: string,
  kinds: readonly K[],
  pushed: (event: K, data: unknown) => void,
  tell: (event: StreamEvent) => void,
  signal: AbortSignal
): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  const read = (kind: K) => (text: string) => {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return;
    }
    pushed(kind, data);
  };
  const stream = new WireStream(deps, `${deps.url}/v1/live/stream${query}`, {
    events: Object.fromEntries(kinds.map((kind) => [kind, read(kind)])),
    opened: () => tell({ event: "_up" }),
    lost: () => tell({ event: "_lost" }),
  });
  const unfollow = deps.follow(stream);
  return new Promise((resolve) => {
    signal.addEventListener(
      "abort",
      () => {
        unfollow();
        stream.want(false);
        resolve();
      },
      { once: true }
    );
    stream.want(true);
  });
}
