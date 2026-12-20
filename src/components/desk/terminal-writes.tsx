"use client";

/*
 * The terminal's writes (step 2): `swap`, `start`, `bench`, `add`, `drop`, and the macros that name
 * players for them. A write prints what it will do, then asks `Send to ESPN? [y/N]` on the line
 * below: `y` sends, anything else (Enter alone too) sends nothing. `-y` / `--yes` sends without
 * asking, `--dry` only prints. Never the Week desk's tray (James, 2026-12-20).
 */

import { useEffect, useState, type ReactNode } from "react";
import { MACROS, parseMacro, placeOf, type Macro, type ShellPlayer } from "@/lib/terminal";
import { nameOne, parseWriteLine, splitNames, type Segment, type WriteFlags, type WriteLine } from "@/lib/terminal-writes";
import { B, D, Dn, Err, L, Mid, Tbl, Up } from "./terminal-pieces";
import { PlayerName } from "./terminal-name";
import {
  currentContext,
  useTerminal,
  type MacroAnswer,
  type TerminalContext,
  type TerminalWrites,
  type WriteAnswer,
  type WriteResult,
} from "./useTerminal";
import type { Command, Shell } from "./terminal-commands";

// ---------------------------------------------------------------------------
// Where a write lands: the cwd's team and day
// ---------------------------------------------------------------------------

/** The day the cwd names for a write (null: the week as a whole), or why it can't write from here. */
function cwdDay(sh: Pick<Shell, "world" | "cwd" | "ctx">): { day: number | null } | { error: string } {
  const place = placeOf(sh.world, sh.cwd);
  if ("error" in place || (place.kind !== "team" && place.kind !== "day")) return { error: "cd into one of your teams first" };
  const writes = sh.ctx?.writes;
  if (!writes || sh.ctx?.week?.teamId !== place.team.id) {
    return { error: sh.ctx?.week ? "this week can't be changed from here" : `${place.team.slug}'s week isn't open: cd ${place.team.slug} first` };
  }
  return { day: place.kind === "day" ? place.day?.index ?? null : null };
}

// ---------------------------------------------------------------------------
// Naming players: names, quoted names and macros
// ---------------------------------------------------------------------------

type Picked = { players: ShellPlayer[] } | { error: string; many?: ShellPlayer[] } | { loading: string };

const pool = (ctx: TerminalContext, where: ShellPlayer["where"]) => (ctx.players ?? []).filter((p) => p.where === where);

/** The one player a macro names, from `among`. */
function macroOne(ctx: TerminalContext, m: Macro, day: number | null, among: readonly ShellPlayer[], whose: string): Picked {
  if (!ctx.macro) return { error: `${m.word} needs a team's week` };
  const a = ctx.macro(m, day);
  if (!("picks" in a)) return a;
  const picks = a.picks.filter((p) => among.some((x) => x.espnId === p.player.espnId));
  if (!picks.length) return { error: a.picks.length ? `${m.word} names no ${whose}` : `${m.word} names nobody: ${a.about}` };
  if (picks.length > 1) return { error: `${m.word} names ${picks.length} players: ⇥ walks them, or name one`, many: picks.map((p) => p.player) };
  return { players: [picks[0].player] };
}

/** `count` players from what the line names: one segment per player, or one run of words split in two. */
function pickFrom(ctx: TerminalContext, segs: Segment[], count: 1 | 2, among: readonly ShellPlayer[], whose: string, day: number | null): Picked {
  const n = count === 2 ? "two players" : "a player";
  if (!segs.length) return { error: `name ${n}` };
  if (count === 2 && segs.length === 1 && segs[0].kind === "words") return splitNames(segs[0].words, among, 2, whose);
  if (segs.length !== count) return { error: `name ${n}${count === 1 ? ", one only" : ""}` };
  const out: ShellPlayer[] = [];
  for (const seg of segs) {
    const r: Picked = seg.kind === "macro" ? macroOne(ctx, seg.macro, day, among, whose) : (() => {
      const one = nameOne(among, seg.words.join(" "), whose);
      return "player" in one ? { players: [one.player] } : one;
    })();
    if (!("players" in r)) return r;
    out.push(r.players[0]);
  }
  if (count === 2 && out[0].espnId === out[1].espnId) return { error: "name two different players" };
  return { players: out };
}

// ---------------------------------------------------------------------------
// One write: planned, asked, sent
// ---------------------------------------------------------------------------

/** What a write command hands its entry: how to plan it against the desk on screen. */
interface Job {
  cmd: string;
  flags: WriteFlags;
  teamId: number;
  plan: (ctx: TerminalContext, writes: TerminalWrites) => WriteAnswer | { error: string; many?: ShellPlayer[] };
}

