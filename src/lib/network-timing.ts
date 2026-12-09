/**
 * The browser's half of each api call, sent back so the Latency page on
 * data.courtvision.dev can show the trip between the browser and the api
 * ("Network (ours)"), which no server sees.
 *
 * Every api answer carries `Server-Timing: cv;desc="<key>", app;dur=<ms>`, and
 * `Timing-Allow-Origin` for our own pages, so the browser's Resource Timing
 * entry for the call has the request's key, the api's own time and the call's
 * phases. `timingOf` turns one entry into what only the browser saw;
 * `startNetworkTiming` watches for entries and posts them in small batches to
 * the api's beacon as text/plain, which needs no CORS preflight and is still
 * sent while the page closes (keepalive). Nothing but keys and milliseconds
 * leaves the page.
 */

import { API_BASE } from "@/endpoints";

export const BEACON_PATH = "/v1/timings/browser";
/** How often waiting timings are sent while the page is open. */
export const FLUSH_MS = 10_000;
/** Timings per beacon: the api keeps at most this many of one. */
export const MAX_BATCH = 100;
/** A timing longer than this is a tab put to sleep, not a trip; the api drops it too. */
const MAX_MS = 120_000;
/** Keys remembered so a timing is sent once; a long session forgets the oldest. */
const MAX_SEEN = 5_000;
const KEY = /^[0-9a-f]{16}$/;

export type BrowserTiming = {
  key: string;
  /** DNS, TCP and TLS for a new connection; 0 on a reused one. */
  setup_ms: number;
  /** The request leaving to the reply's last byte, less the api's own time: the trip both ways. */
  transit_ms: number;
  /** The fetch starting to the request leaving, less setup: the browser's queue and any CORS preflight. */
  queued_ms: number;
  protocol: string | null;
};

export type TimingEntry = Pick<
  PerformanceResourceTiming,
  | "name"
  | "initiatorType"
  | "fetchStart"
  | "domainLookupStart"
  | "connectEnd"
  | "requestStart"
  | "responseEnd"
  | "transferSize"
  | "nextHopProtocol"
> & { serverTiming: readonly Pick<PerformanceServerTiming, "name" | "duration" | "description">[] };

const round = (ms: number) => Math.round(ms * 10) / 10;

/** What only the browser saw of one api call, or null for anything else. */
export function timingOf(entry: TimingEntry, apiOrigin: string): BrowserTiming | null {
  if (entry.initiatorType !== "fetch" && entry.initiatorType !== "xmlhttprequest") return null;
  let url: URL;
  try {
    url = new URL(entry.name);
  } catch {
    return null;
  }
  if (url.origin !== apiOrigin || url.pathname === BEACON_PATH) return null;
  const key = entry.serverTiming.find((t) => t.name === "cv")?.description;
  const app = entry.serverTiming.find((t) => t.name === "app")?.duration;
  if (!key || !KEY.test(key) || app === undefined) return null;
  // Phases read 0 when the api did not allow this page to see them, and a copy from
  // the browser's own cache (nothing transferred) made no trip.
  if (entry.requestStart <= 0 || entry.responseEnd <= 0 || entry.transferSize === 0) return null;
  const setup = entry.domainLookupStart > 0 ? Math.max(0, entry.connectEnd - entry.domainLookupStart) : 0;
  const transit = Math.max(0, entry.responseEnd - entry.requestStart - app);
  const queued = Math.max(0, entry.requestStart - entry.fetchStart - setup);
  if ([setup, transit, queued].some((ms) => !Number.isFinite(ms) || ms > MAX_MS)) return null;
  return {
    key,
    setup_ms: round(setup),
    transit_ms: round(transit),
    queued_ms: round(queued),
    protocol: entry.nextHopProtocol || null,
  };
}

let stop: (() => void) | null = null;

/**
 * Watch this page's api calls and send their timings back. Once per page; returns
 * the function that stops it (and sends what is waiting).
 */
export function startNetworkTiming(apiBase: string = API_BASE): () => void {
  if (stop) return stop;
  if (typeof window === "undefined" || typeof PerformanceObserver === "undefined") return () => {};
  if (!PerformanceObserver.supportedEntryTypes?.includes("resource")) return () => {};
  let origin: string;
  try {
    origin = new URL(apiBase).origin;
  } catch {
    return () => {};
  }

  const pending: BrowserTiming[] = [];
  const seen = new Set<string>();
  const flush = () => {
    while (pending.length) {
      const batch = pending.splice(0, MAX_BATCH);
      fetch(`${origin}${BEACON_PATH}`, {
        method: "POST",
        body: JSON.stringify({ timings: batch }),
        headers: { "Content-Type": "text/plain" },
        credentials: "omit",
        keepalive: true,
      }).catch(() => {
        // A lost beacon costs the dashboard a few timings, nothing else.
      });
    }
  };
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
      const timing = timingOf(entry, origin);
      if (!timing || seen.has(timing.key)) continue;
      if (seen.size >= MAX_SEEN) seen.clear();
      seen.add(timing.key);
      pending.push(timing);
    }
    if (pending.length >= MAX_BATCH) flush();
  });
  observer.observe({ type: "resource", buffered: true });
  const timer = window.setInterval(flush, FLUSH_MS);
  const onHidden = () => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("pagehide", flush);

  stop = () => {
    observer.disconnect();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("pagehide", flush);
    flush();
    stop = null;
  };
  return stop;
}
