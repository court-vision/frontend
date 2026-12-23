/**
 * Where a tooltip goes (the box itself is `components/desk/Tooltip.tsx`): under the element it explains, its left
 * edge on the element's, and over it when there is no room below.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Between the element and its tooltip. */
const GAP = 6;
/** What stays clear at the window's edges. */
const EDGE = 8;
/** An element wider or taller than this (a whole row, a chart's column) is too big to hang a tooltip off its edge. */
const WIDE = 320;
const TALL = 72;
/** On those the tooltip keeps to the pointer: it starts a little left of it, and clears the arrow under it. */
const LEAD = 12;
const ARROW = 14;

/** The box a tooltip hangs from: the element's own, or the spot under the pointer along a side that is too long. */
export function anchorOf(el: Box, at: Point): Box {
  const wide = el.right - el.left > WIDE;
  const tall = el.bottom - el.top > TALL;
  return {
    left: wide ? Math.max(el.left, at.x - LEAD) : el.left,
    right: wide ? Math.min(el.right, at.x + LEAD) : el.right,
    top: tall ? Math.max(el.top, at.y - GAP) : el.top,
    bottom: tall ? Math.min(el.bottom, at.y + ARROW) : el.bottom,
  };
}

/** The tooltip's top left corner, kept inside the window. */
export function placeTip(anchor: Box, tip: Size, view: Size): { left: number; top: number } {
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - tip.height;
  const fitsBelow = below + tip.height <= view.height - EDGE;
  // With room on neither side, the side with more of it.
  const under = fitsBelow || (above < EDGE && view.height - anchor.bottom >= anchor.top);
  const clamp = (at: number, size: number, room: number) => Math.max(EDGE, Math.min(at, room - EDGE - size));
  return {
    left: Math.round(clamp(anchor.left, tip.width, view.width)),
    top: Math.round(clamp(under ? below : above, tip.height, view.height)),
  };
}
