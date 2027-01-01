import { QUIET, reasonWords } from "@cv/core/lib/ai-checkins";
import { ASK_STATE_LABEL, askClosedLine, askMoveLine, pausedLine, timelineRows } from "@cv/core/lib/ai-timeline";
import { addDays } from "@cv/core/lib/calendar-day";
import { localizeProseClocks } from "@cv/core/lib/local-time";
import { bareClock } from "@cv/core/desks/dime/chats";
import { offerOf } from "@cv/core/desks/dime/offer";
import type { AiAutomationName, AiAutopilotTeam, AiCheckinKind, AiProposalChip, AiTimeline, AiTimelineCall, AiTimelineCheckin } from "@cv/core/types/ai";

/** One line of Dime's day. */
export interface DayRow {
  key: string;
  at: number;
  /** `did`: a call it made. `quiet`: a look with nothing to do. `later`: still to come. `ask`: what the user asked for, still to come. */
  kind: "did" | "quiet" | "now" | "later" | "ask";
  title: string;
  sub: string | null;
  mark: { say: string; tone: "up" | "down" | "warn" | "text2" } | null;
  /** A move that waits for the user. */
  waits: AiProposalChip | null;
  face: { nbaId: number | null; name: string } | null;
  /** Where Dime wrote about it. */
  chat: number | null;
  /** What Cancel takes back. */
  askId: number | null;
}

const LOOK: Record<AiCheckinKind, string> = { morning: "Morning look", weekly: "The week ahead", pre_lock: "Last look", night: "How the night went", event: "News", ask: "You asked for this" };

const MARKS = { sent: { say: "Sent", tone: "up" }, blocked: { say: "Held back", tone: "warn" }, refused: { say: "Refused", tone: "down" }, failed: { say: "Didn't go through", tone: "down" } } as const;

/** The proposals of a day that Dime left for the user, or was stopped from sending: each may still wait. */
export const leftOf = (d: Pick<AiTimeline, "checkins"> | undefined): number[] => (d?.checkins ?? []).flatMap((c) => c.calls).filter((x) => x.call === "change" && x.proposal_id != null && x.action?.outcome !== "sent").map((x) => x.proposal_id!);

const NONE: ReadonlyMap<number, AiProposalChip> = new Map();

function callRow(c: AiTimelineCheckin, x: AiTimelineCall, chips: ReadonlyMap<number, AiProposalChip>, now: number, tz?: string): DayRow {
  const chip = x.proposal_id != null ? chips.get(x.proposal_id) : undefined;
  const offer = chip && x.call === "change" ? offerOf(chip, now, tz) : null;
  const waits = offer?.state === "proposed" && x.action?.outcome !== "sent" ? chip! : null;
  const came = x.result?.add ?? null;
  return {
    key: `d${x.decision_id}`,
    at: Date.parse(c.started_at),
    kind: x.call === "hold" ? "quiet" : "did",
    title: offer?.title ?? localizeProseClocks(x.summary, c.date, { tz }),
    sub: localizeProseClocks(x.reason, c.date, { tz }),
    // The user sent it since, or let it go: that is how it stands, whatever stopped Dime
    mark: x.call === "hold" || waits ? null : offer?.state === "sent" ? MARKS.sent : x.action ? MARKS[x.action.outcome] : { say: "Not sent", tone: "text2" },
    waits,
    face: offer?.face ?? (came?.name ? { nbaId: came.player_id ?? null, name: came.name } : null),
    chat: c.conversation_id,
    askId: null,
  };
}

/** A look that made no call: what it found, or why it didn't run. */
function quietRow(c: AiTimelineCheckin, tz?: string): DayRow {
  const why = reasonWords(c.reason);
  const base = { key: `c${c.checkin_id}`, at: Date.parse(c.started_at), kind: "quiet", mark: null, waits: null, face: null, chat: c.conversation_id, askId: null } as const;
  if (c.state === "running") return { ...base, title: "Looking now", sub: c.ask?.what ?? LOOK[c.kind] };
  if (c.reason === QUIET) return { ...base, title: "Nothing new", sub: "Nothing to decide" };
  if (c.state !== "done") return { ...base, title: c.state === "failed" ? "Didn't finish" : "Didn't look", sub: why && why[0]!.toUpperCase() + why.slice(1) };
  return { ...base, title: localizeProseClocks(c.title, c.date, { tz }), sub: c.ask?.what ?? LOOK[c.kind] };
}

