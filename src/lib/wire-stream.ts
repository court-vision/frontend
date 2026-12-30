/**
 * One stream off the live wire (gofer's cmd/live-wire): server-sent events on
 * the topics its address names (`?topics=`; none is the night's sheet). Open
 * while it is wanted and the tab is shown, closed otherwise. The browser
 * reconnects a stream that drops; one the wire refused it gives up on, so that
 * one is asked for again here.
 *
 * Three things ride on it: the tab's live box scores (src/lib/live-wire.ts),
 * the plays of the game an open sheet shows (src/lib/plays-wire.ts) and which
 * of the account's leagues have changed (src/lib/league-wire.ts).
 */

/** The wire's origin; empty = no stream. */
export const LIVE_WIRE_URL = (process.env.NEXT_PUBLIC_LIVE_WIRE_URL ?? "").trim().replace(/\/+$/, "");

/** A stream that drops is given this long to come back before its screens go back to reading on their own. */
export const WIRE_GRACE = 5_000;
/** A stream the wire refused (the browser does not retry those) is asked for again after this. */
export const WIRE_RETRY = 30_000;

const OPEN = 1; // EventSource.OPEN
const CLOSED = 2; // EventSource.CLOSED: the browser gave up on it

/** What a stream needs of EventSource (a fake in tests). */
export interface WireSource {
  readonly readyState: number;
  onopen: ((ev: Event) => unknown) | null;
  onerror: ((ev: Event) => unknown) | null;
  addEventListener(type: string, listener: (ev: MessageEvent) => void): void;
  close(): void;
}

/** What a stream needs of the browser. */
export interface StreamDeps {
  open: (url: string) => WireSource;
  visible: () => boolean;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
}

export interface StreamHandlers {
  /** By event name, each with its data as sent (JSON). */
  events: Record<string, (data: string) => void>;
  /** It is up, for the first time or again. */
  opened?: () => void;
  /** It dropped, and was not back within WIRE_GRACE. */
  lost?: () => void;
  /** It was closed here: nobody wants it, or the tab was hidden. */
  closed?: () => void;
}

export class WireStream {
  private wanted = false;
  private source: WireSource | null = null;
  private grace: unknown = null;

  constructor(
    private readonly deps: StreamDeps,
    private readonly url: string,
    private readonly on: StreamHandlers
  ) {}

  want(on: boolean): void {
    this.wanted = on;
    this.sync();
  }

  /** The tab was shown or hidden. */
  visibilityChanged(): void {
    this.sync();
  }

  isOpen(): boolean {
    return this.source?.readyState === OPEN;
  }

  private sync(): void {
    const should = this.wanted && this.deps.visible();
    if (should && !this.source) this.connect();
    else if (!should && this.source) this.close();
  }

  private connect(): void {
    const source = this.deps.open(this.url);
    this.source = source;
    source.onopen = () => {
      this.cancelGrace();
      this.on.opened?.();
    };
    source.onerror = () => {
      // A refused stream (a cap, a deploy's 502) is not retried by the browser: ask again later.
      if (source.readyState === CLOSED && this.source === source) {
        this.source = null;
        this.deps.setTimer(() => this.sync(), WIRE_RETRY);
      }
      this.dropped();
    };
    for (const [name, take] of Object.entries(this.on.events)) source.addEventListener(name, (ev) => take(ev.data));
  }

  private close(): void {
    this.source?.close();
    this.source = null;
    this.cancelGrace();
    this.on.closed?.();
  }

  private dropped(): void {
    if (this.grace != null) return;
    this.grace = this.deps.setTimer(() => {
      this.grace = null;
      this.on.lost?.();
    }, WIRE_GRACE);
  }

  private cancelGrace(): void {
    if (this.grace != null) this.deps.clearTimer(this.grace);
    this.grace = null;
  }
}

/** The browser itself, for a stream outside a test. */
export const browserStream = (): StreamDeps => ({
  open: (url) => new EventSource(url),
  visible: () => document.visibilityState !== "hidden",
  setTimer: (fn, ms) => window.setTimeout(fn, ms),
  clearTimer: (t) => window.clearTimeout(t as number),
});

/** Whether this browser can hold a stream, and there is a wire to hold one to. */
export const canStream = () => LIVE_WIRE_URL !== "" && typeof window !== "undefined" && typeof EventSource !== "undefined";

/** Tells `stream` each time the tab is shown or hidden, until the function this returns is called. */
export function followVisibility(stream: { visibilityChanged(): void }): () => void {
  const changed = () => stream.visibilityChanged();
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}
