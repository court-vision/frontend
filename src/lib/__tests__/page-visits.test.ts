import { expect, test } from "bun:test";
import { Glob } from "bun";
import { deviceOf, pageOf, siteBefore, speedOf } from "../page-visits";

const at = (url: string) => {
  const { pathname, searchParams } = new URL(url, "https://www.courtvision.dev");
  return pageOf(pathname, searchParams);
};

test("every page of the website has a name it is counted under", async () => {
  const files = await Array.fromAsync(new Glob("**/page.tsx").scan(`${import.meta.dir}/../../app`));
  const names = files.map((file) => {
    // (desk) is no part of the address, [[...steps]] may be empty, and [id] is a room
    const path = file.replace(/(^|\/)page\.tsx$/, "").replace(/\(\w+\)\/|\/\[\[\.\.\.[\w-]+\]\]/g, "").replace(/\[\w+\]/g, "12");
    return at(`/${path}`);
  });
  expect(names).not.toContain("not found");
  expect(new Set(names).size).toBe(files.length);
});

test("a page's name says neither which room nor what was searched", () => {
  expect(at("/draft/88213")).toBe("/draft/room");
  expect(at("/draft/88213/recap/")).toBe("/draft/recap");
  expect(at("/scout?q=wembanyama")).toBe("/scout");
  expect(at("/sign-up/verify-email-address")).toBe("/sign-up");
  expect(at("/week/")).toBe("/week");
});

test("sample data is counted apart from somebody's own", () => {
  expect(at("/week?demo")).toBe("/week?demo");
  expect(at("/draft/demo-3")).toBe("/draft/room?demo");
  expect(at("/draft/demo-3/recap")).toBe("/draft/recap?demo");
  expect(at("/draft/88213?demo")).toBe("/draft/room");
  expect(at("/?demo")).toBe("/");
});

test("an address without a page is not found, whatever it says", () => {
  for (const url of ["/wp-login.php", "/scout/12", "/draft/1/2/3", "/privacy/old", "/weekly"]) expect(at(url)).toBe("not found");
});

test("a phone on its side is still a phone", () => {
  expect(deviceOf(true, 393)).toBe("phone");
  expect(deviceOf(true, 744)).toBe("tablet");
  expect(deviceOf(false, 400)).toBe("computer");
});

test("only another site led somebody here", () => {
  const before = (referrer: string) => siteBefore(referrer, "www.courtvision.dev");
  expect(before("https://www.google.com/")).toBe("www.google.com");
  expect(before("https://www.courtvision.dev/week")).toBeNull();
  expect(before("")).toBeNull();
  expect(before("about:blank")).toBeNull();
  expect(before("android-app://com.google.android.gm/")).toBe("com.google.android.gm");
});

test("a referrer is read in browsers from before URL.canParse", () => {
  const { canParse } = URL;
  try {
    Reflect.deleteProperty(URL, "canParse");
    expect(siteBefore("https://www.google.com/", "www.courtvision.dev")).toBe("www.google.com");
  } finally {
    URL.canParse = canParse;
  }
});

const OPENED = [{ page: "/", at: 0 }, { page: "/sign-in", at: 5_000 }, { page: "/home", at: 9_000, back: true }, { page: "/week", at: 12_000 }] as const;
const vital = (name: string, value: number, startTimes: number[], navigationType = "navigate", path = "/") =>
  speedOf({ name, value, navigationType, navigationURL: `https://www.courtvision.dev${path}`, entries: startTimes.map((startTime) => ({ startTime })) }, OPENED);

test("a vital belongs to the page that was open when it happened", () => {
  expect(vital("LCP", 1234.56789, [1234.5])).toEqual({ page: "/", vital: "lcp", value: 1234.5679 });
  expect(vital("INP", 88, [6_000])?.page).toBe("/sign-in");
  expect(vital("CLS", 0.1, [4_000, 9_500])?.page).toBe("/home");
});

test("a vital that nothing happened for belongs to the page that it is about", () => {
  expect(vital("CLS", 0, [])?.page).toBe("/");
  expect(vital("CLS", 0, [], "soft-navigation", "/week?demo")?.page).toBe("/week?demo");
  // Back from the browser's own cache it shows what was left open, whatever was opened next
  expect(vital("FCP", 40, [], "back-forward-cache")?.page).toBe("/home");
});

test("how long a page took to load is said of a page that loaded", () => {
  expect(vital("LCP", 90, [9_100], "soft-navigation")).toBeNull();
  expect(vital("FCP", 90, [], "soft-navigation")).toBeNull();
  expect(vital("INP", 90, [9_100], "soft-navigation")?.page).toBe("/home");
  expect(vital("Next.js-hydration", 90, [90])).toBeNull();
  expect(vital("LCP", -1, [])).toBeNull();
});
