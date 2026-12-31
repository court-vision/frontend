import { describe, expect, test } from "bun:test";
import type { CvLogin } from "@cv/core/types/cv";
import { ApiError } from "@cv/core/lib/api-error";
import { cvCode, cvLoginAskAgain, cvLoginGone, cvPagePath, deviceSub } from "@cv/core/lib/cv";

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

describe("cvLoginAskAgain", () => {
  const login = (state: CvLogin["state"]): CvLogin => ({
    code: "WDJB-MJHT",
    name: "macbook (macOS)",
    state,
    asked_at: "2026-12-23T18:00:00Z",
    expires_at: "2026-12-23T18:10:00Z",
  });
  const gone = new ApiError({ message: "gone", status: 404, code: "CV_LOGIN_NOT_FOUND" });

  test("a waiting login is read until the server says it is gone, through a read that fails", () => {
    const reads = [null, new TypeError("Failed to fetch"), new ApiError({ message: "later", status: 503 }), null];
    for (const error of reads) expect(cvLoginAskAgain(login("pending"), error)).toBe(30_000);
    expect(cvLoginAskAgain(login("pending"), gone)).toBe(false);
    expect(cvLoginGone(gone)).toBe(true);
  });

  test("an answered one is settled, and one never read has nothing to go stale", () => {
    expect(cvLoginAskAgain(login("approved"), null)).toBe(false);
    expect(cvLoginAskAgain(login("denied"), null)).toBe(false);
    expect(cvLoginAskAgain(undefined, new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("deviceSub", () => {
  const now = Date.parse("2026-12-23T18:00:00Z");

  test("says since when and when it was last used", () => {
    const terminal = { id: 1, name: "macbook (macOS)", signed_in_at: "2026-12-20T18:00:00Z", last_used_at: "2026-12-23T15:00:00Z" };
    expect(deviceSub(terminal, now, "America/New_York")).toBe("Signed in Dec 20 · last used 3 h ago");
  });

  test("the day is the viewer's", () => {
    const terminal = { id: 1, name: "x", signed_in_at: "2026-12-20T03:00:00Z", last_used_at: "2026-12-23T18:00:00Z" };
    expect(deviceSub(terminal, now, "America/Los_Angeles")).toBe("Signed in Dec 19 · last used just now");
  });
});
