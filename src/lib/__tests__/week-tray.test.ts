import { describe, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { Tray } from "@/components/week/Tray";
import type { TrayDay } from "@cv/core/desks/week/tray";

const noop = () => {};
const saturday: TrayDay = {
  day: 5,
  dow: "Sat",
  date: "1/2",
  moves: [],
  drops: [],
  swap: {
    add: { id: 1, name: "Toumani Camara", team: "POR", games: "" },
    drop: { id: 2, name: "Walker Kessler" },
    from: 5,
    timings: [],
    timing: "Made at Fri's first tip-off",
    start: { over: "Josh Hart", bench: false },
  },
  delta: 57.8,
  problems: [],
  error: null,
};

const drawn = (pressing: boolean) =>
  renderToString(
    h(Tray, { days: [saturday], blocked: null, pressing, sendingDay: null, onUnstage: noop, onUndrop: noop, onDiscardDay: noop, onDiscardAll: noop, onTiming: noop, onStart: noop, onCancelSwap: noop, onSend: async () => {} })
  );
const slider = (html: string) => html.match(/<button[^>]*role="slider"[^>]*>/)?.[0] ?? "";

describe("the Week desk's tray", () => {
  test("holds its send while a change is still out: what goes is what is on the screen", () => {
    expect(slider(drawn(true))).toContain('aria-disabled="true"');
    expect(slider(drawn(false))).toContain('aria-disabled="false"');
  });

  test("says who sits, in a box that is ticked", () => {
    expect(drawn(false)).toContain("Start him over J. Hart, who has no game");
    expect(drawn(false)).toMatch(/role="checkbox" aria-checked="true"/);
  });
});
