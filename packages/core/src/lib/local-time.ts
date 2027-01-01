/**
 * Clock times in the viewer's own time zone.
 *
 * The NBA and ESPN keep Eastern time: a tip arrives as an ET wall time
 * ("19:30") on an NBA date, and the day boundaries stay Eastern on purpose
 * (the 6 AM ET game date in `nba-date.ts`, ESPN's 3 AM ET fantasy day that the
 * backend's scoring period carries). Those rules, and every sort or comparison
 * on the ET strings, are left as they are. Only what is printed as a clock
 * time moves to the viewer's zone, through here.
 *
 * Every helper takes an optional `tz` (an IANA zone) so tests and
 * server-rendered text can pin one; left out, it is the browser's own.
 */

import { getTodayDate } from "@cv/core/lib/nba-date";

export const ET_ZONE = "America/New_York";

const MINUTE = 60_000;
const DAY = 86_400_000;

/**
 * The viewer's zone, as the browser reports it ("America/Chicago"). On the
 * server, which has no viewer, Eastern: what the desks printed before.
 */
export function viewerZone(): string {
  if (typeof window === "undefined") return ET_ZONE;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ET_ZONE;
  } catch {
    return ET_ZONE;
  }
}

// Building an Intl.DateTimeFormat is the slow part, and a week grid prints dozens of tips.
const formats = new Map<string, Intl.DateTimeFormat>();
function format(tz: string, kind: "wall" | "zone" | "generic"): Intl.DateTimeFormat {
  const key = `${kind}|${tz}`;
  let f = formats.get(key);
  if (!f) {
    f =
      kind === "wall"
        ? new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            hourCycle: "h23",
            weekday: "short",
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
        : new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: kind === "zone" ? "short" : "shortGeneric" });
    formats.set(key, f);
  }
  return f;
}

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
}

/** The wall clock in `tz` at `ms`. */
function wallAt(ms: number, tz: string): Wall {
  const p = Object.fromEntries(format(tz, "wall").formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    weekday: p.weekday,
  };
}

/** The ET wall clock at `ms`, read back as if it were UTC. */
function etWall(ms: number): number {
  const w = wallAt(ms, ET_ZONE);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HHMM_RE = /^(\d{1,2}):(\d{2})/;

/** A real calendar date ("2026-10-20", not "2026-02-30") as [y, m, d]; null otherwise. */
function readDate(date: string | null | undefined): [number, number, number] | null {
  const d = DATE_RE.exec(date ?? "");
  if (!d) return null;
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const back = new Date(Date.UTC(y, m - 1, day));
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === day ? [y, m, day] : null;
}

/** A wall clock ("19:30") as [h, m], null past 23:59. */
function readClock(hhmm: string | null | undefined): [number, number] | null {
  const t = HHMM_RE.exec(hhmm ?? "");
  if (!t) return null;
  const [h, m] = [Number(t[1]), Number(t[2])];
  return h <= 23 && m <= 59 ? [h, m] : null;
}

/** The instant of an ET wall time ("19:30") on a date ("2026-10-20"); null when either is unreadable. */
export function etInstant(date: string | null | undefined, hhmm: string | null | undefined): number | null {
  const d = readDate(date);
  const t = readClock(hhmm);
  if (!d || !t) return null;
  const wall = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1]);
  // ET is UTC−5 or UTC−4: guess the first, then correct by how far that instant's ET clock is off.
  const guess = wall + 5 * 60 * MINUTE;
  return guess + (wall - etWall(guess));
}

export interface ClockOpts {
  /** The zone to print in; the viewer's when left out. */
  tz?: string;
  /** The tight form for grid cells: "7:30P" instead of "7:30 PM". */
  compact?: boolean;
  /** Add the zone's short name: "7:30 PM CST". */
  label?: boolean;
}

function clock(hour: number, minute: number, compact: boolean | undefined): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, "0");
  return compact ? `${h}:${mm}${hour >= 12 ? "P" : "A"}` : `${h}:${mm} ${hour >= 12 ? "PM" : "AM"}`;
}

