/*
 * The terminal's writes and macros for a team it has read (`terminal-team.tsx`), as data. Each write
 * is planned against what the terminal holds of the team (the day's ESPN board, the roster, the free
 * agents read) and answered to the shell (Rust), which prints it with what it does to the week and
 * asks `Send to ESPN? [y/N]`; it is sent only after the y. A send plans again against what the
 * terminal holds by then, so a lineup that moved since is caught before ESPN is asked. Nothing here
 * stages in the tray: the terminal's writes go straight to ESPN (James, 2026-12-20).
 */

import { useMemo, type RefObject } from "react";
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@/lib/api-error";
import { addDropBlockedReason } from "@/lib/drops";
import { BENCH_SLOT_ID, gameLabel, isActiveSlot, moveRole, slotName, staleLineup, type Staged } from "@/lib/lineup-editor";
import { NO_DROP, rosterRoom } from "@/lib/market";
import { matchupAdds } from "@/lib/matchup-adds";
import { pickupTiming } from "@/lib/pickups";
import type { MacroAnswer, MacroAsk, MacroPick, Plan, PlanAnswer, PlanMove, PlanOp, PlanPlayer, Sent, ShellPlayer } from "@/lib/terminal-data";
import { planBench, planStart, planSwap, sameMoves, type LineupPlan } from "@/lib/terminal-writes";
import type { SourcePlayer, WeekSource } from "@/lib/week-grid";
import type { LineupMove, LineupState, MoveError } from "@/types/lineup-editor";
import { writeBlockedCopy } from "@/types/lineup-editor";
import type { ScheduledPickup } from "@/types/scheduled-pickup";
import type { StreamerPlayer } from "@/types/streamer";
import { sendLineupDays } from "./lineup-send";
import type { DayLineups } from "./useDayBoards";
import type { TransactOutcome } from "./WeekPage";
import { monthDay, signed } from "./format";

/** What the terminal holds of a team: its state at the last render, read when a write plans or sends. */
export interface WeekShellInput {
  teamId: number;
  teamName: string;
  demo: boolean;
  source: WeekSource;
  /** Each day's ESPN board, as ESPN holds it (no tray staging, no staged drops). */
  rawBoards: ReadonlyArray<LineupState | undefined>;
  todayDay: number | null;
  /** The day an add made now counts from, once today's first tip has passed (`addsCountFrom`). */
  addFrom: number | null;
  lineup: DayLineups;
  transact: (add: number | null, drop: number | null, board: LineupState) => Promise<TransactOutcome>;
  schedulePickup: (add: StreamerPlayer, drop: number | null, day: number) => Promise<"ok" | "refused">;
  /** Why the last scheduled pickup was refused (the server's message). */
  scheduleError: string | null;
  /** A later day a pickup can be scheduled for. */
  schedulable: (day: number) => boolean;
  pending: ReadonlyArray<ScheduledPickup>;
  pickupDayLabel: (date: string) => string;
  laneHolders: ReadonlySet<number>;
  protectedIds: ReadonlySet<number>;
  /** Why a drop of him would be refused now, or null. */
  dropReason: (id: number) => string | null;
  /** Today's roster and anyone joining it later in the week. */
  roster: readonly SourcePlayer[];
  /** Who the shell can name (yours, theirs, the market's). */
  players: readonly ShellPlayer[];
  faById: ReadonlyMap<number, StreamerPlayer>;
  /** The rest-of-week pool, best streamer first. */
  streamers: readonly StreamerPlayer[];
  marketReady: boolean;
  /** What an add does to the week: in place of `replaces` (NO_DROP: into an open spot), from `from` (null: now). */
  faGain: (fa: StreamerPlayer, replaces: number, from: number | null) => number;
  /** What dropping him now does to the week. */
  dropGain: (id: number) => number;
  /** What a day's staging (on that day's board) does to the week. */
  lineupGain: (day: number, staged: Staged) => number;
  /** A drop made from the terminal: the tray lets go of the same player's staged drop. */
  onDropped: (id: number) => void;
  tz: string;
}

/** How many of the pool `@fa` prices, best streamer first: each one is a build of the week. */
const FA_POOL = 40;

/** A value as the shell prints one: a decimal, or a dot for none. */
const num = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "·" : n.toFixed(1));

/** A lineup write on one day, its players by name and ESPN id. */
type Named = { name: string; espnId: number | null };
type LineupOp = { kind: "swap"; a: Named; b: Named } | { kind: "start" | "bench"; p: Named };

