/**
 * The terminal's stream of plays (its `plays` command): the live wire's topics of the games asked
 * for, handed to the shell as they come. Nothing is worked out here: the shell lays each change over
 * the plays it holds, and reads a game from the API when the stream comes up or a change was missed
 * (features/terminal/src/shell/plays.rs). The stream reconnects itself (wire-stream.ts).
 */
import type { PlaysChange } from "typestry/data-platform";
import { WireStream, type StreamDeps } from "@/lib/wire-stream";

/** What the shell is told of the stream: it is up (again), it dropped, a game's plays changed. */
export type PlaysEvent = { event: "_up" } | { event: "_lost" } | { event: "plays"; data: PlaysChange };

export interface FollowDeps extends StreamDeps {
  /** The live wire's origin. */
  url: string;
  /** Calls back each time the tab is shown or hidden, until the function it returns is called. */
  follow: (stream: WireStream) => () => void;
}

/** Holds one stream on these games' plays until `signal` stops it. */
export function followPlays(deps: FollowDeps, games: readonly string[], tell: (event: PlaysEvent) => void, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  const topics = games.map((id) => `plays:${encodeURIComponent(id)}`).join(",");
  const stream = new WireStream(deps, `${deps.url}/v1/live/stream?topics=${topics}`, {
    events: {
      plays: (data) => {
        let change: PlaysChange;
        try {
          change = JSON.parse(data) as PlaysChange;
        } catch {
          return;
        }
        tell({ event: "plays", data: change });
      },
    },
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
