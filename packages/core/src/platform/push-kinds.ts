/** What a screen reads about push on this device. The browser and the app each answer it in a file of their own beside this one. */

export type PushSupport =
  /** Push works here. */
  | "ok"
  /** An iPhone or iPad outside the Home Screen app: push comes only to that app. */
  | "add-to-home-screen"
  /** No push in this browser (or not over https). */
  | "unsupported";

/** This browser, as the This device card reads it. */
export interface BrowserPush {
  support: PushSupport;
  /** The site's notification permission; null where there are no notifications. */
  permission: "default" | "denied" | "granted" | null;
  /** This browser's push subscription endpoint, null without one. */
  endpoint: string | null;
  /** What to call this device. */
  label: string;
}
