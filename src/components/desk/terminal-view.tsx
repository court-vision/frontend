"use client";

import { useEffect, useRef, useState } from "react";
import { Terminal as XTerm, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import initViews, { WebStatsView } from "@/lib/cv-terminal/cv_terminal";
import { CV_TERMINAL_WASM } from "@/lib/cv-terminal/wasm";
import { useTerminal, type TerminalViewRun } from "./useTerminal";
import t from "./terminal.module.css";

/**
 * A full-pane view (`view wemby`), the way a TUI runs in a real terminal. The program is Rust: the
 * stats view in features/terminal, drawn with ratatui and compiled to Wasm. It takes the keys and
 * hands back escape codes, which go into xterm.js, a real terminal emulator. The same view built
 * natively is the `cv` command line, so what draws here draws the same in macOS Terminal.
 *
 * Loaded only when a view opens (next/dynamic): xterm.js and the module stay out of every page's
 * first load.
 */
export default function TerminalView({ run }: { run: TerminalViewRun }) {
  const box = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  const emulator = useRef<XTerm | null>(null);
  /** True once the view has the emulator's keys; until then (loading, or failed) the outer box does. */
  const ready = useRef(false);
  const [failed, setFailed] = useState<string | null>(null);

  // Backtick on an open pane asks for the keyboard (focusTick); while a view runs it goes to the
  // emulator, not the prompt hidden under it.
  const focusTick = useTerminal((s) => s.focusTick);
  const mountTick = useRef(focusTick);
  useEffect(() => {
    if (focusTick === mountTick.current) return;
    if (ready.current && emulator.current) emulator.current.focus();
    else outer.current?.focus();
  }, [focusTick]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    let term: XTerm | null = null;
    let view: WebStatsView | null = null;
    const stops: Array<() => void> = [];
    const close = () => useTerminal.getState().setView(null);
    // The keyboard waits here while the module loads: q, esc and ⌃C already close.
    outer.current?.focus();

    (async () => {
      // The module, and the pane's font: the emulator measures its cells by the font it is given.
      await Promise.all([initViews({ module_or_path: CV_TERMINAL_WASM }), document.fonts.ready]);
      if (gone) return;
      const xt = new XTerm({
        fontFamily: getComputedStyle(el).fontFamily,
        fontSize: 12,
        lineHeight: 1,
        theme: themeOf(el),
        scrollback: 0,
        cursorBlink: false,
        cursorInactiveStyle: "none",
        // Glyphs the font lacks (braille, arrows) come from a fallback; keep them inside their cell
        rescaleOverlappingGlyphs: true,
      });
      term = xt;
      emulator.current = xt;
      const fit = new FitAddon();
      xt.loadAddon(fit);
      xt.open(el);
      // WebGL draws block and box glyphs itself, gapless; without it the DOM renderer draws them.
      try {
        const { WebglAddon } = await import("@xterm/addon-webgl");
        if (gone) return;
        const gl = new WebglAddon();
        gl.onContextLoss(() => gl.dispose());
        xt.loadAddon(gl);
      } catch {
        // the DOM renderer it is
      }
      // Closed while WebGL loaded (or failed to): nothing left to draw into.
      if (gone) return;
      fit.fit();
      const v = new WebStatsView(run.input, xt.cols, xt.rows, "ratatui · Rust → Wasm");
      view = v;
      xt.write(v.frame());

      // The view has the keys: the emulator types nothing itself. ⌘ keys (the palette) and the
      // backtick (the pane's own key, heard before this) are left alone.
      xt.attachCustomKeyEventHandler((e) => {
        if (e.type !== "keydown" || e.metaKey || e.key === "`") return false;
        e.preventDefault();
        if (e.ctrlKey && (e.key === "c" || e.key === "C")) {
          close();
          return false;
        }
        if (e.ctrlKey && e.key === "Enter") {
          useTerminal.getState().toggleFull();
          return false;
        }
        if (e.ctrlKey || e.altKey) return false;
        if (v.key(e.key, e.shiftKey)) xt.write(v.frame());
        else close();
        return false;
      });
      ready.current = true;
      xt.onResize(({ cols, rows }) => {
        v.resize(cols, rows);
        xt.write(v.frame());
      });
      const ro = new ResizeObserver(() => fit.fit());
      ro.observe(el);
      stops.push(() => ro.disconnect());

      // A theme picked while the view is open repaints it.
      const themed = el.closest("[data-theme]");
      if (themed) {
        const mo = new MutationObserver(() => {
          xt.options.theme = themeOf(el);
        });
        mo.observe(themed, { attributes: true, attributeFilter: ["data-theme"] });
        stops.push(() => mo.disconnect());
      }

      xt.focus();
    })().catch((e: unknown) => {
      // A view that was closed meanwhile has nothing to show; one still open shows why it stopped.
      if (gone) return;
      ready.current = false;
      emulator.current = null;
      setFailed(e instanceof Error ? e.message : String(e));
    });

    return () => {
      gone = true;
      ready.current = false;
      emulator.current = null;
      for (const stop of stops) stop();
      view?.free();
      term?.dispose();
      useTerminal.getState().setFocused(false);
    };
  }, [run.input]);

  useEffect(() => {
    if (failed) outer.current?.focus();
  }, [failed]);

  return (
    <div
      ref={outer}
      className={t.view}
      tabIndex={-1}
      // The status line shows the view's keys while the view (the emulator, or this box until it
      // starts) has the keyboard. Focus events bubble here from the emulator's own field.
      onFocus={() => useTerminal.getState().setFocused(true)}
      onBlur={() => useTerminal.getState().setFocused(false)}
      onKeyDown={(e) => {
        // The desk's keys stay with the desk while the view runs (as the prompt's field does)
        e.stopPropagation();
        // Until the view has the keys (loading, or it failed), the way out is here.
        if (ready.current) return;
        if (e.key === "Escape" || e.key === "q" || (e.ctrlKey && (e.key === "c" || e.key === "C"))) {
          e.preventDefault();
          useTerminal.getState().setView(null);
        }
      }}
    >
      {failed ? <div className={t.viewFailed}>the view didn&apos;t start: {failed} · q, esc or ⌃C goes back</div> : null}
      <div ref={box} className={t.viewTerm} hidden={failed != null} />
    </div>
  );
}