/** "GMT+5:30". A phone's engine says a bare "GMT" for a zone it has no letters for, so the offset comes from its clock. */
function gmtName(ms: number, tz: string): string {
  const w = wallAt(ms, tz);
  const off = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) - Math.floor(ms / MINUTE) * MINUTE;
  if (off === 0) return "GMT";
  const [h, m] = [Math.floor(Math.abs(off) / (60 * MINUTE)), (Math.abs(off) / MINUTE) % 60];
  return `GMT${off < 0 ? "-" : "+"}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

/** The zone's short name at `ms`: "CST", "PDT", "EST", "GMT+1". */
export function zoneName(ms: number = Date.now(), tz: string = viewerZone()): string {
  try {
    const part = format(tz, "zone")
      .formatToParts(new Date(ms))
      .find((p) => p.type === "timeZoneName");
    const name = part?.value ?? tz;
    return name === "GMT" ? gmtName(ms, tz) : name;
  } catch {
    return tz;
  }
}

function withLabel(text: string, ms: number, tz: string, label: boolean | undefined): string {
  return label ? `${text} ${zoneName(ms, tz)}` : text;
}

/** An instant as a clock in the viewer's zone: "7:30 PM" ("7:30P" compact). */
export function localClock(ms: number, opts: ClockOpts = {}): string {
  const tz = opts.tz ?? viewerZone();
  const w = wallAt(ms, tz);
  return withLabel(clock(w.hour, w.minute, opts.compact), ms, tz, opts.label);
}

/**
 * An ET tip ("19:30") on its NBA date, as the viewer's clock: "6:30 PM" in
 * Central, "6:30P" compact. Where the viewer's calendar has already moved to
 * the next day (a 7:30 PM ET tip is 1:30 AM in Paris), it says so: the long
 * form leads with the local weekday ("Wed 1:30 AM"), the compact one adds
 * "+1". Without a date it is read on today's NBA date, which only matters
 * across a daylight-saving change. Anything unreadable comes back as given.
 */
export function localTip(hhmm: string | null | undefined, date?: string | null, opts: ClockOpts = {}): string {
  if (!hhmm) return "";
  const day = readDate(date) ? date! : getTodayDate();
  const at = etInstant(day, hhmm);
  if (at == null) return hhmm;
  const tz = opts.tz ?? viewerZone();
  const w = wallAt(at, tz);
  const [y, m, d] = day.split("-").map(Number);
  const shift = Math.round((Date.UTC(w.year, w.month - 1, w.day) - Date.UTC(y, m - 1, d)) / DAY);
  let text = clock(w.hour, w.minute, opts.compact);
  if (shift !== 0) text = opts.compact ? `${text}${shift > 0 ? "+" : "−"}${Math.abs(shift)}` : `${w.weekday} ${text}`;
  return withLabel(text, at, tz, opts.label);
}

/**
 * A game's start as a lineup that may cover several days needs it: `localTip`, or with `weekday` the
 * viewer's own day before the clock ("Sun 12:00P"), where the lineup's date doesn't say the game's.
 */
export function localGameTime(hhmm: string | null | undefined, date: string | null | undefined, { weekday = false, ...opts }: ClockOpts & { weekday?: boolean } = {}): string {
  const at = weekday && readDate(date) ? etInstant(date, hhmm) : null;
  return at == null ? localTip(hhmm, date, opts) : localWeekdayTime(at, opts);
}

/** An instant with its local weekday: "Wed 7:00 PM". */
export function localWeekdayTime(ms: number, opts: ClockOpts = {}): string {
  const tz = opts.tz ?? viewerZone();
  const w = wallAt(ms, tz);
  return withLabel(`${w.weekday} ${clock(w.hour, w.minute, opts.compact)}`, ms, tz, opts.label);
}

/** How far ahead an instant's clock needs its weekday: past the night under way. */
const SAME_NIGHT = 20 * 60 * MINUTE;

/** An instant to come as its clock, with its weekday once it is further off than tonight: "7:30 PM", "Sun 12:00 PM". */
export function localClockAhead(ms: number, now: number, opts: ClockOpts = {}): string {
  return ms - now < SAME_NIGHT ? localClock(ms, opts) : localWeekdayTime(ms, opts);
}

/** An instant gone by as its clock, with its weekday once it was on another day than now: "2:04 PM", "Tue 9:41 PM". */
export function localClockBack(ms: number, now: number, opts: ClockOpts = {}): string {
  return localDate(ms, opts.tz) === localDate(now, opts.tz) ? localClock(ms, opts) : localWeekdayTime(ms, opts);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** An instant with its local date: "Wed Oct 21, 7:00 PM". */
export function localDateTime(ms: number, opts: ClockOpts = {}): string {
  const tz = opts.tz ?? viewerZone();
  const w = wallAt(ms, tz);
  return withLabel(`${w.weekday} ${MONTHS[w.month - 1]} ${w.day}, ${clock(w.hour, w.minute, opts.compact)}`, ms, tz, opts.label);
}

/** An instant's calendar date in the viewer's zone: "2026-11-05". */
export function localDate(ms: number, tz: string = viewerZone()): string {
  const w = wallAt(ms, tz);
  return `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
}

