/**
 * What the app keeps of the terminal pane's paths. The shell itself (the paths, the words of a
 * line, Tab, every command) is Rust in features/terminal, compiled to Wasm; the app only says where
 * its pages are as paths, and names a week's days as the folders the shell reads.
 *
 * The paths read like the app's addresses (James, 2026-12-21): `/week` is your teams, a team's
 * folder under it its week (`/week/lvl-3-goblins`), a day under that one day of the week, and the
 * other desks are folders beside `/week` (`/scout`, `/home`).
 */

export type { ShellPlayer } from "./terminal-data";

/** The folder of your teams. */
export const WEEK_DIR = "week";

/** The desks that are folders beside `/week`, as the shell lists them (features/terminal paths.rs). */
export const DESK_DIRS: ReadonlyArray<{ name: string; href: string }> = [
  { name: "home", href: "/home" },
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

/** A path as the prompt writes it: `/`, `/week/paint-beasts/tue`. */
export function pathText(segs: readonly string[]): string {
  return `/${segs.join("/")}`;
}

/**
 * The teams the pane keeps reading after it is asked for `teamId`: at most `max`, the prompt's team
 * kept whatever comes, the oldest other team giving way.
 */
export function readingWith(reading: readonly number[], promptTeam: number | null, teamId: number, max: number): number[] {
  if (reading.includes(teamId)) return [...reading];
  const kept = promptTeam != null && reading.includes(promptTeam) ? [promptTeam] : [];
  const others = [...reading.filter((id) => id !== promptTeam), teamId];
  const room = max - kept.length;
  return [...kept, ...(room > 0 ? others.slice(-room) : [])];
}
