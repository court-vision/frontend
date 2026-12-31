/**
 * The shell's host in the web app: what the terminal's shell (Rust, in Wasm) reaches outside itself,
 * answered by name. The shell asks; this answers with data, never drawn rows (the shell words and lays
 * out everything it prints). In the `cv` command line the same calls are answered by the API and your
 * own terminal (features/terminal/src/cli/calls.rs), so nothing here may be something only a page could
 * answer, except what moves the page itself (`nav`, `open`). A team's week, its macros and its writes
 * are the server's (`/v1/internal/terminal/{team}/...`; the demo's `/v1/week/sample/terminal/...`).
 * The calls and their answers: features/terminal/src/shell/mod.rs (`Host`).
 */

import type { QueryClient } from "@tanstack/react-query";
import { aiKeys, aiMessage, aiTurnUrl } from "@cv/core/hooks/useAi";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { readPlayerStats } from "@cv/core/hooks/usePlayer";
import { invalidateProtected, protectionKeys } from "@cv/core/hooks/useRosterProtections";
import { invalidateRoster, pickupKeys } from "@cv/core/hooks/useScheduledPickups";
import { teamDeskKeys } from "@cv/core/hooks/useTeamDesk";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import {
  createConversation,
  deleteTerminalPlan,
  getGame,
  getGamePlays,
  getGamesOnDate,
  getTeamLiveGame,
  getTeamSchedule,
  getTeamsOverview,
  getTerminalMacro,
  getTerminalWeek,
  postSampleTerminalMacro,
  postSampleTerminalPlan,
  postSampleTerminalWeek,
  postTerminalPlan,
  postTerminalSend,
  searchPlayers,
} from "@cv/core/lib/generated/calls";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { StreamCut, streamTurn } from "@cv/core/lib/ai-stream";
import { catchUp, catchUpDelays } from "@cv/core/lib/catch-up-reads";
import { ofOpenSports } from "@cv/core/lib/home";
import type { GetTokenFn } from "@cv/core/lib/http";
import { viewerZone } from "@cv/core/lib/local-time";
import { getTodayDate } from "@cv/core/lib/nba-date";
import { followPlays, type Followed } from "@/lib/terminal-plays";
import { readTerminal, terminalAsk } from "@/lib/terminal-reads";
import { LIVE_WIRE_URL, browserStream, canStream, followVisibility } from "@cv/core/lib/wire-stream";
import type { components, routes } from "@cv/core/types/generated/api";
import type { SampleSent } from "@cv/core/types/week-desk";
import { WEEK_DESK } from "@cv/core/desks/desk/routes";
import { currentPage, terminalDropped, useTerminal, type PageContext } from "./useTerminal";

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

/** The page's side, and the shell's. */
export interface HostDeps extends PageDeps {
  /** One event of a stream the shell is reading (Dime's answer, plays). */
  event: (stream: number, event: unknown) => void;
  /** The cat that plays while a command waits, or as the pane opens, came out (true), or went. */
  moving?: (on: boolean) => void;
}

/** A reader who asked for less motion gets none; nor does a shell with no window to draw in (the docs' recorder). */
const keepsStill = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

/** A plan printed and not yet answered: its team, who it drops, and in the demo the send that makes it. */
interface Kept {
  teamId: number;
  /** Who leaves the roster when it is sent: a pickup scheduled for a later day drops nobody now. */
  drop: number | null;
  /** A pickup scheduled for a later day: nothing reaches ESPN until then. */
  scheduled: boolean;
  /** The roster lock set or lifted: ESPN has no part in it, and nobody moves. */
  protection?: boolean;
  /** A move Dime proposed: once sent, the AI desk shows its chip sent. */
  chip?: boolean;
  /** In the demo: the send that makes it, and what was asked and printed, to plan it again at its y. */
  sample?: { sent: SampleSent; asked: PlanAsk; printed: string };
}

