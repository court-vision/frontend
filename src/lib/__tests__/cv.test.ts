import { describe, expect, test } from "bun:test";
import type { CvLogin } from "@/types/cv";
import { cvCode, cvPagePath, terminalSub, untilOver } from "../cv";

describe("cvCode", () => {
  test("reads the code however it was typed", () => {
    for (const typed of ["WDJB-MJHT", "wdjb-mjht", "wdjbmjht", " WDJB MJHT "]) expect(cvCode(typed)).toBe("WDJB-MJHT");
  });

  test("anything else is no code", () => {
    for (const typed of [null, undefined, "", "WDJB", "WDJB-MJHTX", "WDJB-MJ11", "<script>"]) expect(cvCode(typed)).toBeNull();
  });

  test("the page's address carries it", () => {
    expect(cvPagePath("WDJB-MJHT")).toBe("/cv?code=WDJB-MJHT");
  });
});

describe("untilOver", () => {
  const login = (state: CvLogin["state"]): CvLogin => ({
    code: "WDJB-MJHT",
    name: "macbook (macOS)",
    state,
    asked_at: "2026-12-23T18:00:00Z",
    expires_at: "2026-12-23T18:10:00Z",
  });

  test("a waiting login is asked about again when its time is up", () => {
    expect(untilOver(login("pending"), Date.parse("2026-12-23T18:04:00Z"))).toBe(6 * 60_000 + 1_000);
  });

  test("a clock that is ahead asks every so often, never in a rush", () => {
    expect(untilOver(login("pending"), Date.parse("2026-12-23T19:00:00Z"))).toBe(30_000);
  });

  test("an answered one is settled", () => {
    expect(untilOver(login("approved"), 0)).toBe(false);
    expect(untilOver(login("denied"), 0)).toBe(false);
  });
});

describe("terminalSub", () => {
  const now = Date.parse("2026-12-23T18:00:00Z");

  test("says since when and when it was last used", () => {
    const terminal = { id: 1, name: "macbook (macOS)", signed_in_at: "2026-12-20T18:00:00Z", last_used_at: "2026-12-23T15:00:00Z" };
    expect(terminalSub(terminal, now, "America/New_York")).toBe("Signed in Dec 20 · last used 3 h ago");
  });

  test("the day is the viewer's", () => {
    const terminal = { id: 1, name: "x", signed_in_at: "2026-12-20T03:00:00Z", last_used_at: "2026-12-23T18:00:00Z" };
    expect(terminalSub(terminal, now, "America/Los_Angeles")).toBe("Signed in Dec 19 · last used just now");
  });
});
