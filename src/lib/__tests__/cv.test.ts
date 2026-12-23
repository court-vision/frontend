import { describe, expect, test } from "bun:test";
import { cvCode, cvPagePath, terminalSub } from "../cv";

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