function planOp(board: LineupState, op: LineupOp): LineupPlan {
  switch (op.kind) {
    case "swap":
      return planSwap(board, op.a, op.b);
    case "start":
      return planStart(board, op.p);
    case "bench":
      return planBench(board, op.p);
  }
}

/** Why ESPN or the server refused a lineup write, as one sentence. */
function lineupRefusal(err: unknown): string {
  if (staleLineup(err)) return "your lineup changed on ESPN since: run it again";
  const e = toApiError(err);
  const reasons = e.code === ROSTER_MOVE_INVALID ? ((e.data as { errors?: MoveError[] } | null)?.errors ?? []) : [];
  return reasons[0]?.message ?? userMessage(err);
}

/**
 * The terminal's plans and macros for a team: stable functions that read the team from `ref` when
 * they plan and when they send. Its reader fills `ref` after each render, once everything it hands
 * over is worked out.
 */
export function useWeekShell(ref: RefObject<WeekShellInput | null>): {
  plan: (op: PlanOp, day: number | null) => PlanAnswer;
  macro: (m: MacroAsk, day: number | null) => MacroAnswer;
} {
  return useMemo(() => {
    // A send reads the team when it goes, not as it was when the plan printed.
    const read: Read = () => ref.current;
    return {
      macro: (m, day) => (ref.current ? macroOf(ref.current, m, day) : { error: `${m.word} needs a team's week` }),
      plan: (op, day) => (ref.current ? planWrite(ref.current, read, op, day) : { error: "the team's week isn't read yet" }),
    };
  }, [ref]);
}

/** The team as its last render left it. */
type Read = () => WeekShellInput | null;
const CLOSED: Sent = { ok: false, message: "the terminal let go of the team before the send" };

/** A plan with nothing of the other kinds set. */
const BLANK: Omit<Plan, "id" | "kind" | "team"> = {
  day: null,
  moves: [],
  carries: null,
  add: null,
  games: null,
  lands: null,
  drop: null,
  timing: null,
  leaves: null,
  scheduled: false,
  gain: null,
  addsLeft: null,
};

function dayLabel(x: WeekShellInput, d: number): string {
  const day = x.source.days[d];
  return day ? `${day.dow} ${monthDay(day.date)}` : `day ${d + 1}`;
}

function shellOf(x: WeekShellInput, id: number, where: ShellPlayer["where"]): ShellPlayer | null {
  return x.players.find((p) => p.espnId === id && p.where === where) ?? null;
}

/** A player the shell named by ESPN id, as the team's read knows him. */
function named(x: WeekShellInput, id: number): Named {
  return { name: x.players.find((p) => p.espnId === id)?.name ?? `#${id}`, espnId: id };
}

function planWrite(x: WeekShellInput, read: Read, op: PlanOp, day: number | null): PlanAnswer {
  switch (op.kind) {
    case "swap":
      return planLineup(x, read, { kind: "swap", a: named(x, op.a), b: named(x, op.b) }, day);
    case "start":
    case "bench":
      return planLineup(x, read, { kind: op.kind, p: named(x, op.p) }, day);
    case "add":
      return planAdd(x, read, named(x, op.fa), op.drop != null ? named(x, op.drop) : null, day);
    case "drop":
      return planDrop(x, read, named(x, op.p));
  }
}

/** A roster player in a plan: his rest-of-season value a game, or his average. */
function planPlayer(p: SourcePlayer): PlanPlayer {
  return { who: { name: p.name, nbaId: p.nbaId ?? null, espnId: p.id }, team: p.team ?? null, ros: p.season ?? null, avg: p.avg };
}

// ---------------------------------------------------------------------------
// Lineup: swap, start, bench
// ---------------------------------------------------------------------------

