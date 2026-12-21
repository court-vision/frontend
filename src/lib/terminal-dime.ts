/**
 * `dime` in the terminal (step 2b): a question to Dime from wherever the terminal is, answered in
 * the pane the way an agent answers in a terminal: a line for each lookup as it runs, then the answer
 * as it is written. The chat is an ordinary AI desk conversation, pinned to the cwd's team, so it is
 * saved there; `dime -c` asks the last chat from the same place a follow-up.
 *
 * The turn carries where it was asked from (`place`), so "this page" means the desk, team, day and
 * view on screen. Dime reads that place with its own tools: the terminal never hands it the page's
 * numbers, so every number in the answer still comes from a lookup.
 *
 * What runs it (the requests, the store, the pane's lines) is in components/desk/terminal-dime.tsx.
 */
import type { AiStreamEvent, AiTurnDone } from "./ai-stream";
import type { AiBlock, AiTable } from "@/types/ai";

/** The longest question the server takes (backend AGENT_MESSAGE_MAX). */
export const DIME_QUESTION_MAX = 2000;
/** The longest place the server takes (backend AGENT_PLACE_MAX), in characters. */
export const DIME_PLACE_MAX = 300;
/** Rows a table shows in the pane; the rest are on the AI desk. */
export const DIME_TABLE_ROWS = 12;

/** One line of a run, in the order it arrived. */
export type DimeItem =
  | { kind: "tool"; tool: string; text: string }
  | { kind: "note"; text: string }
  | { kind: "text"; text: string }
  | { kind: "block"; block: AiBlock };

export interface DimeRun {
  question: string;
  /** A follow-up in the last chat from here (`-c`). */
  follow: boolean;
  /** What the pane's head said it reads: "Week · Paint Beasts · Tue 11/10". */
  label: string;
  /** The demo's sample answer: nothing is sent. */
  demo: boolean;
  /** The chat it went to, once it has one. */
  conversationId: number | null;
  /**
   * `stopped`: ⌃C; the pane stopped reading, and the turn finishes on the server anyway.
   * `cut`: the stream dropped after the server took the turn, which finishes there too.
   */
  phase: "starting" | "streaming" | "done" | "failed" | "stopped" | "cut";
  items: DimeItem[];
  /** What Dime is doing now; null once it is writing or finished. */
  status: string | null;
  error: { code: string; message: string } | null;
  done: AiTurnDone | null;
  /** A line under the head, such as a follow-up that found no chat to follow. */
  note: string | null;
  /** The question went out (its request was sent); a ⌃C before this sent nothing. */
  asked: boolean;
  /** The server took the turn: from here on it finishes it, whatever the pane does. */
  taken: boolean;
}

export function newDimeRun(o: { question: string; follow: boolean; label: string; demo: boolean }): DimeRun {
  return { ...o, conversationId: null, phase: "starting", items: [], status: "Thinking", error: null, done: null, note: null, asked: false, taken: false };
}

/** Still answering: the pane shows what it is doing, and ⌃C stops reading it. */
export function dimeLive(run: DimeRun): boolean {
  return run.phase === "starting" || run.phase === "streaming";
}

/** The run after one more event from its stream. */
export function dimeEvent(run: DimeRun, e: AiStreamEvent): DimeRun {
  switch (e.event) {
    case "status": {
      const { text, kind, tool } = e.data;
      // A step's "Thinking" says only that the last lookup is done: no line of its own
      const item: DimeItem | null = kind === "tool" ? { kind: "tool", tool: tool ?? "lookup", text } : kind === "note" ? { kind: "note", text } : null;
      return { ...run, phase: "streaming", status: text, items: item ? [...run.items, item] : run.items };
    }
    case "text": {
      const items = [...run.items];
      const last = items[items.length - 1];
      if (last?.kind === "text") items[items.length - 1] = { kind: "text", text: last.text + e.data.delta };
      else items.push({ kind: "text", text: e.data.delta });
      return { ...run, phase: "streaming", status: null, items };
    }
    case "block":
      return { ...run, phase: "streaming", items: [...run.items, { kind: "block", block: e.data }] };
    case "error":
      return { ...run, error: e.data };
    case "done":
      return { ...run, status: null, done: e.data, phase: run.error || e.data.outcome !== "ok" ? "failed" : "done" };
  }
}