let writeSeq = 0;

/** A write: the entry that plans it, asks, and prints how it went. */
function writeEntry(sh: Shell, cmd: string, words: string[], dropWord: boolean, plan: (ctx: TerminalContext, w: TerminalWrites, line: WriteLine, day: number | null) => ReturnType<Job["plan"]>) {
  const line = parseWriteLine(words, dropWord);
  if (line.unknown.length) {
    const u = line.unknown[0];
    return <Err cmd={cmd}>{u.startsWith("@") ? `no macro ${u}: macros lists them` : `no flag ${u}: the flags are -y, --yes and --dry`}</Err>;
  }
  const where = cwdDay(sh);
  if ("error" in where) return <Err cmd={cmd}>{where.error}</Err>;
  const job: Job = { cmd, flags: line.flags, teamId: sh.ctx!.writes!.teamId, plan: (ctx, w) => plan(ctx, w, line, where.day) };
  return <WriteFlow id={++writeSeq} job={job} />;
}

/** Make the write: its plan's send, timed; the entry prints what comes back. */
async function sendWrite(id: number) {
  const w = useTerminal.getState().writes[id];
  if (!w?.plan) return;
  const t0 = performance.now();
  let r: WriteResult;
  try {
    r = await w.plan.send();
  } catch (err) {
    r = { ok: false, message: err instanceof Error ? err.message : "the write failed" };
  }
  useTerminal.getState().setWrite(id, { phase: r.ok ? "sent" : "refused", message: r.message, ms: Math.round(performance.now() - t0) });
}

/** The line typed at a write's [y/N]: y (or yes) sends; anything else, Enter alone too, sends nothing. */
export function answerWrite(id: number, typed: string) {
  const s = useTerminal.getState();
  s.setAsk(null);
  const w = s.writes[id];
  if (!w) return;
  const answer = typed.trim();
  if (!["y", "yes"].includes(answer.toLowerCase())) {
    s.setWrite(id, { phase: "cancelled", answer });
    return;
  }
  // The plan was made on a desk that has to still be on screen to send it.
  if (currentContext(s.contexts)?.writes?.teamId !== w.teamId) {
    s.setWrite(id, { phase: "cancelled", answer, message: "the desk moved to another team" });
    return;
  }
  s.setWrite(id, { phase: "sending", answer });
  void sendWrite(id);
}

/**
 * A write's entry. It plans against the desk on screen until the plan is whole (the free agents
 * may still be loading), then keeps it: what it asks about is what it sends, or nothing.
 */
function WriteFlow({ id, job }: { id: number; job: Job }) {
  const ctx = useTerminal((s) => currentContext(s.contexts));
  const state = useTerminal((s) => s.writes[id]);
  const [errored, setErrored] = useState<{ error: string; many?: ShellPlayer[] } | null>(() => ERRORS.get(id) ?? null);
  const settled = state != null || errored != null;
  const busy = useTerminal((s) => Object.values(s.writes).some((w) => w.phase === "sending"));
  let answer: ReturnType<Job["plan"]> | null = null;
  if (!settled) {
    const w = ctx?.writes;
    if (!ctx || !w || w.teamId !== job.teamId) answer = { error: "the desk moved to another team: nothing planned" };
    else if (busy) answer = { error: "the last write is still going to ESPN: wait for it" };
    else answer = job.plan(ctx, w);
  }
  const loading = answer && "loading" in answer ? answer.loading : null;
  const market = ctx?.market;
  useEffect(() => {
    // The store entry, not `settled` from this render, says whether this already ran: an effect
    // run twice on one mount (React's dev Strict Mode) would otherwise send a -y write twice.
    if (settled || !answer || useTerminal.getState().writes[id]) return;
    if ("loading" in answer) {
      if (market && !market.ready) market.load();
      return;
    }
    const s = useTerminal.getState();
    // A plan that was loading can finish while another write waits at its y/N: that one keeps it.
    const waiting = !job.flags.dry && s.ask != null && s.ask !== id && s.writes[s.ask]?.phase === "ask";
    if ("error" in answer || waiting) {
      const failed = "error" in answer ? answer : { error: "another write is waiting for its y/N: answer it, then run this again" };
      ERRORS.set(id, failed);
      setErrored(failed);
      return;
    }
    if (job.flags.dry) s.setWrite(id, { plan: answer, phase: "dry", teamId: job.teamId });
    else if (job.flags.yes) {
      s.setWrite(id, { plan: answer, phase: "sending", answer: "-y", teamId: job.teamId });
      void sendWrite(id);
    } else {
      s.setWrite(id, { plan: answer, phase: "ask", teamId: job.teamId });
      s.setAsk(id);
    }
    // `answer` is planned afresh each render until the entry settles, so this runs until then.
  }, [settled, answer, job.flags.dry, job.flags.yes, job.teamId, id, market]);

  if (errored) return <Failed cmd={job.cmd} {...errored} />;
  if (!state) return loading ? <L><D>  {loading}…</D></L> : null;
  const { plan, phase } = state;
  const [team, ...rest] = plan.head.split(" · ");
  return (
    <>
      <L>
        {"  "}
        <B>{team}</B>
        <D>{rest.length ? ` · ${rest.join(" · ")}` : ""}</D>
      </L>
      {plan.rows}
      {plan.notes.map((n, i) => (
        <L key={i}>{n}</L>
      ))}
      {phase === "dry" ? (
        <L>
          <D>  --dry · nothing sent</D>
        </L>
      ) : phase === "ask" ? null : (
        <>
          <L>
            {"  Send to ESPN? "}
            <D>[y/N]</D> {state.answer}
          </L>
          <Outcome phase={phase} message={state.message} ms={state.ms} />
        </>
      )}
    </>
  );
}

