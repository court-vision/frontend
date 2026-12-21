"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronsDownUp, ChevronsUpDown, X } from "lucide-react";
import { aiKeys } from "@/hooks/useAi";
import { useTeamsQuery } from "@/hooks/useTeams";
import { useDeskAuth } from "@/lib/demo-auth";
import { DEMO_TEAM } from "@/lib/demo-team";
import { teamName, teamTag } from "@/lib/account";
import {
  complete,
  DESK_DIRS,
  fold,
  HOME_PATH,
  parseMacro,
  pathText,
  placeOf,
  placePath,
  placeTeam,
  sharedStart,
  shellTeams,
  tokenize,
  WEEK_DIR,
  type Candidate,
  type Place,
  type ShellWorld,
} from "@/lib/terminal";
import { useUIStore } from "@/stores/useUIStore";
import { ALL_DESKS, isDeskDemo, WEEK_DESK } from "./routes";
import { COMMANDS, type Shell } from "./terminal-commands";
import { dimeReading, stopDime } from "./terminal-dime";
import { answerWrite, macroDay } from "./terminal-writes";
import { D, Err, L } from "./terminal-pieces";
import { currentContext, currentPage, TERMINAL_MIN_H, useTerminal, type PageContext } from "./useTerminal";
import t from "./terminal.module.css";

/**
 * The terminal's own read of the cwd's team: loaded only once the pane is open in a team, so the
 * Week desk's queries and sums stay out of every other page's first load.
 */
const TerminalTeam = dynamic(() => import("@/components/week/terminal-team"), { ssr: false });

/** A full-pane view (`view wemby`), drawn by Rust in Wasm: xterm.js and the module load only when one opens. */
const TerminalView = dynamic(() => import("./terminal-view"), { ssr: false });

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

