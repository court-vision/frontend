import { describe, expect, test } from "bun:test";

import { anchorOf, placeTip } from "../tooltip";

const VIEW = { width: 1200, height: 800 };
const TIP = { width: 300, height: 60 };

describe("anchorOf", () => {
  test("a cell or a button is hung from by its own box, wherever the pointer is on it", () => {
    const cell = { left: 100, top: 200, right: 180, bottom: 230 };
    expect(anchorOf(cell, { x: 170, y: 225 })).toEqual(cell);
  });

  test("a whole row is hung from under the pointer, by the row's own bottom edge", () => {
    const row = { left: 0, top: 200, right: 1200, bottom: 230 };
    expect(anchorOf(row, { x: 700, y: 210 })).toEqual({ left: 688, top: 200, right: 712, bottom: 230 });
    expect(anchorOf(row, { x: 4, y: 210 }).left).toBe(0);
  });

  test("a chart's column is hung from at the pointer's height, below the arrow", () => {
    const column = { left: 100, top: 100, right: 160, bottom: 400 };
    expect(anchorOf(column, { x: 130, y: 250 })).toEqual({ left: 100, top: 244, right: 160, bottom: 264 });
    expect(anchorOf(column, { x: 130, y: 398 }).bottom).toBe(400);
  });
});

describe("placeTip", () => {
  test("below the element, on its left edge", () => {
    expect(placeTip({ left: 100, top: 200, right: 180, bottom: 230 }, TIP, VIEW)).toEqual({ left: 100, top: 236 });
  });

  test("above it when there is no room below", () => {
    expect(placeTip({ left: 100, top: 740, right: 180, bottom: 770 }, TIP, VIEW)).toEqual({ left: 100, top: 674 });
  });

  test("moved left to stay inside the window", () => {
    expect(placeTip({ left: 1100, top: 200, right: 1180, bottom: 230 }, TIP, VIEW).left).toBe(892);
  });

  test("with room on neither side, the side with more of it, still inside the window", () => {
    const tall = { width: 300, height: 390 };
    expect(placeTip({ left: 100, top: 380, right: 180, bottom: 410 }, tall, VIEW).top).toBe(402);
    expect(placeTip({ left: 100, top: 395, right: 180, bottom: 425 }, tall, VIEW).top).toBe(8);
  });
});
