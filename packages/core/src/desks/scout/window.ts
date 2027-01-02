/** The part of a season that a player's page or a team's looks at: its months, what it is called, and what a number did over it. */
import { daysBetween } from "@cv/core/lib/scout";
import { dayAt, dayIndex, spanDays, type Span } from "@cv/core/lib/scout-glance";
import { shortDay } from "./slate";

const monthWord = (month: "short" | "long") => new Intl.DateTimeFormat("en-US", { month, timeZone: "UTC" });
const [SHORT, LONG] = [monthWord("short"), monthWord("long")];
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** The last day of a day's month. */
const monthEnd = (iso: string): string => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0)).toISOString().slice(0, 10);

export interface Month {
  /** "2026-12". */
  key: string;
  /** "Dec". */
  label: string;
  /** "December". */
  name: string;
  /** Its days, counted from the first game: the first month starts there, and the last one ends today. */
  span: Span;
  games: number;
  /** How much of it the window has, by its games. */
  held: "all" | "some" | "none";
}

/** The months between the first game and today, and how much of each the span holds. */
export function monthsOf(logs: readonly { date: string }[], first: string, today: string, span: Span): Month[] {
  const last = spanDays(first, today) - 1;
  const months: Month[] = [];
  for (let start = 0, end = 0; start <= last; start = end + 1) {
    const day = dayAt(first, start);
    end = Math.min(last, dayIndex(first, monthEnd(day)));
    const key = day.slice(0, 7);
    const games = logs.filter((g) => g.date.startsWith(key)).map((g) => dayIndex(first, g.date));
    // A month without a game goes by its days
    const of = games.length ? games : Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const held = of.filter((i) => i >= span.start && i <= span.end).length;
    months.push({ key, label: SHORT.format(noon(day)), name: LONG.format(noon(day)), span: { start, end }, games: games.length, held: held === of.length ? "all" : held ? "some" : "none" });
  }
  return months;
}

/** "Dec 3–20", "Nov 28–Dec 5". */
const fromTo = (a: string, b: string): string => (a === b ? shortDay(a) : `${shortDay(a)}–${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : shortDay(b)}`);

/** How a span is called over its numbers ("Last 14 days"), and beside a change over it ("In 14 days"). */
export function windowWords(span: Span, first: string, today: string): { title: string; over: string } {
  const last = spanDays(first, today) - 1;
  const toToday = span.end >= last;
  const both = (say: string) => ({ title: say, over: say });
  if (span.start === 0 && toToday) return both("This season");
  const [from, to] = [dayAt(first, span.start), dayAt(first, span.end)];
  if (from.slice(0, 7) === to.slice(0, 7) && (span.start === 0 || from.endsWith("-01")) && (toToday || to === monthEnd(to))) {
    const name = LONG.format(noon(from));
    return { title: name, over: `In ${name}` };
  }
  if (!toToday) return both(fromTo(from, to));
  const days = last - span.start + 1;
  return days === 1 ? both("Today") : { title: `Last ${days} days`, over: `In ${days} days` };
}

/** A number that is stored once a day. */
export interface DayValue {
  day: string;
  /** Null where it was stored that day without him, as a board is that he isn't on. */
  value: number | null;
}

/**
 * What such a number did over a span: from the last one before its first day to the last one in it, so seven days through today
 * are counted from seven days ago. Some days are missing: one up to `slack` days off will do. `since` is the day it was counted
 * from where what is stored of him doesn't reach back to the span's start. Without him at its end there is no change to tell.
 * `days` is oldest first.
 */
export function movedOver(days: readonly DayValue[], { from, to }: { from: string; to: string }, slack = 7): { by: number; since: string | null } | null {
  const before = days.findLast((d) => d.day < from);
  const reaches = before?.value != null && daysBetween(before.day, from) <= slack;
  const base = reaches ? before : days.find((d) => d.day >= from && d.value != null);
  const end = days.findLast((d) => d.day <= to);
  if (base?.value == null || end?.value == null || end.day <= base.day || daysBetween(end.day, to) > slack) return null;
  // No "-0"
  return { by: Math.round((end.value - base.value) * 10) / 10 || 0, since: reaches ? null : base.day };
}

/** Where each game lies on the days of the span's slider, from 0 to 1. */
export const ticksOf = (games: readonly { date: string }[], today: string): number[] => {
  const days = spanDays(games[0]!.date, today);
  return games.map((g) => (days > 1 ? dayIndex(games[0]!.date, g.date) / (days - 1) : 0));
};

/** Why a window has no numbers: "No games in the last 7 days." */
export const noneIn = (name: string): string => `No games ${name === "Today" ? "today" : name.startsWith("Last") ? `in the ${name.toLowerCase()}` : /\d/.test(name) ? "in these days" : `in ${name}`}.`;
