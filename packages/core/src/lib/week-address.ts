import { WEEK_DESK } from "@cv/core/desks/desk/routes";

/**
 * The Week desk's address with a team on it: `/week?team=21&day=tue`, as `cv nav` opens it. The day
 * is named as the terminal's folder is (`shellDays` in `terminal.ts`).
 */
export interface WeekAddress {
  teamId: number;
  day: string | null;
}

const KEYS = ["team", "day"];

/** The desk's address, open on one team. */
export const weekHref = (teamId: number): string => `${WEEK_DESK}?team=${teamId}`;

/** The team and the day an address names: null when it names no team, "unknown" when the team isn't one of yours. */
export function weekAddress(search: URLSearchParams, mine: readonly number[]): WeekAddress | "unknown" | null {
  const team = search.get("team");
  if (team == null) return null;
  const teamId = mine.find((id) => String(id) === team);
  return teamId == null ? "unknown" : { teamId, day: search.get("day")?.toLowerCase() || null };
}

/** The rest of the address, once its team and day are on the page. */
export function withoutWeekAddress(search: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(search);
  for (const key of KEYS) out.delete(key);
  return out;
}