/** An instant as a 24-hour stamp for the developer desk: "Oct 7, 2026 18:41 CDT". */
export function localStamp(ms: number, tz: string = viewerZone()): string {
  const w = wallAt(ms, tz);
  const hh = String(w.hour).padStart(2, "0");
  const mm = String(w.minute).padStart(2, "0");
  return `${MONTHS[w.month - 1]} ${w.day}, ${w.year} ${hh}:${mm} ${zoneName(ms, tz)}`;
}

// The backend's own copy ("vs LAL · 7:30 PM") prints ET clocks with `%-I:%M %p`,
// sometimes followed by " ET"; this finds them.
const ET_CLOCK_RE = /\b(\d{1,2}):(\d{2}) ?(AM|PM)( ET\b)?/g;

/**
 * Text the backend wrote with ET clock times in it (a lineup move's "vs LAL ·
 * 7:30 PM", a daily action's detail), with each clock moved to the viewer's
 * zone: "vs LAL · 6:30 PM". `date` is the NBA date the times are on. A clock
 * the backend marked " ET" keeps a zone: the viewer's. Text without a clock
 * comes back unchanged.
 */
export function localizeEtClocks(text: string, date?: string | null, opts?: Omit<ClockOpts, "compact">): string;
export function localizeEtClocks(text: string | null | undefined, date?: string | null, opts?: Omit<ClockOpts, "compact">): string | null | undefined;
export function localizeEtClocks(text: string | null | undefined, date?: string | null, opts: Omit<ClockOpts, "compact"> = {}): string | null | undefined {
  if (!text) return text;
  return text.replace(ET_CLOCK_RE, (match, h: string, m: string, ampm: string, et: string | undefined) => {
    const hour = Number(h);
    if (hour < 1 || hour > 12) return match;
    const h24 = (hour % 12) + (ampm === "PM" ? 12 : 0);
    return localTip(`${String(h24).padStart(2, "0")}:${m}`, date, { ...opts, label: opts.label || !!et });
  });
}

// Dime's prose names Eastern times the way people write them: "7:30 PM ET", "7 pm ET",
// "7:30 p.m. Eastern", "19:30 ET". Only a clock marked Eastern moves; a bare one could be
// the user's own. A 24-hour clock counts only where it can't be a 12-hour one missing its
// PM ("19:30", "07:30"); "7:30 ET" or "10:30 ET" is left as written.
const PROSE_ET_RE =
  /\b(?:(\d{1,2})(?::([0-5]\d))?\s?([AaPp])\.?[Mm]\.?|(0\d|1[3-9]|2[0-3]):([0-5]\d))\s(?:ET|EST|EDT|Eastern)\b/g;

