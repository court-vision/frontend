import { describe, expect, test } from "bun:test";
import { formatNbaDate } from "@cv/core/lib/lineup-editor";

describe("labels", () => {
  test("NBA dates", () => {
    expect(formatNbaDate("2026-10-20")).toBe("Tue, Oct 20");
    expect(formatNbaDate(null)).toBe("");
  });
});