export interface NowRow {
  running: boolean;
  /** "Looks again at 9:15". */
  say: string | null;
}

/** What Dime is at, and when it looks again. */
export function nowOf(team: AiAutopilotTeam | null | undefined, d: Pick<AiTimeline, "checkins"> | undefined, now: number, tz?: string): NowRow {
  const running = !!d?.checkins.some((c) => c.state === "running");
  const next = team?.next ? Date.parse(team.next.due_at) : null;
  return { running, say: running ? "Looking now" : (pausedLine(team) ?? (next != null && next > now ? `Looks again at ${bareClock(next, tz)}` : null)) };
}

/** A day of Dime's in the order it went: what it did and why, now, and what is still to come. */
export function dayRows(d: AiTimeline, { now, chips = NONE, tz }: { now: number; chips?: ReadonlyMap<number, AiProposalChip>; tz?: string }): DayRow[] {
  const lock = d.first_tip ? `Before the ${bareClock(Date.parse(d.first_tip), tz)} games lock` : "Before the games lock";
  const slot: Partial<Record<AiCheckinKind, string>> = { pre_lock: lock, night: "After the last game" };
  const later = { mark: null, waits: null, face: null, chat: null, askId: null };
  return timelineRows(d, now).flatMap((r): DayRow[] => {
    switch (r.kind) {
      case "checkin":
        return r.checkin.calls.length ? r.checkin.calls.map((x) => callRow(r.checkin, x, chips, now, tz)) : [quietRow(r.checkin, tz)];
      case "now":
        return [{ ...later, key: "now", at: r.at, kind: "now", title: "Now", sub: null }];
      case "ask": {
        const waiting = r.ask.state === "pending";
        const move = askMoveLine(r.ask);
        const says = move ? (move.lets ? "Its move waits for your OK in the chat" : "Dime sends its move then") : "You asked for this";
        // One that names a move opens the chat it was asked in, where the move is and whether Dime may send it
        return [{ ...later, key: `a${r.ask.ask_id}`, at: r.at, kind: waiting ? "ask" : "quiet", title: localizeProseClocks(r.ask.what, null, { tz }), sub: waiting ? says : (askClosedLine(r.ask) ?? ASK_STATE_LABEL[r.ask.state]), chat: move ? r.ask.asked_in : r.ask.conversation_id, askId: waiting ? r.ask.ask_id : null }];
      }
      case "upcoming":
        return [{ ...later, key: `s${r.slot.kind}${r.slot.due_at}`, at: r.at, kind: "later", title: LOOK[r.slot.kind], sub: slot[r.slot.kind] ?? null }];
      case "tip":
        return [];
    }
  });
}

/** The week that ends with today, a day each. */
export const daysTo = (today: string, count = 7): string[] => Array.from({ length: count }, (_, i) => addDays(today, i - count + 1));

/** "2 moves", "quiet". */
export function dayWord(d: Pick<AiTimeline, "checkins">): string {
  const sent = d.checkins.reduce((n, c) => n + c.sent, 0);
  return sent ? `${sent} ${sent === 1 ? "move" : "moves"}` : "quiet";
}

const MAY: Partial<Record<AiAutomationName, string>> = { lineup: "sets lineups", daily_actions: "adds and drops", lanes: "streams a spot", late_scratch: "answers late news" };

/** What it does on a team by itself, in a line: "Sets lineups, answers late news". */
export function mayLine(team: Pick<AiAutopilotTeam, "autopilot" | "rows"> | undefined): string {
  const at = (row: AiAutomationName) => team?.rows.find((r) => r.row === row)?.level;
  const does = (Object.keys(MAY) as AiAutomationName[]).filter((row) => at(row) === "ai").map((row) => MAY[row]!);
  if (!team || !(team.autopilot || does.length)) return "Nothing by itself";
  if (at("checkins") !== "ai") return "Paused";
  const line = team.autopilot ? "runs the whole team" : does.join(", ");
  return line[0]!.toUpperCase() + line.slice(1);
}

/** Under Dime's day in the sidebar: "2 moves sent, 1 waits for you". */
export function dayLine(d: Pick<AiTimeline, "checkins"> | undefined, waits: number): string | null {
  if (!d) return null;
  const sent = d.checkins.reduce((n, c) => n + c.sent, 0);
  const moves = `${sent || "No"} ${sent === 1 ? "move" : "moves"} sent`;
  return waits ? `${moves}, ${waits} ${waits === 1 ? "waits" : "wait"} for you` : `${moves} today`;
}