/** The pane's keys while a full-pane view has the keyboard (the view prints its own on its last line). */
export const TERMINAL_VIEW_KEYS: Array<[string, string]> = [
  ["q", "back to the prompt"],
  ["⌃⏎", "full height"],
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

/** A page that told the terminal nothing (Scout, Draft, Team, AI, Account, Developer), by its address. */
function pageOf(pathname: string): PageContext {
  if (pathname === WEEK_DESK || pathname.startsWith(`${WEEK_DESK}/`)) return { label: "Week", path: [WEEK_DIR] };
  const desk = DESK_DIRS.find((d) => pathname === d.href || pathname.startsWith(`${d.href}/`));
  const named = ALL_DESKS.find((d) => pathname === d.href || pathname.startsWith(`${d.href}/`));
  return { label: named?.label ?? "this page", path: desk ? [desk.name] : [] };
}

/**
 * The terminal pane: it grows up out of the status line, edge to edge, in the line's own surface,
 * and the desk above gets shorter (nothing floats over it). Drag the seam to size it. It stands on
 * its own (James, 2026-12-21): `cd` moves only the prompt, the terminal reads the cwd's team itself,
 * and `nav` moves the page.
 */
export function TerminalPane() {
  const open = useTerminal((s) => s.open);
  return open ? <Pane /> : null;
}

/** What the pane leaves of the window above it at most: the bar and a strip of the desk. */
const PANE_HEADROOM = 140;

interface MenuState {
  start: number;
  candidates: Candidate[];
  /** The one lit (and on the line); -1 before the first Tab through them. */
  index: number;
  /** The line up to the caret as it stood when the menu opened, for Esc. */
  base: string;
  /** What followed the caret: Tab completes the word at the caret and keeps the rest of the line. */
  tail: string;
  /** A macro's numbered players, one under another. */
  column?: boolean;
}

/** A completed word, then the rest of the line, without doubling the space between them. */
function joinTail(lead: string, tail: string): string {
  return lead.endsWith(" ") && tail.startsWith(" ") ? lead + tail.slice(1) : lead + tail;
}

function Pane() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const contexts = useTerminal((s) => s.contexts);
  const pages = useTerminal((s) => s.pages);
  const entries = useTerminal((s) => s.entries);
  const history = useTerminal((s) => s.history);
  const height = useTerminal((s) => s.height);
  const full = useTerminal((s) => s.full);
  const focusTick = useTerminal((s) => s.focusTick);
  const focused = useTerminal((s) => s.focused);
  const savedCwd = useTerminal((s) => s.cwd);
  // A write waiting on its [y/N]: the line answers it instead of running a command.
  const ask = useTerminal((s) => s.ask);
  // A full-pane view running: it has the pane's body and the keyboard until q.
  const viewRun = useTerminal((s) => s.view);
  const registered = currentPage(pages);
  const page = useMemo(() => registered ?? pageOf(pathname), [registered, pathname]);
  // Sample data: the page says so, or its address does (a demo desk that registers nothing).
  const demo = registered?.demo ?? isDeskDemo(pathname, new URLSearchParams(typeof window === "undefined" ? "" : window.location.search));
  const teamsQuery = useTeamsQuery();
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  const setSelectedTeam = useUIStore((s) => s.setSelectedTeam);

  // Your teams as folders under /week: the demo's one sample team on a demo page.
  const teamsKnown = demo || teamsQuery.isSuccess;
  const teams = useMemo(
    () =>
      demo
        ? shellTeams([{ id: DEMO_TEAM.id, name: DEMO_TEAM.name, note: DEMO_TEAM.tag }])
        : shellTeams((teamsQuery.data ?? []).map((tm) => ({ id: tm.team_id, name: teamName(tm), note: teamTag(tm) }))),
    [demo, teamsQuery.data]
  );
  // The team the terminal has read: its days are what a day folder is.
  const read = currentContext(contexts);
  const world = useMemo<ShellWorld>(
    () => ({ teams, daysOf: (id) => (read && read.teamId === id ? read.days ?? null : null) }),
    [teams, read]
  );
  // Where the prompt is: kept between visits; the first open starts where the page is.
  const cwd = useMemo(() => savedCwd ?? page.path, [savedCwd, page.path]);
  const here = useMemo(() => placeOf(world, cwd), [world, cwd]);
  const cwdTeam = placeTeam(here);
  // The team to read: the cwd's, or the team folder of a day only its read week can name (tue-11-10).
  const loadTeam = cwdTeam ?? (cwd[0] === WEEK_DIR && cwd.length > 2 ? placeTeam(placeOf(world, cwd.slice(0, 2))) : null);
  // The team read is the cwd's: another team's (the terminal is on its way out of it) reads as none.
  const ctx = read && cwdTeam && read.teamId === cwdTeam.id ? read : null;
  const players = useMemo(() => ctx?.players ?? [], [ctx?.players]);

  // A first open keeps where the page put the prompt. A kept cwd that no longer names one of the
  // teams (another account, the demo's team on a live page) goes back to /week; a day folder becomes
  // the day it is once the week is read.
  useEffect(() => {
    const s = useTerminal.getState();
    if (savedCwd == null) {
      // The Week desk says which team it is on: wait for it rather than start in /week
      if ((registered && !registered.pending) || page.path[0] !== WEEK_DIR) s.setCwd(page.path);
      return;
    }
    if (!teamsKnown || savedCwd[0] !== WEEK_DIR || savedCwd.length < 2) return;
    if ("error" in here) {
      const team = placeOf(world, savedCwd.slice(0, 2));
      if ("error" in team) s.setCwd([...HOME_PATH]);
      // A day the week doesn't have, once it is read: the team's own folder
      else if (read && read.teamId === placeTeam(team)?.id && read.days) s.setCwd(placePath(team));
      return;
    }
    const norm = placePath(here);
    if (norm.join("/") !== savedCwd.join("/")) s.setCwd(norm);
  }, [savedCwd, registered, page.path, teamsKnown, here, world, read]);

  const [value, setValue] = useState("");
  const [caret, setCaret] = useState(0);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // Walking the history: where in it, and the line typed before the walk began.
  const [walk, setWalk] = useState<{ at: number; draft: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  // The keyboard comes here when asked (backtick on an open pane), and on mount only when this pane
  // was just opened or the terminal moved here itself; a reload or a desk tab leaves it with the desk.
  const mountTick = useRef(focusTick);
  useEffect(() => {
    const s = useTerminal.getState();
    if (s.focusNext) {
      s.setFocusNext(false);
      input.current?.focus();
    }
  }, []);
  useEffect(() => {
    // While a view runs, the view takes the keyboard (terminal-view.tsx); the prompt is hidden.
    if (focusTick !== mountTick.current && !useTerminal.getState().view) input.current?.focus();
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

  /** Opens a place on the page: the Week desk on a team (turned to a day), or a desk. */
  const nav = (place: Place): string | null => {
    const s = useTerminal.getState();
    const q = demo ? "?demo" : "";
    // A day asked for earlier and not yet reached gives way to wherever this goes.
    s.setPendingDay(null);
    const open = (href: string) => {
      if (pathname === href) return;
      // A nav that opens another desk keeps the keyboard in the terminal there.
      s.setFocusNext(true);
      router.push(`${href}${q}`);
    };
    const week = page.week;
    switch (place.kind) {
      case "root":
        return "nav opens a page: /week, a team, a day of its week, or a desk";
      case "desk":
        open(place.href);
        return null;
      case "teams":
        open(WEEK_DESK);
        return null;
      case "team":
        // The team's finished week on the page: back to the week under way.
        if (week?.teamId === place.team.id) (week.back ?? (() => week.setDay(null)))();
        // The demo's team is a sample one: the account's own pick stays as it is.
        else if (!demo) setSelectedTeam(place.team.id);
        open(WEEK_DESK);
        return null;
      case "day":
        if (week?.teamId === place.team.id && place.day && !week.back) {
          week.setDay(place.day.index);
          open(WEEK_DESK);
          return null;
        }
        if (!demo) setSelectedTeam(place.team.id);
        s.setPendingDay({ teamId: place.team.id, key: place.key });
        // The week under way turns to the day once it is back on the page.
        if (week?.teamId === place.team.id) week.back?.();
        open(WEEK_DESK);
        return null;
    }
  };

  const shell = (): Shell => ({
    world,
    cwd,
    ctx,
    page,
    demo,
    players,
    history: useTerminal.getState().history,
    prev: useTerminal.getState().prev,
    clear: () => useTerminal.getState().clear(),
    ai: {
      getToken,
      userId: userId ?? null,
      // As the AI desk does after its own turns (useAiTurn): its list, the chat and the month's spend
      settle: (conversationId) => {
        if (conversationId != null) void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(userId, conversationId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.conversations(userId) });
        void queryClient.invalidateQueries({ queryKey: aiKeys.usage(userId) });
      },
    },
    navigate: (href) => {
      useTerminal.getState().setFocusNext(true);
      router.push(href);
    },
    cd: (path) => {
      const s = useTerminal.getState();
      s.setPrev(cwd);
      s.setCwd(path);
    },
    nav,
  });

  const runLine = (line: string) => {
    const s = useTerminal.getState();
    const prompt = pathText(cwd);
    // A line typed after `view` moves on from it: a view still reading its player won't open.
    s.setViewWant(null);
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

  /** A line whose Tab found nothing while the free agents loaded: Tab runs again when they're in. */
  const tabWhenReady = useRef<string | null>(null);

  /** A whole macro's players for Tab to walk, numbered as the desk ranks them. */
  const macroPicks = (word: string): Candidate[] | null => {
    const m = parseMacro(word);
    if (!m || !ctx?.macro) return null;
    const a = ctx.macro(m, macroDay({ world, cwd }));
    if ("loading" in a) {
      if (ctx.market && !ctx.market.ready) ctx.market.load();
      return null;
    }
    if (!("picks" in a) || !a.picks.length) return null;
    return a.picks.map((p, i) => ({ value: `${p.player.name} `, label: `${String(i + 1).padStart(2)}  ${p.player.name}`, note: p.note }));
  };

  const tab = (back: boolean) => {
    if (menu) {
      const n = menu.candidates.length;
      const index = menu.index < 0 ? (back ? n - 1 : 0) : (menu.index + (back ? -1 : 1) + n) % n;
      setMenu({ ...menu, index });
      const lead = value.slice(0, menu.start) + menu.candidates[index].value;
      put(joinTail(lead, menu.tail), lead.length);
      return;
    }
    // An add names free agents: the desk reads them the first time Tab is asked for one.
    if (/^\s*add\s/i.test(value) && ctx?.market && !ctx.market.ready) ctx.market.load();
    const c = complete({ line: value.slice(0, caret), commands: COMMANDS, world, cwd, players, macroPicks });
    if (!c) {
      // The free agents are still being read: Tab again by itself once they are, if the line holds.
      tabWhenReady.current = ctx?.market && !ctx.market.ready ? value : null;
      return;
    }
    tabWhenReady.current = null;
    const typed = value.slice(c.start, caret);
    const tail = value.slice(caret);
    if (c.candidates.length === 1) {
      const lead = value.slice(0, c.start) + c.candidates[0].value;
      put(joinTail(lead, tail), lead.length);
      return;
    }
    const shared = sharedStart(c.candidates.map((x) => x.value));
    const base = shared.length > typed.length ? value.slice(0, c.start) + shared : value.slice(0, caret);
    put(base + tail, base.length);
    setMenu({ start: c.start, candidates: c.candidates, index: -1, base, tail, column: c.column });
  };

  const marketReady = ctx?.market?.ready ?? false;
  useEffect(() => {
    if (!marketReady || tabWhenReady.current == null) return;
    const line = tabWhenReady.current;
    tabWhenReady.current = null;
    if (line === value && !menu && ask == null) tab(false);
  });

  // A line from the history that starts with what is typed: shown after the cursor, → takes it.
  const ghost = useMemo(() => {
    if (!value || menu || ask != null || caret !== value.length) return "";
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (h.length > value.length && h.startsWith(value)) return h.slice(value.length);
    }
    return "";
  }, [value, caret, menu, ask, history]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The desk's keys stay with the desk; ⌘K still opens the palette (it listens before this).
    e.stopPropagation();
    // Enter or Tab that picks an input method's candidate is the input method's, not a command's.
    if (e.nativeEvent.isComposing) return;
    const s = useTerminal.getState();
    if (ask != null) {
      // Enter answers; esc and ⌃C answer no. Tab, history and ⌃L wait until it is answered.
      const no = e.key === "Escape" || (e.ctrlKey && (e.key === "c" || e.key === "C"));
      if (e.key === "Enter" || no) {
        e.preventDefault();
        stick.current = true;
        answerWrite(ask, no ? (e.key === "Escape" ? "" : "^C") : value);
        put("");
      } else if (e.key === "Tab" || e.key === "ArrowUp" || e.key === "ArrowDown" || (e.ctrlKey && (e.key === "l" || e.key === "L"))) {
        e.preventDefault();
      }
      return;
    }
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
      // Dime answering is the job in front: ⌃C on an empty line stops reading it (its line says so)
      if (!value && dimeReading()) {
        stick.current = true;
        stopDime();
        return;
      }
      s.push({ prompt: pathText(cwd), input: `${value}^C`, out: null });
      put("");
      setMenu(null);
      setWalk(null);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (menu) {
        put(menu.base + menu.tail, menu.base.length);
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
      const max = window.innerHeight - PANE_HEADROOM;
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

  // The saved height is the one wanted; the window may have shrunk since, so it shows no taller than fits.
  const [room, setRoom] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => setRoom(window.innerHeight - PANE_HEADROOM);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const shown = room == null ? height : Math.max(TERMINAL_MIN_H, Math.min(height, room));

  // The path as buttons: `/`, then each folder (a click runs `cd` there)
  const crumbs = [{ seg: "/", path: [] as string[] }, ...cwd.map((seg, i) => ({ seg, path: cwd.slice(0, i + 1) }))];

  return (
    <section
      ref={pane}
      className={t.pane}
      data-terminal=""
      data-full={full ? "" : undefined}
      style={full ? (box ? { top: box.top, bottom: box.bottom } : undefined) : { height: shown }}
      aria-label="Terminal"
      onMouseUp={(e) => {
        // A click in the pane gives the field the keyboard, unless it selected text to copy or hit a
        // control, or a view has the pane (its emulator takes the click).
        if (viewRun || window.getSelection()?.toString()) return;
        if ((e.target as HTMLElement).closest("a, button")) return;
        input.current?.focus();
      }}
    >
      <span className={t.grip} onPointerDown={onGrip} aria-hidden />
      {loadTeam ? <TerminalTeam key={`${demo ? "demo" : "live"}:${loadTeam.id}`} team={loadTeam} demo={demo} /> : null}
      <div className={t.head}>
        <span className={t.title}>TERMINAL</span>
        <span className={t.crumbs}>
          {crumbs.map((c, i) => (
            <span key={i} className={t.crumb}>
              {i > 1 ? <span className={t.sep}>/</span> : null}
              <button type="button" className={t.crumbBtn} onClick={() => runLine(`cd ${pathText(c.path)}`)} disabled={i === crumbs.length - 1}>
                {c.seg}
              </button>
            </span>
          ))}
        </span>
        <span className={t.spacer} />
        <span className={t.ctx}>
          {viewRun ? (
            <>
              view <b>{viewRun.title}</b>
              {" · "}
            </>
          ) : null}
          {cwdTeam ? (
            <>
              reads <b>{ctx?.label ?? `${cwdTeam.name}…`}</b>
              {" · "}
            </>
          ) : null}
          page <b>{page.label}</b>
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
      {viewRun ? <TerminalView key={viewRun.id} run={viewRun} /> : null}
      <div
        ref={scroller}
        className={t.scroll}
        hidden={viewRun != null}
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
            {ask != null ? (
              <span className={t.ask}>
                {"  Send to ESPN? "}
                <span className={t.dim}>[y/N]</span>
              </span>
            ) : (
              <>
                <span className={t.cwd}>{pathText(cwd)}</span>
                <span className={t.caret}>❯</span>
              </>
            )}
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
                aria-label={ask != null ? "Send to ESPN? y or n" : "Terminal command"}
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
            <div className={menu.column ? `${t.menu} ${t.menuCol}` : t.menu} role="listbox" aria-label="Completions">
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
                    const lead = value.slice(0, menu.start) + c.value;
                    put(joinTail(lead, menu.tail), lead.length);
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