function planLineup(x: WeekShellInput, read: Read, op: LineupOp, day: number | null): PlanAnswer {
  const d = day ?? x.todayDay;
  if (d == null) return { error: "today isn't in this week: cd into one of its days" };
  const wd = x.source.days[d];
  if (!wd) return { error: "that day isn't in this week" };
  if (wd.kind === "past") return { error: `${dayLabel(x, d)} has been played` };
  const board = x.rawBoards[d];
  if (!board) return x.lineup.loading ? { loading: `reading ${dayLabel(x, d)}'s lineup` } : { error: `${dayLabel(x, d)}'s lineup can't be read from ESPN` };
  if (!x.demo && !board.can_write) return { error: writeBlockedCopy(board.write_blocked_reason) };
  const plan = planOp(board, op);
  if ("error" in plan) return plan;
  // ESPN carries a day's lineup into the days after it, until one has its own edit (lineup-send.ts).
  const after = x.source.days.slice(d + 1);
  const carries = after.length ? `${after[0].dow}${after.length > 1 ? `–${after[after.length - 1].dow}` : ""}` : null;
  const moves = plan.moves.map((m): PlanMove => {
    const p = board.players.find((y) => y.player_id === m.player_id);
    const role = moveRole(m);
    return {
      who: { name: p?.name ?? `#${m.player_id}`, nbaId: p?.nba_player_id ?? null, espnId: m.player_id },
      role: role === "shift" ? "move" : role,
      from: slotName(m.from_slot_id),
      to: slotName(m.to_slot_id),
      game: p ? gameLabel(p, { compact: true, date: wd.date, tz: x.tz }) || null : null,
      status: p?.injury_status && p.injury_status !== "ACTIVE" ? p.injury_status.toLowerCase().replace(/_/g, " ") : null,
      proj: p ? p.live_night ?? p.avg_points ?? null : null,
      hasGame: !!p?.has_game_today,
    };
  });
  return {
    plan: { ...BLANK, kind: "lineup", team: x.teamName, day: dayLabel(x, d), moves, carries, gain: x.lineupGain(d, plan.staged) },
    send: () => sendLineup(read, op, d, plan.moves),
  };
}

/**
 * Send what the plan printed, and nothing else. The board may have moved
 * while the y/N line waited (it refetches on focus and polls), and the fresh
 * board carries its own roster version, so the server's stale check can't
 * catch it: if the op no longer comes out as the moves on screen, send none.
 */
async function sendLineup(read: Read, op: LineupOp, d: number, printed: LineupMove[]): Promise<Sent> {
  const x = read();
  if (!x) return CLOSED;
  const box: { plan: LineupPlan | null; verified: boolean; changed: boolean } = { plan: null, verified: true, changed: false };
  const { failed } = await sendLineupDays([{ day: d, label: dayLabel(x, d) }], {
    board: (day) => x.rawBoards[day],
    moves: (_day, b) => {
      box.plan = planOp(b, op);
      if (!("moves" in box.plan)) return [];
      if (!sameMoves(box.plan.moves, printed)) {
        box.changed = true;
        return [];
      }
      return box.plan.moves;
    },
    apply: async (day, b, moves) => {
      const sent = await x.lineup.apply(day, b, moves);
      box.verified = sent.verified;
      return sent;
    },
    refresh: x.lineup.refresh,
    settle: x.lineup.settle,
  });
  if (failed) return { ok: false, message: lineupRefusal(failed.error) };
  if (box.changed) return { ok: false, message: `${dayLabel(x, d)}'s lineup changed since this plan: nothing sent, run it again` };
  if (!box.plan) return { ok: false, message: `${dayLabel(x, d)}'s lineup can't be read from ESPN` };
  if ("error" in box.plan) return { ok: false, message: `${box.plan.error} (the lineup changed since)` };
  if (x.demo) return { ok: true, message: "the demo has it" };
  return { ok: true, message: box.verified ? "ESPN has it" : "sent; ESPN hasn't shown it yet, it is read again" };
}

// ---------------------------------------------------------------------------
// Add and drop
// ---------------------------------------------------------------------------

