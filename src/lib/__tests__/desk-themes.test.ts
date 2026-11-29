import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DESK_THEMES, themeChristmas, themeLeaves, themePair, themeScheme } from "@/components/desk/themes";

const CSS = readFileSync(join(import.meta.dir, "..", "..", "components", "desk", "desk.module.css"), "utf8");

describe("the desk themes", () => {
  test("come in pairs: each names one on the other side, which names it back", () => {
    for (const t of DESK_THEMES) {
      const pair = themePair(t.id);
      expect(pair).not.toBe(t.id);
      expect(themePair(pair)).toBe(t.id);
      expect(themeScheme(pair)).not.toBe(t.scheme);
    }
  });

  test("are listed light then dark, a pair at a time, as the appearance menu lays them out", () => {
    for (let i = 0; i < DESK_THEMES.length; i += 2) {
      expect(DESK_THEMES[i].scheme).toBe("light");
      expect(DESK_THEMES[i + 1]?.scheme).toBe("dark");
      expect(DESK_THEMES[i].pair).toBe(DESK_THEMES[i + 1].id);
    }
  });

  test("each have a token block in the desk's stylesheet (Paper is the base block)", () => {
    const missing = DESK_THEMES.filter((t) => t.id !== "paper" && !CSS.includes(`.tokens[data-theme="${t.id}"] {`)).map((t) => t.id);
    expect(missing).toEqual([]);
  });

  test("a dark theme takes the bright spectrum, so Autopilot's effect reads on it", () => {
    const start = CSS.indexOf("/* The spectrum on a dark desk");
    const rule = CSS.slice(start, CSS.indexOf("{", start));
    const missing = DESK_THEMES.filter((t) => t.scheme === "dark" && !rule.includes(`[data-theme="${t.id}"]`)).map((t) => t.id);
    expect(missing).toEqual([]);
  });

  test("a pair wears its trim on both sides, so T never takes the leaves or the snow away", () => {
    for (const t of DESK_THEMES) {
      expect(themeLeaves(themePair(t.id))).toBe(themeLeaves(t.id));
      expect(themeChristmas(themePair(t.id))).toBe(themeChristmas(t.id));
    }
  });

  test("the Christmas pair is the only one with the Christmas trim", () => {
    expect(DESK_THEMES.filter((t) => themeChristmas(t.id)).map((t) => t.id)).toEqual(["peppermint", "evergreen"]);
  });
});
