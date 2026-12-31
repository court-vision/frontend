import { API_BASE } from "@cv/core/endpoints";
import type { routes } from "@cv/core/types/generated/api";

/** The routes that take one. Named here, not called like the others: a call of ours is labelled JSON, and asks first (CORS). */
const ROUTES = {
  timings: "POST /v1/timings/browser",
  pages: "POST /v1/pages/seen",
} as const satisfies Record<string, keyof routes>;

type Beacon = keyof typeof ROUTES;

export const beaconUrl = (to: Beacon) => `${API_BASE}${ROUTES[to].slice("POST ".length)}`;

const URLS = new Set((Object.keys(ROUTES) as Beacon[]).map(beaconUrl));
export const isBeacon = (url: string) => URLS.has(url);

/**
 * Tell the API something that nobody waits for the answer to. It goes as text/plain, which needs no CORS preflight, and
 * is still sent while the page closes (keepalive). One that is lost costs the dashboard a few numbers, nothing else.
 */
export function sendBeacon<B extends Beacon>(to: B, body: routes[(typeof ROUTES)[B]]["takes"]): void {
  fetch(beaconUrl(to), {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "text/plain" },
    credentials: "omit",
    keepalive: true,
  }).catch(() => {});
}