function planAdd(x: WeekShellInput, read: Read, fa: Named, drop: Named | null, day: number | null): PlanAnswer {
  const f = fa.espnId != null ? x.faById.get(fa.espnId) : undefined;
  if (!f) return x.marketReady ? { error: `${fa.name} isn't among the free agents read for this team` } : { loading: "reading free agents" };
  if (drop && (drop.espnId == null || !x.roster.some((p) => p.id === drop.espnId))) return { error: `${drop.name} isn't on your roster` };
  const out = drop && drop.espnId != null ? { id: drop.espnId, name: drop.name } : null;
  const today = x.todayDay != null ? x.rawBoards[x.todayDay] ?? null : null;
  // On a later day the cwd names, it waits for that day; on the week or today it is made now.
  const from = day != null && x.schedulable(day) ? day : null;
  // The tray's rules, asked again at the send: a drop protected or lane-held since, say.
  const blockedOn = (y: WeekShellInput) => {
    const t = y.todayDay != null ? y.rawBoards[y.todayDay] ?? null : null;
    return addDropBlockedReason({
      today: t,
      from,
      afterTip: y.addFrom != null,
      add: { id: f.player_id, name: f.name, waivers: f.acquisition_status === "waivers" },
      out,
      protectedIds: y.protectedIds,
      laneHolders: y.laneHolders,
      pending: y.pending,
      dayLabel: y.pickupDayLabel,
      room: rosterRoom(t),
      demo: y.demo,
    });
  };
  const blocked = blockedOn(x);
  if (blocked) return { error: blocked };
  const lands = from ?? x.addFrom;
  const landsDow = lands != null ? x.source.days[lands]?.dow ?? null : null;
  const leaving = out ? x.roster.find((p) => p.id === out.id) ?? null : null;
  const timing =
    from != null
      ? pickupTiming(x.source.days, from, leaving, x.source.todayIndex, x.addFrom)
      : x.addFrom != null
        ? `Made now, counts from ${landsDow ?? "next week"}: today's games have started`
        : "Made now, counts today";
  const games = lands == null ? f.games_remaining : f.game_days.filter((g) => g >= lands).length;
  const adds = matchupAdds(today?.acquisitions, x.pending.map((p) => p.nba_date));
  const pos = f.valid_positions.filter((v) => ["PG", "SG", "SF", "PF", "C"].includes(v)).join("/");
  return {
    plan: {
      ...BLANK,
      kind: "add",
      team: x.teamName,
      day: from != null ? dayLabel(x, from) : null,
      scheduled: from != null,
      add: { who: { name: f.name, nbaId: f.nba_player_id ?? null, espnId: f.player_id }, team: [pos, f.team].filter(Boolean).join(" · ") || null, ros: null, avg: null },
      games,
      lands: lands == null ? null : landsDow ?? "then",
      drop: leaving ? planPlayer(leaving) : null,
      timing,
      gain: x.faGain(f, out?.id ?? NO_DROP, from),
      addsLeft: adds?.left ?? null,
    },
    send: () => (from != null ? sendSchedule(read, blockedOn, f, out?.id ?? null, from) : sendTransact(read, blockedOn, f.player_id, out?.id ?? null)),
  };
}

function planDrop(x: WeekShellInput, read: Read, p: Named): PlanAnswer {
  const leaving = p.espnId != null ? x.roster.find((r) => r.id === p.espnId) : undefined;
  if (!leaving) return { error: `${p.name} isn't on your roster` };
  const why = x.dropReason(leaving.id);
  if (why) return { error: why };
  return {
    plan: {
      ...BLANK,
      kind: "drop",
      team: x.teamName,
      drop: planPlayer(leaving),
      leaves: x.addFrom != null ? x.source.days[x.addFrom]?.dow ?? "next week" : null,
      gain: x.dropGain(leaving.id),
    },
    send: () => sendTransact(read, (y) => y.dropReason(leaving.id), null, leaving.id),
  };
}

/** Why the move would be refused now, asked again at the send; null when it still stands. */
type Recheck = (x: WeekShellInput) => string | null;

async function sendTransact(read: Read, recheck: Recheck, add: number | null, drop: number | null): Promise<Sent> {
  const x = read();
  if (!x) return CLOSED;
  const why = recheck(x);
  if (why) return { ok: false, message: why };
  const today = x.todayDay != null ? x.rawBoards[x.todayDay] : undefined;
  if (!today) return { ok: false, message: "today's lineup can't be read from ESPN" };
  const r = await x.transact(add, drop, today);
  if (r.status === "stale") return { ok: false, message: "your roster changed on ESPN since: run it again" };
  if (r.status === "refused") return { ok: false, message: r.message };
  if (drop != null) x.onDropped(drop);
  if (x.demo) return { ok: true, message: "the demo has it" };
  return { ok: true, message: r.verified === false ? "sent; ESPN hasn't shown it yet, it is read again" : "ESPN made it" };
}

async function sendSchedule(read: Read, recheck: Recheck, fa: StreamerPlayer, drop: number | null, day: number): Promise<Sent> {
  const x = read();
  if (!x) return CLOSED;
  const why = recheck(x);
  if (why) return { ok: false, message: why };
  const r = await x.schedulePickup(fa, drop, day);
  if (r === "ok") return { ok: true, message: `queued: it tries before ${dayLabel(x, day)}'s games, and the Week desk's pickups list shows how it goes` };
  // The server's message lands a render after the refusal.
  await new Promise((done) => setTimeout(done, 60));
  return { ok: false, message: read()?.scheduleError ?? "the pickup was refused" };
}

