import { describe, expect, test } from "bun:test";
import { barsOf } from "../screens/week/bars";

const total = (actual: number | null, projected: number | null) => ({ actual, projected, starts: 0 });
const grid = {
  days: ["past", "today", "future"].map((kind, index) => ({ kind, index })),
  you: [total(200, 200), total(50, 100), total(null, 80)],
  opp: [total(100, 100), total(80, 90), total(null, 80)],
} as unknown as Parameters<typeof barsOf>[0];
const box = { top: 20, bottom: 120, text: 10, tenths: true, snap: (y: number) => Math.round(y * 100) / 100 };

describe("a day's bar", () => {
  const { even, days } = barsOf(grid, box);
  const high = (i: number, view: 0 | 1 | 2) => days[i]!.foot[view] - days[i]!.top[view];

  test("your points and theirs are drawn to one measure, and the highest leaves room for its number", () => {
    expect([high(0, 0), high(0, 2), high(1, 2), high(2, 0)]).toEqual([90, 45, 36, 36]);
    expect(days[0]!.say[0]).toBe(20);
  });

  test("between the two it is the difference, up from the middle where you have more and down where they do", () => {
    expect([days[0]!.foot[1], days[1]!.top[1]]).toEqual([even, even]);
    expect(high(0, 1) / high(1, 1)).toBeCloseTo(100 / 30, 1);
    expect(days.map((d) => d.behind)).toEqual([false, true, false]);
    // Nothing leaves the box, numbers included
    expect(days[0]!.say[1]).toBeGreaterThanOrEqual(20);
    expect(days[1]!.say[1] + box.text).toBeLessThanOrEqual(120);
  });

  test("the number is what they have, and the difference has its sign", () => {
    expect(days.map((d) => d.text)).toEqual([["200.0", "+100.0", "100.0"], ["50.0", "−30.0", "80.0"], ["80.0", "0", "80.0"]]);
    expect(barsOf(grid, { ...box, tenths: false }).days[1]!.text).toEqual(["50", "−30", "80"]);
  });

  test("a day that is on has the rest of what is expected over it; the others don't", () => {
    expect(days.map((d) => d.top[0] - d.rest[0])).toEqual([0, 22.5, 0]);
    expect(days[1]!.rest[1]).toBe(days[1]!.top[1]);
    expect(days.map((d) => d.soon)).toEqual([false, false, true]);
  });

  test("a day below nothing says so and has no bar, and one nobody knows is a dash", () => {
    const odd = barsOf({ ...grid, you: [total(-2, -2), total(null, null), total(null, 80)], opp: [total(0, 0), total(5, 9), total(null, null)] } as typeof grid, box);
    expect(odd.days.map((d) => d.text)).toEqual([["-2.0", "−2.0", "0.0"], ["—", "—", "5.0"], ["80.0", "—", "—"]]);
    expect(odd.days.map((d) => d.foot[0] - d.top[0])).toEqual([0, 0, 90]);
    expect(odd.days[0]!.behind).toBe(true);
  });

  test("in a category league a day is the categories each side leads on it, never points", () => {
    const led = (n: number | null) => ({ ...total(200, 200), led: n });
    const cats = barsOf({ ...grid, you: [led(5), led(2), led(null)], opp: [led(3), led(6), led(4)] } as typeof grid, box, true);
    expect(cats.days.map((d) => d.text)).toEqual([["5", "+2", "3"], ["2", "−4", "6"], ["—", "—", "4"]]);
    expect(cats.days.map((d) => d.top[0] - d.rest[0])).toEqual([0, 0, 0]);
    expect(cats.days.map((d) => d.soon)).toEqual([false, true, true]);
  });

  test("behind on every day but an even one, that day's number still stands in the box", () => {
    const losing = barsOf({ ...grid, you: [total(50, 50), total(40, 40), total(null, 80)] } as typeof grid, box);
    expect(losing.days[2]!.text[1]).toBe("0");
    expect(losing.days[2]!.say[1]).toBeGreaterThanOrEqual(box.top);
  });

  test("a difference that prints as nothing has no sign", () => {
    const near = { ...grid, you: [total(100.4, 100.4), total(79.6, 90), total(null, 80)] } as typeof grid;
    expect(barsOf(near, { ...box, tenths: false }).days.map((d) => d.text[1])).toEqual(["0", "0", "0"]);
    expect(barsOf(near, box).days.map((d) => d.text[1])).toEqual(["+0.4", "−0.4", "0"]);
  });

  test("a small difference stays small, and a week with nothing in it has no bars", () => {
    const close = barsOf({ ...grid, you: [total(101, 101), total(80, 90), total(null, 80)] } as typeof grid, box);
    expect(close.days[0]!.foot[1] - close.days[0]!.top[1]).toBeLessThan(5);
    const none = barsOf({ ...grid, you: [], opp: [] }, box);
    expect(none.days.every((d) => d.top.every((y, i) => y === d.foot[i]))).toBe(true);
  });
});
