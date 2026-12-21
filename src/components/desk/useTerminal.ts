"use client";

import { useEffect, useId } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Macro, Place, ShellDay, ShellPlayer } from "@/lib/terminal";
import type { DimeRun } from "@/lib/terminal-dime";
import type { StatLine } from "@/lib/week-grid";

/**
 * One of your teams as the terminal reads it: its week, who it can name, and the writes it makes.
 * The terminal loads it itself for the team its cwd is in (`TerminalTeam`), whatever page is open,
 * so `ls`, `stats`, the writes and the macros work from any desk (James, 2026-12-21: "almost like a
 * headless version of court vision").
 */
export interface TerminalContext {
  teamId: number;
  /** Why this team's week can't be read (signed out, an error, no week yet); nothing else is set then. */
  failed?: string;
  /** "Paint Beasts · week 4": the pane's head says what the commands read. */
  label?: string;
  /** The week's days, for `cd` into one. */
  days?: ShellDay[];
  /** Who the team's week names, for Tab and for `stats` and `open` to name: yours, theirs, the free agents read. */
  players?: ShellPlayer[];
  /** `ls` of this team's folder or one of its days (`here`: the cwd's day, marked); null for any other place. */
  list?: (place: Place, here: number | null) => React.ReactNode | null;
  /** Today's game for a player the week has one for: `stats` adds its box score above his season. */
  tonight?: (p: ShellPlayer) => { line: StatLine | null; fpts: number | null; label: React.ReactNode } | null;
  /** The writes for this team: each says what it would do first, and sends after y. */
  writes?: TerminalWrites;
  /** The players a macro names, for a day of the week (null: the week as a whole). */
  macro?: (m: Macro, day: number | null) => MacroAnswer;
  /** The free agents: whether they have been read, and a way to read them (adds and `@fa` need them). */
  market?: { ready: boolean; load: () => void };
  /**
   * What `dime` tells Dime of where the terminal is, beyond the path: the team by id, the week and
   * the day ("team 23 (Paint Beasts), week 4, Tue 2026-11-10 (today)").
   */
  dime?: (day: ShellDay | null) => string;
}

/**
 * What the page on screen tells the terminal. The page never moves the prompt; `nav` moves the
 * page, and `dime` hears where it is.
 */