/** Errors a write's entry settled on, kept for an entry drawn again (the pane reopened). */
const ERRORS = new Map<number, { error: string; many?: ShellPlayer[] }>();

function Failed({ cmd, error, many }: { cmd: string; error: string; many?: ShellPlayer[] }) {
  return (
    <>
      <Err cmd={cmd}>{error}</Err>
      {many?.length ? (
        <Tbl
          cols="max-content max-content"
          rows={many.slice(0, 8).map((p, i) => [p.name, <D key={i}>{[p.pos, p.team, p.where === "roster" ? "yours" : p.where === "opp" ? "theirs" : "free agent"].filter(Boolean).join(" · ")}</D>])}
        />
      ) : null}
    </>
  );
}

function Outcome({ phase, message, ms }: { phase: string; message?: string; ms?: number }) {
  const took = ms != null ? ` · ${(ms / 1000).toFixed(1)} s` : "";
  switch (phase) {
    case "sending":
      return <L><D>  sending…</D></L>;
    case "sent":
      return (
        <L>
          {"  "}
          <Up>✓ sent</Up>
          <D>
            {message ? ` · ${message}` : ""}
            {took}
          </D>
        </L>
      );
    case "refused":
      return (
        <L>
          {"  "}
          <Dn>✗ not made</Dn>
          <D>
            {message ? ` · ${message}` : ""}
            {took}
          </D>
        </L>
      );
    default:
      return (
        <L>
          <D>  not sent{message ? ` · ${message}` : ""}</D>
        </L>
      );
  }
}

// ---------------------------------------------------------------------------
// The commands
// ---------------------------------------------------------------------------

const roster = (ctx: TerminalContext) => pool(ctx, "roster");

const swap: Command = {
  name: "swap",
  arg: "roster",
  usage: "swap <player> <player> [-y | --dry]",
  note: "two of yours trade spots on the day (on the week: today)",
  run: (args, sh) =>
    writeEntry(sh, "swap", args, false, (ctx, w, line, day) => {
      const r = pickFrom(ctx, line.main, 2, roster(ctx), "player of yours", day);
      return "players" in r ? w.lineup({ kind: "swap", a: r.players[0], b: r.players[1] }, day) : r;
    }),
};

const start: Command = {
  name: "start",
  arg: "roster",
  usage: "start <player> [-y | --dry]",
  note: "a bench player into an open spot he can play",
  run: (args, sh) =>
    writeEntry(sh, "start", args, false, (ctx, w, line, day) => {
      const r = pickFrom(ctx, line.main, 1, roster(ctx), "player of yours", day);
      return "players" in r ? w.lineup({ kind: "start", p: r.players[0] }, day) : r;
    }),
};

const bench: Command = {
  name: "bench",
  arg: "roster",
  usage: "bench <player> [-y | --dry]",
  note: "a starter to the bench",
  run: (args, sh) =>
    writeEntry(sh, "bench", args, false, (ctx, w, line, day) => {
      const r = pickFrom(ctx, line.main, 1, roster(ctx), "player of yours", day);
      return "players" in r ? w.lineup({ kind: "bench", p: r.players[0] }, day) : r;
    }),
};