// ---------------------------------------------------------------------------
// Macros
// ---------------------------------------------------------------------------

function macroOf(x: WeekShellInput, m: MacroAsk, day: number | null): MacroAnswer {
  const d = day ?? x.todayDay ?? x.source.todayIndex;
  const label = d != null ? dayLabel(x, d) : "today";
  const mine = x.roster;
  switch (m.name) {
    case "opp": {
      const picks = x.source.opponents.flatMap((o): MacroPick[] => {
        const sp = shellOf(x, o.id, "opp");
        return sp ? [{ player: sp, note: [o.team, x.source.opp.name].filter(Boolean).join(" · ") }] : [];
      });
      return { picks, about: `${x.source.opp.name}'s roster` };
    }
    case "out": {
      if (d == null) return { error: "@out needs a day: cd into one" };
      // Whom the day's roster carries, as ESPN holds it (none read: today's roster stands for it).
      const carried = x.source.onRoster?.[d] ?? null;
      const picks = mine.flatMap((p): MacroPick[] => {
        if (carried && !carried.has(p.id)) return [];
        const g = p.games[d];
        const sp = shellOf(x, p.id, "roster");
        if (!sp || !g?.out) return [];
        return [{ player: sp, note: ["out", g.ruling?.reason ?? p.injury, g.opp].filter(Boolean).join(" · ") }];
      });
      return { picks, about: `your players ruled out for ${label}` };
    }
    case "idle":
    case "bench": {
      if (d == null) return { error: `${m.word} needs a day: cd into one` };
      const board = x.rawBoards[d];
      if (!board) return x.lineup.loading ? { loading: `reading ${label}'s lineup` } : { error: `${label}'s lineup can't be read` };
      const idle = m.name === "idle";
      const picks = board.players.flatMap((p): MacroPick[] => {
        const sp = shellOf(x, p.player_id, "roster");
        if (!sp) return [];
        const out = mine.find((r) => r.id === p.player_id)?.games[d]?.out ?? false;
        if (idle ? !isActiveSlot(p.lineup_slot_id) || p.has_game_today : p.lineup_slot_id !== BENCH_SLOT_ID || !p.has_game_today || out) return [];
        return [{ player: sp, note: idle ? `${slotName(p.lineup_slot_id)} · no game` : `BE · ${gameLabel(p, { compact: true, date: x.source.days[d]?.date, tz: x.tz })}` }];
      });
      return { picks, about: idle ? `your starters with no game ${label}` : `your bench players with a game ${label}` };
    }
    case "worst": {
      const droppable = mine.filter((p) => x.dropReason(p.id) == null);
      if (!droppable.length) return { error: "nobody on your roster can be dropped now" };
      const price = (p: SourcePlayer) => p.season ?? p.avg;
      const worst = [...droppable].sort((a, b) => price(a) - price(b))[0];
      const sp = shellOf(x, worst.id, "roster");
      if (!sp) return { error: "nobody on your roster can be dropped now" };
      const priced = worst.season != null ? `ROS ${num(worst.season)} a game` : `${num(worst.avg)} a game`;
      return { picks: [{ player: sp, note: `${priced}, lowest of the ${droppable.length} you can drop · not protected` }], about: "the engine's drop" };
    }
    case "fa": {
      if (!x.marketReady) return { loading: "reading free agents" };
      const from = day != null && x.schedulable(day) ? day : null;
      // The day he would count from, as his gain counts him: after today's first tip, tomorrow.
      const lands = from ?? x.addFrom;
      const ranked = x.streamers
        .slice(0, FA_POOL)
        .map((f) => ({ f, gain: x.faGain(f, NO_DROP, from) }))
        .sort((a, b) => b.gain - a.gain)
        .slice(0, m.n ?? 10);
      const picks = ranked.flatMap(({ f, gain }): MacroPick[] => {
        const sp = shellOf(x, f.player_id, "fa");
        if (!sp) return [];
        const games = lands == null ? f.games_remaining : f.game_days.filter((g) => g >= lands).length;
        const waivers = f.acquisition_status === "waivers" ? " · waivers" : "";
        return [{ player: sp, note: `${signed(gain)} · ${games} game${games === 1 ? "" : "s"} · ${f.team}${waivers}` }];
      });
      return { picks, about: `the top ${picks.length} free agents by what each adds to your week${from != null ? ` from ${label}` : ""}` };
    }
  }
  return { error: `no macro ${m.word}` };
}

