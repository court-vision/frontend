/**
 * What the desks read off the week's grid (`packages/core/src/types/week-desk.ts`), which the server works out
 * (`fantasy::week` and `fantasy::desk` in features): whose name opens a menu, and how a player's
 * status is coloured.
 */
import type { WeekGrid } from "@cv/core/types/week-desk";

/**
 * Each day's players whose name opens his menu (by ESPN id): he has a player row in the grid (a
 * seat a past day recorded for someone since dropped opens nothing), isn't a previewed free agent,
 * and isn't leaving the roster unless he is staged to drop. The Week desk's Dime pins live there.
 */
export function menuSeated(grid: Pick<WeekGrid, "rows" | "lineups">): ReadonlySet<number>[] {
  const rows = new Set(grid.rows.flatMap((r) => (r.kind === "player" && r.player ? [r.player.id] : [])));
  return grid.lineups.seats.map(
    (day) =>
      new Set(
        day.flatMap((s) => (s && rows.has(s.player.id) && !s.incoming && (!s.outgoing || s.dropped) ? [s.player.id] : []))
      )
  );
}

const OUT_STATUSES = new Set(["OUT", "O", "IL", "IL+", "SUSPENSION", "INJURY_RESERVE"]);
const ACTIVE_STATUSES = new Set(["", "ACTIVE", "HEALTHY", "NORMAL"]);

/** A player's status as a strip colour: active, day-to-day (or questionable), or out / suspended. */
export type Health = "ok" | "dtd" | "out";

export function healthOf(status: string | null | undefined): Health {
  const s = (status ?? "").toUpperCase().trim();
  if (ACTIVE_STATUSES.has(s)) return "ok";
  return OUT_STATUSES.has(s) ? "out" : "dtd";
}
