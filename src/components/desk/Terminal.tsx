"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsDownUp, ChevronsUpDown, X } from "lucide-react";
import { useTeamsQuery } from "@/hooks/useTeams";
import { teamName, teamTag } from "@/lib/account";
import {
  complete,
  DESK_DIRS,
  fold,
  pathText,
  sharedStart,
  shellTeams,
  tokenize,
  type Candidate,
  type ShellTeam,
  type ShellWorld,
} from "@/lib/terminal";
import { useUIStore } from "@/stores/useUIStore";
import { isDeskDemo } from "./routes";
import { COMMANDS, type Shell } from "./terminal-commands";
import { D, Err, L } from "./terminal-pieces";
import { currentContext, TERMINAL_MIN_H, useTerminal } from "./useTerminal";
import t from "./terminal.module.css";

/** The keys while the terminal has the keyboard: the status line shows these instead of the desk's. */
export const TERMINAL_KEYS: Array<[string, string]> = [
  ["⇥", "complete"],
  ["↑↓", "history"],
  ["⌃C", "cancel"],
  ["⌃L", "clear"],
  ["⌃⏎", "full height"],
  ["esc", "back to the desk"],
  ["`", "close"],
];

/** The terminal's key, beside the palette's, while it is closed or the desk has the keyboard. */
export const TERMINAL_KEY: [string, string] = ["`", "terminal"];

const PHONE = "(max-width: 767.98px)";

/**
 * The backtick, on every desk: opens the terminal, puts the keyboard in it, and closes it from
 * inside. A field elsewhere keeps its backtick. Phones have no terminal. Mounted once, beside ⌘K.
 */
