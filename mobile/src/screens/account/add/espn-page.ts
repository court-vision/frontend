/**
 * ESPN's own sign-in page, and the one thing the app reads on it: the two cookies ESPN leaves once somebody is signed in, which
 * the website's bookmark reads too. Never what is typed. That page is the only one shown, and only its words are listened to.
 */
import { signedInCookies, type EspnCookies } from "@cv/core/lib/espn-cookies";

const HOST = "www.espn.com";
export const ESPN_SIGN_IN = `https://${HOST}/login`;

/**
 * Runs in the page, before the page's own code. It watches for ESPN's sign-in cookie and hands over that one and the account's,
 * again when they change: they are written one after the other.
 */
export const WATCH_SIGN_IN = `(function () {
  if (window.top !== window || location.origin !== "https://${HOST}") return;
  var told = "";
  setInterval(function () {
    var two = document.cookie.split("; ").filter(function (c) { return /^(espn_s2|SWID)=/.test(c); }).join("; ");
    if (two === told || two.indexOf("espn_s2=") < 0) return;
    told = two;
    window.ReactNativeWebView.postMessage(two);
  }, 250);
})();
true;`;

const read = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
const isSignIn = (at: URL) => at.origin === `https://${HOST}` && /^\/login(\/|$)/.test(at.pathname);

/** What the page said, when it is ESPN's sign-in that said it and somebody is signed in there. A frame in it says its own address. */
export function signedIn({ url, data }: { url: string; data: string }): EspnCookies | null {
  const from = read(url);
  return from && isSignIn(from) ? signedInCookies(data) : null;
}

/**
 * Where the page may go: `stays` on the sign-in, `leaves` for the rest of ESPN, which is how it ends (signed in, or its X),
 * `out` to a page of somebody else's, for the browser, and nowhere else.
 */
export function goesTo(url: string): "stays" | "leaves" | "out" | "nowhere" {
  const to = read(url);
  if (url === "about:blank" || (to && isSignIn(to))) return "stays";
  if (!to || !/^https?:$/.test(to.protocol)) return "nowhere";
  if (to.hostname === "espn.com" || to.hostname.endsWith(".espn.com")) return "leaves";
  return to.protocol === "https:" ? "out" : "nowhere";
}
