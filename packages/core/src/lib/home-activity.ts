/**
 * A team's activity log in words: what was done on the team, and by what (the Home desk's
 * team page). The server sends rows it already keeps, merged by time (`GET /teams/{id}/activity`),
 * and the moves ESPN recorded that Court Vision didn't send (made on ESPN itself);
 * this turns each into a line: who did it, one sentence, and why when it didn't go through.
 *
 * Pure: the clocks and the day bands are the viewer's (`tz`), while a lineup or a pickup is for
 * a fantasy day (`nba_date`, ET), so a line names that day whenever it isn't the day it is filed
 * under ("Fri's lineup: ...", "... starting at UT on Fri").
 */
import type { ActivityBy, ActivityCheckin, ActivityEmail, ActivityEntry, ActivityEspn, ActivityMove, ActivityWrite } from "@cv/core/types/team-activity";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";
import { KIND_LABEL, QUIET, reasonWords } from "@cv/core/lib/ai-checkins";
import { eventLine } from "@cv/core/lib/lanes";
import { localDate, localizeProseClocks } from "@cv/core/lib/local-time";
import { pickupNote } from "@cv/core/lib/pickups";

export const WHO: Record<ActivityBy, string> = {
  you: "You",
  auto_lineup: "Auto-lineup",
  late_scratch: "Late scratches",
  daily_actions: "Daily actions",
  scheduled_pickup: "Scheduled pickup",
  stream_lane: "Stream lane",
  dime: "Dime",
  alerts: "Lineup alert",
  espn: "On ESPN",
};

/** done: it happened. quiet: it ran and changed nothing. warn: it didn't go through. down: it failed. */
export type ActivityTone = "done" | "quiet" | "warn" | "down";

export interface ActivityLine {
  id: string;
  at: number;
  by: ActivityBy;
  /** What did it: "Auto-lineup", "Stream lane · Anderson's spot". */
  who: string;
  tone: ActivityTone;
  say: string;
  /** A second, quieter sentence: why it didn't go through, or what else came of it. */
  why: string | null;
  /** Dime's: the check-in conversation that explains it. */
  conversationId: number | null;
}

export interface ActivityDay {
  /** The viewer's calendar date, "2026-11-19". */
  date: string;
  /** "Today · Thu 11/19", "Yesterday · Wed 11/18", "Tue 11/17". */
  label: string;
  lines: ActivityLine[];
}

// ---- small words

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_MS = 86_400_000;

function utcOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** "2026-11-19" → "Thu". */
export function dowOf(date: string): string {
  return DOW[new Date(utcOf(date)).getUTCDay()] ?? "";
}

const SUFFIXES = new Set(["JR", "JR.", "SR", "SR.", "II", "III", "IV", "V"]);

/** "Jayson Tatum" → "Tatum"; "Jaren Jackson Jr." → "Jackson"; one word stays as it is. */
export function surname(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  while (parts.length > 2 && SUFFIXES.has(parts[parts.length - 1].toUpperCase())) parts.pop();
  return parts.length < 2 ? name : parts.slice(1).join(" ");
}

/** "A", "A and B", "A, B and C", then "A, B and 2 more". */
export function listed(names: readonly string[], max = 3): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length > max) return `${names.slice(0, max - 1).join(", ")} and ${names.length - (max - 1)} more`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** How a line names a player: his surname, unless the log holds another player with the same one. */
export type Namer = (name: string) => string;

/**
 * The names a team's log goes by. Two players who share a surname (Keyonte and Kyshawn George on
 * one roster) each keep their full name, so "sat George" never leaves you guessing which.
 */
