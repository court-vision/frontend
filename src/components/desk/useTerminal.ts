"use client";

import { useEffect, useId } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Macro, Place, ShellDay, ShellPlayer, ShellTeam } from "@/lib/terminal";
import type { DimeRun } from "@/lib/terminal-dime";
import type { StatLine } from "@/lib/week-grid";

/**
 * What the desk on screen tells the terminal: where it is, what it can list and who it shows.
 * The cwd is the desk's place, so the prompt follows the desk; `cd` moves the desk.
 */
export interface TerminalContext {
  /** Where the desk is, as folder names ([] is `~`). */
  path: string[];
  /** "Week · Paint Beasts · Tue 11/10": the pane's head says what the commands read. */
  label: string;
  /** The teams this desk knows (the demo's, or the account's), when it has them. */
  teams?: ShellTeam[];
  /** The team the desk has picked (Home's row), when it has no week on screen: what `week` means. */
  selected?: number | null;
  /** The team the desk is on and its week's days, for `cd` into a day. */
  week?: { teamId: number; days: ShellDay[] };
  /** Turns the desk to one of its days (null: the week as a whole). */
  setDay?: (index: number | null) => void;
  /** The players the desk shows, for Tab and for `stats` and `open` to name. */
  players?: ShellPlayer[];
  /** `ls` of a place this desk can list; null where it can't. */
  list?: (place: Place) => React.ReactNode | null;
  /** Opens a player in the desk's own pane, by his ESPN id; null where the desk has none for him. */
  door?: (espnId: number) => (() => void) | null;
  /** Today's game for a player the desk has one for: `stats` adds its box score above his season. */
  tonight?: (p: ShellPlayer) => { line: StatLine | null; fpts: number | null; label: React.ReactNode } | null;
  /** Sample data: `cd` keeps `?demo` on the desks it opens. */
  demo?: boolean;
  /** The writes this desk makes for its team: each says what it would do first, and sends after y. */
  writes?: TerminalWrites;
  /** The players a macro names on this desk, for a day of its week (null: the week as a whole). */
  macro?: (m: Macro, day: number | null) => MacroAnswer;
  /** The free agents: whether the desk has read them, and a way to read them (adds and `@fa` need them). */
  market?: { ready: boolean; load: () => void };
  /**
   * What `dime` tells Dime of this place, beyond the label: the desk, the team by id, the day and the
   * view ("the Week desk: team 23 (Paint Beasts), week 4, Tue 2026-11-10 (today), daily lineups view").
   * Where it is, never what it shows: Dime reads that with its own lookups.
   */
  dime?: string;
}

/** A lineup command on one day. */
export type LineupOp = { kind: "swap"; a: ShellPlayer; b: ShellPlayer } | { kind: "start"; p: ShellPlayer } | { kind: "bench"; p: ShellPlayer };

/** The Week desk's writes (step 2): each plans against what the desk holds now. */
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
  /** The team it was planned for: it sends only while that team's desk is on screen. */
  teamId: number;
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
   * another desk. A pane that mounts open for any other reason (a reload, a click on a desk tab)
   * leaves the keyboard with the desk.
   */
  focusNext: boolean;
  entries: TerminalEntry[];
  /** Lines run, oldest first (kept between visits). */
  history: string[];
  /** The path before the last `cd`, for `cd -`. */
  prev: string[] | null;
  /** A day `cd` asked for on a week that wasn't on screen yet: its desk turns to it when it opens. */
  pendingDay: { teamId: number; key: string } | null;
  contexts: Array<{ key: string; ctx: TerminalContext }>;
  /** Writes by id, as their entries print them (not kept between visits). */
  writes: Record<number, WriteState>;
  /** The write the next line answers ([y/N]); null when the line is a command. */
  ask: number | null;
  /** Dime's answers by id, as their entries print them (not kept between visits). */
  dime: Record<number, DimeRun>;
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
  setPendingDay: (pending: { teamId: number; key: string } | null) => void;
  register: (key: string, ctx: TerminalContext) => void;
  unregister: (key: string) => void;
  /** A new write needs its plan and phase; a later patch changes what it names. */
  setWrite: (id: number, patch: Partial<WriteState>) => void;
  setAsk: (id: number | null) => void;
  /** Starts an answer's run, or changes one already started (a change to none is dropped). */
  setDime: (id: number, next: DimeRun | ((run: DimeRun) => DimeRun)) => void;
  /** The chat a place follows up in; null forgets it. */
  setDimeLast: (key: string, conversationId: number | null) => void;
}

let nextId = 1;

/**
 * The terminal pane: open or not, its size, its scrollback and history, and what the desk on screen
 * registered. A store, like the palette's, so the key, the status line, the pane and the desks reach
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
      pendingDay: null,
      contexts: [],
      writes: {},
      ask: null,
      dime: {},
      dimeLast: {},
      setOpen: (open) => set((s) => (open ? { open, focusTick: s.focusTick + 1, focusNext: true } : { open, focused: false })),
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
      setPendingDay: (pendingDay) => set({ pendingDay }),
      register: (key, ctx) => set((s) => ({ contexts: [...s.contexts.filter((c) => c.key !== key), { key, ctx }] })),
      unregister: (key) => set((s) => ({ contexts: s.contexts.filter((c) => c.key !== key) })),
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
      partialize: (s) => ({ open: s.open, height: s.height, full: s.full, history: s.history, dimeLast: s.dimeLast }),
    }
  )
);

/** The context the desk on screen registered last, if any. */
export function currentContext(contexts: TerminalStore["contexts"]): TerminalContext | null {
  return contexts.length ? contexts[contexts.length - 1].ctx : null;
}

/**
 * A desk's place and what it shows, for the terminal while the desk is on screen. Memoize `ctx`:
 * each new object is a new registration. `null` registers nothing (a desk kept out of sight).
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
