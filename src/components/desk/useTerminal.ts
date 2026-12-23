"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * What the page on screen tells the terminal. The page never moves the prompt; `nav` moves the
 * page, and `dime` hears where it is.
 */
export interface PageContext {
  /** "Week · Paint Beasts · Tue 11/10": the pane's head names the page beside the prompt. */
  label: string;
  /** Where the page is, as a path (`["home"]`), when it isn't one of your teams. */
  path: string[];
  /** The team the page is on, and the day it is turned to (its folder): a first prompt starts there. */
  team?: number;
  day?: string;
  /** Sample data: `nav` keeps `?demo`, and the terminal reads the demo's team. */
  demo?: boolean;
  /**
   * What `dime` tells Dime of the page, beyond the label: the desk, the team by id, the day and the
   * view. Where it is, never what it shows: Dime reads that with its own lookups.
   */
  dime?: string;
  /**
   * The Week desk: its team, and how `nav` turns it to a day (null: the week as a whole). On a
   * finished week, `back` returns to the week under way first (its days aren't that week's).
   */
  week?: { teamId: number; setDay: (index: number | null) => void; back?: () => void };
  /** Opens a player in the page's own pane, by his ESPN id; null where the page has none for him. */
  door?: (espnId: number) => (() => void) | null;
  /**
   * The page is still finding out where it is (the Week desk reading its team): a first open waits
   * for it rather than start the prompt at its placeholder.
   */
  pending?: boolean;
}

type DropListener = (teamId: number, espnId: number) => void;
const dropListeners = new Set<DropListener>();

/**
 * Hears every drop the terminal makes: each Week desk on that team (on screen, or behind a finished
 * week) lets go of what it had staged on the player.
 */
export function onTerminalDrop(fn: DropListener): () => void {
  dropListeners.add(fn);
  return () => {
    dropListeners.delete(fn);
  };
}

/** A drop the terminal made, told to every Week desk listening. */
export function terminalDropped(teamId: number, espnId: number) {
  for (const fn of dropListeners) fn(teamId, espnId);
}

export const TERMINAL_MIN_H = 120;
export const TERMINAL_DEFAULT_H = 320;
/** The side pane's least width: room for the widest table (stats, 56 columns) in its 12px cells. */
export const TERMINAL_MIN_W = 420;
/** Its width before any drag: about 80 columns. */
export const TERMINAL_DEFAULT_W = 620;
/** What the side pane leaves of the window beside it at least: a narrow desk. */
export const TERMINAL_SIDE_ROOM = 480;
/** A window narrower than both can't hold the pane beside the desk: it hangs under the desk instead. */
const SIDE_FITS = `(min-width: ${TERMINAL_MIN_W + TERMINAL_SIDE_ROOM}px)`;

function sideFits(): boolean {
  return typeof window === "undefined" || window.matchMedia(SIDE_FITS).matches;
}

