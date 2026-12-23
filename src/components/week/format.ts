import { localDateTime, localTip, localWeekdayTime, type ClockOpts } from "@/lib/local-time";

/** 1795 → "1,795.0"; null → "—". */
export function pts(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** +83 → "+83.0", −19 → "−19.0" (a real minus sign). */
export function signed(n: number): string {
  const abs = pts(Math.abs(n));
  if (Math.abs(n) < 0.05) return "0.0";
  return `${n > 0 ? "+" : "−"}${abs}`;
}

/** A lead in the race: "+12.5", "−3.0", "even". */
export function marginText(margin: number, digits: number = 1): string {
  if (Math.abs(margin) < 0.05) return "even";
  return `${margin > 0 ? "+" : "−"}${Math.abs(margin).toFixed(digits)}`;
}

/**
 * An ET tip ("19:30") as the viewer's clock, tight: "6:30P" in Central, "1:30A+1"
 * where it falls on the viewer's next day. `date` is the game's NBA date.
 */
export function tip(hhmm: string | null | undefined, date?: string | null, opts: Omit<ClockOpts, "compact"> = {}): string {
  return localTip(hhmm, date, { ...opts, compact: true });
}

/** "vs LAL" → "LAL", "@ LAL" → "@LAL". */
export function oppShort(opp: string | null | undefined): string {
  if (!opp) return "";
  return opp.replace(/^vs\s+/i, "").replace(/^@\s+/, "@");
}

/** "2026-11-10" → "11/10". */
export function monthDay(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${m}/${d}`;
}

/** "Nov 9 – 15" for a period. */
export function periodRange(first: string, last: string): string {
  const f = new Date(`${first}T12:00:00`);
  const l = new Date(`${last}T12:00:00`);
  const month = (d: Date) => d.toLocaleDateString("en-US", { month: "short" });
  const tail = month(f) === month(l) ? `${l.getDate()}` : `${month(l)} ${l.getDate()}`;
  return `${month(f)} ${f.getDate()} – ${tail}`;
}

const SUFFIXES = new Set(["JR", "JR.", "SR", "SR.", "II", "III", "IV", "V"]);

/** "Jalen Williams" → "J. Williams"; "Jaren Jackson Jr." → "J. Jackson" (suffixes dropped). */
export function shortName(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  while (parts.length > 2 && SUFFIXES.has(parts[parts.length - 1].toUpperCase())) parts.pop();
  if (parts.length < 2) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

/** An instant in the viewer's time: "Wed 7:00 PM" (with `label`, "Wed 7:00 PM CST"). */
export function weekdayTime(iso: string, opts: Pick<ClockOpts, "tz" | "label"> = {}): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  return localWeekdayTime(t, opts);
}

/**
 * An instant in the viewer's time, said so it can't be mistaken for this week's
 * day of the same name: "Wed 7:00 PM" within six days of now, else "Wed Oct 21, 7:00 PM".
 */
export function whenTime(iso: string, now: number = Date.now(), opts: Pick<ClockOpts, "tz" | "label"> = {}): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const days = Math.abs(t - now) / 86_400_000;
  if (days < 6) return localWeekdayTime(t, opts);
  return localDateTime(t, opts);
}
