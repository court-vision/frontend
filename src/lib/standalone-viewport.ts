/**
 * How much shorter than the screen an iOS Home Screen app's frame is, in CSS px: `inner` is the
 * window's width and the height the frame lays out at.
 *
 * Opened from its Home Screen icon, the app should fill the screen (viewportFit cover with a
 * translucent status bar). WebKit can lay it out short by the status bar's height (59px on an
 * iPhone with the Dynamic Island): from launch (seen 2026-12-15), and after the keyboard has been
 * up once, until the app is quit. Every box sized to the viewport, the frame among them, then ends
 * that far above the screen's bottom edge (useHealViewport stretches it back).
 *
 * 0 when it fills the screen, when it is short by a few pixels of rounding, and when the window
 * is not as wide as the screen (an iPad app beside another: nothing to compare with). The screen
 * may be reported upright whatever the rotation (iOS does), so a window as wide as the screen's
 * height is on its side and its height is the screen's width.
 */
export function viewportShortfall(
  screen: { width: number; height: number },
  inner: { width: number; height: number },
): number {
  const upright = Math.abs(inner.width - screen.width) <= 1;
  const sideways = !upright && Math.abs(inner.width - screen.height) <= 1;
  if (!upright && !sideways) return 0;
  const short = (upright ? screen.height : screen.width) - inner.height;
  return short > 4 ? short : 0;
}
