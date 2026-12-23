/**
 * The shell's host in the web app: what the terminal's shell (Rust, in Wasm) reaches outside itself,
 * answered by name. The shell asks; this answers with data, never drawn rows (the shell words and lays
 * out everything it prints). In the `cv` command line the same calls are answered by the API and your
 * own terminal, so nothing here may be something only a page could answer, except what moves the
 * page itself (`nav`, `open`) and the team's week, which the page answers for now under the names
 * the API will serve. The calls and their answers: features/terminal/src/shell/mod.rs (`Host`).
 */

import type { QueryClient } from "@tanstack/react-query";
import { aiKeys, aiMessage } from "@/hooks/useAi";
import { apiClient } from "@/lib/api";
import { toApiError } from "@/lib/api-error";
import { StreamCut, streamTurn } from "@/lib/ai-stream";
import type { GetTokenFn } from "@/lib/http";
import { viewerZone } from "@/lib/local-time";
import { getTodayDate } from "@/lib/nba-date";
import type { MacroAnswer, PlanAnswer, PlanOp, Sent } from "@/lib/terminal-data";
import { followPlays } from "@/lib/terminal-plays";
import { terminalAsk } from "@/lib/terminal-reads";
import { LIVE_WIRE_URL, browserStream, canStream, followVisibility } from "@/lib/wire-stream";
import { WEEK_DESK } from "./routes";
import { contextOf, currentPage, useTerminal, type PageContext, type TerminalContext } from "./useTerminal";

/** What the host reads from the page it is on: set by the pane on each render. */
export interface PageDeps {
  push: (href: string) => void;
  pathname: string;
  demo: boolean;
  /** The page's own read of where it is, or one worked out from its address. */
  page: PageContext;
  getToken: GetTokenFn;
  userId: string | null;
  queryClient: QueryClient;
  setSelectedTeam: (teamId: number) => void;
  /** The emulator lets go of the keyboard. */
  blur: () => void;
}

/** The page's side, and the shell's: one event of a stream it is reading (Dime's answer, plays). */
export interface HostDeps extends PageDeps {
  event: (stream: number, event: unknown) => void;
}

/** Why a call didn't answer, as the shell reads it. */
interface Failure {
  code?: string;
  message: string;
  cut?: boolean;
}

class Refused extends Error {
  constructor(readonly failure: Failure) {
    super(failure.message);
  }
}

const refuse = (message: string, more: Omit<Failure, "message"> = {}): never => {
  throw new Refused({ message, ...more });
};

/** How long a call waits for a team's week to be read before it gives up. */
const READ_WAIT_MS = 30_000;

/** More games than a team plays: the schedule route's most. */
const WHOLE_SEASON = 200;

/** Plans printed and not yet answered, by id: a `y` sends the one it names. */
const plans = new Map<number, { teamId: number; send: () => Promise<Sent> }>();
let nextPlan = 1;
/** The streams being read (Dime's answers, plays), by the shell's stream number: ⌃C aborts them. */
const streams = new Map<number, AbortController>();

/**
 * Answers one of the shell's calls. Resolves with `{"ok": answer}` or `{"err": failure}` as JSON,
 * and never rejects (the shell reads a rejection as a broken page).
 */
export async function answer(kind: string, args: Record<string, unknown>, deps: HostDeps): Promise<string> {
  try {
    const value = await call(kind, args, deps);
    return JSON.stringify({ ok: value ?? null });
  } catch (e) {
    if (e instanceof Refused) return JSON.stringify({ err: e.failure });
    const err = toApiError(e);
    return JSON.stringify({ err: { code: err.code ?? "ERROR", message: aiMessage(err), cut: e instanceof StreamCut } });
  }
}

