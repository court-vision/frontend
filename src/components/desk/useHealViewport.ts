"use client";

import { useEffect } from "react";
import { viewportShortfall } from "@/lib/standalone-viewport";

// What brings the keyboard up: while one of these has focus, a short viewport is the keyboard's
const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
// The keyboard's slide out, and a rotation's resize events, settle within this
const SETTLE_MS = 150;

/**
 * Keeps an iOS Home Screen app's frame on the whole screen. After the keyboard has been up once,
 * WebKit can leave the viewport short by the status bar's height until the app is quit
 * (lib/standalone-viewport.ts), and the frame, fixed to it, ends that far above the screen's
 * bottom edge: the page's background shows as a band under the desk tabs.
 *
 * Once no field has focus (the keyboard is down) and the viewport is short, the frame is laid out
 * again (display none, a forced layout, back), which makes WebKit measure the viewport afresh;
 * scroll positions inside it are put back. If it is still short, the frame is stretched by the
 * shortfall to reach the screen's edge itself, until a field takes focus (the keyboard's own
 * layout is left as it was) or the viewport fills the screen again. Only in a Home Screen app on
 * iOS (`navigator.standalone`, Safari's own flag); everywhere else this does nothing.
 */
export function useHealViewport(frame: HTMLElement | null): void {
  useEffect(() => {
    if (!frame || !(navigator as Navigator & { standalone?: boolean }).standalone) return;
    let timer = 0;
    let raf = 0;

    const shortfall = () =>
      viewportShortfall(window.screen, { width: window.innerWidth, height: window.innerHeight });
    const typing = () => document.activeElement?.matches(TYPING) ?? false;
    const unstretch = () => {
      frame.style.removeProperty("bottom");
      frame.style.removeProperty("height");
    };
    const stretch = (short: number) => {
      if (short <= 0) return unstretch();
      frame.style.bottom = "auto";
      frame.style.height = `${window.innerHeight + short}px`;
    };

    const heal = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (typing()) return; // the keyboard is up: its field's blur heals
        if (shortfall() === 0) return unstretch();
        const scrolled: [HTMLElement, number, number][] = [];
        frame.querySelectorAll<HTMLElement>("*").forEach((el) => {
          if (el.scrollTop || el.scrollLeft) scrolled.push([el, el.scrollTop, el.scrollLeft]);
        });
        unstretch();
        frame.style.display = "none";
        void frame.offsetHeight; // a layout with the frame gone, so the viewport is measured again
        frame.style.removeProperty("display");
        for (const [el, top, left] of scrolled) {
          el.scrollTop = top;
          el.scrollLeft = left;
        }
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => stretch(shortfall()));
      }, SETTLE_MS);
    };
    const onFocusIn = () => {
      if (typing()) {
        window.clearTimeout(timer);
        unstretch();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") heal();
    };

    heal(); // short from the start: a viewport the app was reopened with
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", heal);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("resize", heal);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", heal);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("resize", heal);
      unstretch();
    };
  }, [frame]);
}
