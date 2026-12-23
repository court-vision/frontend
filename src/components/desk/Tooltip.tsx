"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
// Relative, and no stylesheet of its own: the ops dashboard and Backboard build with this file and lib/tooltip.ts as they are here.
import { anchorOf, placeTip, type Box } from "../../lib/tooltip";

/** How long the pointer rests on something before its tooltip shows. */
const REST_MS = 400;
/** The same while a tooltip is up or has just gone, so reading along a row of figures doesn't wait on each. */
const NEXT_MS = 90;
const WARM_MS = 300;

/** What a tooltip is written in: `title`, or `data-tip` on an SVG shape, which has no `title` attribute. */
const TIPPED = "[title], [data-tip]";

interface Tip {
  text: string;
  anchor: Box;
}

/** An element whose `title` is held back from the browser. */
interface Held {
  title: string | null;
  /** Where a screen reader finds the title meanwhile: null when the element's own ARIA already said more than it. */
  lent: "aria-label" | "aria-description" | null;
}

/** What the title was to a screen reader: the element's name when it has no other (just an icon), else its description. */
function roleOfTitle(el: Element): Held["lent"] {
  const named = el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby") || Boolean(el.textContent?.trim());
  if (!named) return "aria-label";
  return el.hasAttribute("aria-describedby") || el.hasAttribute("aria-description") ? null : "aria-description";
}

/**
 * The desks' tooltip, one for the whole app (DeskFrame renders it): a tooltip is still written as a plain `title`,
 * and this shows it in the theme's own box where the browser would have drawn its gray one.
 *
 * While the pointer is on an element, its title and those of the elements around it are blanked, which is what keeps
 * the browser's tooltip away (Safari looks past an empty title to the next one out, so one is not enough); each is
 * put back when the pointer leaves. A title that React changes under the pointer (a live score) is read again, and a
 * screen reader finds it in the element's ARIA meanwhile.
 *
 * Only a pointer that can rest on something gets one: a touch never shows a tooltip, as before. The box is for the
 * eye alone (`aria-hidden`).
 *
 * `className` draws the box (the desks' is `.tip` in desk.module.css): fixed at the window's top left, and out of the
 * pointer's way (`pointer-events: none`).
 */
export function Tooltip({ className }: { className: string }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const held = new Map<Element, Held>();
    let under: Element | null = null;
    let over: Element | null = null;
    let at = { x: 0, y: 0 };
    let shown = false;
    let shownUntil = -Infinity;
    /** The wait before a tooltip shows; 0 when none is running. */
    let timer = 0;
    /** Put away by a press, a key or a scroll: it stays away until the pointer comes to something else. */
    let dismissed = false;

    const titles = new MutationObserver((changes) => {
      for (const el of new Set(changes.filter((c) => c.attributeName === "title").map((c) => c.target as Element))) {
        const was = held.get(el);
        if (!was) continue;
        giveBack(el, was);
        hold(el);
      }
      titles.takeRecords(); // our own blanks
      if (shown) show();
      else if (!timer && !dismissed) rest(REST_MS); // it had nothing to say until now
    });

    const textOf = (el: Element) => (held.get(el)?.title ?? el.getAttribute("data-tip") ?? "").trim();

    const hide = () => {
      window.clearTimeout(timer);
      timer = 0;
      if (shown) shownUntil = performance.now();
      shown = false;
      setTip(null);
    };

    const dismiss = () => {
      dismissed = true;
      hide();
    };

    const show = () => {
      timer = 0;
      const text = over?.isConnected ? textOf(over) : "";
      if (!over || !text) return hide();
      shown = true;
      setTip({ text, anchor: anchorOf(over.getBoundingClientRect(), at) });
    };

    const rest = (ms: number) => {
      timer = window.setTimeout(show, ms);
    };

    const hold = (el: Element) => {
      const title = el.getAttribute("title");
      const lent = title ? roleOfTitle(el) : null;
      held.set(el, { title, lent });
      if (!title) return;
      if (lent) el.setAttribute(lent, title);
      el.setAttribute("title", "");
    };

    /** Takes back what was lent, unless React has set its own there since. */
    const giveBack = (el: Element, { title, lent }: Held) => {
      if (lent && el.getAttribute(lent) === title) el.removeAttribute(lent);
    };

    const release = (el: Element, was: Held) => {
      held.delete(el);
      giveBack(el, was);
      if (was.title && el.getAttribute("title") === "") el.setAttribute("title", was.title);
    };

    /** The pointer is on `target` now: hold every title around it, let go of the rest, and time the nearest one's tooltip. */
    const moveTo = (target: Element | null) => {
      const nearest = target?.closest(TIPPED) ?? null;
      if (target === under && nearest === over) return;
      under = target;
      const chain = new Set<Element>();
      for (let el = nearest; el; el = el.parentElement?.closest(TIPPED) ?? null) chain.add(el);

      titles.disconnect();
      for (const [el, was] of held) if (!chain.has(el)) release(el, was);
      for (const el of chain) {
        if (!held.has(el)) hold(el);
        titles.observe(el, { attributeFilter: ["title", "data-tip"] });
      }

      if (nearest === over) return;
      const warm = shown || performance.now() - shownUntil < WARM_MS;
      hide();
      dismissed = false;
      over = nearest;
      if (over) rest(warm ? NEXT_MS : REST_MS);
    };

    // Moves count too, not only arrivals: an element can gain a title while the pointer is on it.
    const onPointer = (e: PointerEvent) => {
      if (e.buttons !== 0) return; // a press or a drag passing over: nothing is being read
      at = { x: e.clientX, y: e.clientY };
      moveTo(e.pointerType !== "touch" && e.target instanceof Element ? e.target : null);
    };
    const onLeave = () => moveTo(null);
    // Dismissed as the browser's own was. A modifier alone doesn't do it: that is how a screenshot of a tooltip starts.
    const onKey = (e: KeyboardEvent) => {
      if (!["Meta", "Shift", "Control", "Alt"].includes(e.key)) dismiss();
    };
    const onScroll = (e: Event) => {
      if (over && e.target instanceof Node && e.target.contains(over)) dismiss();
    };

    const page = document.documentElement;
    const passive = { capture: true, passive: true };
    document.addEventListener("pointerover", onPointer, passive);
    document.addEventListener("pointermove", onPointer, passive);
    document.addEventListener("pointerdown", dismiss, passive);
    document.addEventListener("keydown", onKey, passive);
    document.addEventListener("scroll", onScroll, passive);
    page.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", dismiss);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerover", onPointer, passive);
      document.removeEventListener("pointermove", onPointer, passive);
      document.removeEventListener("pointerdown", dismiss, passive);
      document.removeEventListener("keydown", onKey, passive);
      document.removeEventListener("scroll", onScroll, passive);
      page.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("resize", dismiss);
      moveTo(null);
      titles.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !box.current) return;
    const { left, top } = placeTip(tip.anchor, box.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
    box.current.style.left = `${left}px`;
    box.current.style.top = `${top}px`;
  }, [tip]);

  return tip ? (
    <div ref={box} aria-hidden className={className}>
      {tip.text}
    </div>
  ) : null;
}