export function TerminalKeys() {
  useEffect(() => {
    void useTerminal.persist.rehydrate();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "`" || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (window.matchMedia(PHONE).matches) return;
      const el = e.target as HTMLElement | null;
      const inTerminal = !!el?.closest?.("[data-terminal]");
      const typing = !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
      if ((typing && !inTerminal) || el?.closest?.('[role="dialog"]')) return;
      e.preventDefault();
      e.stopPropagation();
      const s = useTerminal.getState();
      if (!s.open) s.setOpen(true);
      else if (inTerminal) s.setOpen(false);
      else s.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return null;
}

/** Where a desk that told the terminal nothing is, by its address. */
function pathOfPage(pathname: string, selected: ShellTeam | null): string[] {
  if (pathname.startsWith("/week")) return selected ? [selected.slug] : [];
  const desk = DESK_DIRS.find((d) => pathname === d.href || pathname.startsWith(`${d.href}/`));
  return desk ? [desk.name] : [];
}

/**
 * The terminal pane: it grows up out of the status line, edge to edge, in the line's own surface,
 * and the desk above gets shorter (nothing floats over it). Drag the seam to size it. The prompt is
 * where the desk is, and `cd` moves the desk.
 */
export function TerminalPane() {
  const open = useTerminal((s) => s.open);
  return open ? <Pane /> : null;
}

interface MenuState {
  start: number;
  candidates: Candidate[];
  /** The one lit (and on the line); -1 before the first Tab through them. */
  index: number;
  /** The line as it stood when the menu opened, for Esc. */
  base: string;
}

function Pane() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const contexts = useTerminal((s) => s.contexts);
  const entries = useTerminal((s) => s.entries);
  const history = useTerminal((s) => s.history);
  const height = useTerminal((s) => s.height);
  const full = useTerminal((s) => s.full);
  const focusTick = useTerminal((s) => s.focusTick);
  const focused = useTerminal((s) => s.focused);
  const ctx = currentContext(contexts);
  const teamsQuery = useTeamsQuery();
  const selectedTeam = useUIStore((s) => s.selectedTeam);
  const setSelectedTeam = useUIStore((s) => s.setSelectedTeam);

  const teams = useMemo(
    () => ctx?.teams ?? shellTeams((teamsQuery.data ?? []).map((tm) => ({ id: tm.team_id, name: teamName(tm), note: teamTag(tm) }))),
    [ctx?.teams, teamsQuery.data]
  );
  const world = useMemo<ShellWorld>(() => {
    const week = ctx?.week ?? null;
    return {
      teams,
      selected: teams.find((tm) => tm.id === (week?.teamId ?? selectedTeam)) ?? null,
      daysOf: (id) => (week && week.teamId === id ? week.days : null),
    };
  }, [teams, ctx?.week, selectedTeam]);
  const cwd = useMemo(() => ctx?.path ?? pathOfPage(pathname, world.selected), [ctx?.path, pathname, world.selected]);
  const players = useMemo(() => ctx?.players ?? [], [ctx?.players]);

  const [value, setValue] = useState("");
  const [caret, setCaret] = useState(0);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // Walking the history: where in it, and the line typed before the walk began.
  const [walk, setWalk] = useState<{ at: number; draft: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    input.current?.focus();
  }, [focusTick]);

  // Newest at the bottom: the pane follows what is printed while you are at the bottom.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [entries, menu]);
  useEffect(() => {
    const el = scroller.current;
    const inner = feed.current;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  const put = useCallback((next: string, at = next.length) => {
    setValue(next);
    setCaret(at);
    requestAnimationFrame(() => input.current?.setSelectionRange(at, at));
  }, []);

  const shell = (): Shell => ({
    world,
    cwd,
    ctx,
    players,
    history: useTerminal.getState().history,
    prev: useTerminal.getState().prev,
    clear: () => useTerminal.getState().clear(),
    navigate: (href) => router.push(href),
    go: (place) => {
      const s = useTerminal.getState();
      s.setPrev(cwd);
      const demo = ctx?.demo ?? isDeskDemo(pathname, new URLSearchParams(window.location.search));
      const q = demo ? "?demo" : "";
      const here = (href: string) => pathname === href;
      switch (place.kind) {
        case "home":
          if (!here("/home")) router.push(`/home${q}`);
          return;
        case "desk":
          if (!here(place.href)) router.push(`${place.href}${q}`);
          return;
        case "team":
          // The demo's teams are sample ones: the account's own pick stays as it is.
          if (!demo) setSelectedTeam(place.team.id);
          if (ctx?.week?.teamId === place.team.id) ctx.setDay?.(null);
          if (!here("/week")) router.push(`/week${q}`);
          return;
        case "day":
          if (ctx?.week?.teamId === place.team.id && place.day) {
            ctx.setDay?.(place.day.index);
            return;
          }
          if (!demo) setSelectedTeam(place.team.id);
          s.setPendingDay({ teamId: place.team.id, key: place.key });
          if (!here("/week")) router.push(`/week${q}`);
          return;
      }
    },
  });

  const runLine = (line: string) => {
    const s = useTerminal.getState();
    const prompt = pathText(cwd);
    stick.current = true;
    if (!line.trim()) {
      s.push({ prompt, input: "", out: null });
      return;
    }
    s.remember(line);
    const words = tokenize(line);
    const cmd = COMMANDS.find((c) => c.name === fold(words[0] ?? ""));
    if (!cmd) {
      s.push({
        prompt,
        input: line,
        out: (
          <Err cmd="cv">
            command not found: {words[0]} <D>· help lists them</D>
          </Err>
        ),
      });
      return;
    }
    if (cmd.name === "clear") {
      s.clear();
      return;
    }
    const lead = line.trimStart();
    const rest = lead.slice(lead.search(/\s|$/));
    const out = cmd.run(words.slice(1), shell(), rest);
    s.push({ prompt, input: line, out });
  };

  const run = () => {
    const line = value;
    put("");
    setMenu(null);
    setWalk(null);
    runLine(line);
  };

  const tab = (back: boolean) => {
    if (menu) {
      const n = menu.candidates.length;
      const index = menu.index < 0 ? (back ? n - 1 : 0) : (menu.index + (back ? -1 : 1) + n) % n;
      setMenu({ ...menu, index });
      put(value.slice(0, menu.start) + menu.candidates[index].value);
      return;
    }
    const c = complete({ line: value.slice(0, caret), commands: COMMANDS, world, cwd, players });
    if (!c) return;
    const typed = value.slice(c.start, caret);
    if (c.candidates.length === 1) {
      put(value.slice(0, c.start) + c.candidates[0].value);
      return;
    }
    const shared = sharedStart(c.candidates.map((x) => x.value));
    const base = shared.length > typed.length ? value.slice(0, c.start) + shared : value.slice(0, caret);
    put(base);
    setMenu({ start: c.start, candidates: c.candidates, index: -1, base });
  };

  // A line from the history that starts with what is typed: shown after the cursor, → takes it.
  const ghost = useMemo(() => {
    if (!value || menu || caret !== value.length) return "";
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (h.length > value.length && h.startsWith(value)) return h.slice(value.length);
    }
    return "";
  }, [value, caret, menu, history]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The desk's keys stay with the desk; ⌘K still opens the palette (it listens before this).
    e.stopPropagation();
    const s = useTerminal.getState();
    if (e.key === "Tab") {
      e.preventDefault();
      tab(e.shiftKey);
      return;
    }
    if (e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      s.toggleFull();
      return;
    }
    if (e.ctrlKey && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      s.clear();
      return;
    }
    if (e.ctrlKey && (e.key === "c" || e.key === "C") && input.current?.selectionStart === input.current?.selectionEnd) {
      e.preventDefault();
      s.push({ prompt: pathText(cwd), input: `${value}^C`, out: null });
      put("");
      setMenu(null);
      setWalk(null);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (menu) {
        put(menu.base);
        setMenu(null);
      } else input.current?.blur();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      // A choice lit in the menu goes on the line; the next Enter runs it.
      if (menu && menu.index >= 0) setMenu(null);
      else run();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setMenu(null);
      const h = s.history;
      if (!h.length) return;
      if (e.key === "ArrowUp") {
        const at = walk ? Math.max(0, walk.at - 1) : h.length - 1;
        setWalk({ at, draft: walk?.draft ?? value });
        put(h[at]);
      } else if (walk) {
        if (walk.at >= h.length - 1) {
          put(walk.draft);
          setWalk(null);
        } else {
          setWalk({ ...walk, at: walk.at + 1 });
          put(h[walk.at + 1]);
        }
      }
      return;
    }
    if ((e.key === "ArrowRight" || e.key === "End") && ghost) {
      e.preventDefault();
      put(value + ghost);
      return;
    }
    // Anything else typed keeps what Tab put on the line and lets the menu go.
    if (menu && e.key !== "Shift") setMenu(null);
  };

  const syncCaret = () => setCaret(input.current?.selectionStart ?? value.length);

  // The seam is the handle: drag up for more pane, down for less.
  const onGrip = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = e.currentTarget.parentElement?.getBoundingClientRect().height ?? height;
    const move = (ev: PointerEvent) => {
      const max = window.innerHeight - 140;
      useTerminal.getState().setHeight(Math.min(max, Math.max(TERMINAL_MIN_H, startH + startY - ev.clientY)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Full height: the pane covers the desk's body, from the bar's bottom edge down to the status line,
  // instead of sharing the column with whatever the desk keeps flexible.
  const pane = useRef<HTMLElement>(null);
  const [box, setBox] = useState<{ top: number; bottom: number } | null>(null);
  useLayoutEffect(() => {
    if (!full) {
      setBox(null);
      return;
    }
    const measure = () => {
      const bar = [...document.querySelectorAll<HTMLElement>("[data-desk-bar]")].find((el) => el.getBoundingClientRect().height > 0);
      const status = pane.current?.nextElementSibling as HTMLElement | null;
      const top = bar ? bar.getBoundingClientRect().bottom : 0;
      const bottom = status ? Math.max(0, window.innerHeight - status.getBoundingClientRect().top) : 0;
      setBox((cur) => (cur && cur.top === top && cur.bottom === bottom ? cur : { top, bottom }));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [full]);

  const crumbs = ["~", ...cwd];
  const label = ctx?.label ?? (cwd.length ? cwd.join(" · ") : "your teams");

  return (
    <section
      ref={pane}
      className={t.pane}
      data-terminal=""
      data-full={full ? "" : undefined}
      style={full ? (box ? { top: box.top, bottom: box.bottom } : undefined) : { height }}
      aria-label="Terminal"
      onMouseUp={(e) => {
        // A click in the pane gives the field the keyboard, unless it selected text to copy or hit a control.
        if (window.getSelection()?.toString()) return;
        if ((e.target as HTMLElement).closest("a, button")) return;
        input.current?.focus();
      }}
    >
      <span className={t.grip} onPointerDown={onGrip} aria-hidden />
      <div className={t.head}>
        <span className={t.title}>TERMINAL</span>
        <span className={t.crumbs}>
          {crumbs.map((seg, i) => (
            <span key={i} className={t.crumb}>
              {i ? <span className={t.sep}>/</span> : null}
              <button type="button" className={t.crumbBtn} onClick={() => runLine(`cd ${pathText(cwd.slice(0, i))}`)} disabled={i === crumbs.length - 1}>
                {seg}
              </button>
            </span>
          ))}
        </span>
        <span className={t.spacer} />
        <span className={t.ctx}>
          reads <b>{label}</b>
        </span>
        <span className={t.icons}>
          <button
            type="button"
            className={t.icon}
            onClick={() => useTerminal.getState().toggleFull()}
            title={full ? "Back to its height (⌃⏎)" : "Full height (⌃⏎)"}
            aria-label={full ? "Back to its height" : "Full height"}
          >
            {full ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
          </button>
          <button type="button" className={t.icon} onClick={() => useTerminal.getState().setOpen(false)} title="Close (`)" aria-label="Close the terminal">
            <X size={13} />
          </button>
        </span>
      </div>
      <div
        ref={scroller}
        className={t.scroll}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
      >
        <div ref={feed} className={t.feed}>
          {entries.length === 0 ? (
            <L>
              <D>Court Vision terminal · help lists the commands · ⇥ completes · ` closes</D>
            </L>
          ) : null}
          {entries.map((en) => (
            <div key={en.id} className={t.entry}>
              <div className={t.line}>
                <span className={t.cwd}>{en.prompt}</span>
                <span className={t.caret}>❯</span>
                {en.input}
              </div>
              {en.out}
            </div>
          ))}
          <div className={t.inputLine}>
            <span className={t.cwd}>{pathText(cwd)}</span>
            <span className={t.caret}>❯</span>
            <span className={t.field}>
              <input
                ref={input}
                className={t.input}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setCaret(e.target.selectionStart ?? e.target.value.length);
                  setWalk(null);
                }}
                onKeyDown={onKeyDown}
                onKeyUp={syncCaret}
                onSelect={syncCaret}
                onFocus={() => useTerminal.getState().setFocused(true)}
                onBlur={() => useTerminal.getState().setFocused(false)}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                aria-label="Terminal command"
              />
              <span className={t.overlay} aria-hidden>
                {value.slice(0, caret)}
                <span className={t.block} data-idle={focused ? undefined : ""}>
                  {value[caret] ?? " "}
                </span>
                {value.slice(caret + 1)}
                {ghost ? <span className={t.ghost}>{ghost}</span> : null}
              </span>
            </span>
          </div>
          {menu ? (
            <div className={t.menu} role="listbox" aria-label="Completions">
              {menu.candidates.map((c, i) => (
                <button
                  key={`${c.value}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={i === menu.index}
                  className={t.opt}
                  data-on={i === menu.index ? "" : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    put(value.slice(0, menu.start) + c.value);
                    setMenu(null);
                    input.current?.focus();
                  }}
                >
                  <span>{c.label}</span>
                  {c.note ? <span className={t.dim}>{c.note}</span> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
