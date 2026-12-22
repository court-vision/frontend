"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronsDownUp, ChevronsUpDown, PanelBottom, PanelRight, X } from "lucide-react";
import { useTeamsQuery } from "@/hooks/useTeams";
import { useDeskAuth } from "@/lib/demo-auth";
import { DEMO_TEAM } from "@/lib/demo-team";
import { teamName, teamTag } from "@/lib/account";
import { DESK_DIRS, WEEK_DIR } from "@/lib/terminal";
import { useUIStore } from "@/stores/useUIStore";
import { ALL_DESKS, isDeskDemo, WEEK_DESK } from "./routes";
import type { PageDeps } from "./terminal-host";
import { contextOf, currentPage, TERMINAL_MIN_H, TERMINAL_MIN_W, TERMINAL_SIDE_ROOM, useSideFits, useTerminal, useTerminalSide, type PageContext } from "./useTerminal";
import t from "./terminal.module.css";

/**
 * The terminal's own read of a team the shell asks for: loaded only once the pane is open, so the
 * Week desk's queries and sums stay out of every other page's first load.
 */
const TerminalTeam = dynamic(() => import("@/components/week/terminal-team"), { ssr: false });

/** The emulator and the shell (Rust in Wasm): xterm.js and the module load when the pane first opens. */
const TerminalScreen = dynamic(() => import("./terminal-screen"), { ssr: false });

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

/** The keys as the status line lists them: a side pane is full height already, so ⌃⏎ goes. */
export function terminalKeys(keys: Array<[string, string]>, side: boolean): Array<[string, string]> {
  return side ? keys.filter(([k]) => k !== "⌃⏎") : keys;
}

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
 * and the desk above gets shorter (nothing floats over it). Or, docked to the side (James,
 * 2026-12-22), it runs down the window's right edge, full height, and the whole desk gets narrower.
 * Drag the seam to size it. It stands on its own (James, 2026-12-21): `cd` moves only the prompt,
 * the terminal reads the cwd's team itself, and `nav` moves the page.
 */
export function TerminalPane() {
  const open = useTerminal((s) => s.open);
  return open ? <Pane /> : null;
}

/** What the pane leaves of the window above it at most: the bar and a strip of the desk. */
const PANE_HEADROOM = 140;