export interface PageContext {
  /** "Week · Paint Beasts · Tue 11/10": the pane's head names the page beside the cwd. */
  label: string;
  /** Where the page is, as a path (`/week/paint-beasts`): the cwd starts here on a first open. */
  path: string[];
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

/** A lineup command on one day. */
export type LineupOp = { kind: "swap"; a: ShellPlayer; b: ShellPlayer } | { kind: "start"; p: ShellPlayer } | { kind: "bench"; p: ShellPlayer };

/** A team's writes (step 2): each plans against what the terminal holds of the team now. */
export interface TerminalWrites {
  teamId: number;
  /** `day` is the cwd's day; null on the week, which means today. */
  lineup: (op: LineupOp, day: number | null) => WriteAnswer;
  /** An add, with the drop it rides on; on a later day it is scheduled for that day. */
  add: (fa: ShellPlayer, drop: ShellPlayer | null, day: number | null) => WriteAnswer;
  drop: (p: ShellPlayer) => WriteAnswer;
}

/** What a write will do, printed above its y/N, and the send that makes it. */
export interface WritePlan {
  /** "Paint Beasts · lineup · Tue 11/10" */
  head: string;
  rows: React.ReactNode;
  /** Lines under the rows: when it counts, the adds it uses, what it does to the week. */
  notes: React.ReactNode[];
  /** Makes it, reading what the desk holds at that moment; resolves with what to print. */
  send: () => Promise<WriteResult>;
}

export interface WriteResult {
  ok: boolean;
  message: string;
}

export type WriteAnswer = WritePlan | { error: string } | { loading: string };

/** One player a macro names, with why. */
export interface MacroPick {
  player: ShellPlayer;
  note: string;
}

export type MacroAnswer = { picks: MacroPick[]; about: string } | { error: string } | { loading: string };

/** Where a write is: waiting on y/N, going to ESPN, done, or not sent. */
export interface WriteState {
  plan: WritePlan;
  /** The team it was planned for: it sends only while the terminal is still in that team. */
  teamId: number;
  /** The reader that planned it: a y/N answered after that reader let go (the pane closed) sends nothing. */
  by?: TerminalWrites;
  phase: "ask" | "sending" | "sent" | "refused" | "cancelled" | "dry";
  /** What was typed at the y/N ("y", "n", nothing), or "-y". */
  answer?: string;
  message?: string;
  /** How long the send took. */
  ms?: number;
}

/** One command run: its prompt, what was typed, and what it printed. */
export interface TerminalEntry {
  id: number;
  prompt: string;
  input: string;
  out: React.ReactNode;
}

/**
 * A full-pane view running in the pane (`view wemby`): a program drawn in Rust (ratatui, compiled
 * to Wasm) into a terminal emulator, like a TUI in a real terminal. It has the keyboard until q.
 */
export interface TerminalViewRun {
  /** The entry that opened it. */
  id: number;
  /** "Victor Wembanyama": what the pane's head says it shows. */
  title: string;
  /** What the view reads, as JSON: `{"stats": <the API's player stats>, "pos": "F-C"}`. */
  input: string;
}

const HISTORY_MAX = 200;
/** Entries the scrollback keeps. */
const ENTRIES_MAX = 200;
export const TERMINAL_MIN_H = 120;
export const TERMINAL_DEFAULT_H = 320;

interface TerminalStore {
  open: boolean;
  /** The pane's height in px, as dragged. */
  height: number;
  /** Full height: the pane takes the desk below the bar. */
  full: boolean;
  /** The field has the keyboard (the status line shows the terminal's keys). */
  focused: boolean;
  /** Bumped to put the keyboard in the field. */
  focusTick: number;
  /**
   * The next pane to mount takes the keyboard: set on opening and when the terminal itself moves to
   * another desk (`nav`). A pane that mounts open for any other reason (a reload, a click on a desk
   * tab) leaves the keyboard with the desk.
   */
  focusNext: boolean;
  /** Where the prompt is, from the top (kept between visits); null until the first open sets it from the page. */
  cwd: string[] | null;
  entries: TerminalEntry[];
  /** Lines run, oldest first (kept between visits). */
  history: string[];
  /** The path before the last `cd`, for `cd -`. */
  prev: string[] | null;
  /** A day `nav` asked for on a week that wasn't on screen yet: its desk turns to it when it opens. */
  pendingDay: { teamId: number; key: string } | null;
  /** The team the terminal has read (its cwd's): one at a time, by the loader in the pane. */
  contexts: Array<{ key: string; ctx: TerminalContext }>;
  /** What the page on screen registered. */
  pages: Array<{ key: string; page: PageContext }>;
  /** Writes by id, as their entries print them (not kept between visits). */
  writes: Record<number, WriteState>;
  /** The write the next line answers ([y/N]); null when the line is a command. */
  ask: number | null;
  /** Dime's answers by id, as their entries print them (not kept between visits). */
  dime: Record<number, DimeRun>;
  /** The full-pane view open in the pane, if any (not kept between visits). */
  view: TerminalViewRun | null;
  /**
   * The `view` still reading its player, by its token: only it may open when its stats arrive. Any
   * later line, and closing the pane, drops it, so output left in the scrollback never takes over.
   */
  viewWant: number | null;
  /** The last chat `dime` opened from each place (`dimeKey`), for `dime -c` (kept between visits). */
  dimeLast: Record<string, number>;
  setOpen: (open: boolean) => void;
  focus: () => void;
  setFocused: (focused: boolean) => void;
  setFocusNext: (focusNext: boolean) => void;
  setHeight: (height: number) => void;
  toggleFull: () => void;
  push: (entry: Omit<TerminalEntry, "id">) => void;
  remember: (line: string) => void;
  clear: () => void;
  setPrev: (prev: string[] | null) => void;
  setCwd: (cwd: string[]) => void;
  setPendingDay: (pending: { teamId: number; key: string } | null) => void;
  register: (key: string, ctx: TerminalContext) => void;
  unregister: (key: string) => void;
  registerPage: (key: string, page: PageContext) => void;
  unregisterPage: (key: string) => void;
  /** A new write needs its plan and phase; a later patch changes what it names. */
  setWrite: (id: number, patch: Partial<WriteState>) => void;
  setAsk: (id: number | null) => void;
  /** Starts an answer's run, or changes one already started (a change to none is dropped). */
  setDime: (id: number, next: DimeRun | ((run: DimeRun) => DimeRun)) => void;
  /** The chat a place follows up in; null forgets it. */
  setDimeLast: (key: string, conversationId: number | null) => void;
  /** Opens a full-pane view; null closes it and gives the keyboard back to the prompt. */
  setView: (view: TerminalViewRun | null) => void;
  setViewWant: (token: number | null) => void;
}

let nextId = 1;

/**
 * The terminal pane: open or not, its size, where its prompt is, its scrollback and history, the
 * team it has read and what the page on screen registered. A store, like the palette's, so the key, the status line, the pane and the desks reach
 * it without a provider between them.
 */
export const useTerminal = create<TerminalStore>()(
  persist(
    (set) => ({
      open: false,
      height: TERMINAL_DEFAULT_H,
      full: false,
      focused: false,
      focusTick: 0,
      focusNext: false,
      entries: [],
      history: [],
      prev: null,
      cwd: null,
      pendingDay: null,
      contexts: [],
      pages: [],
      writes: {},
      ask: null,
      dime: {},
      dimeLast: {},
      view: null,
      viewWant: null,
      // Closing the pane quits a view in it, as closing a terminal quits what runs there.
      setOpen: (open) => set((s) => (open ? { open, focusTick: s.focusTick + 1, focusNext: true } : { open, focused: false, view: null, viewWant: null })),
      focus: () => set((s) => ({ focusTick: s.focusTick + 1 })),
      setFocused: (focused) => set({ focused }),
      setFocusNext: (focusNext) => set({ focusNext }),
      setHeight: (height) => set({ height: Math.max(TERMINAL_MIN_H, Math.round(height)), full: false }),
      toggleFull: () => set((s) => ({ full: !s.full })),
      push: (entry) => set((s) => ({ entries: [...s.entries.slice(-(ENTRIES_MAX - 1)), { ...entry, id: nextId++ }] })),
      remember: (line) =>
        set((s) => (s.history[s.history.length - 1] === line ? s : { history: [...s.history, line].slice(-HISTORY_MAX) })),
      // Dime's answers go with their output (a run still reading carries on unseen; the server finishes it)
      clear: () => set({ entries: [], dime: {} }),
      setPrev: (prev) => set({ prev }),
      setCwd: (cwd) => set({ cwd }),
      setPendingDay: (pendingDay) => set({ pendingDay }),
      register: (key, ctx) => set((s) => ({ contexts: [...s.contexts.filter((c) => c.key !== key), { key, ctx }] })),
      unregister: (key) => set((s) => ({ contexts: s.contexts.filter((c) => c.key !== key) })),
      registerPage: (key, page) => set((s) => ({ pages: [...s.pages.filter((c) => c.key !== key), { key, page }] })),
      unregisterPage: (key) => set((s) => ({ pages: s.pages.filter((c) => c.key !== key) })),
      setWrite: (id, patch) =>
        set((s) => {
          const cur = s.writes[id];
          if (!cur && !(patch.plan && patch.phase)) return s;
          return { writes: { ...s.writes, [id]: { ...cur, ...patch } as WriteState } };
        }),
      setAsk: (ask) => set({ ask }),
      setDime: (id, next) =>
        set((s) => {
          const cur = s.dime[id];
          if (typeof next === "function") return cur ? { dime: { ...s.dime, [id]: next(cur) } } : s;
          // A new run: runs older than the scrollback can show are let go
          const kept = Object.entries(s.dime).filter(([k]) => Number(k) > id - ENTRIES_MAX);
          return { dime: { ...Object.fromEntries(kept), [id]: next } };
        }),
      setView: (view) => set((s) => (view ? { view } : { view: null, focusTick: s.focusTick + 1 })),
      setViewWant: (viewWant) => set({ viewWant }),
      setDimeLast: (key, conversationId) =>
        set((s) => {
          const dimeLast = { ...s.dimeLast };
          if (conversationId == null) delete dimeLast[key];
          else dimeLast[key] = conversationId;
          return { dimeLast };
        }),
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
      partialize: (s) => ({ open: s.open, height: s.height, full: s.full, history: s.history, dimeLast: s.dimeLast, cwd: s.cwd }),
    }
  )
);

/** The team the terminal has read, if any. */
export function currentContext(contexts: TerminalStore["contexts"]): TerminalContext | null {
  return contexts.length ? contexts[contexts.length - 1].ctx : null;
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
