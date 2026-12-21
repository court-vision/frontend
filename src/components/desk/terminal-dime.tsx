"use client";

/*
 * `dime` (step 2b): asks Dime from wherever the terminal is and prints the answer in the pane, a
 * line for each lookup as it runs, then the answer as it is written. The chat is an AI desk
 * conversation pinned to the cwd's team, so it is saved there; `dime -c` follows up in the last chat
 * from the same place. ⌃C stops reading: the server runs a turn to its end whatever the page does,
 * so the answer still lands on the AI desk. The rules live in lib/terminal-dime.ts.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { weekdayTime } from "@/components/week/format";
import { aiMessage } from "@/hooks/useAi";
import { useViewerZone } from "@/hooks/useViewerZone";
import { apiClient } from "@/lib/api";
import { toApiError } from "@/lib/api-error";
import { StreamCut, streamTurn } from "@/lib/ai-stream";
import type { GetTokenFn } from "@/lib/http";
import { pathText, placeOf, type ShellDay } from "@/lib/terminal";
import {
  askDime,
  dimeCost,
  dimeDemo,
  dimeEvent,
  dimeKey,
  dimeLive,
  dimeParagraphs,
  dimePlace,
  dimeSpans,
  dimeTable,
  newDimeRun,
  parseDime,
  type DimeItem,
  type DimeRun,
} from "@/lib/terminal-dime";
import type { AiAskBlock, AiBlock, AiChart, AiPlace, AiProposal, AiTable } from "@/types/ai";
import { AI_DESK } from "./routes";
import { Acc, B, D, Dn, Err, L, Mid, Tbl, V } from "./terminal-pieces";
import { useTerminal } from "./useTerminal";
import type { Command, Shell } from "./terminal-commands";
import t from "./terminal.module.css";

/** What `dime` asks as: the account signed in, and a way to read the AI desk again after an answer. */
export interface DimeAuth {
  getToken: GetTokenFn;
  userId: string | null;
  /** The answer is in: the AI desk's list, that chat and the month's spend are read again. */
  settle: (conversationId: number | null) => void;
}

// ---------------------------------------------------------------------------
// Running one: the requests, outside React, so closing the pane or moving desks leaves it running
// ---------------------------------------------------------------------------

/** The streams being read, by run id: ⌃C aborts them. */
const reading = new Map<number, AbortController>();
let runSeq = 0;

/** Whether an answer is streaming into the pane now (⌃C on an empty line stops reading it). */
export function dimeReading(): boolean {
  return reading.size > 0;
}

/** ⌃C: stops reading every answer streaming in. The server finishes each and saves it on the AI desk. */
export function stopDime(): boolean {
  if (!reading.size) return false;
  const set = useTerminal.getState().setDime;
  for (const [id, controller] of reading) {
    controller.abort();
    set(id, (r) => ({ ...r, phase: "stopped", status: null }));
  }
  reading.clear();
  return true;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("stopped", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("stopped", "AbortError"));
    });
  });
}

interface Ask {
  question: string;
  follow: boolean;
  teamId: number | null;
  place: string;
  demo: { roster: Array<{ name: string; team: string | null; pos: string | null }>; label: string } | null;
  auth: DimeAuth | null;
}

async function runDime(id: number, ask: Ask): Promise<void> {
  const controller = new AbortController();
  reading.set(id, controller);
  const update = (fn: (r: DimeRun) => DimeRun) => useTerminal.getState().setDime(id, fn);
  try {
    if (ask.demo) {
      for (const beat of dimeDemo(ask.demo.label, ask.demo.roster)) {
        await sleep(beat.after, controller.signal);
        update((r) => dimeEvent(r, beat.event));
      }
      return;
    }
    const auth = ask.auth;
    if (!auth?.userId) {
      update((r) => ({ ...r, phase: "failed", status: null, error: { code: "AUTH", message: "sign in to ask Dime" } }));
      return;
    }
    const key = dimeKey(auth.userId, ask.teamId);
    const chat = await askDime(
      ask,
      {
        last: () => useTerminal.getState().dimeLast[key] ?? null,
        remember: (conversationId) => useTerminal.getState().setDimeLast(key, conversationId),
        create: async () => (await apiClient.createAiConversation(auth.getToken, ask.teamId)).id,
        stream: (conversationId, onEvent, signal, hooks) =>
          streamTurn(auth.getToken, apiClient.aiTurnUrl(conversationId), ask.question, onEvent, signal, { place: ask.place, ...hooks }),
        update,
        failure: (err) => {
          const e = toApiError(err);
          return { cut: err instanceof StreamCut, code: e.code ?? "ERROR", message: aiMessage(e) };
        },
      },
      controller.signal
    );
    auth.settle(chat);
  } catch {
    // The demo's beats stopped by ⌃C: its line says so
  } finally {
    reading.delete(id);
  }
}

