/**
 * The AI desk's turn stream: `POST /v1/internal/ai/conversations/{id}/turns`
 * answers with server-sent events (backend api/v1/internal/ai.py):
 *
 * - `status` `{text, kind, tool?}`: what the agent is doing (`tool` for a
 *   lookup, `note` for its own progress note, `step` for the start of each
 *   step after the first, when whatever the last status said is done);
 * - `text` `{delta}`: the answer's prose, as it is written;
 * - `block`: a table, chart or place in the app the server built from the agent's
 *   lookups, or a chip (a move the agent proposed and the server checked);
 * - `error` `{code, message}`: the turn failed;
 * - `done` `{turn_id, outcome, cost_usd, …}`: always last.
 *
 * Lines starting with `:` are keepalives. An error before the stream starts
 * (invite-only, busy, budget spent) is an ordinary JSON error response, thrown
 * as an `ApiError` like any other request's. Once the stream has started, the
 * server runs the turn to the end whatever happens to the stream: a stream cut
 * short is a `StreamCut`, and the turn is followed from its conversation
 * (lib/ai-live.ts).
 *
 * Not `fetchJson`: it reads the whole body and times out at 15 s, while a turn
 * streams for as long as the agent works (the server bounds it at 150 s).
 */
import { ApiError } from "./api-error";
import { CORRELATION_HEADER, type GetTokenFn } from "./http";
import type { AiBlock } from "@/types/ai";

export type AiStreamEvent =
  | { event: "status"; data: { text: string; kind: "tool" | "note" | "step"; tool?: string } }
  | { event: "text"; data: { delta: string } }
  | { event: "block"; data: AiBlock }
  | { event: "error"; data: { code: string; message: string } }
  | { event: "done"; data: AiTurnDone };

export interface AiTurnDone {
  turn_id: number | null;
  outcome: string;
  cost_usd: number;
  model_calls: number;
  duration_ms: number;
  spend: { month_usd: number; cap_usd: number } | null;
}

const KNOWN = new Set(["status", "text", "block", "error", "done"]);

/**
 * The stream stopped after the server took the turn (a dropped connection, or a stream that
 * ended without `done`). The turn was not refused: it goes on on the server and is written there.
 */
export class StreamCut extends ApiError {
  constructor(cause: unknown) {
    super({
      message: cause instanceof Error && cause.message ? cause.message : "The answer's stream was cut before it finished",
      status: 0,
      kind: "network",
      cause,
    });
    this.name = "StreamCut";
  }
}

/** The commit this build is of, so CV AI reads the app map of the app the user
 * has open; a local build without one gets the newest map. A full SHA only: the
 * maps are stored under full ones, and the API refuses a short one. */
function buildSha(): string | undefined {
  const sha = process.env.NEXT_PUBLIC_BUILD_SHA ?? "";
  return /^[0-9a-f]{40}$/.test(sha) ? sha : undefined;
}

/**
 * Splits SSE text into events. Feed it chunks as they arrive; it returns the
 * events completed so far and keeps any partial one for the next chunk.
 * Unknown event names and unparseable data are dropped, never thrown.
 */
export class SseParser {
  private buffer = "";

  push(chunk: string): AiStreamEvent[] {
    // Normalised after joining: a chunk can end between the \r and the \n of one line end
    this.buffer = (this.buffer + chunk).replace(/\r\n/g, "\n");
    const out: AiStreamEvent[] = [];
    let end = this.buffer.indexOf("\n\n");
    while (end !== -1) {
      const raw = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 2);
      const event = parseEvent(raw);
      if (event) out.push(event);
      end = this.buffer.indexOf("\n\n");
    }
    return out;
  }
}

function parseEvent(raw: string): AiStreamEvent | null {
  let name = "message";
  const data: string[] = [];
  for (const line of raw.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") name = value;
    else if (field === "data") data.push(value);
  }
  if (!KNOWN.has(name) || data.length === 0) return null;
  try {
    return { event: name, data: JSON.parse(data.join("\n")) } as AiStreamEvent;
  } catch {
    return null;
  }
}

/**
 * Send one message and call `onEvent` for each event as it arrives. Resolves
 * once `done` has arrived. Throws `ApiError` for a refusal or a failed request
 * before the stream, and `StreamCut` for a stream that drops or ends without
 * `done` (the turn goes on on the server); a failure the server reports during
 * the turn arrives as an `error` event.
 */
export async function streamTurn(
  getToken: GetTokenFn,
  url: string,
  message: string,
  onEvent: (event: AiStreamEvent) => void,
  signal?: AbortSignal,
  more?: {
    /** Where in the app the user asked from (the terminal pane sends it): the turn's header carries it. */
    place?: string;
    /** As the request goes out, once the token is in hand (not when `signal` stopped it first). */
    onSend?: () => void;
    /** Once the server has taken the turn (it answered with the stream), before the first event. */
    onOpen?: () => void;
  }
): Promise<void> {
  const token = await getToken();
  if (!token) throw ApiError.auth();
  const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;
  const place = more?.place;
  let res: Response;
  if (!signal?.aborted) more?.onSend?.();
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(correlationId ? { [CORRELATION_HEADER]: correlationId } : {}),
      },
      body: JSON.stringify({ message, build: buildSha(), ...(place ? { place } : {}) }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw ApiError.network(err);
  }
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON: keep the text
    }
    throw ApiError.fromResponse(res, parsed, res.headers.get(CORRELATION_HEADER) ?? correlationId);
  }
  more?.onOpen?.();

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const parser = new SseParser();
  let finished = false;
  try {
    // Nothing comes after `done`: the turn is whole, and what the connection does next changes nothing
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const event of parser.push(value)) {
        if (finished) break;
        if (event.event === "done") finished = true;
        onEvent(event);
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new StreamCut(err);
  } finally {
    if (finished) void reader.cancel().catch(() => undefined);
    try {
      reader.releaseLock();
    } catch {
      // the outcome stands
    }
  }
  // The server always ends with `done`: a stream that stops short was cut off
  if (!finished) throw new StreamCut(new Error("The answer's stream ended before it finished"));
}
