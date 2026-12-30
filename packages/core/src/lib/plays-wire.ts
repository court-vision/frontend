/**
 * One game's plays pushed to the sheet that shows it: a stream of its own on
 * the live wire's topic `plays:<game id>`, held only while that sheet is open
 * and the game isn't settled (packages/core/src/hooks/useGamePlays.ts).
 *
 * The screen reads the game's plays from the API once. Each event is one
 * change (typestry's PlaysChange) from the revision before its own, so the
 * next one is laid over what is held with no read; when one was missed the
 * game is read again. It is also read each time the stream comes up, since
 * nothing says what was pushed while it was down.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { PlaysChange } from "typestry/data-platform";
import { layPlays } from "@cv/core/lib/game-plays";
import { WireStream, type StreamDeps } from "@cv/core/lib/wire-stream";
import type { GamePlaysData } from "@cv/core/types/games";

export interface PlaysWireDeps extends StreamDeps {
  url: string;
  client: QueryClient;
  /** The query that holds the game's plays. */
  queryKey: QueryKey;
  gameId: string;
  /**
   * Whether plays are being pushed: true from the first one, not from the
   * stream's opening, so a wire that knows no topics (an older build, which
   * sends the night's sheet to everyone) never takes a screen off its timer.
   */
  onPushed: (pushed: boolean) => void;
}

export class PlaysWire {
  private on = false;
  private readonly stream: WireStream;

  constructor(private readonly deps: PlaysWireDeps) {
    this.stream = new WireStream(deps, `${deps.url}/v1/live/stream?topics=plays:${deps.gameId}`, {
      events: { plays: (data) => this.take(data) },
      opened: () => void this.read(),
      lost: () => {
        if (!this.on) return;
        deps.onPushed(false);
        void this.read();
      },
      closed: () => deps.onPushed(false),
    });
  }

  start(): void {
    this.on = true;
    this.stream.want(true);
  }

  stop(): void {
    this.on = false;
    this.stream.want(false);
  }

  /** The tab was shown or hidden. */
  visibilityChanged(): void {
    this.stream.visibilityChanged();
  }

  private take(data: string): void {
    let change: PlaysChange;
    try {
      change = JSON.parse(data) as PlaysChange;
    } catch {
      return;
    }
    if (change?.game_id !== this.deps.gameId || !Array.isArray(change.plays) || !Array.isArray(change.gone)) return;
    this.deps.onPushed(true);
    this.lay(change);
  }

  private lay(change: PlaysChange): void {
    const { client, queryKey } = this.deps;
    const held = client.getQueryData<GamePlaysData | null>(queryKey);
    if (held === undefined) {
      // The first read is still out, and may have left before this change was kept.
      void this.read().then(() => {
        if (this.on && client.getQueryData(queryKey) !== undefined) this.lay(change);
      });
      return;
    }
    const next = layPlays(held, change);
    if (next === "gap") void this.read();
    else if (next !== held) client.setQueryData(queryKey, next);
  }

  private read(): Promise<void> {
    return this.deps.client.refetchQueries({ queryKey: this.deps.queryKey, exact: true, type: "active" });
  }
}
