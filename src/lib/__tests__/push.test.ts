import { describe, expect, test } from "bun:test";
import { applicationServerKey, deviceLabel, isAppleMobile, pushSupport, type BrowserEnv } from "../push";
import { deliveryHelp, deliveryToast, deviceSub, shortDay } from "../push-copy";
import type { PushDevice } from "@/types/notifications";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS_EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";

const env = (over: Partial<BrowserEnv>): BrowserEnv => ({
  userAgent: MAC_CHROME,
  maxTouchPoints: 0,
  standalone: false,
  serviceWorker: true,
  pushManager: true,
  notification: true,
  secure: true,
  ...over,
});

describe("pushSupport", () => {
  test("a browser with a service worker, PushManager and notifications over https gets push", () => {
    expect(pushSupport(env({}))).toBe("ok");
    expect(pushSupport(env({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true }))).toBe("ok");
  });

  test("an iPhone in Safari's tab has no PushManager: it is told to add the app to the Home Screen", () => {
    expect(pushSupport(env({ userAgent: IPHONE, maxTouchPoints: 5, pushManager: false, notification: false }))).toBe("add-to-home-screen");
    // Chrome on an iPhone is WebKit too: the same answer
    expect(pushSupport(env({ userAgent: IPHONE_CHROME, maxTouchPoints: 5, pushManager: false }))).toBe("add-to-home-screen");
    // An iPad asking for desktop pages says Macintosh, with touch
    expect(pushSupport(env({ userAgent: IPAD_DESKTOP, maxTouchPoints: 5, pushManager: false }))).toBe("add-to-home-screen");
  });

  test("the Home Screen app on an iOS older than 16.4 has no push to offer, and no hint to add what is added", () => {
    expect(pushSupport(env({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true, pushManager: false }))).toBe("unsupported");
  });

  test("no push without https, and none in a browser that lacks it", () => {
    expect(pushSupport(env({ secure: false }))).toBe("unsupported");
    expect(pushSupport(env({ serviceWorker: false }))).toBe("unsupported");
    expect(pushSupport(env({ userAgent: FIREFOX, notification: false }))).toBe("unsupported");
  });
});

describe("isAppleMobile", () => {
  test("iPhones and iPads, not Macs", () => {
    expect(isAppleMobile(IPHONE, 5)).toBe(true);
    expect(isAppleMobile(IPAD_DESKTOP, 5)).toBe(true);
    expect(isAppleMobile(IPAD_DESKTOP, 0)).toBe(false);
    expect(isAppleMobile(MAC_CHROME, 0)).toBe(false);
  });
});

describe("deviceLabel", () => {
  test("the device and the browser, or the app when installed", () => {
    expect(deviceLabel(IPHONE, 5, true)).toBe("iPhone · Home Screen app");
    expect(deviceLabel(IPHONE, 5, false)).toBe("iPhone · Safari");
    expect(deviceLabel(IPAD_DESKTOP, 5, true)).toBe("iPad · Home Screen app");
    expect(deviceLabel(MAC_CHROME, 0, false)).toBe("Mac · Chrome");
    expect(deviceLabel(ANDROID_CHROME, 5, false)).toBe("Android phone · Chrome");
    expect(deviceLabel(ANDROID_CHROME, 5, true)).toBe("Android phone · installed app");
    expect(deviceLabel(WINDOWS_EDGE, 0, false)).toBe("Windows · Edge");
    expect(deviceLabel(FIREFOX, 0, false)).toBe("Linux · Firefox");
    expect(deviceLabel(IPHONE_CHROME, 5, false)).toBe("iPhone · Chrome");
  });
});

describe("applicationServerKey", () => {
  test("decodes base64url without padding into the key's bytes", () => {
    // 65 bytes, an uncompressed P-256 point's length: 0x04 then 64 more
    const bytes = Uint8Array.from({ length: 65 }, (_, i) => (i === 0 ? 4 : (i * 37) % 256));
    const b64url = Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(b64url).not.toContain("=");
    expect(Array.from(applicationServerKey(b64url))).toEqual(Array.from(bytes));
  });
});

describe("the This device card's words", () => {
  const device = (over: Partial<PushDevice>): PushDevice => ({
    id: 1,
    endpoint: "https://web.push.apple.com/x",
    label: "iPhone · Home Screen app",
    created_at: "2026-12-18T15:00:00Z",
    last_sent_at: null,
    failures: 0,
    ...over,
  });
  const now = Date.parse("2026-12-18T17:00:00Z");

  test("a device's line: since when, its last alert, failures in a row", () => {
    expect(deviceSub(device({}), now, "America/Los_Angeles")).toBe("On since Dec 18 · no alert yet");
    expect(deviceSub(device({ last_sent_at: "2026-12-18T15:00:00Z" }), now, "America/Los_Angeles")).toBe("On since Dec 18 · last alert 2 h ago");
    expect(deviceSub(device({ failures: 1 }), now, "America/Los_Angeles")).toBe("On since Dec 18 · no alert yet · the last one didn't get through");
    expect(deviceSub(device({ failures: 3 }), now, "America/Los_Angeles")).toContain("the last 3 didn't get through");
  });

  test("the day is the viewer's own", () => {
    expect(shortDay("2026-12-18T03:00:00Z", "America/Los_Angeles")).toBe("Dec 17");
    expect(shortDay("2026-12-18T03:00:00Z", "Europe/London")).toBe("Dec 18");
    expect(shortDay("not a date", "UTC")).toBe("");
  });

  test("the delivery line says what happens with and without devices", () => {
    expect(deliveryHelp("push", 0)).toContain("come by email");
    expect(deliveryHelp("push", 2)).toContain("every device with push on");
    expect(deliveryHelp("email", 1)).toContain("get nothing until you pick Push or Both");
    expect(deliveryHelp("both", 0)).toBe("Email, and push once a device turns it on.");
  });

  test("the toast after a pick never says push is on when no device has it", () => {
    expect(deliveryToast("push", 0)).toContain("email until a device turns push on");
    expect(deliveryToast("both", 0)).toContain("push once a device turns it on");
    expect(deliveryToast("email", 0)).toContain("even once a device turns push on");
    expect(deliveryToast("push", 1)).toBe("Saved: alerts come by push");
    expect(deliveryToast("both", 2)).toBe("Saved: alerts come by email and push");
  });
});
