import { groupNotes, isDue, kindLabel } from "@cv/core/lib/dime";
import { shortDay } from "@cv/core/lib/ai-timeline";
import { addDays, monthDay } from "@cv/core/lib/calendar-day";
import type { AiNote } from "@cv/core/types/ai";

export interface NoteRow {
  note: AiNote;
  mine: boolean;
  /** "Plan · looks again Fri", "Dec 2". */
  say: string;
  due: boolean;
}

/** A day near today by its weekday, another by its date. */
const near = (day: string, today: string) => (day === today ? "today" : day > addDays(today, -7) && day < addDays(today, 7) ? shortDay(day).split(" ")[0]! : monthDay(day));

/** What Dime keeps about the user, then about this team, newest first. */
export function noteGroups(notes: readonly AiNote[], teamId: number | null, today: string): { teamId: number | null; rows: NoteRow[] }[] {
  const live = notes.filter((n) => n.retired_on == null && (n.team_id == null || n.team_id === teamId));
  return groupNotes(live, teamId == null ? [] : [teamId]).map((g) => ({
    teamId: g.teamId,
    rows: [...g.notes]
      .sort((a, b) => (a.written_on < b.written_on ? 1 : a.written_on > b.written_on ? -1 : b.note_id - a.note_id))
      .map((note) => {
        const mine = note.author === "user";
        const due = isDue(note, today);
        const when = note.recheck_on ? (due ? "due a second look" : `looks again ${near(note.recheck_on, today)}`) : near(note.written_on, today);
        return { note, mine, due, say: [mine ? null : kindLabel(note.kind).toLowerCase(), when].filter(Boolean).join(" · ") };
      }),
  }));
}
