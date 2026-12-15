/**
 * How much shorter than the screen an iOS Home Screen app's viewport is, in CSS px.
 *
 * Opened from its Home Screen icon, the app fills the screen (viewportFit cover with a
 * translucent status bar), so its window is the screen's size. WebKit can lose that: after the
 * keyboard has been up once, the viewport can stay short by the status bar's height (59px on an
 * iPhone with the Dynamic Island) until the app is quit, and every box sized to it, the frame
 * among them, ends that far above the screen's bottom edge (useHealViewport undoes it).
 *
 * 0 when the window fills the screen, when it is short by a few pixels of rounding, and when it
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
