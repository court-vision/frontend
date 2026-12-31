/**
 * The website's own analytics: each page says that it was opened, and how fast it was for the person who opened it, for
 * the Website page on data.courtvision.dev. The API counts them (backend services/page_metrics.py).
 *
 * Nothing here says who somebody is, and nothing is kept in their browser for it: no cookie, no id. What a page is called
 * comes from a short list, so a draft room's number or a search never leaves the browser.
 */

import { ALL_DESKS, isDeskDemo } from "@cv/core/desks/desk/routes";
import { sendBeacon } from "@/lib/beacon";
import { useGuest } from "@cv/core/lib/guest";
import { captureError } from "@/lib/report-error";
import { hasSessionHint } from "@/lib/session-hint";
import type { PagesSeen, PageSpeed } from "@cv/core/types/generated/api";

type Page = PageSpeed["page"];

/** Previews, local builds and the app map's crawl are nobody's visit. */
export const COUNTED = process.env.NEXT_PUBLIC_VERCEL_ENV === "production";

const ROOM = /^\/draft\/[^/]+(\/recap)?$/;

/** What a page is counted as. A page the API has no name for doesn't type-check: it gets one in the backend's schemas/pages.py. */
export function pageOf(pathname: string, search: URLSearchParams): Page {
  const path = pathname.replace(/(.)\/$/, "$1");
  const room = ROOM.exec(path);
  const desk = room ? (room[1] ? "/draft/recap" : "/draft/room") : ALL_DESKS.find((d) => d.href === path)?.href;
  if (desk) return isDeskDemo(path, search) ? (`${desk}?demo` as const) : desk;
  if (path === "/" || path === "/privacy" || path === "/cv" || path === "/app/sign-in" || path === "/app/signed-in") return path;
  // Clerk's forms have steps under them (/sign-up/verify-email-address)
  const form = (["/sign-in", "/sign-up"] as const).find((at) => path === at || path.startsWith(`${at}/`));
  return form ?? "not found";
}

/** By what somebody points with, since a phone on its side is as wide as a small window: `shortSide` is their screen's, in pixels. */
export function deviceOf(finger: boolean, shortSide: number): PagesSeen["device"] {
  if (!finger) return "computer";
  return shortSide < 600 ? "phone" : "tablet";
}

/** The site whose link led to this document, or null: a referrer of our own is somebody going around. */
export function siteBefore(referrer: string, host: string): string | null {
  const before = /^[a-z][a-z-]*:\/\/([^/]+)/.exec(referrer)?.[1];
  return before && before !== host ? before : null;
}

const VITALS: Partial<Record<string, PageSpeed["vital"]>> = { TTFB: "ttfb", FCP: "fcp", LCP: "lcp", INP: "inp", CLS: "cls" };
/** As many as the API keeps of one beacon. */
const MAX_SPEEDS = 10;

/** What we read of a web vital, as Next hands it over (its own type for it isn't published). */
interface Metric {
  name: string;
  value: number;
  navigationType: string;
  /** The page it is about, where the browser times going from page to page; elsewhere the one that loaded. */
  navigationURL?: string;
  entries: readonly { startTime: number }[];
}

interface Opened {
  page: Page;
  /** On the document's clock, as its performance entries are. */
  at: number;
  /** It came back from the browser's own cache, as it was left. */
  back?: boolean;
}

/**
 * One web vital as the beacon says it, on the page that was open when it happened: a document's slowest click may have been
 * three desks after the one it loaded with. Null when it isn't ours to send.
 */
export function speedOf(metric: Metric, opened: readonly Opened[]): PageSpeed | null {
  const { name, value, navigationType } = metric;
  const vital = VITALS[name];
  // Going from desk to desk loads no document. Some browsers time it as if it did, and mixed in it would make the others look slow.
  if (!vital || (navigationType === "soft-navigation" && (vital === "fcp" || vital === "lcp"))) return null;
  const page = pageMeasured(metric, opened);
  return page && value >= 0 ? { page, vital, value: Math.round(value * 1e4) / 1e4 } : null;
}

function pageMeasured({ navigationType, navigationURL, entries }: Metric, opened: readonly Opened[]): Page | undefined {
  const at = entries.at(-1)?.startTime;
  if (at !== undefined) return opened.findLast((o) => o.at <= at)?.page;
  // Nothing moved, or it came back. The URL is then still the one that loaded, and somebody may have gone on to another page since
  if (navigationType === "back-forward-cache") return opened.findLast((o) => o.back)?.page;
  if (!navigationURL) return opened.at(-1)?.page;
  const { pathname, searchParams } = new URL(navigationURL);
  return pageOf(pathname, searchParams);
}

const opened: Opened[] = [];
let speeds: PageSpeed[] = [];

function send(page: Page | null): void {
  const cookies = document.cookie.split("; ").map((c) => ({ name: c.split("=", 1)[0], value: c.slice(c.indexOf("=") + 1) }));
  const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  sendBeacon("pages", {
    who: hasSessionHint(cookies) ? "user" : useGuest.getState().guest ? "guest" : "visitor",
    device: deviceOf(matchMedia("(pointer: coarse)").matches, Math.min(screen.width, screen.height)),
    // The proxy says it (src/proxy.ts)
    country: navigation?.serverTiming?.find((t) => t.name === "country")?.description || null,
    came_from: siteBefore(document.referrer, location.host),
    opened: page,
    speeds: speeds.splice(0, MAX_SPEEDS),
  });
}

/** Somebody opened a page. What was measured since the last beacon goes with it. */
export function pageOpened(page: Page, back = false): void {
  if (navigator.webdriver) return;
  try {
    opened.push({ page, at: opened.length ? performance.now() : 0, back });
    send(page);
  } catch (error) {
    // This runs in an effect of the root layout, where an error would take the whole app down with it
    captureError(error);
  }
}

/**
 * Back to a page that the browser had kept as it was left: nothing renders again, so nobody else says that it was opened.
 * Call it before `useReportWebVitals`, whose vitals of that page look for it here. Returns how to stop.
 */
export function countReturns(): () => void {
  const onShow = (event: PageTransitionEvent) => {
    const left = opened.at(-1);
    if (event.persisted && left) pageOpened(left.page, true);
  };
  window.addEventListener("pageshow", onShow, true);
  return () => window.removeEventListener("pageshow", onShow, true);
}

/** For Next's `useReportWebVitals`. */
export function speedMeasured(metric: Metric): void {
  if (navigator.webdriver) return;
  const speed = speedOf(metric, opened);
  if (speed) speeds.push(speed);
}

/** Send the rest when the page is left: the last vitals are only known then. Returns how to stop. */
export function sendSpeedsOnLeave(): () => void {
  const flush = () => {
    while (speeds.length) send(null);
  };
  // The vitals' own listener is on the window's way down, so it has said them by the time this one is reached
  const onHidden = () => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("pagehide", flush);
  return () => {
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("pagehide", flush);
  };
}
