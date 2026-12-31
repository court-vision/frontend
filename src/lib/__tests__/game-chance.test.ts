import { describe, expect, test } from "bun:test";
import { favoured, nearestTime } from "@cv/core/lib/scout";

describe("favoured", () => {
  test("names the side the chance favours, home or away", () => {
    expect(favoured(0.72, "LAC", "SAS")).toEqual({ team: "SAS", pct: 72 });
    expect(favoured(0.281, "LAC", "SAS")).toEqual({ team: "LAC", pct: 72 });
    expect(favoured(1, "LAC", "SAS")).toEqual({ team: "SAS", pct: 100 });
    expect(favoured(0, "LAC", "SAS")).toEqual({ team: "LAC", pct: 100 });
  });

  test("an even chance favours nobody, and no chance is null", () => {
    expect(favoured(0.503, "LAC", "SAS")).toEqual({ team: null, pct: 50 });
    expect(favoured(null, "LAC", "SAS")).toBeNull();
    expect(favoured(undefined, "LAC", "SAS")).toBeNull();
    expect(favoured(Number.NaN, "LAC", "SAS")).toBeNull();
  });
});

describe("nearestTime", () => {
  const times = [0, 10, 20, 50];
  test("picks the closest time, the earlier on a tie", () => {
    expect(nearestTime(times, -5)).toBe(0);
    expect(nearestTime(times, 4)).toBe(0);
    expect(nearestTime(times, 5)).toBe(0);
    expect(nearestTime(times, 6)).toBe(1);
    expect(nearestTime(times, 34)).toBe(2);
    expect(nearestTime(times, 36)).toBe(3);
    expect(nearestTime(times, 99)).toBe(3);
  });

  test("an empty list has no index", () => {
    expect(nearestTime([], 3)).toBe(-1);
  });
});
