import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_DARK, DEFAULT_LIGHT, DESK_THEMES, themeChristmas, themeLeaves, themePair, themeScheme } from "@cv/core/desks/desk/themes";

const DESK = join(import.meta.dir, "..", "..", "components", "desk");
const CSS = readFileSync(join(DESK, "desk.module.css"), "utf8");
const FONTS = readFileSync(join(DESK, "fonts.ts"), "utf8");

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

  test("a light theme lays a band under the Home Screen app's white clock, with and without the desk bar", () => {
    const start = CSS.indexOf("@media (display-mode: standalone)");
    const block = CSS.slice(start, CSS.indexOf("\n}", start));
    const lists = [...block.matchAll(/\.root:is\(([^)]*)\)/g)].map((m) => m[1]);
    expect(lists.length).toBe(2);
    for (const list of lists) {
      const missing = DESK_THEMES.filter((t) => t.scheme === "light" && !list.includes(`[data-theme="${t.id}"]`)).map((t) => t.id);
      expect(missing).toEqual([]);
    }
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

  test("a face a theme draws with is one fonts.ts loads, or the theme falls back without a word", () => {
    const used = [...new Set([...CSS.matchAll(/var\((--face-[a-z]+)\)/g)].map((m) => m[1]))];
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((v) => !FONTS.includes(`variable: "${v}"`))).toEqual([]);
  });

  test("a pair shares its display face, and a theme that has one sets all four display tokens", () => {
    const block = (id: string) => {
      const start = CSS.indexOf(`.tokens[data-theme="${id}"] {`);
      return start < 0 ? "" : CSS.slice(start, CSS.indexOf("\n}", start));
    };
    const face = (id: string) => /--display-face:\s*([^;]+);/.exec(block(id))?.[1] ?? null;
    for (const t of DESK_THEMES) {
      expect(face(themePair(t.id))).toBe(face(t.id));
      if (face(t.id)) for (const token of ["--display-scale", "--display-weight", "--display-track"]) expect(block(t.id)).toContain(`${token}:`);
    }
    expect(DESK_THEMES.filter((t) => face(t.id)).map((t) => t.id)).toEqual(["neutral-light", "neutral-dark", "peppermint", "evergreen"]);
  });

  test("the default pair is Neutral, first in the menu: a first visit opens in Neutral dark", () => {
    expect(DEFAULT_DARK).toBe("neutral-dark");
    expect(DEFAULT_LIGHT).toBe("neutral-light");
    expect(themePair(DEFAULT_DARK)).toBe(DEFAULT_LIGHT);
    expect(DESK_THEMES.slice(0, 2).map((t) => t.id)).toEqual([DEFAULT_LIGHT, DEFAULT_DARK]);
  });
});