function Pane() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const pages = useTerminal((s) => s.pages);
  const contexts = useTerminal((s) => s.contexts);
  const reading = useTerminal((s) => s.reading);
  const promptTeam = useTerminal((s) => s.promptTeam);
  const height = useTerminal((s) => s.height);
  const full = useTerminal((s) => s.full);
  const side = useTerminalSide();
  const fits = useSideFits();
  const width = useTerminal((s) => s.width);
  const cwd = useTerminal((s) => s.cwd);
  const viewTitle = useTerminal((s) => s.viewTitle);
  const registered = currentPage(pages);
  const page = useMemo(() => registered ?? pageOf(pathname), [registered, pathname]);
  // Sample data: the page says so, or its address does (a demo desk that registers nothing).
  const demo = registered?.demo ?? isDeskDemo(pathname, new URLSearchParams(typeof window === "undefined" ? "" : window.location.search));
  const teamsQuery = useTeamsQuery();
  const { getToken, userId, isLoaded, isSignedIn } = useDeskAuth();
  const queryClient = useQueryClient();
  const setSelectedTeam = useUIStore((s) => s.setSelectedTeam);

  // Your teams, as the shell names them (it makes their folders): the demo's one sample team on a
  // demo page, none for a visitor signed out, and unknown until they are read.
  const teams = useMemo(() => {
    if (demo) return [{ id: DEMO_TEAM.id, name: DEMO_TEAM.name, note: DEMO_TEAM.tag }];
    if (isLoaded && !isSignedIn) return [];
    return teamsQuery.data ? teamsQuery.data.map((tm) => ({ id: tm.team_id, name: teamName(tm), note: teamTag(tm) })) : null;
  }, [demo, isLoaded, isSignedIn, teamsQuery.data]);
  const world = useMemo(
    () =>
      JSON.stringify({
        teams,
        demo,
        page: {
          label: page.label,
          path: page.path,
          team: page.team ?? null,
          day: page.day ?? null,
          pending: page.pending ?? false,
          dime: page.dime ?? null,
        },
        signedIn: !demo && isSignedIn === true,
        user: demo ? null : userId ?? null,
      }),
    [teams, demo, page, isSignedIn, userId]
  );
  const deps = useMemo<PageDeps>(
    () => ({
      push: (href) => {
        useTerminal.getState().setFocusNext(true);
        router.push(href);
      },
      pathname,
      demo,
      page,
      getToken,
      userId: userId ?? null,
      queryClient,
      setSelectedTeam,
      blur: () => (document.activeElement as HTMLElement | null)?.blur?.(),
    }),
    [router, pathname, demo, page, getToken, userId, queryClient, setSelectedTeam]
  );
  // The shell, once it is up: a click on the path's crumbs runs `cd` there.
  const runLine = useRef<((line: string) => void) | null>(null);
  const bind = useCallback((run: ((line: string) => void) | null) => {
    runLine.current = run;
  }, []);

  // The teams the shell asked for: the prompt's, and the last others a command named.
  const nameOf = (id: number) => teams?.find((tm) => tm.id === id)?.name ?? `team ${id}`;
  const prompt = promptTeam != null ? contextOf(contexts, promptTeam) : null;

  // The seam is the handle: drag up (or left, beside the desk) for more pane, down (or right) for less.
  const onGrip = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const box0 = e.currentTarget.parentElement?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = box0?.width ?? width;
    const startH = box0?.height ?? height;
    const move = (ev: PointerEvent) => {
      if (side) {
        const max = window.innerWidth - TERMINAL_SIDE_ROOM;
        useTerminal.getState().setWidth(Math.min(max, Math.max(TERMINAL_MIN_W, startW + startX - ev.clientX)));
        return;
      }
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
    if (!full || side) {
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
  }, [full, side]);

  // The saved height is the one wanted; the window may have shrunk since, so it shows no taller than fits.
  const [room, setRoom] = useState<{ h: number; w: number } | null>(null);
  useEffect(() => {
    const fit = () => setRoom({ h: window.innerHeight - PANE_HEADROOM, w: window.innerWidth - TERMINAL_SIDE_ROOM });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const shown = room == null ? height : Math.max(TERMINAL_MIN_H, Math.min(height, room.h));
  const shownW = room == null ? width : Math.max(TERMINAL_MIN_W, Math.min(width, room.w));

  // Beside the desk, the frame gives the pane its width: the bar, the desk and the status line all
  // get narrower, so nothing sits under the pane. A phone never shows the pane, so it keeps its room.
  useLayoutEffect(() => {
    const root = pane.current?.closest<HTMLElement>("[data-desk-root]");
    if (!root || !side) return;
    const phone = window.matchMedia(PHONE);
    const clear = () => {
      delete root.dataset.terminalSide;
      root.style.removeProperty("--terminal-side");
    };
    const apply = () => {
      if (phone.matches) return clear();
      root.dataset.terminalSide = "";
      root.style.setProperty("--terminal-side", `${shownW}px`);
    };
    apply();
    phone.addEventListener("change", apply);
    return () => {
      phone.removeEventListener("change", apply);
      clear();
    };
  }, [side, shownW]);

  // The path as buttons: `/`, then each folder (a click runs `cd` there)
  const crumbs = cwd ? [{ seg: "/", path: [] as string[] }, ...cwd.map((seg, i) => ({ seg, path: cwd.slice(0, i + 1) }))] : [];

  return (
    <section
      ref={pane}
      className={t.pane}
      data-terminal=""
      data-full={full && !side ? "" : undefined}
      data-side={side ? "" : undefined}
      style={side ? { width: shownW } : full ? (box ? { top: box.top, bottom: box.bottom } : undefined) : { height: shown }}
      aria-label="Terminal"
      // The desk's keys stay with the desk while the shell has the keyboard; ⌘K still opens the
      // palette (it listens before this).
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span className={t.grip} onPointerDown={onGrip} aria-hidden />
      {reading.map((id) => (
        <TerminalTeam key={`${demo ? "demo" : "live"}:${id}`} teamId={id} name={nameOf(id)} demo={demo} />
      ))}
      <div className={t.head}>
        <span className={t.title}>TERMINAL</span>
        <span className={t.crumbs}>
          {crumbs.map((c, i) => (
            <span key={i} className={t.crumb}>
              {i > 1 ? <span className={t.sep}>/</span> : null}
              <button
                type="button"
                className={t.crumbBtn}
                onClick={() => runLine.current?.(`cd ${c.path.length ? `/${c.path.join("/")}` : "/"}`)}
                disabled={i === crumbs.length - 1 || viewTitle != null}
              >
                {c.seg}
              </button>
            </span>
          ))}
        </span>
        <span className={t.spacer} />
        <span className={t.ctx}>
          {viewTitle ? (
            <>
              view <b>{viewTitle}</b>
              {" · "}
            </>
          ) : null}
          {promptTeam != null ? (
            <>
              reads <b>{prompt?.week?.label ?? (prompt?.failed ? nameOf(promptTeam) : `${nameOf(promptTeam)}…`)}</b>
              {" · "}
            </>
          ) : null}
          page <b>{page.label}</b>
        </span>
        <span className={t.icons}>
          <button
            type="button"
            className={t.icon}
            onClick={() => useTerminal.getState().setDock(side ? "bottom" : "right")}
            disabled={!fits}
            title={side ? "Under the desk" : fits ? "Beside the desk" : "Beside the desk needs a wider window"}
            aria-label={side ? "Move the terminal under the desk" : "Move the terminal beside the desk"}
          >
            {side ? <PanelBottom size={13} /> : <PanelRight size={13} />}
          </button>
          {side ? null : (
            <button
              type="button"
              className={t.icon}
              onClick={() => useTerminal.getState().toggleFull()}
              title={full ? "Back to its height (⌃⏎)" : "Full height (⌃⏎)"}
              aria-label={full ? "Back to its height" : "Full height"}
            >
              {full ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
            </button>
          )}
          <button type="button" className={t.icon} onClick={() => useTerminal.getState().setOpen(false)} title="Close (`)" aria-label="Close the terminal">
            <X size={13} />
          </button>
        </span>
      </div>
      <TerminalScreen deps={deps} world={world} bind={bind} />
    </section>
  );
}
