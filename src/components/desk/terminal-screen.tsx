"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ITheme, Terminal as XTerm } from "@xterm/xterm";
import type { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { toast } from "sonner";
import type { WebShell } from "@/lib/cv-terminal/cv_terminal";
import { CV_TERMINAL_WASM } from "@/lib/cv-terminal/wasm";
import { zoneName } from "@cv/core/lib/local-time";
import { answer, openPlayer, type PageDeps } from "./terminal-host";
import { useTerminal } from "./useTerminal";
import t from "./terminal.module.css";

/**
 * The terminal pane's screen: a real terminal emulator (xterm.js) with Court Vision's shell running
 * in it. The shell is Rust (features/terminal, compiled to Wasm): it reads what is typed as bytes,
 * keeps the line, the history and Tab, runs the commands and paints what they print with ratatui,
 * as escape codes the emulator draws. The same shell built natively is the `cv` command line.
 *
 * One screen for the whole visit: each desk has its own status line, so the pane mounts again on
 * each desk, and the emulator (with its scrollback) moves into the new pane rather than starting over.
 * Loaded only when the pane first opens (next/dynamic), so xterm.js and the Wasm stay out of every
 * page's first load.
 */

interface Screen {
  term: XTerm;
  fit: FitAddon;
  shell: WebShell;
}

/** The host's view of the page, as the pane on screen last set it (the last pane's, while closed). */
let deps: PageDeps | null = null;
let screen: Promise<Screen> | null = null;
/** What the shell was last told of where it runs. */
let worldSent = "";

const FONT_SIZE = 12;
/** The line height the shell's rows are drawn at: blocks and box lines join across it (WebGL). */
const LINE_HEIGHT = 1.25;

async function start(el: HTMLElement): Promise<Screen> {
  const [{ Terminal }, { FitAddon }, wasm] = await Promise.all([
    import("@xterm/xterm"),
    import("@xterm/addon-fit"),
    import("@/lib/cv-terminal/cv_terminal"),
  ]);
  // The module, and the pane's font: the emulator measures its cells by the font it is given. The
  // font's accented letters are a file of their own, which a browser only fetches once one is drawn,
  // and the emulator keeps the stand-in it drew meanwhile: ask for them now (Dončić, Jokić, Şengün).
  const fontFamily = getComputedStyle(el).fontFamily;
  await Promise.all([
    wasm.default({ module_or_path: CV_TERMINAL_WASM }),
    document.fonts.load(`${FONT_SIZE}px ${fontFamily}`, "ač").catch(() => []),
    document.fonts.ready,
  ]);
  const term = new Terminal({
    fontFamily,
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    theme: themeOf(el),
    scrollback: 5000,
    // The rows on screen and what is printed reach screen readers, as the old pane's DOM text did.
    screenReaderMode: true,
    cursorBlink: false,
    cursorStyle: "block",
    cursorInactiveStyle: "outline",
    allowProposedApi: false,
    // Glyphs the font lacks (braille, arrows) come from a fallback; keep them inside their cell.
    rescaleOverlappingGlyphs: true,
    macOptionIsMeta: true,
    // Player names, the AI desk and Tab's choices are links the shell writes (OSC 8).
    linkHandler: {
      allowNonHttpProtocols: true,
      activate: (_e, text) => follow(text),
    },
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(el);
  // WebGL draws block and box glyphs itself, gapless; the DOM renderer drifts on fallback glyphs.
  try {
    const { WebglAddon } = await import("@xterm/addon-webgl");
    const gl = new WebglAddon();
    gl.onContextLoss(() => gl.dispose());
    term.loadAddon(gl);
  } catch {
    // the DOM renderer it is
  }
  fit.fit();
  const s = useTerminal.getState();
  const shell = new wasm.WebShell(
    JSON.stringify({
      cols: term.cols,
      rows: term.rows,
      origin: window.location.origin,
      history: s.history,
      cwd: s.cwd,
      dimeLast: s.dimeLast,
      home: "pane",
      tzOffset: -new Date().getTimezoneOffset(),
      tzName: zoneName(),
    }),
    {
      write: (codes: string) => term.write(codes),
      call: (kind: string, args: string) =>
        deps
          ? answer(kind, JSON.parse(args) as Record<string, unknown>, {
              ...deps,
              event: (stream, e) => shell.event(stream, JSON.stringify(e)),
              // A screen reader hears what is written: not the cat's every step, which would also
              // use up what it is told before the answer comes. In its turn among the writes, so the
              // cat's last step is past and what follows it is heard.
              moving: (on) =>
                term.write("", () => {
                  term.options.screenReaderMode = !on;
                }),
            })
          : Promise.resolve(JSON.stringify({ err: { message: "the pane is closed" } })),
    }
  );
  term.onData((data) => shell.input(data));
  // The emulator types nothing the page needs: ⌘ keys (the palette, copy, paste) and the backtick
  // (the pane's own key, heard before this) are left to the page; ⌃⏎ is the pane's full height.
  term.attachCustomKeyEventHandler((e) => {
    if (e.metaKey || e.key === "`") return false;
    if (e.type === "keydown" && e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      useTerminal.getState().toggleFull();
      return false;
    }
    return true;
  });
  term.textarea?.addEventListener("focus", () => useTerminal.getState().setFocused(true));
  term.textarea?.addEventListener("blur", () => useTerminal.getState().setFocused(false));
  return { term, fit, shell };
}

/** A link in the scrollback, clicked: the shell's own (`cv:`), the app's, or another site's. */
function follow(text: string) {
  void screen?.then(({ shell }) => {
    const pick = /^cv:pick\/(\d+)$/.exec(text);
    if (pick) return shell.pick(Number(pick[1]));
    const espn = /^cv:open\?espn=(\d+)$/.exec(text);
    if (espn) return deps && openPlayer(Number(espn[1]), null, deps);
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) {
      if (url.protocol === "https:" || url.protocol === "http:") window.open(url.href, "_blank", "noopener,noreferrer");
      return;
    }
    if (!deps) return;
    // A player's sheet opens in the stats pane of the page on screen where it has him.
    if (url.pathname === "/scout" && url.searchParams.has("p")) {
      const espnId = url.searchParams.get("espn");
      return openPlayer(espnId ? Number(espnId) : null, Number(url.searchParams.get("p")), deps);
    }
    // The demo stays the demo, its team with it.
    const demo = deps.demo ? (url.search ? "&demo" : "?demo") : "";
    deps.push(`${url.pathname}${url.search}${demo}`);
  });
}

/** Fits the emulator to its box: the shell takes its live region off first, then redraws it at the new size. */
function refit({ term, fit, shell }: Screen) {
  const dims = fit.proposeDimensions();
  if (!dims || !Number.isFinite(dims.cols) || !Number.isFinite(dims.rows)) return;
  const cols = Math.max(20, dims.cols);
  const rows = Math.max(4, dims.rows);
  if (cols === term.cols && rows === term.rows) return;
  term.write(shell.beforeResize(), () => {
    term.resize(cols, rows);
    shell.resize(cols, rows);
  });
}

export default function TerminalScreen({
  deps: next,
  world,
  bind,
}: {
  deps: PageDeps;
  /** Where the shell runs, as JSON (`WebShell.setWorld`). */
  world: string;
  /** Hands the pane a way to run a line as if typed (a click on its path), once the shell is up. */
  bind: (run: ((line: string) => void) | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState<Screen | null>(null);
  const bound = useRef(bind);
  useLayoutEffect(() => {
    deps = next;
    bound.current = bind;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    const stops: Array<() => void> = [];
    screen ??= start(el).catch((e: unknown) => {
      screen = null;
      throw e;
    });
    screen.then(
      (sc) => {
        if (gone) return;
        const node = sc.term.element;
        if (node && node.parentElement !== el) el.appendChild(node);
        sc.term.options.theme = themeOf(el);
        let frame = 0;
        const ro = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => refit(sc));
        });
        ro.observe(el);
        stops.push(() => {
          cancelAnimationFrame(frame);
          ro.disconnect();
        });
        // A theme picked while the pane is open repaints it.
        const themed = el.closest("[data-theme]");
        if (themed) {
          const mo = new MutationObserver(() => {
            sc.term.options.theme = themeOf(el);
          });
          mo.observe(themed, { attributes: true, attributeFilter: ["data-theme"] });
          stops.push(() => mo.disconnect());
        }
        refit(sc);
        sc.term.refresh(0, sc.term.rows - 1);
        setReady(sc);
        bound.current((line) => sc.shell.run(line));
        stops.push(() => bound.current(null));
      },
      (e: unknown) => {
        if (!gone) setFailed(e instanceof Error ? e.message : String(e));
      }
    );
    return () => {
      gone = true;
      for (const stop of stops) stop();
      useTerminal.getState().setFocused(false);
    };
  }, []);

  // What the shell knows of where it runs: your teams, the demo, the page behind the pane.
  useEffect(() => {
    if (!ready || world === worldSent) return;
    worldSent = world;
    ready.shell.setWorld(world);
  }, [ready, world]);

  // The keyboard comes here when asked (backtick on an open pane), and on mount only when this pane
  // was just opened or the terminal moved here itself; a reload or a desk tab leaves it with the desk.
  const focusTick = useTerminal((s) => s.focusTick);
  const mountTick = useRef(focusTick);
  useEffect(() => {
    if (!ready) return;
    const s = useTerminal.getState();
    if (s.focusNext) {
      s.setFocusNext(false);
      ready.term.focus();
    }
  }, [ready]);
  useEffect(() => {
    if (ready && focusTick !== mountTick.current) ready.term.focus();
  }, [focusTick, ready]);
  // The cat greets whoever opened the pane: not a reload, nor another desk the open pane shows on.
  useEffect(() => {
    if (!ready || !useTerminal.getState().greetNext) return;
    useTerminal.getState().greeted();
    ready.shell.greet();
  }, [ready]);
  // A line a page asked for: on the prompt, not run. Something in front (a command, a view, a y/N)
  // keeps it, so it is said rather than typed later into whatever comes next.
  const toType = useTerminal((s) => s.toType);
  useEffect(() => {
    if (!ready || toType == null) return;
    if (!ready.shell.put(toType.line, toType.team)) toast("The terminal is busy: finish what is in it first, or stop it with ⌃C.");
    useTerminal.getState().typed();
  }, [ready, toType]);
  // A pane that goes while it has the keyboard, the pane staying open (a desk drawn again once it has
  // loaded, `nav` to another desk, the dock moved), hands the keyboard to the next one. Before React
  // takes the emulator out of the page, while the keyboard is still in it.
  useLayoutEffect(() => {
    if (!ready) return;
    return () => {
      const s = useTerminal.getState();
      if (s.open && ready.term.element?.contains(document.activeElement)) s.setFocusNext(true);
    };
  }, [ready]);

  return (
    <div className={t.screen}>
      {failed ? <div className={t.viewFailed}>the terminal didn&apos;t start: {failed}</div> : null}
      <div ref={box} className={t.screenTerm} hidden={failed != null} />
    </div>
  );
}

/**
 * The emulator's palette from the desk's theme. The shell names colors by the terminal's palette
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
  const live = fg("--live");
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
    magenta: live,
    cyan: accent,
    white: soft,
    brightBlack: muted,
    brightRed: down,
    brightGreen: up,
    brightYellow: warn,
    brightBlue: blue,
    brightMagenta: live,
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