type S = components["schemas"];
type TeamWeek = NonNullable<S["TerminalWeekResp"]["data"]>;
type MacroAnswer = NonNullable<S["TerminalMacroResp"]["data"]>;
/** What a write does, as the shell prints it above its [y/N]; `id` names it to the send (the demo's are numbered here). */
type Plan = S["SampleTerminalPlanData"]["plan"] & { id: number };
/** How a send went; a plan that is gone took no time. */
type Sent = Omit<S["TerminalSent"], "ms"> & { ms?: number };
type PlanAsk = Pick<routes["POST /v1/week/sample/terminal/plans"]["takes"], "day" | "op" | "tz">;
type TerminalOp = routes["POST /v1/internal/terminal/{team_id}/plans"]["takes"]["op"];
type MacroName = routes["GET /v1/internal/terminal/{team_id}/macros/{name}"]["path"]["name"];

/** More games than a team plays: the schedule route's most. */
const WHOLE_SEASON = 200;

/** Plans printed and not yet answered, by id (the server's; the demo's are numbered here). */
const plans = new Map<number, Kept>();
/** A prompt answers its plans one at a time; more than this unanswered are long forgotten. */
const PLANS_KEPT = 64;
let nextDemoPlan = 1;
/** Each team's week as last read, by id: `nav` finds a day's place in it. */
const weeks = new Map<number, TeamWeek>();
/** The streams being read (Dime's answers, plays), by the shell's stream number: ⌃C aborts them. */
const streams = new Map<number, AbortController>();

/**
 * Answers one of the shell's calls. Resolves with `{"ok": answer}` or `{"err": failure}` as JSON,
 * and never rejects (the shell reads a rejection as a broken page).
 */
export async function answer(kind: string, args: Record<string, unknown>, deps: HostDeps): Promise<string> {
  try {
    const value = await perform(kind, args, deps);
    return JSON.stringify({ ok: value ?? null });
  } catch (e) {
    if (e instanceof Refused) return JSON.stringify({ err: e.failure });
    const err = toApiError(e);
    return JSON.stringify({ err: { code: err.code ?? "ERROR", message: aiMessage(err), cut: e instanceof StreamCut } });
  }
}

async function perform(kind: string, a: Record<string, unknown>, deps: HostDeps): Promise<unknown> {
  const s = useTerminal.getState();
  const { getToken } = deps;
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
    case "week":
      return readWeek(a.teamId as number, false, deps);
    case "market":
      return readWeek(a.teamId as number, true, deps);
    case "macro":
      return macro(a, deps);
    case "plan":
      return plan(a, deps);
    case "send":
      return send(a, deps);
    case "forget": {
      const planId = a.id as number;
      const kept = plans.get(planId);
      plans.delete(planId);
      if (kept && !kept.sample) {
        const path = { team_id: kept.teamId, plan_id: planId };
        void deleteTerminalPlan.whole({ getToken, path }).catch(() => {});
      }
      return null;
    }
    case "terminal":
      return terminalRead(a, deps);
    case "overview":
      return ofOpenSports(await getTeamsOverview({ getToken }));
    case "stats":
      return a.nbaId != null ? readPlayerStats(a.nbaId as number, "nba") : readPlayerStats(a.espnId as number, "espn");
    case "search":
      return searchPlayers({ query: { q: a.q as string, limit: (a.limit as number | undefined) ?? 12 } });
    case "dime_new":
      return { id: (await createConversation({ getToken, body: { team_id: a.teamId as number | null } })).id };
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
      return getGamesOnDate.orNull({ path: { game_date: (a.date as string | null) ?? getTodayDate() } });
    case "team_games":
      return getTeamSchedule.orNull({ path: { team_abbrev: a.team as string }, query: { limit: WHOLE_SEASON } });
    case "game_detail":
      return getGame.orNull({ path: { game_date: a.date as string, game_id: a.gameId as string } });
    case "team_live":
      return getTeamLiveGame.orNull({ path: { team_abbrev: a.team as string } });
    case "game_plays":
      return getGamePlays.orNull({ path: { game_date: a.date as string, game_id: a.gameId as string } });
    case "plays":
      return pushed(a, deps, { games: a.games as string[], sheet: a.sheet === true }, "plays aren't pushed here");
    case "live":
      return pushed(a, deps, { games: [], sheet: true }, "live scores aren't pushed here");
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
    case "beat":
      if (keepsStill()) return refuse("this screen keeps still", { code: "STILL" });
      await pause(a.ms);
      // Asked to keep still in the meantime.
      if (keepsStill()) return refuse("this screen keeps still", { code: "STILL" });
      return null;
    case "moving":
      deps.moving?.(a.on === true);
      return null;
    case "sleep":
      await pause(a.ms);
      return null;
  }
  return refuse(`the page doesn't answer ${kind}`, { code: "UNKNOWN_CALL" });
}

