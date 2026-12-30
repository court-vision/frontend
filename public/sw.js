/*
 * Court Vision's service worker: push alerts, nothing else. It shows each alert the server pushes and
 * opens the alert's page when it is tapped. It caches nothing and handles no requests (no fetch
 * listener), so pages load exactly as they would without it.
 *
 * A push's data is the JSON that gofer's notifier builds (internal/notify/push.go), which sends them all:
 *   { "title": "...", "body": "...", "url": "/week?team=12", "tag": "lineup-12" }
 * `url` is a path on this site, or an https address on courtvision.dev (an ops alert opens the ops
 * dashboard); anything else opens the app's start.
 *
 * The Account desk registers it (packages/core/src/platform/device-push.ts) when push alerts are turned on in a browser.
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/** The push's JSON, or a plain line when it isn't JSON. */
function readPush(event) {
  if (!event.data) return {};
  try {
    const data = event.data.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return { body: event.data.text() };
  }
}

/** Where a tap goes: a page on this site or on another of Court Vision's, else the app's start. */
function tapUrl(url) {
  const start = new URL("/", self.location.origin);
  try {
    const target = new URL(typeof url === "string" ? url : "/", start);
    const ours = target.protocol === "https:" && /(^|\.)courtvision\.dev$/.test(target.hostname);
    return target.origin === start.origin || ours ? target : start;
  } catch {
    return start;
  }
}

self.addEventListener("push", (event) => {
  const data = readPush(event);
  const title = typeof data.title === "string" && data.title ? data.title : "Court Vision";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/app-icon/192.png",
    data: { url: tapUrl(data.url).href },
  };
  if (typeof data.tag === "string" && data.tag) {
    // A newer alert about the same thing replaces the older one, and still tells the user
    options.tag = data.tag;
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = tapUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      // Another site's page gets a window of its own: the app stays where it is
      if (url.origin !== self.location.origin) {
        await self.clients.openWindow(url.href);
        return;
      }
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // An open window of the app goes to the alert's page; without one, the app opens on it
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          const moved = "navigate" in client ? await client.navigate(url.href) : null;
          await (moved || client).focus();
          return;
        } catch {
          // A window this worker doesn't control can't be moved: open a new one below
        }
      }
      await self.clients.openWindow(url.href);
    })()
  );
});
