/**
 * The terminal's stream of the live wire (its `plays` command and its game view): the plays of the
 * games asked for, and with the sheet the night's scores and lines, handed to the shell as they come.
 * Nothing is worked out here: the shell lays each change over what it holds, and reads a game from
 * the API when the stream comes up or a change was missed (features/terminal/src/shell/plays.rs and
 * game_view.rs). The stream reconnects itself (wire-stream.ts).
 */
import type { LiveSheet, PlaysChange } from "typestry/data-platform";
import { WireStream, type StreamDeps } from "@cv/core/lib/wire-stream";

/** The sheet's events: the whole of it, what changed of it, and a game that went final. */
const SHEET_EVENTS = ["snapshot", "lines", "final"] as const;

/** What the shell is told of the stream: it is up (again), it dropped, a game's plays or the sheet changed. */
export type PlaysEvent = { event: "_up" } | { event: "_lost" } | { event: "plays"; data: PlaysChange } | { event: (typeof SHEET_EVENTS)[number]; data: LiveSheet };

/** What is followed: some games' plays, and the night's sheet too when the view on screen shows it. */
export interface Followed {
  games: readonly string[];
  sheet: boolean;
}

export interface FollowDeps extends StreamDeps {
  /** The live wire's origin. */
  url: string;
  /** Calls back each time the tab is shown or hidden, until the function it returns is called. */
  follow: (stream: WireStream) => () => void;
}

/** Holds one stream until `signal` stops it. */
export function followPlays(deps: FollowDeps, { games, sheet }: Followed, tell: (event: PlaysEvent) => void, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  const topics = [...(sheet ? ["sheet"] : []), ...games.map((id) => `plays:${encodeURIComponent(id)}`)].join(",");
  const hand = (event: Exclude<PlaysEvent["event"], "_up" | "_lost">) => (data: string) => {
    let read: unknown;
    try {
      read = JSON.parse(data);
    } catch {
      return;
    }
    tell({ event, data: read } as PlaysEvent);
  };
  const stream = new WireStream(deps, `${deps.url}/v1/live/stream?topics=${topics}`, {
    events: Object.fromEntries((sheet ? ["plays" as const, ...SHEET_EVENTS] : ["plays" as const]).map((event) => [event, hand(event)])),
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