const pause = (ms: unknown) => new Promise((done) => setTimeout(done, Math.max(0, Number(ms) || 0)));

/** The demo's sends so far: its server works the sample week out after them. Lazy: only the demo carries its week. */
async function demoSent(): Promise<SampleSent[]> {
  const { useDemoWeek } = await import("@cv/core/desks/week/useDemoWeek");
  return useDemoWeek.getState().sent;
}

/** What a read with nothing in it says: the server's sentence (a team with no matchup now). */
function whyNot<T>(answer: { data: T | null; message: string }, fallback: string): T {
  if (answer.data == null) return refuse(answer.message || fallback);
  return answer.data;
}

/** A refusal the server words for the person (a write the week can't take, a day it doesn't have). */
function refusedAsked(e: unknown): never {
  const err = toApiError(e);
  if (err.status === 400 && err.message) refuse(err.message, { code: err.code ?? "REFUSED" });
  throw e;
}

/** A team's week as ESPN holds it, laid out for the shell; with `market`, the market's free agents named. */
async function readWeek(teamId: number, market: boolean, deps: HostDeps): Promise<TeamWeek | { teamId: number; failed: string }> {
  const tz = viewerZone();
  let found: TeamWeek;
  if (deps.demo) found = await postSampleTerminalWeek({ body: { tz, market, sent: await demoSent() } });
  else {
    const given = { getToken: deps.getToken, path: { team_id: teamId }, query: { tz, market } };
    const answer = await getTerminalWeek.whole(given).catch(refusedAsked);
    if (answer.data == null) return { teamId, failed: answer.message || "this team has no matchup week under way" };
    found = answer.data;
  }
  if (market && !found.marketReady) return refuse("the free agents couldn't be read");
  weeks.set(teamId, found);
  useTerminal.getState().setWeekLabel(teamId, found.label);
  return found;
}

/** Who a macro names on the prompt's day, or why it names nobody. */
async function macro(a: Record<string, unknown>, deps: HostDeps): Promise<MacroAnswer> {
  const teamId = a.teamId as number;
  const name = a.name as MacroName;
  const asked = { day: a.day as number | null, n: a.n as number | null, tz: viewerZone() };
  let picks: MacroAnswer;
  if (deps.demo) {
    const body = { ...asked, sent: await demoSent() };
    picks = await postSampleTerminalMacro({ path: { name }, body }).catch(refusedAsked);
  } else {
    const given = { getToken: deps.getToken, path: { team_id: teamId, name }, query: asked };
    const answer = await getTerminalMacro.whole(given).catch(refusedAsked);
    picks = whyNot(answer, `${a.word as string} needs a team's week`);
  }
  if (picks.error != null) return refuse(picks.error);
  return picks;
}

/** Keeps a printed plan until its y or N. */
function keep(planId: number, kept: Kept): void {
  plans.set(planId, kept);
  while (plans.size > PLANS_KEPT) plans.delete(plans.keys().next().value as number);
}

/** What a write would do on the demo team's week as it is now, and the send that makes it. */
async function planSample(asked: PlanAsk) {
  return postSampleTerminalPlan({ body: { ...asked, sent: await demoSent() } });
}

