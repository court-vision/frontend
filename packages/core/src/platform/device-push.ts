/**
 * Push alerts in this browser: whether it can get them, its subscription, and the steps that turn them
 * on and off. The service worker (`public/sw.js`) only shows each alert and opens its page when it is
 * tapped; it caches nothing and handles no requests.
 *
 * iPhone and iPad get push only in the app added to the Home Screen (iOS 16.4 or later): Safari's tab
 * has no PushManager, so the Account desk says how to add it instead.
 */

export type PushSupport =
  /** Push works here. */
  | "ok"
  /** An iPhone or iPad outside the Home Screen app: push comes only to that app. */
  | "add-to-home-screen"
  /** No push in this browser (or not over https). */
  | "unsupported";

/** What this browser offers, read once from `window` (plain data, so the rules test without a browser). */
export interface BrowserEnv {
  userAgent: string;
  maxTouchPoints: number;
  /** Opened as an installed app (Home Screen icon, or installed from Chrome or Edge). */
  standalone: boolean;
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  secure: boolean;
}

/** An iPhone, iPod or iPad, including an iPad that asks for desktop pages (it says Macintosh, with touch). */
export function isAppleMobile(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function pushSupport(env: BrowserEnv): PushSupport {
  if (env.secure && env.serviceWorker && env.pushManager && env.notification) return "ok";
  if (isAppleMobile(env.userAgent, env.maxTouchPoints) && !env.standalone) return "add-to-home-screen";
  return "unsupported";
}

/** What to call this device on the Account desk: "iPhone · Home Screen app", "Mac · Chrome". */
export function deviceLabel(userAgent: string, maxTouchPoints: number, standalone: boolean): string {
  const ua = userAgent;
  const device = /iPhone|iPod/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
      ? "iPad"
      : /Android/.test(ua)
        ? /Mobile/.test(ua)
          ? "Android phone"
          : "Android tablet"
        : /CrOS/.test(ua)
          ? "Chromebook"
          : /Macintosh|Mac OS X/.test(ua)
            ? "Mac"
            : /Windows/.test(ua)
              ? "Windows"
              : /Linux/.test(ua)
                ? "Linux"
                : "This browser";
  if (standalone) return `${device} · ${isAppleMobile(ua, maxTouchPoints) ? "Home Screen app" : "installed app"}`;
  const browser = /Edg(A|iOS)?\//.test(ua)
    ? "Edge"
    : /SamsungBrowser\//.test(ua)
      ? "Samsung Internet"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  return browser ? `${device} · ${browser}` : device;
}

/** The server's key (base64url, no padding) as the bytes `pushManager.subscribe` takes. */
export function applicationServerKey(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameBytes(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

// ---------------------------------------------------------------------------
// The browser itself (client only)
// ---------------------------------------------------------------------------

export function browserEnv(): BrowserEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true,
    serviceWorker: "serviceWorker" in nav,
    pushManager: "PushManager" in window,
    notification: "Notification" in window,
    secure: window.isSecureContext,
  };
}

/** This browser, as the This device card reads it. */
export interface BrowserPush {
  support: PushSupport;
  /** The site's notification permission; null where there are no notifications. */
  permission: NotificationPermission | null;
  /** This browser's push subscription endpoint, null without one. */
  endpoint: string | null;
  /** What to call this device. */
  label: string;
}

const SW_URL = "/sw.js";

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return navigator.serviceWorker.getRegistration("/");
}

export async function readBrowserPush(): Promise<BrowserPush> {
  const env = browserEnv();
  const support = pushSupport(env);
  const label = deviceLabel(env.userAgent, env.maxTouchPoints, env.standalone);
  const permission = env.notification ? Notification.permission : null;
  if (support !== "ok") return { support, permission, endpoint: null, label };
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return { support, permission, endpoint: sub?.endpoint ?? null, label };
}

/** Calls `changed` when the site's notification permission does, until the function this returns is called. */
export function followBrowserPush(changed: () => void): () => void {
  let status: PermissionStatus | null = null;
  let gone = false;
  navigator.permissions
    ?.query({ name: "notifications" })
    .then((s) => {
      if (gone) return;
      status = s;
      s.addEventListener("change", changed);
    })
    .catch(() => {}); // a browser without the Permissions API still re-reads on focus
  return () => {
    gone = true;
    status?.removeEventListener("change", changed);
  };
}

/**
 * Turn push on in this browser: ask for permission (first, while the tap still counts as one: Safari
 * asks only from a tap), register the service worker and subscribe with the server's key. A
 * subscription made with another key is replaced. Throws with a line for the user when refused.
 */
export async function subscribeBrowser(publicKey: string): Promise<{ endpoint: string; p256dh: string; auth: string }> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked for Court Vision in this browser's settings"
        : "Notifications weren't allowed, so push alerts stay off here"
    );
  }
  await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  const key = applicationServerKey(publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameBytes(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) throw new Error("This browser gave no push address to send to");
  return { endpoint: json.endpoint, p256dh, auth };
}

/** Drop this browser's subscription, when it has one (the service worker stays: it does nothing without one). */
export async function unsubscribeBrowser(): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe();
}
