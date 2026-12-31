import { AppState } from "react-native";
import { fetch } from "expo/fetch";
import { LIVE_WIRE_URL, type StreamDeps, type WireSource } from "@cv/core/lib/wire-stream";

// EventSource's own numbers for where a stream stands
const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 2;

/**
 * Server-sent events over a streamed fetch: iOS and Android have no EventSource. It reads the parts the wire sends, and
 * comes back as a browser does: by itself when a stream ended (the wire ends each after ten minutes) or broke off, and
 * not when it was refused. That one the caller asks for again (WIRE_RETRY).
 */
class FetchSource implements WireSource {
  readyState = CONNECTING;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  private heard = new Map<string, (ev: MessageEvent) => void>();
  private stop = new AbortController();
  private again: ReturnType<typeof setTimeout> | undefined;
  /** How long until it comes back, in ms, until the wire names a time of its own (`retry:`). */
  private wait = 2_000;

  constructor(private readonly url: string) {
    void this.run();
  }

  addEventListener(type: string, listener: (ev: MessageEvent) => void): void {
    this.heard.set(type, listener);
  }

  close(): void {
    this.readyState = CLOSED;
    clearTimeout(this.again);
    this.stop.abort();
  }

  private async run(): Promise<void> {
    let refused = false;
    try {
      const res = await fetch(this.url, { headers: { Accept: "text/event-stream" }, signal: this.stop.signal });
      // Closed while the answer was on its way in: nobody's stream any more
      if (this.readyState === CLOSED) return;
      refused = !res.ok || !res.body || !res.headers.get("content-type")?.startsWith("text/event-stream");
      if (!refused) await this.read(res.body!);
    } catch {
      // the network went, or it was closed here
    }
    if (this.readyState === CLOSED) return;
    if (refused) this.close();
    else {
      this.readyState = CONNECTING;
      this.again = setTimeout(() => void this.run(), this.wait);
    }
    this.onerror?.({} as Event);
  }

  /** One stream, to its end. */
  private async read(body: ReadableStream<Uint8Array>): Promise<void> {
    this.readyState = OPEN;
    this.onopen?.({} as Event);
    const reader = body.getReader();
    const text = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer = (buffer + text.decode(value, { stream: true })).replace(/\r\n/g, "\n");
      for (let end = buffer.indexOf("\n\n"); end !== -1; end = buffer.indexOf("\n\n")) {
        this.tell(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
      }
    }
  }

  private tell(raw: string): void {
    let name = "message";
    const data: string[] = [];
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      else if (/^retry: ?\d+$/.test(line)) this.wait = Number(line.slice(6));
    }
    if (data.length) this.heard.get(name)?.({ data: data.join("\n") } as MessageEvent);
  }
}

export const browserStream = (): StreamDeps => ({
  open: (url) => new FetchSource(url),
  visible: () => AppState.currentState === "active",
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
});

export const canStream = () => LIVE_WIRE_URL !== "";

export function followVisibility(stream: { visibilityChanged(): void }): () => void {
  const on = AppState.addEventListener("change", () => stream.visibilityChanged());
  return () => on.remove();
}