const add: Command = {
  name: "add",
  arg: "add",
  usage: "add <free agent> [drop <player>] [-y | --dry]",
  note: "pick up a free agent (on a later day: scheduled for it)",
  run: (args, sh) =>
    writeEntry(sh, "add", args, true, (ctx, w, line, day) => {
      const fas = pool(ctx, "fa");
      let fa = pickFrom(ctx, line.main, 1, fas, "free agent", day);
      // A name the pool doesn't hold may be in it once the free agents are read.
      if ("error" in fa && !fa.many && ctx.market && !ctx.market.ready) fa = { loading: "reading free agents" };
      if (!("players" in fa)) return fa;
      if (line.drop && !line.drop.length) return { error: "drop who? add <free agent> drop <player>" };
      let out: ShellPlayer | null = null;
      if (line.drop) {
        const r = pickFrom(ctx, line.drop, 1, roster(ctx), "player of yours", day);
        if (!("players" in r)) return r;
        out = r.players[0];
      }
      return w.add(fa.players[0], out, day);
    }),
};

const drop: Command = {
  name: "drop",
  arg: "roster",
  usage: "drop <player> [-y | --dry]",
  note: "let a player go, now",
  run: (args, sh) =>
    writeEntry(sh, "drop", args, false, (ctx, w, line, day) => {
      const r = pickFrom(ctx, line.main, 1, roster(ctx), "player of yours", day);
      return "players" in r ? w.drop(r.players[0]) : r;
    }),
};

const macros: Command = {
  name: "macros",
  arg: "none",
  usage: "macros",
  note: "the @words that name players for you",
  run: () => (
    <>
      <Tbl
        cols="max-content max-content max-content"
        rows={MACROS.map((m) => [
          <Mid key="m">{m.counted ? `@${m.name}:N` : `@${m.name}`}</Mid>,
          m.about,
          <D key="e">{m.example}</D>,
        ])}
      />
      <L>
        <D>  ⇥ on a macro walks the players it names · ls @out lists them · in a day&apos;s folder they read that day, on the week today</D>
      </L>
    </>
  ),
};

export const WRITE_COMMANDS: Command[] = [swap, start, bench, add, drop, macros];

// ---------------------------------------------------------------------------
// A macro's players, for ls, stats and Tab
// ---------------------------------------------------------------------------

/** The day the cwd names for a macro (null: the week as a whole, read as today). */
export function macroDay(sh: Pick<Shell, "world" | "cwd">): number | null {
  const place = placeOf(sh.world, sh.cwd);
  return !("error" in place) && place.kind === "day" ? place.day?.index ?? null : null;
}

/** What a macro names on the desk on screen; why it names nothing, where it can't. */
export function macroAnswer(ctx: TerminalContext | null, word: string, day: number | null): MacroAnswer {
  const m = parseMacro(word);
  if (!m) return { error: `no macro ${word}: macros lists them` };
  if (!ctx?.macro) return { error: `${m.word} needs a team's week: cd into one of your teams` };
  return ctx.macro(m, day);
}

/** The one player a macro names, for stats and open; null when it names more or none (the entry says). */
export function macroPlayer(ctx: TerminalContext | null, word: string, day: number | null): ShellPlayer | null {
  const a = macroAnswer(ctx, word, day);
  return "picks" in a && a.picks.length === 1 ? a.picks[0].player : null;
}

/** `ls @out`: a macro's players, kept as first listed. With `one`, a macro that names one player renders that instead. */
export function MacroList({ word, day, id, cmd = "ls", one }: { word: string; day: number | null; id: number; cmd?: string; one?: (p: ShellPlayer) => ReactNode }) {
  const ctx = useTerminal((s) => currentContext(s.contexts));
  const kept = LISTS.get(id);
  const answer = kept ?? macroAnswer(ctx, word, day);
  const market = ctx?.market;
  useEffect(() => {
    if (kept) return;
    if ("loading" in answer) {
      if (market && !market.ready) market.load();
    } else LISTS.set(id, answer);
  });
  if ("loading" in answer) return <L><D>  {answer.loading}…</D></L>;
  if ("error" in answer) return <Err cmd={cmd}>{answer.error}</Err>;
  // stats and open on a macro still loading: run once it names one player.
  if (one && answer.picks.length === 1) return <>{one(answer.picks[0].player)}</>;
  if (!answer.picks.length) return <L><D>  {word} names nobody: {answer.about}</D></L>;
  return (
    <>
      <L>
        <D>  {word} · {answer.about}</D>
      </L>
      <Tbl
        cols="2ch max-content max-content"
        rows={answer.picks.map((p, i) => [
          <D key="i">{i + 1}</D>,
          <PlayerName key="n" name={p.player.name} nbaId={p.player.nbaId} espnId={p.player.espnId} />,
          <D key="w">{p.note}</D>,
        ])}
      />
    </>
  );
}

const LISTS = new Map<number, MacroAnswer>();
let listSeq = 0;
export const nextListId = () => ++listSeq;
