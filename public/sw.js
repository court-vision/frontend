/*
 * Court Vision's service worker: push alerts, nothing else. It shows each alert the server pushes and
 * opens the alert's page when it is tapped. It caches nothing and handles no requests (no fetch
 * listener), so pages load exactly as they would without it.
 *
 * A push's data is the JSON cv_core.web_push.notification_payload builds:
 *   { "title": "...", "body": "...", "url": "/week?team=12", "tag": "lineup-12" }
 * `url` is a path on this site; anything else opens the app's start.
 *
 * The Account desk registers it (src/lib/push.ts) when push alerts are turned on in a browser.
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

/** A path on this site, else "/" (a tap never leaves the app). */
function appUrl(url) {
  try {
    const target = new URL(typeof url === "string" ? url : "/", self.location.origin);
    return target.origin === self.location.origin ? target.href : new URL("/", self.location.origin).href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

self.addEventListener("push", (event) => {
  const data = readPush(event);
  const title = typeof data.title === "string" && data.title ? data.title : "Court Vision";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/app-icon/192.png",
    data: { url: appUrl(data.url) },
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
  const url = appUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // An open window of the app goes to the alert's page; without one, the app opens on it
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          const moved = "navigate" in client ? await client.navigate(url) : null;
          await (moved || client).focus();
          return;
        } catch {
          // A window this worker doesn't control can't be moved: open a new one below
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
