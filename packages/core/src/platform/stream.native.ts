import { AppState } from "react-native";
import { fetch } from "expo/fetch";
import { LIVE_WIRE_URL, type StreamDeps, type WireSource } from "@cv/core/lib/wire-stream";

/** Server-sent events over a streamed fetch: iOS and Android have no EventSource. It reads the parts the wire sends. */
class FetchSource implements WireSource {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  private heard = new Map<string, (ev: MessageEvent) => void>();
  private stop = new AbortController();

  constructor(private readonly url: string) {
    void this.run();
  }

  addEventListener(type: string, listener: (ev: MessageEvent) => void): void {
    this.heard.set(type, listener);
  }

  close(): void {
    this.readyState = 2;
    this.stop.abort();
  }

  private async run(): Promise<void> {
    try {
      const res = await fetch(this.url, { headers: { Accept: "text/event-stream" }, signal: this.stop.signal });
      if (!res.ok || !res.body) throw new Error(`The wire answered ${res.status}`);
      this.readyState = 1;
      this.onopen?.({} as Event);
      const reader = res.body.getReader();
      const text = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer = (buffer + text.decode(value, { stream: true })).replace(/\r\n/g, "\n");
        for (let end = buffer.indexOf("\n\n"); end !== -1; end = buffer.indexOf("\n\n")) {
          this.tell(buffer.slice(0, end));
          buffer = buffer.slice(end + 2);
        }
      }
    } catch {
      // dropped, refused or closed here: all the same below
    }
    if (this.readyState === 2) return;
    // Given up on, as a browser does with a refused stream: the caller asks again (WIRE_RETRY)
    this.readyState = 2;
    this.onerror?.({} as Event);
  }

  private tell(raw: string): void {
    let name = "message";
    const data: string[] = [];
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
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