// ---------------------------------------------------------------------------
// The command
// ---------------------------------------------------------------------------

/** The team the cwd is in, for the chat's "my team", and the day folder it is in. */
function cwdPlace(sh: Pick<Shell, "world" | "cwd">): { team: number | null; day: ShellDay | null } {
  const place = placeOf(sh.world, sh.cwd);
  if ("error" in place || (place.kind !== "team" && place.kind !== "day")) return { team: null, day: null };
  return { team: place.team.id, day: place.kind === "day" ? place.day : null };
}

export const dime: Command = {
  name: "dime",
  arg: "none",
  usage: 'dime [-c] "question"',
  note: "ask Dime about where the prompt is (and the page behind it); -c follows up",
  run: (_args, sh, rest) => {
    const parsed = parseDime(rest);
    if ("error" in parsed) return <Err cmd="dime">{parsed.error}</Err>;
    const cwd = pathText(sh.cwd);
    const at = cwdPlace(sh);
    // What the terminal read of the cwd's team, when it has (it may still be reading)
    const read = sh.ctx && sh.ctx.teamId === at.team && !sh.ctx.failed ? sh.ctx : null;
    const label = read?.label ? `${cwd} · ${read.label}` : cwd;
    const demo = sh.demo;
    const id = ++runSeq;
    useTerminal.getState().setDime(id, newDimeRun({ question: parsed.question, follow: parsed.follow, label, demo }));
    void runDime(id, {
      question: parsed.question,
      follow: parsed.follow,
      teamId: demo ? null : at.team,
      place: dimePlace({ cwd, here: read?.dime?.(at.day) ?? undefined, page: sh.page ? sh.page.dime ?? sh.page.label : undefined }),
      demo: demo ? { label, roster: (read?.players ?? []).filter((p) => p.where === "roster") } : null,
      auth: sh.ai ?? null,
    });
    return <DimeOut id={id} />;
  },
};

// ---------------------------------------------------------------------------
// What it prints
// ---------------------------------------------------------------------------

/**
 * A link to the chat on the AI desk (the desk itself while there is no chat yet). On the AI desk
 * itself a plain link: the desk reads its address when it opens, so it has to open again.
 */
function Desk({ run, children }: { run: DimeRun; children: React.ReactNode }) {
  const pathname = usePathname();
  if (run.demo) return <>{children}</>;
  const href = run.conversationId != null ? `${AI_DESK}?c=${run.conversationId}` : AI_DESK;
  return pathname === AI_DESK ? (
    <a href={href} className={t.who}>
      {children}
    </a>
  ) : (
    <Link href={href} className={t.who}>
      {children}
    </Link>
  );
}

/** One answer: what it reads, a line per lookup, the answer, and how it ended. */
export function DimeOut({ id }: { id: number }) {
  const run = useTerminal((s) => s.dime[id]);
  if (!run) return null;
  const live = dimeLive(run);
  const last = run.items[run.items.length - 1];
  return (
    <div className={t.dime}>
      <L>
        <Acc>●</Acc> <B>Dime</B>
        <D> {run.follow ? "follows up ·" : "reads"} {run.label}</D>
      </L>
      {run.note ? (
        <L>
          <D>  {run.note}</D>
        </L>
      ) : null}
      {run.items.map((item, i) => (
        <Item key={i} item={item} live={live && i === run.items.length - 1 && run.status != null} writing={live && i === run.items.length - 1} />
      ))}
      {live && run.status != null && last?.kind !== "tool" ? (
        <L>
          <span className={t.pulse}>  ◌</span> <D>{run.status}</D>
        </L>
      ) : null}
      {run.error ? (
        <L>
          <Dn>  ✗</Dn> {run.error.message}
        </L>
      ) : null}
      <Foot run={run} />
    </div>
  );
}

function Item({ item, live, writing }: { item: DimeItem; live: boolean; writing: boolean }) {
  switch (item.kind) {
    case "tool":
      return (
        <L>
          <D>  ⎿ </D>
          <span className={t.dimeTool}>{item.tool}</span>
          <D>{item.text}</D>
          {live ? <span className={t.pulse}> ●</span> : null}
        </L>
      );
    case "note":
      return (
        <L>
          <D>  · {item.text}</D>
        </L>
      );
    case "text":
      return <Answer text={item.text} cursor={writing} />;
    case "block":
      return <BlockLine block={item.block} />;
  }
}

/** The answer's prose: paragraphs that wrap, `code` and **bold** marked as a terminal marks them. */
function Answer({ text, cursor }: { text: string; cursor: boolean }) {
  const paras = dimeParagraphs(text);
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className={t.answer}>
          {dimeSpans(p).map((s, j) =>
            s.kind === "code" ? (
              <span key={j} className={t.code}>
                {s.text}
              </span>
            ) : s.kind === "bold" ? (
              <B key={j}>{s.text}</B>
            ) : (
              <span key={j}>{s.text}</span>
            )
          )}
          {cursor && i === paras.length - 1 ? <span className={`${t.block} ${t.dimeCursor}`}> </span> : null}
        </p>
      ))}
    </>
  );
}