/** What asking reaches: the chat `-c` follows from here, the server, and the run's lines. */
export interface DimeIO {
  /** The last chat from this place, for `-c` (null: none). */
  last: () => number | null;
  /** The chat `-c` follows from here next; null forgets it. */
  remember: (conversationId: number | null) => void;
  /** A new AI desk conversation, pinned to the cwd's team. */
  create: () => Promise<number>;
  /**
   * One turn in it, each event as it arrives; throws as `streamTurn` throws. `onSend` runs as the
   * request goes out (not when ⌃C came first), `onOpen` once the server has taken the turn.
   */
  stream: (
    conversationId: number,
    onEvent: (e: AiStreamEvent) => void,
    signal: AbortSignal,
    hooks: { onSend: () => void; onOpen: () => void }
  ) => Promise<void>;
  update: (fn: (r: DimeRun) => DimeRun) => void;
  /** A failure's code and words, and whether it was the stream cut after the server took the turn. */
  failure: (err: unknown) => { cut: boolean; code: string; message: string };
}

/**
 * Asks Dime: a new chat (or the last from here, with `-c`), then the turn, its events into the run.
 * Resolves with the chat it used, once the answer is in, failed or stopped (an aborted `signal`:
 * the run's phase is the stopper's to set). Never throws.
 */
export async function askDime(o: { follow: boolean; question: string }, io: DimeIO, signal: AbortSignal): Promise<number | null> {
  let conversationId = o.follow ? io.last() : null;
  try {
    if (o.follow && conversationId == null) io.update((r) => ({ ...r, note: "no earlier chat from here, so this starts one" }));
    if (conversationId == null) conversationId = await io.create();
    const chat = conversationId;
    io.update((r) => ({ ...r, conversationId: chat }));
    // ⌃C before the question went: nothing was asked, and -c keeps following the chat it had
    if (signal.aborted) return chat;
    await io.stream(
      chat,
      (e) => {
        if (!signal.aborted) io.update((r) => dimeEvent(r, e));
      },
      signal,
      {
        onSend: () => io.update((r) => ({ ...r, asked: true })),
        // A chat becomes the one -c follows once it holds a question: a refused one never does
        onOpen: () => {
          io.remember(chat);
          io.update((r) => ({ ...r, taken: true }));
        },
      }
    );
  } catch (err) {
    if (signal.aborted) return conversationId;
    const f = io.failure(err);
    if (f.cut) {
      // The server took the turn and finishes it: it lands on the AI desk
      io.update((r) => ({ ...r, phase: "cut", status: null }));
      return conversationId;
    }
    let message = f.message;
    if (f.code === "AI_CONVERSATION_NOT_FOUND") {
      // Deleted on the AI desk: -c forgets it (unless a newer chat took its place meanwhile)
      if (io.last() === conversationId) io.remember(null);
      message = "that chat is gone (deleted on the AI desk): dime without -c starts a new one";
    }
    io.update((r) => ({ ...r, phase: "failed", status: null, error: { code: f.code, message } }));
  }
  return conversationId;
}

/** What `dime` was asked: a follow-up or a new chat, and the question without the shell's quotes. */
export function parseDime(rest: string): { follow: boolean; question: string } | { error: string } {
  let q = rest.trim();
  const flag = /^(-c|--continue)(?=\s|$)/.exec(q);
  const follow = flag != null;
  if (flag) q = q.slice(flag[0].length).trim();
  if (q.length >= 2 && (q[0] === '"' || q[0] === "'") && q[q.length - 1] === q[0]) q = q.slice(1, -1).trim();
  if (!q) return { error: follow ? "ask the follow-up: dime -c what about tomorrow" : "ask something: dime what is the page telling me" };
  if (Array.from(q).length > DIME_QUESTION_MAX) return { error: `that is longer than Dime reads (${DIME_QUESTION_MAX.toLocaleString("en-US")} characters)` };
  return { follow, question: q };
}

/**
 * Where the question was asked, for the turn's header: the terminal's cwd and what it reads there
 * (`here`: the team, week and day), then the page open behind it (what the page says of itself).
 * The cwd leads: "here" is where the terminal is (James, 2026-12-21). Cut at the server's limit by
 * characters, never inside one.
 */
export function dimePlace(o: { cwd: string; here?: string; page?: string }): string {
  const text = `the terminal pane at ${o.cwd}${o.here ? ` (${o.here})` : ""}${o.page ? `; the page behind it is ${o.page}` : ""}`.replace(/\s+/g, " ");
  const chars = Array.from(text);
  return chars.length > DIME_PLACE_MAX ? chars.slice(0, DIME_PLACE_MAX).join("") : text;
}

/** Which chat `dime -c` follows: the account's last from this team (or from `~`). */
export function dimeKey(userId: string | null, teamId: number | null): string {
  return `${userId ?? "nobody"}:${teamId ?? "~"}`;
}

/** The end of a run: what it cost and took, and the month so far. */
export function dimeCost(done: AiTurnDone): string {
  const parts = [`$${done.cost_usd.toFixed(done.cost_usd < 0.1 ? 3 : 2)}`, `${(done.duration_ms / 1000).toFixed(1)} s`];
  if (done.spend) parts.push(`$${done.spend.month_usd.toFixed(2)} of $${done.spend.cap_usd.toFixed(2)} this month`);
  return parts.join(" · ");
}