/** How many days either side of an answer's date a clock in it may be about: its week and the next. */
const PROSE_DAYS = 14;

/** The zone's name for a clock that holds all year, as Dime's "ET" does: "CT", "PT", "MST"; else "GMT+1". */
function proseZoneName(ms: number, tz: string): string {
  try {
    const part = format(tz, "generic")
      .formatToParts(new Date(ms))
      .find((p) => p.type === "timeZoneName");
    // Outside North America the generic name is a phrase ("France Time"): use the short one
    if (part && !/\s/.test(part.value)) return part.value;
  } catch {
    // an engine without shortGeneric
  }
  return zoneName(ms, tz);
}

const proseMemo = new Map<string, string | null>();

/**
 * An Eastern clock in Dime's prose as the viewer's own, or null to leave it as
 * written. Prose doesn't say which day a clock is on ("tomorrow", "Friday"), so
 * it moves only where the day can't change the answer: the viewer's clock for
 * it is the same on every day from two weeks before `day` to two weeks after
 * (no daylight-saving change between the zones), and on the same calendar day
 * (no weekday to guess). Otherwise Dime's "7:30 PM ET" is right as it stands.
 */
function proseClock(hhmm: string, day: string, tz: string): string | null {
  const key = `${tz}|${day}|${hhmm}`;
  const memo = proseMemo.get(key);
  if (memo !== undefined) return memo;
  const [y, m, d] = day.split("-").map(Number);
  let here: Wall | null = null;
  let at: number | null = null;
  let out: string | null = null;
  for (let k = -PROSE_DAYS; k <= PROSE_DAYS; k++) {
    const on = new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10);
    const ms = etInstant(on, hhmm);
    if (ms == null) break;
    const local = wallAt(ms, tz);
    const there = wallAt(ms, ET_ZONE);
    if (local.year !== there.year || local.month !== there.month || local.day !== there.day) break;
    if (here && (local.hour !== here.hour || local.minute !== here.minute)) break;
    here = local;
    if (k === 0) at = ms;
    if (k === PROSE_DAYS && at != null) {
      // A viewer on Eastern time reads it as written
      const [eh, em] = hhmm.split(":").map(Number);
      if (local.hour !== eh || local.minute !== em) out = `${clock(local.hour, local.minute, false)} ${proseZoneName(at, tz)}`;
    }
  }
  if (proseMemo.size >= 500) proseMemo.clear();
  proseMemo.set(key, out);
  return out;
}

