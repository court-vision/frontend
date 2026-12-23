import { describe, expect, test } from "bun:test";
import { pathText, shellDays } from "../terminal";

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