/** What a write would do on the prompt's day: the server keeps it for the send, the demo's is kept here. */
async function plan(a: Record<string, unknown>, deps: HostDeps): Promise<{ plan: Plan }> {
  const teamId = a.teamId as number;
  const op = a.op as TerminalOp;
  const day = (a.day as number | null) ?? null;
  if (deps.demo) {
    if (op.kind === "chip") return refuse("the demo has no moves of Dime's to send");
    const asked: PlanAsk = { day, op, tz: viewerZone() };
    const planned = await planSample(asked).catch(refusedAsked);
    const planId = nextDemoPlan++;
    keep(planId, { ...leaving(teamId, planned.plan), sample: { sent: planned.sent, asked, printed: JSON.stringify(planned.plan) } });
    return { plan: { ...planned.plan, id: planId } };
  }
  const given = { getToken: deps.getToken, path: { team_id: teamId }, body: { day, op, tz: viewerZone() } };
  const answer = await postTerminalPlan.whole(given).catch(refusedAsked);
  const planned = whyNot(answer, "this team has no matchup week under way");
  keep(planned.plan.id, { ...leaving(teamId, planned.plan), chip: op.kind === "chip" });
  return planned;
}

/** What the host keeps of a plan for after its send. */
function leaving(teamId: number, plan: S["SampleTerminalPlanData"]["plan"]): Kept {
  if ("cancels" in plan) return { teamId, drop: null, scheduled: false, protection: true };
  // A pickup called off changes the scheduled pickups alone: its drop is the player who stays.
  const scheduled = plan.scheduled || plan.kind === "cancel";
  return { teamId, drop: scheduled ? null : plan.drop?.who.espnId ?? null, scheduled };
}

/** Sends a plan, once. A refusal (ours or ESPN's) is `ok` false; a send with no answer is an error, and nobody knows. */
async function send(a: Record<string, unknown>, deps: HostDeps): Promise<Sent> {
  const planId = a.id as number;
  const teamId = a.teamId as number;
  const kept = plans.get(planId);
  plans.delete(planId);
  // A plan is sent only in the world it was made in: one from a signed-in team never goes out from the demo.
  if (!kept || kept.teamId !== teamId || deps.demo !== (kept.sample != null)) return { ok: false, message: "that plan is gone: run it again" };
  const t0 = performance.now();
  const took = () => Math.round(performance.now() - t0);
  if (kept.sample) {
    const { demoSendPlanned } = await import("@cv/core/desks/week/useDemoWeek");
    try {
      // The sample may have moved since (the Week desk's demo): what is sent is what was printed, or nothing.
      const again = await planSample(kept.sample.asked).catch(() => null);
      if (!again || JSON.stringify(again.plan) !== kept.sample.printed || JSON.stringify(again.sent) !== JSON.stringify(kept.sample.sent))
        return { ok: false, message: "the sample changed since this plan: nothing sent, run it again", ms: took() };
      await demoSendPlanned(kept.sample.sent);
    } catch (e) {
      return { ok: false, message: userMessage(e), ms: took() };
    }
    if (kept.drop != null) terminalDropped(teamId, kept.drop);
    return { ok: true, message: "the demo has it", ms: took() };
  }
  let sent: Sent;
  try {
    const path = { team_id: teamId, plan_id: planId };
    sent = await postTerminalSend({ getToken: deps.getToken, path });
  } catch (e) {
    if (kept.chip) chipRead(deps);
    const err = toApiError(e);
    // Refused before anything reached ESPN.
    if (err.status >= 400 && err.status < 500) return { ok: false, message: err.message || userMessage(err), ms: took() };
    // No answer: the write may have gone out. Nothing is sent again, but what shows it is read again.
    reconcile(deps.queryClient, teamId, kept);
    throw e;
  }
  if (sent.ok) settle(deps.queryClient, teamId, kept);
  if (kept.chip) chipRead(deps);
  return sent;
}

/** After a send of a move Dime proposed, made or not: the AI desk reads its chips again (sent, or still proposed). */
function chipRead(deps: HostDeps): void {
  void deps.queryClient.invalidateQueries({ queryKey: aiKeys.user(deps.userId) });
}

/** After the roster lock was set or lifted from the terminal, or may have been: every desk's list of who is protected, and what follows it. */
function protectionSent(queryClient: QueryClient, teamId: number): void {
  void queryClient.invalidateQueries({ queryKey: protectionKeys.team(teamId) });
  invalidateProtected(queryClient, teamId);
}

