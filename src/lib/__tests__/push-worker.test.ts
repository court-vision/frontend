import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** `public/sw.js` run against a browser that only remembers what it was asked to do. */
const SOURCE = readFileSync(join(import.meta.dir, "../../../public/sw.js"), "utf8");
const SITE = "https://www.courtvision.dev";

type Handler = (event: unknown) => void;

/** Shows the alert `payload` makes and taps it, with a window of the app open or not. One that is "stuck" can't be moved. */
async function tap(payload: object, appOpen: boolean | "stuck"): Promise<string[]> {
  const did: string[] = [];
  const handlers: Record<string, Handler> = {};
  let shown: { data: { url: string } } | undefined;
  const page = {
    url: `${SITE}/home`,
    // A browser answers with the window as it is after the move: that one gets the focus
    navigate: async (url: string) => {
      if (appOpen === "stuck") throw new TypeError("not this worker's window");
      did.push(`app goes to ${url}`);
      return { focus: async () => void did.push("app comes to the front") };
    },
    focus: async () => void did.push("the window from before the move comes to the front"),
  };
  new Function("self", SOURCE)({
    location: new URL(`${SITE}/sw.js`),
    addEventListener: (name: string, handler: Handler) => (handlers[name] = handler),
    registration: { showNotification: async (_title: string, options: typeof shown) => void (shown = options) },
    clients: {
      matchAll: async () => (appOpen ? [page] : []),
      openWindow: async (url: string) => void did.push(`new window on ${url}`),
    },
  });
  const run = async (name: string, event: object) => {
    let work: Promise<unknown> | undefined;
    handlers[name]({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  };
  await run("push", { data: { json: () => payload } });
  await run("notificationclick", { notification: { ...shown, close: () => {} } });
  return did;
}

describe("a tap on a push", () => {
  test("moves the open app to the alert's page, or opens the app on it", async () => {
    expect(await tap({ title: "Lineup", url: "/week?team=12" }, true)).toEqual([`app goes to ${SITE}/week?team=12`, "app comes to the front"]);
    for (const app of [false, "stuck"] as const) {
      expect(await tap({ title: "Lineup", url: "/week?team=12" }, app)).toEqual([`new window on ${SITE}/week?team=12`]);
    }
  });

  test("opens another of Court Vision's sites in a window of its own, and leaves the app where it is", async () => {
    const ops = "https://data.courtvision.dev/pipelines?run=7";
    expect(await tap({ title: "Ops", url: ops }, true)).toEqual([`new window on ${ops}`]);
    expect(await tap({ title: "Ops", url: ops }, false)).toEqual([`new window on ${ops}`]);
  });

  test("goes to the app's start for any other address", async () => {
    for (const url of [
      "https://example.com/week",
      "https://notcourtvision.dev/",
      "https://courtvision.dev.example.com/",
      "https://data.courtvision.dev@example.com/",
      "http://data.courtvision.dev/",
      "//example.com",
      "javascript:alert(1)",
      "https://",
      7,
      undefined,
    ]) {
      expect(await tap({ title: "Odd", url }, false)).toEqual([`new window on ${SITE}/`]);
    }
  });
});
