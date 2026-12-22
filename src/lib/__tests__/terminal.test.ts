import { describe, expect, test } from "bun:test";
import { pathText, readingWith, shellDays } from "../terminal";

// The shell's own rules (paths, words, Tab, names) are tested in Rust: features/terminal.
describe("a week's days as folders", () => {
  test("the weekday, with the date where the week has it twice", () => {
    const days = shellDays([
      { dow: "Mon", date: "2026-11-09", kind: "past" },
      { dow: "Tue", date: "2026-11-10", kind: "today" },
      { dow: "Mon", date: "2026-11-16", kind: "future" },
    ]);
    expect(days.map((d) => d.key)).toEqual(["mon-11-9", "tue", "mon-11-16"]);
    expect(days[1]).toEqual({ key: "tue", label: "Tue 11/10", index: 1, today: true });
  });
  test("paths read like addresses", () => {
    expect(pathText([])).toBe("/");
    expect(pathText(["week", "paint-beasts", "tue"])).toBe("/week/paint-beasts/tue");
  });
});

describe("the teams the pane reads", () => {
  test("the prompt's team stays; the oldest other one gives way", () => {
    let reading = [1];
    for (const id of [2, 3, 4]) reading = readingWith(reading, 1, id, 3);
    expect(reading).toEqual([1, 3, 4]);
  });
  test("a team already read changes nothing", () => {
    expect(readingWith([1, 2], 1, 2, 3)).toEqual([1, 2]);
  });
  test("with no prompt team, the oldest gives way", () => {
    expect(readingWith([1, 2, 3], null, 4, 3)).toEqual([2, 3, 4]);
  });
  test("with no room beside the prompt's team, the list still holds at most max", () => {
    expect(readingWith([1, 2], 1, 3, 1)).toEqual([1]);
  });
});
