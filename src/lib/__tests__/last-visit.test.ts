import { beforeEach, describe, expect, test } from "bun:test";
import { isOld } from "@cv/core/lib/home";
import { HOME_DEMO } from "@cv/core/lib/home-demo";
import { lastVisitFor, useLastVisit, type LastVisit, type Looking } from "../last-visit";
import { pageSessionHint } from "../session-hint";

const HOUR = 3_600_000;
const AT = Date.parse(HOME_DEMO.as_of);
const NOW = AT + 5 * HOUR;
const kept = (viewer: string): LastVisit => ({ viewer, data: HOME_DEMO });
const looking = (over: Partial<Looking>): Looking => ({ isLoaded: false, viewer: null, guest: null, sessionHint: false, ...over });

describe("the last visit's numbers, once Clerk has said who is looking", () => {
  const loaded = (viewer: string | null) => looking({ isLoaded: true, viewer });

  test("are for the one whose they are", () => {
    expect(lastVisitFor(kept("user_1"), loaded("user_1"), NOW)?.data).toBe(HOME_DEMO);
    expect(lastVisitFor(kept("guest:41"), loaded("guest:41"), NOW)?.data).toBe(HOME_DEMO);
  });
  test("and for nobody else", () => {
    expect(lastVisitFor(kept("user_1"), loaded("user_2"), NOW)).toBeNull();
    expect(lastVisitFor(kept("user_1"), loaded(null), NOW)).toBeNull();
    expect(lastVisitFor(kept("guest:41"), loaded("user_1"), NOW)).toBeNull();
    expect(lastVisitFor(null, loaded("user_1"), NOW)).toBeNull();
  });
});

describe("the last visit's numbers, before Clerk has loaded", () => {
  test("an account's show while its cookie says somebody is signed in, and not after sign-out", () => {
    expect(lastVisitFor(kept("user_1"), looking({ sessionHint: true }), NOW)?.data).toBe(HOME_DEMO);
    expect(lastVisitFor(kept("user_1"), looking({}), NOW)).toBeNull();
    expect(lastVisitFor(kept("user_1"), looking({ guest: "guest:41" }), NOW)).toBeNull();
  });
  test("a guest's show to that guest alone", () => {
    expect(lastVisitFor(kept("guest:41"), looking({ guest: "guest:41" }), NOW)?.data).toBe(HOME_DEMO);
    expect(lastVisitFor(kept("guest:41"), looking({ guest: "guest:42" }), NOW)).toBeNull();
    expect(lastVisitFor(kept("guest:41"), looking({}), NOW)).toBeNull();
    expect(lastVisitFor(kept("guest:41"), looking({ guest: "guest:41", sessionHint: true }), NOW)).toBeNull();
  });
});

test("numbers of two days ago, or of no readable time, aren't shown", () => {
  const me = looking({ isLoaded: true, viewer: "user_1" });
  expect(lastVisitFor(kept("user_1"), me, AT + 47 * HOUR)).not.toBeNull();
  expect(lastVisitFor(kept("user_1"), me, AT + 48 * HOUR)).toBeNull();
  expect(lastVisitFor({ viewer: "user_1", data: { ...HOME_DEMO, as_of: "" } }, me, NOW)).toBeNull();
});

test("an account that had no teams opens on the read", () => {
  expect(lastVisitFor({ viewer: "user_1", data: { ...HOME_DEMO, teams: [] } }, looking({ isLoaded: true, viewer: "user_1" }), NOW)).toBeNull();
});

test("numbers say that they are read again once they are ten minutes old", () => {
  expect(isOld(HOME_DEMO, AT + 9 * 60_000)).toBe(false);
  expect(isOld(HOME_DEMO, AT + 11 * 60_000)).toBe(true);
});

describe("the kept copy", () => {
  beforeEach(() => useLastVisit.setState({ last: null }));
  test("is the newest answer, until it is forgotten", () => {
    useLastVisit.getState().keep("user_1", HOME_DEMO);
    expect(useLastVisit.getState().last).toEqual(kept("user_1"));
    useLastVisit.getState().forget();
    expect(useLastVisit.getState().last).toBeNull();
  });
});

test("the page's own cookies say whether somebody is signed in", () => {
  expect(pageSessionHint("theme=dark; __client_uat=1767139200")).toBe(true);
  expect(pageSessionHint("__client_uat_VdWQ=1767139200; __client_uat=0")).toBe(true);
  expect(pageSessionHint("__client_uat=0")).toBe(false);
  expect(pageSessionHint("")).toBe(false);
});
