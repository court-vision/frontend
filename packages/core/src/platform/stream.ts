import { LIVE_WIRE_URL, type StreamDeps } from "@cv/core/lib/wire-stream";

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
