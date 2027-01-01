import { isOpen, sportOf, type SportKey } from "@cv/core/lib/sports";

/** The demo's one team: Paint Beasts, on the Week desk's demo and in the terminal on any demo desk. */
export const DEMO_TEAM = { id: 1, name: "Paint Beasts", tag: "ESPN · PTS" } as const;

/** The team of each sport's demo week (`/week?demo`, `/week?demo=mlb`). */
export const DEMO_TEAMS = {
  nba: DEMO_TEAM,
  nfl: { id: 2, name: "Fourth and Long", tag: "ESPN · NFL · PTS" },
  mlb: { id: 3, name: "Bases Loaded", tag: "ESPN · MLB · PTS" },
} as const satisfies Record<SportKey, { id: number; name: string; tag: string }>;

/** The sport of a desk page's `?demo` (basketball's when it names none, or one that isn't open), or null off the demo. */
export function demoSport(flag: string | string[] | null | undefined): SportKey | null {
  if (flag == null) return null;
  const key = [flag].flat()[0];
  return isOpen(key) ? sportOf(key).key : "nba";
}
