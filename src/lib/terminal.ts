/**
 * What the app keeps of the terminal pane's paths. The shell itself (the paths, the words of a
 * line, Tab, every command) is Rust in features/terminal, compiled to Wasm; the app only says where
 * its pages are as paths, and names a week's days as the folders the shell reads.
 *
 * Your teams are at the top (James, 2026-12-23): `/paint-beasts`, with the days of its week in it
 * (`/paint-beasts/week/thu`). The desks are beside them (`/week`, `/scout`).
 */

export type { ShellPlayer } from "./terminal-data";

/** The desks as the shell's top lists them (features/terminal paths.rs). */
export const DESK_DIRS: ReadonlyArray<{ name: string; href: string }> = [
  { name: "home", href: "/home" },
  { name: "week", href: "/week" },
  { name: "scout", href: "/scout" },
  { name: "draft", href: "/draft" },
  { name: "team", href: "/team" },
  { name: "ai", href: "/ai" },
  { name: "account", href: "/account" },
  { name: "dev", href: "/developer" },
];

export interface ShellDay {
  /** The folder name: "tue", or "tue-11-10" when the week has two Tuesdays. */
  key: string;
  /** "Tue 11/10" */
  label: string;
  index: number;
  today: boolean;
}

/** A week's days as folders: the weekday, with the date added where the week has the weekday twice. */
export function shellDays(days: ReadonlyArray<{ dow: string; date: string; kind?: string }>): ShellDay[] {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d.dow.toLowerCase(), (counts.get(d.dow.toLowerCase()) ?? 0) + 1);
  return days.map((d, index) => {
    const dow = d.dow.toLowerCase();
    const [, m, day] = d.date.split("-").map(Number);
    const key = (counts.get(dow) ?? 0) > 1 ? `${dow}-${m}-${day}` : dow;
    return { key, label: `${d.dow} ${m}/${day}`, index, today: d.kind === "today" };
  });
}