function BlockLine({ block }: { block: AiBlock }) {
  switch (block.type) {
    case "table":
      return <TableBlock table={block as AiTable} />;
    case "chart":
      return (
        <L>
          <D>  ▤ </D>
          {(block as AiChart).title}
          <D> · a chart: see it on the AI desk</D>
        </L>
      );
    case "proposal":
      return <ProposalBlock chip={block as AiProposal} />;
    case "place":
      return <PlaceLine place={block as AiPlace} />;
    case "ask":
      return <AskLine ask={block as AiAskBlock} />;
    default:
      // A check-in's logged call: only check-ins write them
      return null;
  }
}

function TableBlock({ table }: { table: AiTable }) {
  const { head, rows, widths, more } = dimeTable(table);
  return (
    <>
      <L>
        <D>  ▦ </D>
        <Mid>{table.title}</Mid>
      </L>
      <Tbl cols={widths.map((w) => `${w}ch`).join(" ")} head={head} rows={rows} />
      {more > 0 ? (
        <L>
          <D>    … {more} more on the AI desk</D>
        </L>
      ) : null}
    </>
  );
}

const CHIP_STATE: Record<AiProposal["state"], string> = {
  proposed: "stage it on the AI desk",
  sent: "sent",
  dismissed: "dismissed",
  expired: "expired",
  shadow: "a review: not sent",
};

function ProposalBlock({ chip }: { chip: AiProposal }) {
  return (
    <>
      <L>
        <Acc>  ◆ </Acc>
        <B>{chip.summary}</B>
        <D> · {CHIP_STATE[chip.state]}</D>
      </L>
      {chip.reason ? (
        <p className={`${t.answer} ${t.dimeReason}`}>
          <D>{chip.reason}</D>
        </p>
      ) : null}
    </>
  );
}

// A path inside the app; anything else is shown without a link (as the AI desk's place block does)
const APP_PATH = /^\/(?!\/)[^\s\\]*$/;

function PlaceLine({ place }: { place: AiPlace }) {
  return (
    <L>
      <D>  → </D>
      {APP_PATH.test(place.href) ? (
        <Link href={place.href} className={t.who}>
          {place.steps}
        </Link>
      ) : (
        place.steps
      )}
      {place.matches_build ? null : <D> · may have changed</D>}
    </L>
  );
}

function AskLine({ ask }: { ask: AiAskBlock }) {
  const tz = useViewerZone();
  return (
    <L>
      <D>  ⏲ </D>
      {ask.what}
      <D>
        {" "}
        · {ask.state === "pending" ? "saved for" : ask.state} {weekdayTime(ask.due_at, { tz, label: true })}
      </D>
    </L>
  );
}

/** How the run ended, or the key that stops it. */
function Foot({ run }: { run: DimeRun }) {
  switch (run.phase) {
    case "starting":
    case "streaming":
      return (
        <L>
          <D>{run.demo ? "  ⌃C stops" : "  ⌃C stops reading · the answer is saved on the AI desk either way"}</D>
        </L>
      );
    case "stopped":
      return run.demo || !run.asked ? (
        <L>
          <D>{run.demo ? "  ^C · stopped" : "  ^C · stopped before asking: nothing was sent"}</D>
        </L>
      ) : !run.taken ? (
        <L>
          <D>  ^C · stopped as the question went: if Dime got it, the answer lands on the </D>
          <Desk run={run}>AI desk</Desk>
        </L>
      ) : (
        <L>
          <D>  ^C · stopped reading: Dime still finishes this answer and saves it on the </D>
          <Desk run={run}>AI desk</Desk>
        </L>
      );
    case "cut":
      return (
        <L>
          <D>  the stream dropped: Dime finishes this answer and saves it on the </D>
          <Desk run={run}>AI desk</Desk>
        </L>
      );
    case "failed":
      return run.conversationId != null && run.done ? (
        <L>
          <D>  saved on the </D>
          <Desk run={run}>AI desk</Desk>
          <D> · {dimeCost(run.done)}</D>
        </L>
      ) : null;
    case "done":
      return run.demo ? (
        <L>
          <D>  demo: a sample of how Dime answers here · sign in to ask it about your own teams</D>
        </L>
      ) : (
        <L>
          <D>  </D>
          <V>dime -c</V>
          <D> follows up · saved on the </D>
          <Desk run={run}>AI desk</Desk>
          {run.done ? <D> · {dimeCost(run.done)}</D> : null}
        </L>
      );
  }
}