function onSideFits(change: () => void): () => void {
  const query = window.matchMedia(SIDE_FITS);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

/** Whether the window has room for the pane beside the desk (its least width and a narrow desk). */
export function useSideFits(): boolean {
  return useSyncExternalStore(onSideFits, sideFits, () => true);
}

/** Whether the pane shows beside the desk: docked there, and the window has room for it. */
export function useTerminalSide(): boolean {
  const right = useTerminal((s) => s.dock === "right");
  return useSideFits() && right;
}

/** Where the pane sits: under the desk, hanging from the status line, or down the window's right edge. */
export type TerminalDock = "bottom" | "right";

interface TerminalStore {
  open: boolean;
  /** The pane's height in px, as dragged. */
  height: number;
  /** Full height: the pane takes the desk below the bar (under the desk only). */
  full: boolean;
  /** Under the desk, or down the right edge (the desk gets narrower). */
  dock: TerminalDock;
  /** The side pane's width in px, as dragged. */
  width: number;
  /** The shell has the keyboard (the status line shows the terminal's keys). */
  focused: boolean;
  /** Bumped to put the keyboard in the shell. */
  focusTick: number;
  /**
   * The next pane to mount takes the keyboard: set on opening and when the terminal itself moves to
   * another desk (`nav`). A pane that mounts open for any other reason (a reload, a click on a desk
   * tab) leaves the keyboard with the desk.
   */
  focusNext: boolean;
  /** The pane was just opened: the shell's cat greets you, once the shell is up. */
  greetNext: boolean;
  /** Where the prompt is, from the top, as the shell last said (kept between visits). */
  cwd: string[] | null;
  /** Lines run, oldest first, as the shell keeps them (kept between visits). */
  history: string[];
  /** The last chat `dime -c` follows from each place, as the shell keeps them (kept between visits). */
  dimeLast: Record<string, number>;
  /** The team the prompt is in, as the shell last said. */
  promptTeam: number | null;
  /** Each team's week as the server last laid it out for the shell, by its label ("Paint Beasts · week 4"). */
  weekLabels: Record<number, string>;
  /** A day `nav` asked for on a week that wasn't on screen yet: its desk turns to it when it opens. */
  pendingDay: { teamId: number; key: string } | null;
  /** What the page on screen registered. */
  pages: Array<{ key: string; page: PageContext }>;
  /** The full-pane view open in the shell (`view wemby`): what it shows. Null at the prompt. */
  viewTitle: string | null;
  /** A line a page asked for on the prompt (the CLI docs' "Try it"), until the shell has it. */
  toType: { line: string; team: boolean } | null;
  setOpen: (open: boolean) => void;
  focus: () => void;
  setFocused: (focused: boolean) => void;
  setFocusNext: (focusNext: boolean) => void;
  /** The shell has greeted whoever opened the pane. */
  greeted: () => void;
  setHeight: (height: number) => void;
  /** Full height, under the desk; nothing beside it (the side pane is full height already). */
  toggleFull: () => void;
  setDock: (dock: TerminalDock) => void;
  setWidth: (width: number) => void;
  /** What the shell keeps for its next start. */
  keep: (kept: { history: string[]; cwd: string[] | null; dimeLast: Record<string, number> }) => void;
  /** The prompt moved, to a team's folder or out of them. */
  setPrompt: (cwd: string[] | null, teamId: number | null) => void;
  /** A team's week was read: the pane's head names it while the prompt is there. */
  setWeekLabel: (teamId: number, label: string) => void;
  setPendingDay: (pending: { teamId: number; key: string } | null) => void;
  registerPage: (key: string, page: PageContext) => void;
  unregisterPage: (key: string) => void;
  setViewTitle: (title: string | null) => void;
  /**
   * Opens the terminal with a line typed on its prompt and not run: whoever asked for it reads it and presses ⏎.
   * `team`: the line needs a team's folder, so a prompt outside one goes into one first.
   */
  typeLine: (line: string, team?: boolean) => void;
  /** The shell has the line, or couldn't take it. */
  typed: () => void;
}

/**
 * The terminal pane as the app holds it: open or not, its size, what the shell keeps between visits,
 * where the prompt is and what the page on screen registered. The scrollback and the line being typed
 * are the shell's and the emulator's (terminal-screen.ts). A store, like the palette's, so the key,
 * the status line, the pane and the desks reach it without a provider between them.
 */
export const useTerminal = create<TerminalStore>()(
  persist(
    (set) => ({
      open: false,
      height: TERMINAL_DEFAULT_H,
      full: false,
      dock: "bottom",
      width: TERMINAL_DEFAULT_W,
      focused: false,
      focusTick: 0,
      focusNext: false,
      greetNext: false,
      cwd: null,
      history: [],
      dimeLast: {},
      promptTeam: null,
      weekLabels: {},
      pendingDay: null,
      pages: [],
      viewTitle: null,
      toType: null,
      setOpen: (open) => set((s) => (open ? { open, focusTick: s.focusTick + 1, focusNext: true, greetNext: !s.open } : { open, focused: false, toType: null, greetNext: false })),
      focus: () => set((s) => ({ focusTick: s.focusTick + 1 })),
      setFocused: (focused) => set({ focused }),
      setFocusNext: (focusNext) => set({ focusNext }),
      greeted: () => set({ greetNext: false }),
      setHeight: (height) => set({ height: Math.max(TERMINAL_MIN_H, Math.round(height)), full: false }),
      // Full height is for the pane under the desk; beside it the pane is full height already.
      toggleFull: () => set((s) => (s.dock === "bottom" || !sideFits() ? { full: !s.full } : {})),
      setDock: (dock) => set({ dock }),
      setWidth: (width) => set({ width: Math.max(TERMINAL_MIN_W, Math.round(width)) }),
      keep: ({ history, cwd, dimeLast }) => set({ history, cwd, dimeLast }),
      setPrompt: (cwd, teamId) => set({ cwd, promptTeam: teamId }),
      setWeekLabel: (teamId, label) =>
        set((s) => (s.weekLabels[teamId] === label ? s : { weekLabels: { ...s.weekLabels, [teamId]: label } })),
      setPendingDay: (pendingDay) => set({ pendingDay }),
      registerPage: (key, page) => set((s) => ({ pages: [...s.pages.filter((c) => c.key !== key), { key, page }] })),
      unregisterPage: (key) => set((s) => ({ pages: s.pages.filter((c) => c.key !== key) })),
      setViewTitle: (viewTitle) => set({ viewTitle }),
      typeLine: (line, team = false) => set((s) => ({ toType: { line, team }, focusTick: s.focusTick + 1, ...(s.open ? {} : { open: true, focusNext: true }) })),
      typed: () => set({ toType: null }),
    }),
    {
      name: "cv.terminal",
      version: 1,
      // Every set writes storage, the desks' registrations included, and those run before
      // TerminalKeys rehydrates: writes wait until the saved state has been read, or they would replace it.
      storage: createJSONStorage(() => ({
        getItem: (name) => localStorage.getItem(name),
        setItem: (name, value) => {
          if (useTerminal.persist.hasHydrated()) localStorage.setItem(name, value);
        },
        removeItem: (name) => localStorage.removeItem(name),
      })),
      // Read after the first render (TerminalKeys), so the server's page and the first client one agree.
      skipHydration: true,
      partialize: (s) => ({ open: s.open, height: s.height, full: s.full, dock: s.dock, width: s.width, history: s.history, dimeLast: s.dimeLast, cwd: s.cwd }),
    }
  )
);

/** The page on screen, if it registered. */
export function currentPage(pages: TerminalStore["pages"]): PageContext | null {
  return pages.length ? pages[pages.length - 1].page : null;
}

/**
 * The page's place and its doors, for the terminal while the page is on screen. Memoize `page`:
 * each new object is a new registration. `null` registers nothing (a desk kept out of sight).
 */
export function useTerminalPage(page: PageContext | null): void {
  const key = useId();
  const register = useTerminal((s) => s.registerPage);
  const unregister = useTerminal((s) => s.unregisterPage);
  useEffect(() => {
    if (!page) return;
    register(key, page);
    return () => unregister(key);
  }, [key, page, register, unregister]);
}