export function namerOf(entries: readonly ActivityEntry[] | null | undefined): Namer {
  const full = new Map<string, Set<string>>();
  const see = (name: string | null | undefined) => {
    if (!name) return;
    const key = surname(name);
    const have = full.get(key);
    if (have) have.add(name);
    else full.set(key, new Set([name]));
  };
  for (const e of entries ?? []) {
    for (const m of e.write?.moves ?? []) see(m.name);
    see(e.write?.trigger);
    see(e.pickup?.add.name);
    see(e.pickup?.drop?.name);
    for (const m of e.espn?.moves ?? []) see(m.name);
    see(e.spot);
  }
  return (name) => ((full.get(surname(name))?.size ?? 0) > 1 ? name : surname(name));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A sentence: its first letter capital, a full stop unless it already ends one. */
export function sentence(text: string): string {
  const t = text.trim();
  if (!t) return "";
  const head = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(head) ? head : `${head}.`;
}

/** Text a write stored when it was refused or failed, short enough for one line. */
function errorWords(error: string | null | undefined): string | null {
  if (!error) return null;
  if (error === "provider_auth_rejected") return "your ESPN connection was refused";
  const text = error.replace(/^(not_sent|verify_read_failed): /, "").trim();
  if (!text) return null;
  if (/^[A-Za-z]+(_[A-Za-z]+)+$/.test(text)) return text.replace(/_/g, " ").toLowerCase();
  const cut = text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text;
  // It follows a colon: a sentence's capital goes, a name's or ESPN's stays
  return /^[A-Z][a-z]+ [a-z]/.test(cut) ? cut[0].toLowerCase() + cut.slice(1) : cut;
}

// ---- a roster write

type Tense = "past" | "to";
const VERB: Record<"ir" | "back" | "start" | "sit" | "move" | "add" | "drop", Record<Tense, string>> = {
  ir: { past: "moved", to: "move" },
  back: { past: "brought", to: "bring" },
  start: { past: "started", to: "start" },
  sit: { past: "sat", to: "sit" },
  move: { past: "moved", to: "move" },
  add: { past: "added", to: "add" },
  drop: { past: "dropped", to: "drop" },
};

/** Why the planner sat him: "no game today" → "no game", an injury word in lower case. */
function sitNote(note: string | null | undefined): string | null {
  if (!note) return null;
  if (note === "no game today") return "no game";
  return /^[A-Za-z+ ]{1,14}$/.test(note) ? note.toLowerCase() : null;
}

function sitList(moves: readonly ActivityMove[], short: Namer): string {
  const notes = moves.map((m) => sitNote(m.note));
  const names = moves.map((m) => short(m.name));
  // One reason for all of them is said once
  if (notes[0] && notes.every((n) => n === notes[0])) return `${listed(names)} (${notes[0]})`;
  return listed(moves.map((_, i) => (notes[i] ? `${names[i]} (${notes[i]})` : names[i])));
}

const BENCH = "BE";

/**
 * Off the bench into a seat is a start and a seat to the bench is a sit, whatever role the row
 * stored: only the automations' planner writes one, so a lineup sent from the desk or by Dime
 * arrives with every move a "shift". The role decides only when a slot is missing.
 */
function isStart(m: ActivityMove): boolean {
  return m.from_slot && m.to_slot ? m.from_slot === BENCH && m.to_slot !== BENCH : m.action === "start";
}

function isSit(m: ActivityMove): boolean {
  return m.from_slot && m.to_slot ? m.to_slot === BENCH && m.from_slot !== BENCH : m.action === "bench";
}

/** A lineup's moves as clauses: IR first, then who starts and who sits; slot shuffles only when they are all there is. */
function lineupClauses(moves: readonly ActivityMove[], tense: Tense, short: Namer): string[] {
  const toIr = moves.filter((m) => m.to_slot === "IR");
  const fromIr = moves.filter((m) => m.from_slot === "IR" && m.to_slot !== "IR");
  const rest = moves.filter((m) => m.to_slot !== "IR" && m.from_slot !== "IR");
  const starts = rest.filter(isStart);
  const sits = rest.filter(isSit);
  const out: string[] = [];
  if (toIr.length) out.push(`${VERB.ir[tense]} ${listed(toIr.map((m) => short(m.name)))} to IR`);
  if (fromIr.length) out.push(`${VERB.back[tense]} ${listed(fromIr.map((m) => short(m.name)))} back from IR`);
  if (starts.length) out.push(`${VERB.start[tense]} ${listed(starts.map((m) => short(m.name)))}`);
  if (sits.length) out.push(`${VERB.sit[tense]} ${sitList(sits, short)}`);
  if (!out.length) {
    const shifts = rest.filter((m) => m.to_slot && m.to_slot !== m.from_slot);
    if (shifts.length) out.push(`${VERB.move[tense]} ${listed(shifts.map((m) => `${short(m.name)} to ${m.to_slot}`))}`);
  }
  return out;
}

function transactionClauses(moves: readonly ActivityMove[], tense: Tense): string[] {
  const adds = moves.filter((m) => m.action === "add").map((m) => m.name);
  const drops = moves.filter((m) => m.action === "drop").map((m) => m.name);
  if (adds.length === 1 && drops.length === 1) return [`${VERB.add[tense]} ${adds[0]} for ${drops[0]}`];
  const out: string[] = [];
  if (adds.length) out.push(`${VERB.add[tense]} ${listed(adds)}`);
  if (drops.length) out.push(`${VERB.drop[tense]} ${listed(drops)}`);
  return out;
}

function writeLine(e: ActivityEntry, w: ActivityWrite, filed: string, short: Namer): Pick<ActivityLine, "tone" | "say" | "why"> {
  const lineup = w.kind === "lineup";
  // A lineup is one fantasy day's: say which when it isn't the day the line is filed under
  const other = lineup && e.nba_date && e.nba_date !== filed ? `${dowOf(e.nba_date)}'s lineup` : null;
  const lead = (text: string) => sentence(other ? `${other}: ${text}` : text);
  if (w.status === "noop") {
    return { tone: "quiet", say: sentence(other ? `${other}: nothing to change` : lineup ? "Nothing to change in the lineup" : "Nothing to change"), why: null };
  }
  const tried = w.status === "rejected" || w.status === "failed";
  const clauses = lineup ? lineupClauses(w.moves, tried ? "to" : "past", short) : transactionClauses(w.moves, tried ? "to" : "past");
  if (tried) {
    const what = clauses.length ? `tried to ${clauses.join(" and ")}` : lineup ? "tried to set the lineup" : "tried a roster move";
    const words = errorWords(w.error);
    const why =
      w.error === "in_flight"
        ? "It never finished. Check the team in the Week desk."
        : w.status === "rejected"
          ? sentence(words ? `ESPN refused it: ${words}` : "ESPN refused it")
          : sentence(words ? `It failed: ${words}` : "It failed");
    return { tone: "down", say: lead(what), why };
  }
  const what = clauses.length ? clauses.join(", ") : lineup ? "set the lineup" : "made a roster move";
  const notes = [
    w.trigger ? `After ${short(w.trigger)}'s status changed.` : null,
    w.status === "applied_unverified" ? "ESPN hasn't confirmed it yet." : null,
    w.emailed ? "Emailed you the summary." : null,
  ].filter(Boolean);
  return { tone: "done", say: lead(what), why: notes.length ? notes.join(" ") : null };
}

// ---- a move made on ESPN itself

/**
 * A move ESPN recorded that Court Vision didn't send: made in ESPN's app or on its site. An add
 * and a drop read as a write's do, a waiver claim says it was one, and a lineup change names its
 * day when that isn't the day the line is filed under (a lineup set ahead).
 */
function espnLine(e: ActivityEntry, x: ActivityEspn, filed: string, short: Namer): Pick<ActivityLine, "tone" | "say" | "why"> {
  const roster = x.moves.filter((m) => m.action === "add" || m.action === "drop");
  const seats = x.moves.filter((m) => m.action !== "add" && m.action !== "drop");
  const adds = roster.filter((m) => m.action === "add").map((m) => m.name);
  const drops = roster.filter((m) => m.action === "drop").map((m) => m.name);
  const claim =
    adds.length === 1 && drops.length === 1
      ? [`claimed ${adds[0]} off waivers for ${drops[0]}`]
      : [adds.length ? `claimed ${listed(adds)} off waivers` : null, drops.length ? `dropped ${listed(drops)}` : null].flatMap((c) => c ?? []);
  // The day a lineup change is for, when that isn't the day the line is filed under. A lineup
  // change alone leads with it; beside an add or a drop (whose day is the line's own) it rides
  // on the lineup's part of the sentence.
  const ahead = seats.length && e.nba_date && e.nba_date !== filed ? dowOf(e.nba_date) : null;
  const seated = lineupClauses(seats, "past", short);
  // Beside an add or a drop the lineup's part is one clause, so its day has one place to go; a
  // lineup change whose seats ESPN didn't give is still said there, as it is on its own
  const lineup = seated.length ? seated.join(", ") : seats.length ? "changed the lineup" : null;
  const clauses = [
    ...(x.how === "waiver" ? claim : transactionClauses(roster, "past")),
    ...(roster.length && lineup ? [ahead ? `${lineup} for ${ahead}` : lineup] : seated),
  ];
  const other = ahead && !roster.length ? `${ahead}'s lineup` : null;
  const what = clauses.length ? clauses.join(", ") : seats.length ? "changed the lineup" : "made a roster move";
  return { tone: "done", say: sentence(other ? `${other}: ${what}` : what), why: null };
}

// ---- a scheduled pickup

function pickupLine(p: ScheduledPickup, filed: string): Pick<ActivityLine, "tone" | "say" | "why"> {
  // Protected after it was scheduled: made as an add only
  const kept = p.status === "executed" && p.reason === "drop_protected";
  const names = `${p.add.name}${p.drop && !kept ? ` for ${p.drop.name}` : ""}`;
  const note = pickupNote(p);
  const tail = note && note.includes(": ") ? sentence(note.slice(note.indexOf(": ") + 2)) : null;
  if (p.status === "executed") {
    const on = p.nba_date !== filed ? ` on ${dowOf(p.nba_date)}` : "";
    const seat = p.seated_slot ? `starting at ${p.seated_slot}${on}` : `on the bench${on}`;
    const made = p.reason === "claim_won" ? `Claimed ${p.add.name} off waivers${p.drop ? ` for ${p.drop.name}` : ""}` : `Added ${names}`;
    return { tone: "done", say: `${made}, ${seat}.`, why: kept ? "Nothing dropped: the player to drop is protected." : null };
  }
  if (p.status === "failed") return { tone: "down", say: `Couldn't add ${names}.`, why: tail };
  return { tone: "warn", say: `Didn't add ${names}.`, why: tail };
}

// ---- one of Dime's check-ins

function checkinLabel(c: ActivityCheckin): string {
  const label = KIND_LABEL[c.kind];
  return c.kind === "ask" || c.kind === "night" ? label : `${label} check-in`;
}

/**
 * A check-in's calls in words. A change counts as done only when Dime sent it. One it didn't
 * send is said as that, whether its row is below AI (a review) or the send was held or refused;
 * in an ask it is a chip left in the conversation.
 */
function checkinLine(c: ActivityCheckin): Pick<ActivityLine, "tone" | "say" | "why"> {
  const label = checkinLabel(c);
  const why = reasonWords(c.reason);
  if (c.state === "failed") return { tone: "down", say: `${label} failed.`, why: why ? sentence(why) : null };
  if (c.state === "missed") return { tone: "warn", say: `${label} missed.`, why: why ? sentence(why) : null };
  if (c.state === "skipped" && c.reason === QUIET) return { tone: "quiet", say: `${label}: nothing new to decide.`, why: null };
  if (c.state === "skipped") return { tone: "quiet", say: `${label} skipped.`, why: why ? sentence(why) : null };
  // The read lists a check-in once it ended; one still going is said as that, never as a count
  if (c.state === "running") return { tone: "quiet", say: `${label} is running.`, why: null };
  if (!c.decisions) return { tone: c.sent ? "done" : "quiet", say: c.sent ? `${label}: ${plural(c.sent, "move")} sent.` : `${label}: no calls logged.`, why: null };
  const unsent = Math.max(0, c.changes - c.sent);
  const waiting = !unsent ? null : `${plural(unsent, "change")} ${c.kind === "ask" ? "left for you to send" : "not sent"}`;
  const parts = [plural(c.decisions, "call"), c.sent ? `${plural(c.sent, "move")} sent` : null, waiting, !c.sent && !unsent ? "no changes" : null].filter(Boolean);
  return { tone: c.sent ? "done" : "quiet", say: `${label}: ${parts.join(", ")}.`, why: null };
}

// ---- an email that went out

function emailLine(e: ActivityEntry, m: ActivityEmail, filed: string): Pick<ActivityLine, "tone" | "say" | "why"> {
  const lineup = e.nba_date && e.nba_date !== filed ? `${dowOf(e.nba_date)}'s lineup` : "the lineup";
  if (m.type === "auto_lineup") {
    return { tone: "quiet", say: sentence(`Emailed you its summary of ${lineup}${m.moves ? `: ${plural(m.moves, "move")} made` : ""}`), why: null };
  }
  const refused = m.outcome === "rejected" || m.outcome === "failed";
  if (refused) {
    const words = errorWords(m.reason);
    return {
      tone: "down",
      say: sentence(`Emailed you: auto-lineup couldn't make ${m.moves ? plural(m.moves, "move") : "its moves"} in ${lineup}`),
      why: words ? sentence(words) : null,
    };
  }
  const found = [m.moves ? `${plural(m.moves, "move")} to make` : null, m.unfilled ? `${m.unfilled} with a game and no seat` : null].filter(Boolean);
  return { tone: found.length ? "warn" : "quiet", say: sentence(`Emailed you about ${lineup}${found.length ? `: ${found.join(", ")}` : ""}`), why: null };
}

// ---- the log

/** One entry as a line, or null when it carries nothing to word (a kind this build doesn't know). */
export function activityLine(e: ActivityEntry, tz: string, short: Namer = surname): ActivityLine | null {
  const at = Date.parse(e.at);
  if (Number.isNaN(at)) return null;
  const filed = localDate(at, tz);
  const spot = e.spot ? ` · ${short(e.spot)}'s spot` : "";
  let body: Pick<ActivityLine, "tone" | "say" | "why"> | null = null;
  let who = `${WHO[e.by] ?? "Court Vision"}${e.by === "stream_lane" ? spot : ""}`;
  if (e.kind === "write" && e.write) body = writeLine(e, e.write, filed, short);
  else if (e.kind === "pickup" && e.pickup) body = pickupLine(e.pickup, filed);
  else if (e.kind === "lane" && e.lane_event) {
    const a = e.lane_event.action;
    // The Week desk's own line for it, which leads with the day it was for ("Thu: kept ...");
    // under that day's band the day is already said
    const text = eventLine(e.lane_event, dowOf);
    const lead = e.nba_date === filed ? `${dowOf(e.nba_date)}: ` : null;
    body = {
      tone: a === "blocked" || a === "paused" ? "warn" : a === "keep" || a === "ended" ? "quiet" : "done",
      // A step Dime took carries its own sentence, written in Eastern clocks
      say: sentence(localizeProseClocks(lead && text.startsWith(lead) ? text.slice(lead.length) : text, e.nba_date, { tz })),
      why: null,
    };
  } else if (e.kind === "checkin" && e.checkin) {
    body = checkinLine(e.checkin);
    if (e.checkin.manual && e.checkin.kind !== "ask") who = `${who} · you ran it`;
  } else if (e.kind === "email" && e.email) body = emailLine(e, e.email, filed);
  else if (e.kind === "espn" && e.espn) body = espnLine(e, e.espn, filed, short);
  if (!body) return null;
  return { id: e.id, at, by: e.by, who, conversationId: e.conversation_id ?? null, ...body };
}

function dayLabel(date: string, today: string): string {
  const [, m, d] = date.split("-").map(Number);
  const plain = `${dowOf(date)} ${m}/${d}`;
  const back = Math.round((utcOf(today) - utcOf(date)) / DAY_MS);
  return back === 0 ? `Today · ${plain}` : back === 1 ? `Yesterday · ${plain}` : plain;
}

/**
 * The log by the viewer's calendar day, newest day first and newest line first within it.
 * `today` is the viewer's date ("2026-11-19"), which is all the bands' names depend on.
 */
export function activityDays(entries: readonly ActivityEntry[] | null | undefined, today: string, tz: string): ActivityDay[] {
  const days = new Map<string, ActivityLine[]>();
  const short = namerOf(entries);
  const lines = (entries ?? []).flatMap((e) => activityLine(e, tz, short) ?? []).sort((a, b) => b.at - a.at);
  for (const line of lines) {
    const date = localDate(line.at, tz);
    const have = days.get(date);
    if (have) have.push(line);
    else days.set(date, [line]);
  }
  return [...days].map(([date, of]) => ({ date, label: dayLabel(date, today), lines: of }));
}

/** How many days open with the section: the two newest that have anything. The rest wait behind one press. */
export const ACTIVITY_DAYS_OPEN = 2;

export function linesIn(days: readonly ActivityDay[]): number {
  return days.reduce((n, d) => n + d.lines.length, 0);
}