// The same clock again without its zone ("... so be at the desk at 4:30"): with AM/PM anywhere, and without it
// only after a word that a time follows, so that a score, odds or what a quarter has left is never one
const PROSE_BARE_RE =
  /\b(?:(\d{1,2})(?::([0-5]\d))?\s?([AaPp])(?:[Mm]\b|\.[Mm]\b\.?)|((?:[Aa]t|[Bb]y|[Bb]efore|[Uu]ntil|[Tt]ill|[Aa]fter|[Aa]round|[Ff]rom|[Pp]ast)\s)(\d{1,2}):([0-5]\d))(?![:\d%]|\s?[AaPp]\.?[Mm]\b|\.?\s(?:left|remaining|to (?:go|play)|(?:in|of) (?:the|Q\d|\d?OT|overtime)|on the clock)\b|\.?\s\(?(?:[A-Z]{1,4}T|UTC|Eastern|Central|Mountain|Pacific|your|local)\b)/g;

// Both, for one pass over what Dime wrote: a clock that moved is never read again
const PROSE_CLOCK_RE = new RegExp(`${PROSE_ET_RE.source}|${PROSE_BARE_RE.source}`, "g");

// A moved clock with the reader's own beside it ("4:30 PM ET (3:30 CT)"), which now say the same
const PROSE_ECHO_RE =
  /\b((\d{1,2}:[0-5]\d) ([AP])M (\S+)) \((\d{1,2})(?::([0-5]\d))?(?:\s?([AaPp])\.?[Mm]\.?)?(?:\s([A-Za-z][A-Za-z ]*))?\)/g;

/** Whether `name`, as Dime wrote it, is the reader's zone: "CT", "CST" and "Central time" for CT, "your time"; not "CET". */
function readersZone(name: string, zone: string): boolean {
  if (name === zone || /^(your|local)\b/i.test(name)) return true;
  return /^[ECMP][SD]?T$/.test(zone) && /^(?:[ECMP][SD]?T|Eastern|Central|Mountain|Pacific)(?: time)?$/i.test(name) && name[0]!.toUpperCase() === zone[0];
}

/**
 * Dime's answer with each Eastern clock it names ("tips at 7:30 PM ET") moved
 * to the viewer's zone and labelled with it: "tips at 6:30 PM CT". Its tools
 * read the NBA's Eastern times, so that is what it writes; this is where the
 * reader's zone comes in. `date` is the NBA date the answer was written on
 * (today's when left out). A clock whose move would depend on which day it is
 * on stays as written: across a daylight-saving change between the zones, or
 * past the viewer's midnight (see `proseClock`). A viewer on Eastern time
 * reads the text as written.
 *
 * A clock that says no zone stays as written too, unless it repeats one that
 * moved: then it is the same time, and moves with it.
 */
export function localizeProseClocks(text: string, date?: string | null, opts: { tz?: string } = {}): string {
  if (!text) return text;
  const tz = opts.tz ?? viewerZone();
  const day = readDate(date) ? date! : getTodayDate();
  // Each Eastern clock as the reader's (null: it stays as written), by how it reads again: "4:30P", and "4:30",
  // which is null too where the text has it in both halves of the day
  const moved = new Map<string, string | null>();
  for (const [, h12, m12, ap, h24, m24] of text.matchAll(PROSE_ET_RE)) {
    if (h12 !== undefined && (Number(h12) < 1 || Number(h12) > 12)) continue;
    const hour = h12 !== undefined ? (Number(h12) % 12) + (ap!.toLowerCase() === "p" ? 12 : 0) : Number(h24);
    const mm = m12 ?? m24 ?? "00";
    const here = proseClock(`${String(hour).padStart(2, "0")}:${mm}`, day, tz);
    const bare = `${hour % 12 || 12}:${mm}`;
    moved.set(`${bare}${hour < 12 ? "A" : "P"}`, here);
    moved.set(bare, moved.has(bare) && moved.get(bare) !== here ? null : here);
  }
  if (!moved.size) return text;
  const again = (h: number, m: string | undefined, half = "") => moved.get(`${h}:${m ?? "00"}${half.toUpperCase()}`);
  return text
    .replace(PROSE_CLOCK_RE, (match: string, ...found: (string | undefined)[]) => {
      const [h12, m12, ap, h24, m24, h, m, apBare, word, hBare, mBare] = found;
      if (h12) return again(Number(h12), m12, ap) ?? match;
      if (h24) return again(Number(h24) % 12 || 12, m24, Number(h24) < 12 ? "A" : "P") ?? match;
      const here = h ? again(Number(h), m, apBare) : again(Number(hBare), mBare);
      if (!here) return match;
      // The last dot of "p.m." ends the sentence too, where one ends there
      const ends = match.endsWith(".") && /^(?:\s*$|\s+[A-Z])/.test(text.slice(Number(found[11]) + match.length));
      return `${word ?? ""}${here}${ends ? "." : ""}`;
    })
    .replace(PROSE_ECHO_RE, (match, moment: string, at: string, half: string, zone: string, h: string, m?: string, ap?: string, name?: string) => {
      const same = `${Number(h)}:${m ?? "00"}` === at && (!ap || ap.toUpperCase() === half);
      return same && (!name || readersZone(name, zone)) ? moment : match;
    });
}
