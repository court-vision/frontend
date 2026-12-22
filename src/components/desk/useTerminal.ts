"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { MacroAnswer, MacroAsk, PlanAnswer, PlanOp, TeamWeek } from "@/lib/terminal-data";
import { readingWith } from "@/lib/terminal";

/**
 * One of your teams as the terminal's shell reads it, from the page: its week as data, the players a
 * macro names, and a write's plan. The shell (Rust, in Wasm) asks for a team by id and the pane reads
 * it through the Week desk's own queries (`TerminalTeam`), whatever page is open. The same answers
 * are what the API will serve the `cv` command line.
 */
export interface TerminalContext {
  teamId: number;
  /** Why this team's week can't be read (signed out, an error, no week yet); nothing else is set then. */
  failed?: string;
  week?: TeamWeek;
  /** The players a macro names, for a day of the week (null: the week as a whole). */
  macro?: (m: MacroAsk, day: number | null) => MacroAnswer;
  /** What a write would do, and the send that makes it. `day` is the prompt's day; null means today. */
  plan?: (op: PlanOp, day: number | null) => PlanAnswer;
  /** The free agents: whether they have been read, and a way to read them (adds and `@fa` need them). */
  market?: { ready: boolean; load: () => void };
}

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
/** Teams the pane keeps reading at once: the prompt's, and the last others a command named. */
const READING_MAX = 3;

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
  /** Where the prompt is, from the top, as the shell last said (kept between visits). */
  cwd: string[] | null;
  /** Lines run, oldest first, as the shell keeps them (kept between visits). */
  history: string[];
  /** The last chat `dime -c` follows from each place, as the shell keeps them (kept between visits). */
  dimeLast: Record<string, number>;
  /** The team the prompt is in, as the shell last said. */
  promptTeam: number | null;
  /** The teams whose weeks the pane reads for the shell, the prompt's first. */
  reading: number[];
  /** A day `nav` asked for on a week that wasn't on screen yet: its desk turns to it when it opens. */
  pendingDay: { teamId: number; key: string } | null;
  /** The teams read, by the loaders in the pane. */
  contexts: Array<{ key: string; ctx: TerminalContext }>;
  /** What the page on screen registered. */
  pages: Array<{ key: string; page: PageContext }>;
  /** The full-pane view open in the shell (`view wemby`): what it shows. Null at the prompt. */
  viewTitle: string | null;
  setOpen: (open: boolean) => void;
  focus: () => void;
  setFocused: (focused: boolean) => void;
  setFocusNext: (focusNext: boolean) => void;
  setHeight: (height: number) => void;
  /** Full height, under the desk; nothing beside it (the side pane is full height already). */
  toggleFull: () => void;
  setDock: (dock: TerminalDock) => void;
  setWidth: (width: number) => void;
  /** What the shell keeps for its next start. */
  keep: (kept: { history: string[]; cwd: string[] | null; dimeLast: Record<string, number> }) => void;
  /** The prompt moved: its team (if any) is read first from now on. */
  setPrompt: (cwd: string[] | null, teamId: number | null) => void;
  /** A command named a team: read it beside the prompt's. */
  read: (teamId: number) => void;
  setPendingDay: (pending: { teamId: number; key: string } | null) => void;
  register: (key: string, ctx: TerminalContext) => void;
  unregister: (key: string) => void;
  registerPage: (key: string, page: PageContext) => void;
  unregisterPage: (key: string) => void;
  setViewTitle: (title: string | null) => void;
}

/**
 * The terminal pane as the app holds it: open or not, its size, what the shell keeps between visits,
 * the teams it reads and what the page on screen registered. The scrollback and the line being typed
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
      cwd: null,
      history: [],
      dimeLast: {},
      promptTeam: null,
      reading: [],
      pendingDay: null,
      contexts: [],
      pages: [],
      viewTitle: null,
      setOpen: (open) => set((s) => (open ? { open, focusTick: s.focusTick + 1, focusNext: true } : { open, focused: false })),
      focus: () => set((s) => ({ focusTick: s.focusTick + 1 })),
      setFocused: (focused) => set({ focused }),
      setFocusNext: (focusNext) => set({ focusNext }),
      setHeight: (height) => set({ height: Math.max(TERMINAL_MIN_H, Math.round(height)), full: false }),
      // Full height is for the pane under the desk; beside it the pane is full height already.
      toggleFull: () => set((s) => (s.dock === "bottom" || !sideFits() ? { full: !s.full } : {})),
      setDock: (dock) => set({ dock }),
      setWidth: (width) => set({ width: Math.max(TERMINAL_MIN_W, Math.round(width)) }),
      keep: ({ history, cwd, dimeLast }) => set({ history, cwd, dimeLast }),
      setPrompt: (cwd, teamId) =>
        set((s) => ({
          cwd,
          promptTeam: teamId,
          reading: teamId == null ? s.reading : [teamId, ...s.reading.filter((id) => id !== teamId)].slice(0, READING_MAX),
        })),
      read: (teamId) =>
        set((s) => {
          if (s.reading.includes(teamId)) return s;
          // The prompt's team stays first; the oldest other one gives way.
          return { reading: readingWith(s.reading, s.promptTeam, teamId, READING_MAX) };
        }),
      setPendingDay: (pendingDay) => set({ pendingDay }),
      register: (key, ctx) => set((s) => ({ contexts: [...s.contexts.filter((c) => c.key !== key), { key, ctx }] })),
      unregister: (key) => set((s) => ({ contexts: s.contexts.filter((c) => c.key !== key) })),
      registerPage: (key, page) => set((s) => ({ pages: [...s.pages.filter((c) => c.key !== key), { key, page }] })),
      unregisterPage: (key) => set((s) => ({ pages: s.pages.filter((c) => c.key !== key) })),
      setViewTitle: (viewTitle) => set({ viewTitle }),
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

/** A team's read, if the pane has it. */
export function contextOf(contexts: TerminalStore["contexts"], teamId: number): TerminalContext | null {
  for (let i = contexts.length - 1; i >= 0; i--) if (contexts[i].ctx.teamId === teamId) return contexts[i].ctx;
  return null;
}

/** The page on screen, if it registered. */
export function currentPage(pages: TerminalStore["pages"]): PageContext | null {
  return pages.length ? pages[pages.length - 1].page : null;
}

/**
 * A team the terminal read, while its loader is mounted. Memoize `ctx`: each new object is a new
 * registration. `null` registers nothing.
 */
export function useTerminalContext(ctx: TerminalContext | null): void {
  const key = useId();
  const register = useTerminal((s) => s.register);
  const unregister = useTerminal((s) => s.unregister);
  useEffect(() => {
    if (!ctx) return;
    register(key, ctx);
    return () => unregister(key);
  }, [key, ctx, register, unregister]);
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