async function call(kind: string, a: Record<string, unknown>, deps: HostDeps): Promise<unknown> {
  const s = useTerminal.getState();
  switch (kind) {
    case "persist":
      s.keep({
        history: (a.history as string[]) ?? [],
        cwd: (a.cwd as string[] | null) ?? null,
        dimeLast: (a.dimeLast as Record<string, number>) ?? {},
      });
      return null;
    case "cwd":
      s.setPrompt((a.path as string[] | null) ?? null, (a.teamId as number | null) ?? null);
      return null;
    case "week": {
      const ctx = await readTeam(a.teamId as number);
      return ctx.failed ? { teamId: ctx.teamId, failed: ctx.failed } : ctx.week;
    }
    case "market": {
      const id = a.teamId as number;
      const ctx = await readTeam(id);
      if (ctx.failed) return { teamId: id, failed: ctx.failed };
      if (ctx.week?.marketReady) return ctx.week;
      ctx.market?.load();
      const ready = await until(() => {
        const c = contextOf(useTerminal.getState().contexts, id);
        return c?.failed ? c : c?.week?.marketReady ? c : null;
      }, "the free agents couldn't be read");
      return ready.failed ? { teamId: id, failed: ready.failed } : ready.week;
    }
    case "macro": {
      const id = a.teamId as number;
      const m = { name: a.name as string, n: (a.n as number | null) ?? null, word: a.word as string };
      const day = (a.day as number | null) ?? null;
      const picks = await settled<MacroAnswer>(id, (ctx) => ctx.macro?.(m, day) ?? { error: `${m.word} needs a team's week` });
      if ("error" in picks) return refuse(picks.error);
      return picks;
    }
    case "plan": {
      const id = a.teamId as number;
      const op = a.op as PlanOp;
      const day = (a.day as number | null) ?? null;
      const planned = await settled<PlanAnswer>(id, (ctx) => ctx.plan?.(op, day) ?? { error: "the team's week isn't read yet" });
      if ("error" in planned) return refuse(planned.error);
      const planId = nextPlan++;
      plans.set(planId, { teamId: id, send: planned.send });
      return { plan: { ...planned.plan, id: planId } };
    }
    case "send": {
      const planId = a.id as number;
      const plan = plans.get(planId);
      plans.delete(planId);
      if (!plan || plan.teamId !== a.teamId) return { ok: false, message: "that plan is gone: run it again" } satisfies Sent;
      const t0 = performance.now();
      const sent = await plan.send();
      return { ...sent, ms: Math.round(performance.now() - t0) } satisfies Sent;
    }
    case "forget":
      plans.delete(a.id as number);
      return null;
    case "terminal":
      return terminalRead(a, deps);
    case "overview":
      return (await apiClient.getTeamsOverview(deps.getToken)).teams;
    case "stats":
      return a.nbaId != null ? apiClient.getPlayerStats(a.nbaId as number, "nba") : apiClient.getPlayerStats(a.espnId as number, "espn");
    case "search":
      return (await apiClient.searchPlayers(a.q as string, 12))?.players ?? [];
    case "dime_new":
      return { id: (await apiClient.createAiConversation(deps.getToken, (a.teamId as number | null) ?? null)).id };
    case "dime_turn":
      return dimeTurn(a, deps);
    case "dime_stop":
      streams.get(a.stream as number)?.abort();
      return null;
    case "dime_settle": {
      // As the AI desk does after its own turns (useAiTurn): its list, the chat and the month's spend.
      const chat = a.conversationId as number | null;
      const { queryClient, userId } = deps;
      if (chat != null) void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(userId, chat) });
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations(userId) });
      void queryClient.invalidateQueries({ queryKey: aiKeys.usage(userId) });
      return null;
    }
    case "games":
      return apiClient.getGamesOnDate((a.date as string | null) ?? getTodayDate());
    case "team_games":
      return apiClient.getTeamSchedule(a.team as string, false, WHOLE_SEASON);
    case "game_detail":
      return apiClient.getGameDetail(a.date as string, a.gameId as string);
    case "team_live":
      return apiClient.getNBATeamLiveGame(a.team as string);
    case "game_plays":
      return apiClient.getGamePlays(a.date as string, a.gameId as string);
    case "plays":
      return plays(a, deps);
    case "plays_stop":
      streams.get(a.stream as number)?.abort();
      return null;
    case "nav":
      return nav(a, deps);
    case "open":
      return open(a, deps);
    case "mode":
      s.setViewTitle((a.view as string | null) ?? null);
      return null;
    case "blur":
      deps.blur();
      return null;
    case "exit":
      s.setOpen(false);
      return null;
    case "sleep":
      await new Promise((done) => setTimeout(done, Math.max(0, Number(a.ms) || 0)));
      return null;
  }
  return refuse(`the page doesn't answer ${kind}`, { code: "UNKNOWN_CALL" });
}

