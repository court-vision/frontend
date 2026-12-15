"use client";

import { useEffect } from "react";
import { viewportShortfall } from "@/lib/standalone-viewport";

// What brings the keyboard up: while one of these has focus, the keyboard's layout is left alone
const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
// The keyboard's slide out, and a rotation's resize events, settle within this
const SETTLE_MS = 150;

/**
 * Keeps an iOS Home Screen app's frame on the whole screen. WebKit can lay the app out shorter than
 * the screen by the status bar's height (lib/standalone-viewport.ts): from launch, and after the
 * keyboard has been up. The frame is fixed to that viewport, so it ended that far above the
 * screen's bottom edge and the page's background showed as a band under the desk tabs.
 *
 * The frame is measured as it lays out by itself; when it is shorter than the screen, it is
 * stretched by the shortfall to reach the screen's edge, and the page's background takes the
 * frame's surface colour (so a WebKit that won't draw past its viewport shows the tabs' colour,
 * not a band). Measured again at launch, on a resize or rotation, when a field lets go of the
 * keyboard, on return to the app and on a theme change. While a field has focus the stretch is let
 * go, so the keyboard's own layout is as before. Only in a Home Screen app on iOS
 * (`navigator.standalone`, Safari's own flag); everywhere else this does nothing.
 */
export function useHealViewport(frame: HTMLElement | null): void {
  useEffect(() => {
    if (!frame || !(navigator as Navigator & { standalone?: boolean }).standalone) return;
    const page = document.documentElement;
    let timer = 0;

    const typing = () => document.activeElement?.matches(TYPING) ?? false;
    const letGo = () => {
      frame.style.removeProperty("bottom");
      frame.style.removeProperty("height");
      frame.style.removeProperty("--desk-heal");
      page.style.removeProperty("background-color");
    };
    const fit = () => {
      window.clearTimeout(timer);
      letGo();
      if (typing()) return;
      // Measured and stretched in one go, so nothing is drawn in between
      const height = frame.getBoundingClientRect().height;
      const short = viewportShortfall(window.screen, { width: window.innerWidth, height });
      if (short === 0) return;
      frame.style.bottom = "auto";
      frame.style.height = `${height + short}px`;
      // What is fixed to the viewport's bottom (toasts, the dev drawer) moves down to the tabs
      frame.style.setProperty("--desk-heal", `${short}px`);
      page.style.backgroundColor = getComputedStyle(frame).getPropertyValue("--surface").trim();
    };
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, SETTLE_MS);
    };
    const onFocusIn = () => {
      if (typing()) {
        window.clearTimeout(timer);
        letGo();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") settle();
    };
    const themes = new MutationObserver(fit);

    fit();
    themes.observe(frame, { attributes: true, attributeFilter: ["data-theme"] });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", settle);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("resize", settle);
    return () => {
      window.clearTimeout(timer);
      themes.disconnect();
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", settle);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("resize", settle);
      letGo();
    };
  }, [frame]);
}
