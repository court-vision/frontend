import { localClock, localDate, localWeekdayTime } from "@cv/core/lib/local-time";
import { addDays, monthDay } from "@cv/core/lib/calendar-day";
import type { AiConversationSummary } from "@cv/core/types/ai";

export interface ChatRow {
  id: number;
  title: string;
  /** "8:52", "Tue", "Dec 27". */
  at: string;
  teamId: number | null;
}

/** A clock without its half of the day, where the rows' order says it. */
export const bareClock = (ms: number, tz?: string) => localClock(ms, { tz }).replace(/ [AP]M$/, "");

/** When something was, in as few letters as tell it: its clock today, its weekday this week, its date before that. */
export function agoWord(ms: number, now: number, tz?: string): string {
  const [day, today] = [localDate(ms, tz), localDate(now, tz)];
  if (day === today) return bareClock(ms, tz);
  return day > addDays(today, -7) ? localWeekdayTime(ms, { tz }).split(" ")[0]! : monthDay(day);
}

/**
 * The past chats, newest first. Dime's own looks at a team are on its day, not here, and a chat whose first question was
 * refused has nothing in it: it is here only while it is open.
 */
export function chatRows(list: readonly AiConversationSummary[], { find = "", open = null, now = Date.now(), tz }: { find?: string; open?: number | null; now?: number; tz?: string } = {}): ChatRow[] {
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((c) => c.kind !== "checkin" && (c.turns > 0 || c.id === open))
    .map((c) => ({ id: c.id, title: c.title?.trim() || "New chat", at: Date.parse(c.updated_at), teamId: c.team_id }))
    .filter((c) => words.every((w) => c.title.toLowerCase().includes(w)))
    .sort((a, b) => b.at - a.at || b.id - a.id)
    .map((c) => ({ ...c, at: agoWord(c.at, now, tz) }));
}

/** What a new chat offers to ask. */
export const TRY = ["Who should I add this week?", "Am I winning this week?", "Who on my team is hurt?"] as const;