/** Resolves once `pick` finds what it waits for in the store, or refuses after a while. */
function until<T>(pick: () => T | null, why: string, ms = READ_WAIT_MS): Promise<T> {
  const now = pick();
  if (now != null) return Promise.resolve(now);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Refused({ message: why }));
    }, ms);
    const stop = useTerminal.subscribe(() => {
      const found = pick();
      if (found == null) return;
      clearTimeout(timer);
      stop();
      resolve(found);
    });
  });
}

/** A team's read: the pane reads it (beside the prompt's), and the call waits until it is in. */
function readTeam(teamId: number): Promise<TerminalContext> {
  useTerminal.getState().read(teamId);
  return until(() => {
    const ctx = contextOf(useTerminal.getState().contexts, teamId);
    return ctx && (ctx.failed || ctx.week) ? ctx : null;
  }, "the team's week couldn't be read");
}

/**
 * An answer worked out from a team's read, asked again each time the read changes while it says it
 * is still loading (a day's lineup, the free agents, which it starts reading).
 */
async function settled<T extends object>(teamId: number, ask: (ctx: TerminalContext) => T | { loading: string }): Promise<Exclude<T, { loading: string }>> {
  const first = await readTeam(teamId);
  if (first.failed) return refuse(first.failed);
  let loading = "";
  const found = await until(
    () => {
      const ctx = contextOf(useTerminal.getState().contexts, teamId);
      if (!ctx) return null;
      if (ctx.failed) return { error: ctx.failed } as unknown as T;
      const a = ask(ctx);
      if ("loading" in a) {
        loading = a.loading;
        if (ctx.market && !ctx.market.ready && /free agents/.test(a.loading)) ctx.market.load();
        return null;
      }
      return a;
    },
    "still reading: try it again"
  ).catch((e: unknown) => refuse(loading ? `still ${loading}: try it again` : e instanceof Error ? e.message : String(e)));
  return found as Exclude<T, { loading: string }>;
}

/** What the server answers one of the team commands with (`matchup`, `fa`…), its times in the viewer's zone. */
async function terminalRead(a: Record<string, unknown>, deps: HostDeps): Promise<unknown> {
  const ask = terminalAsk(a, viewerZone(), deps.demo);
  if ("refused" in ask) return refuse(ask.refused);
  if (ask.from === "sample") {
    // Lazy: only the demo carries its week.
    const { useDemoWeek } = await import("@/components/week/useDemoWeek");
    return apiClient.getSampleTerminalRead(useDemoWeek.getState().sent, ask.what, ask.query);
  }
  return apiClient.getTerminalRead(deps.getToken, ask.teamId, ask.what, new URLSearchParams(ask.query));
}

/** Dime's answer, read as it streams: each event goes to the shell as it comes. */
async function dimeTurn(a: Record<string, unknown>, deps: HostDeps): Promise<null> {
  const stream = a.stream as number;
  const controller = new AbortController();
  streams.set(stream, controller);
  const tell = (event: unknown) => deps.event(stream, event);
  try {
    await streamTurn(deps.getToken, apiClient.aiTurnUrl(a.conversationId as number), a.question as string, tell, controller.signal, {
      place: a.place as string,
      onSend: () => tell({ event: "_sent" }),
      onOpen: () => tell({ event: "_open" }),
    });
    return null;
  } catch (e) {
    // Stopped by ⌃C: the shell says so in its own words.
    if (controller.signal.aborted) return null;
    const err = toApiError(e);
    return refuse(aiMessage(err), { code: err.code ?? "ERROR", cut: e instanceof StreamCut });
  } finally {
    streams.delete(stream);
  }
}

