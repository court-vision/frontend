import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { MARK_BOX_LIST, NEUTRAL_MARK, markLayout, markSvg } from "@/components/brand/mark";
import { DESK_THEMES } from "@cv/core/desks/desk/themes";

describe("the scoreboard mark", () => {
  test("lights CV in 5 by 7 bulbs, each letter in a full grid of its own box", () => {
    const { bulbs } = markLayout(false);
    expect(bulbs.length).toBe(70);
    expect(bulbs.filter((b) => b.lit === "c").length).toBe(13);
    expect(bulbs.filter((b) => b.lit === "v").length).toBe(13);
  });

  test("drops to 3 by 5 lit bulbs, with no unlit ones, when small", () => {
    const { bulbs, offR } = markLayout(true);
    expect(bulbs.every((b) => b.lit !== null)).toBe(true);
    expect(bulbs.filter((b) => b.lit === "c").length).toBe(9);
    expect(bulbs.filter((b) => b.lit === "v").length).toBe(9);
    expect(offR).toBe(0);
  });

  for (const small of [false, true]) {
    test(`keeps every bulb inside its score box, the glyph centred (${small ? "small" : "large"})`, () => {
      const { bulbs, litR, offR } = markLayout(small);
      const r = Math.max(litR, offR);
      const xs = (side: 0 | 1) => {
        const box = MARK_BOX_LIST[side];
        const mine = bulbs.filter((b) => b.x > box.x && b.x < box.x + box.w);
        for (const b of mine) {
          expect(b.x - r).toBeGreaterThan(box.x);
          expect(b.x + r).toBeLessThan(box.x + box.w);
          expect(b.y - r).toBeGreaterThan(box.y);
          expect(b.y + r).toBeLessThan(box.y + box.h);
        }
        return { mine, box };
      };
      for (const side of [0, 1] as const) {
        const { mine, box } = xs(side);
        // The large mark's grid spans the box, so its middle is the box's; the small one's lit bulbs do too.
        const left = Math.min(...mine.map((b) => b.x));
        const right = Math.max(...mine.map((b) => b.x));
        expect((left + right) / 2).toBeCloseTo(box.x + box.w / 2, 1);
        const top = Math.min(...mine.map((b) => b.y));
        const bottom = Math.max(...mine.map((b) => b.y));
        expect((top + bottom) / 2).toBeCloseTo(box.y + box.h / 2, 0);
      }
      expect(xs(0).mine.length + xs(1).mine.length).toBe(bulbs.length);
    });
  }

  test("draws the neutral two-tone as a standalone SVG with plain colors", () => {
    const svg = markSvg(NEUTRAL_MARK, false);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(NEUTRAL_MARK.bulb);
    expect(svg).toContain(NEUTRAL_MARK.bulbAccent);
    expect(svg).toContain(NEUTRAL_MARK.shadow);
    expect(svg).not.toContain("var(");
  });
});

describe("the logo's theme tokens", () => {
  const css = readFileSync(join(import.meta.dir, "../../components/desk/desk.module.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selectors: selector.split(",").map((x) => x.trim()),
    body,
  }));
  const sets = (theme: string, token: string) =>
    rules.some((r) => r.selectors.includes(`.tokens[data-theme="${theme}"]`) && r.body.includes(`${token}:`));
  const base = rules.find((r) => r.selectors.includes(".tokens") && r.body.includes("--logo-bulb:"));

  test("the base block (Paper) sets every logo token", () => {
    expect(base?.body).toContain("--logo-bulb-accent:");
    expect(base?.body).toContain("--logo-gray:");
  });

  // A new theme gets its own bulbs (its pair's dark ink and accent); Paper takes the base block's.
  for (const t of DESK_THEMES.filter((x) => x.id !== "paper")) {
    test(`${t.label} sets its bulbs`, () => {
      expect(sets(t.id, "--logo-bulb")).toBe(true);
      expect(sets(t.id, "--logo-bulb-accent")).toBe(true);
    });
  }

  test("dark themes set the light gray for VISION beside the neutral mark", () => {
    for (const t of DESK_THEMES) expect(sets(t.id, "--logo-gray")).toBe(t.scheme === "dark");
  });
});