/** A piece of a line of the answer: plain, `code` (a command, a name) or **bold**. */
export type DimeSpan = { kind: "plain" | "code" | "bold"; text: string };

/** The answer's inline marks, as a terminal shows them; anything else stays as written. */
export function dimeSpans(text: string): DimeSpan[] {
  const out: DimeSpan[] = [];
  const re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ kind: "plain", text: text.slice(at, m.index) });
    out.push(m[1] != null ? { kind: "code", text: m[1] } : { kind: "bold", text: m[2] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: "plain", text: text.slice(at) });
  return out;
}

/** The answer's paragraphs (blank lines part them); a lone line break stays inside its paragraph. */
export function dimeParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^\n+|\s+$/g, ""))
    .filter((p) => p.length > 0);
}

function cellText(v: unknown): string {
  if (v == null || v === "") return "·";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  if (typeof v === "boolean") return v ? "yes" : "no";
  return typeof v === "string" ? v : JSON.stringify(v);
}

/**
 * A table as the pane's mono grid shows it: headings (">" right-aligns a column of numbers), the
 * first rows as text, each column's width in ch, and how many rows are left for the AI desk.
 */
export function dimeTable(table: AiTable, max = DIME_TABLE_ROWS): { head: string[]; rows: string[][]; widths: number[]; more: number } {
  const shown = table.rows.slice(0, max);
  const numeric = table.columns.map((_, i) => {
    const cells = shown.map((r) => r[i]).filter((v) => v != null && v !== "");
    return cells.length > 0 && cells.every((v) => typeof v === "number");
  });
  const rows = shown.map((r) => table.columns.map((_, i) => cellText(r[i])));
  const head = table.columns.map((c, i) => (numeric[i] ? `>${c.label}` : c.label));
  const widths = table.columns.map((c, i) => Math.min(28, Math.max(c.label.length, ...rows.map((r) => r[i].length))));
  return { head, rows, widths, more: Math.max(table.total_rows, table.rows.length) - shown.length };
}

/** One event of the demo's sample and how long after the last it comes (ms). */
export interface DemoBeat {
  after: number;
  event: AiStreamEvent;
}

/**
 * The demo's sample answer: the demo sends nothing, so it shows how a run reads (lookups, then the
 * answer as it is written) with no numbers in it, and the roster it would read as a table.
 */
export function dimeDemo(label: string, roster: Array<{ name: string; team: string | null; pos: string | null }>): DemoBeat[] {
  const beats: DemoBeat[] = [
    { after: 350, event: { event: "status", data: { text: "Reading your teams", kind: "tool", tool: "get_my_teams" } } },
    { after: 500, event: { event: "status", data: { text: "Reading your matchup", kind: "tool", tool: "get_matchup" } } },
    { after: 550, event: { event: "status", data: { text: "Reading projections", kind: "tool", tool: "get_projections" } } },
    { after: 450, event: { event: "status", data: { text: "Reading the schedule", kind: "tool", tool: "get_schedule" } } },
    { after: 600, event: { event: "status", data: { text: "Thinking", kind: "step" } } },
  ];
  const answer =
    `This is the demo, so this answer is a sample and nothing was sent. Signed in, Dime reads the place you asked from (here, ${label}) ` +
    "with lookups like the ones above, then answers in this pane: where the matchup stands, which nights you win and lose, and the moves worth making.\n\n" +
    "Its moves come as chips on the AI desk, where you stage them. `dime -c` asks a follow-up, and every chat is saved on the AI desk.";
  for (const word of answer.match(/\S+\s*/g) ?? []) beats.push({ after: 28, event: { event: "text", data: { delta: word } } });
  if (roster.length) {
    const rows = roster.slice(0, 5).map((p) => [p.name, p.team ?? "", p.pos ?? ""]);
    beats.push({
      after: 250,
      event: {
        event: "block",
        data: {
          type: "table",
          id: "t1",
          title: "The roster it would read (a sample table)",
          result_ids: [],
          tools: ["get_my_teams"],
          columns: [
            { key: "name", label: "Player" },
            { key: "team", label: "Team" },
            { key: "pos", label: "Pos" },
          ],
          rows,
          // The demo has no AI desk to send the rest to: the table is whole
          total_rows: rows.length,
        },
      },
    });
  }
  beats.push({
    after: 200,
    event: { event: "done", data: { turn_id: null, outcome: "ok", cost_usd: 0, model_calls: 0, duration_ms: 0, spend: null } },
  });
  return beats;
}