/** Some games' plays off the live wire, and the night's sheet when asked, until the shell stops them. */
async function plays(a: Record<string, unknown>, deps: HostDeps): Promise<null> {
  if (!canStream()) return refuse("plays aren't pushed here", { code: "NO_STREAM" });
  const stream = a.stream as number;
  const controller = new AbortController();
  streams.set(stream, controller);
  try {
    await followPlays(
      { ...browserStream(), url: LIVE_WIRE_URL, follow: followVisibility },
      { games: a.games as string[], sheet: a.sheet === true },
      (event) => deps.event(stream, event),
      controller.signal
    );
    return null;
  } finally {
    streams.delete(stream);
  }
}

/** Opens a place on the page: the Week desk on a team (turned to a day), or a desk. */
function nav(a: Record<string, unknown>, deps: HostDeps): null {
  const s = useTerminal.getState();
  const path = (a.path as string[]) ?? [];
  const href = a.href as string | null;
  const teamId = a.teamId as number | null;
  const day = a.day as string | null;
  const q = deps.demo ? "?demo" : "";
  // A day asked for earlier and not yet reached gives way to wherever this goes.
  s.setPendingDay(null);
  const go = (to: string) => {
    if (deps.pathname === to) return;
    // A nav that opens another desk keeps the keyboard in the terminal there.
    s.setFocusNext(true);
    deps.push(`${to}${q}`);
  };
  const week = currentPage(s.pages)?.week ?? deps.page.week;
  if (href) {
    go(href);
    return null;
  }
  if (teamId == null) {
    if (path.length === 0) return refuse("nav opens a page: /week, a team, a day of its week, or a desk");
    go(WEEK_DESK);
    return null;
  }
  if (day == null) {
    // The team's finished week on the page: back to the week under way.
    if (week?.teamId === teamId) (week.back ?? (() => week.setDay(null)))();
    // The demo's team is a sample one: the account's own pick stays as it is.
    else if (!deps.demo) deps.setSelectedTeam(teamId);
    go(WEEK_DESK);
    return null;
  }
  if (!deps.demo) deps.setSelectedTeam(teamId);
  if (week?.teamId === teamId && !week.back) {
    const ctx = contextOf(s.contexts, teamId);
    const index = ctx?.week?.days.find((d) => d.key === day)?.index;
    if (index != null) {
      week.setDay(index);
      go(WEEK_DESK);
      return null;
    }
  }
  s.setPendingDay({ teamId, key: day });
  // The week under way turns to the day once it is back on the page.
  if (week?.teamId === teamId) week.back?.();
  go(WEEK_DESK);
  return null;
}

/** Opens a player: in the stats pane of the page on screen where it has him, else on Scout. */
function open(a: Record<string, unknown>, deps: HostDeps): { where: string } {
  const espnId = a.espnId as number | null;
  const nbaId = a.nbaId as number | null;
  const page = currentPage(useTerminal.getState().pages);
  const door = espnId != null ? page?.door?.(espnId) ?? null : null;
  if (door) {
    door();
    return { where: "in the stats pane" };
  }
  if (nbaId == null) return refuse(`${a.name as string} has no sheet to open`);
  deps.push(`/scout?p=${nbaId}`);
  return { where: "on the Scout desk" };
}

/** A click on a player's name in the scrollback (`cv:open?espn=`, or his Scout link). */
export function openPlayer(espnId: number | null, nbaId: number | null, deps: PageDeps): void {
  const page = currentPage(useTerminal.getState().pages);
  const door = espnId != null ? page?.door?.(espnId) ?? null : null;
  if (door) door();
  else if (nbaId != null) deps.push(`/scout?p=${nbaId}`);
}
