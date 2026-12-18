import { describe, expect, test } from "bun:test";
import { viewportShortfall } from "../standalone-viewport";

// An iPhone with the Dynamic Island: 393 x 852, the status bar 59 tall
const PHONE = { width: 393, height: 852 };

describe("viewportShortfall", () => {
  test("a window that fills the screen is not short", () => {
    expect(viewportShortfall(PHONE, { width: 393, height: 852 })).toBe(0);
  });

  test("the keyboard's leftover: short by the status bar", () => {
    expect(viewportShortfall(PHONE, { width: 393, height: 793 })).toBe(59);
  });

  test("on its side, the screen reported upright", () => {
    expect(viewportShortfall(PHONE, { width: 852, height: 393 })).toBe(0);
    expect(viewportShortfall(PHONE, { width: 852, height: 334 })).toBe(59);
  });

  test("on its side, the screen reported turned", () => {
    expect(viewportShortfall({ width: 852, height: 393 }, { width: 852, height: 334 })).toBe(59);
  });

  test("a few pixels of rounding are not a shortfall", () => {
    expect(viewportShortfall(PHONE, { width: 393, height: 849 })).toBe(0);
    expect(viewportShortfall(PHONE, { width: 393.5, height: 852 })).toBe(0);
  });

  test("a window narrower than the screen has nothing to compare with", () => {
    expect(viewportShortfall({ width: 1024, height: 1366 }, { width: 678, height: 1366 })).toBe(0);
    expect(viewportShortfall({ width: 1024, height: 1366 }, { width: 678, height: 900 })).toBe(0);
  });
});