/**
 * After a send with no answer: the team's scheduled pickups (where a pickup that went out shows, with
 * its cancel) and, for a write made now, its lineup and roster are read again. Nobody is let go of
 * on a Week desk: the drop isn't known to have happened.
 */
function reconcile(queryClient: QueryClient, teamId: number, kept: Kept): void {
  if (kept.protection) return protectionSent(queryClient, teamId);
  void queryClient.invalidateQueries({ queryKey: pickupKeys.team(teamId) });
  if (kept.scheduled) return;
  invalidateRoster(queryClient, teamId);
  void queryClient.invalidateQueries({ queryKey: lineupKeys.state(teamId), exact: true });
}

/**
 * After a write the terminal made: what shows the team reads it again, and a Week desk on it lets go
 * of a player dropped. ESPN's reads can trail its writes, so a write that reached ESPN has the team's
 * boards, matchup and market read again a few seconds on, twice (`catchUp`), as the desk's own sends do;
 * the send's answer doesn't say whether ESPN showed it yet.
 */
function settle(queryClient: QueryClient, teamId: number, kept: Kept): void {
  if (kept.protection) return protectionSent(queryClient, teamId);
  void queryClient.invalidateQueries({ queryKey: pickupKeys.team(teamId) });
  void queryClient.invalidateQueries({ queryKey: overviewKeys.all() });
  if (kept.scheduled) return;
  invalidateRoster(queryClient, teamId);
  void queryClient.invalidateQueries({ queryKey: lineupKeys.actions(teamId) });
  catchUp(
    queryClient,
    teamId,
    [
      { queryKey: lineupKeys.state(teamId), exact: true },
      { queryKey: lineupKeys.days(teamId) },
      { queryKey: lineupKeys.actions(teamId) },
      { queryKey: matchupKeys.live(teamId) },
      { queryKey: matchupKeys.week(teamId) },
      { queryKey: teamDeskKeys.team(teamId) },
    ],
    catchUpDelays.unconfirmed
  );
  if (kept.drop != null) terminalDropped(teamId, kept.drop);
}

/** What the server answers one of the team commands with (`matchup`, `fa`…), its times in the viewer's zone. */
async function terminalRead(a: Record<string, unknown>, deps: HostDeps): Promise<unknown> {
  const asked = terminalAsk(a, viewerZone(), deps.demo);
  if ("refused" in asked) return refuse(asked.refused);
  return readTerminal(asked, deps.getToken, asked.from === "sample" ? await demoSent() : []);
}

/** Dime's answer, read as it streams: each event goes to the shell as it comes. */
async function dimeTurn(a: Record<string, unknown>, deps: HostDeps): Promise<null> {
  const stream = a.stream as number;
  const controller = new AbortController();
  streams.set(stream, controller);
  const tell = (event: unknown) => deps.event(stream, event);
  try {
    await streamTurn(deps.getToken, aiTurnUrl(a.conversationId as number), a.question as string, tell, controller.signal, {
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
async function pushed(a: Record<string, unknown>, deps: HostDeps, followed: Followed, none: string): Promise<null> {
  if (!canStream()) return refuse(none, { code: "NO_STREAM" });
  const stream = a.stream as number;
  const controller = new AbortController();
  streams.set(stream, controller);
  try {
    await followPlays(
      { ...browserStream(), url: LIVE_WIRE_URL, follow: followVisibility },
      followed,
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
  if (teamId == null) return refuse("nav opens a page: a team, a day of its week, or a desk");
  if (day == null) {
    // Another of the team's weeks on the page: back to the week under way.
    if (week?.teamId === teamId) (week.back ?? (() => week.setDay(null)))();
    // The demo's team is a sample one: the account's own pick stays as it is.
    else if (!deps.demo) deps.setSelectedTeam(teamId);
    go(WEEK_DESK);
    return null;
  }
  if (!deps.demo) deps.setSelectedTeam(teamId);
  if (week?.teamId === teamId && !week.back) {
    const index = weeks.get(teamId)?.days.find((d) => d.key === day)?.index;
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