/**
 * The emulator's palette from the desk's theme. The view names colors by the terminal's palette
 * (cyan, green, dark gray), so they land on the theme's accent, up, down and text tones here, and
 * on your own terminal's palette in the `cv` command line.
 */
function themeOf(el: HTMLElement): ITheme {
  const fg = (token: string) => resolve(el, "color", `var(${token})`);
  // The status line's color layer; a theme whose line is all image falls back to its surface
  const line = resolve(el, "background", "var(--status-bg)");
  const bg = line.startsWith("rgba(") ? resolve(el, "background", "var(--surface)") : line;
  const text = fg("--text");
  const soft = fg("--text-2");
  const muted = fg("--text-3");
  const accent = fg("--accent");
  const up = fg("--up");
  const down = fg("--down");
  const warn = fg("--warn");
  const blue = fg("--series-2");
  const magenta = fg("--series-3");
  return {
    background: bg,
    foreground: text,
    cursor: accent,
    cursorAccent: bg,
    selectionBackground: resolve(el, "background", "var(--accent-soft)"),
    black: fg("--line-2"),
    red: down,
    green: up,
    yellow: warn,
    blue,
    magenta,
    cyan: accent,
    white: soft,
    brightBlack: muted,
    brightRed: down,
    brightGreen: up,
    brightYellow: warn,
    brightBlue: blue,
    brightMagenta: magenta,
    brightCyan: accent,
    brightWhite: text,
  };
}

let probeCanvas: CanvasRenderingContext2D | null = null;

/**
 * A theme token as `#rrggbb` (or `rgba()` when it is see-through), whatever form the theme wrote it
 * in. `background` reads a background's color layer (some themes put grain over the status line).
 */
function resolve(el: HTMLElement, prop: "color" | "background", value: string): string {
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style[prop] = value;
  el.appendChild(probe);
  const style = getComputedStyle(probe);
  const css = prop === "color" ? style.color : style.backgroundColor;
  probe.remove();
  probeCanvas ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!probeCanvas) return css;
  probeCanvas.clearRect(0, 0, 1, 1);
  probeCanvas.fillStyle = css;
  probeCanvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probeCanvas.getImageData(0, 0, 1, 1).data;
  if (a === 255) return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}
