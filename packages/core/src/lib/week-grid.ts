/**
 * What the desks read off the week's grid (`packages/core/src/types/week-desk.ts`), which the server works out
 * (`fantasy::week` and `fantasy::desk` in features): whose name opens a menu, how a player's
 * status is coloured, how likely he is to start his game, and what a cell is shaded against.
 */
import type { GridCell, WeekGrid } from "@cv/core/types/week-desk";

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

/** From here on he is named for the game, not only likely to start it. */
const NAMED = 0.9;
export const isNamed = (starts: number | null | undefined): boolean => starts != null && starts >= NAMED;
/** Of a player who starts one game in several, such as a starting pitcher: "starts" or "62% to start". Null of everybody else. */
export const startSay = (starts: number | null | undefined): string | null =>
  starts == null ? null : isNamed(starts) ? "starts" : `${Math.round(starts * 100)}% to start`;
/** Where there is room for one thing of a game to come: how likely he is to start it until he is named, then its time. */
export const whenSay = ({ note, date, starts }: Pick<GridCell, "note" | "date" | "starts">, gameTime: (hhmm: string | null | undefined, date?: string | null) => string): string =>
  starts == null || isNamed(starts) ? gameTime(note, date) : `${Math.round(starts * 100)}%`;

/**
 * What a cell is shaded against: the best number on the grid. In a category league (`apart`) a game played and one
 * ahead are on two scales, so each is shaded against its own kind.
 */
export function peaksOf(cells: ReadonlyArray<GridCell | null | undefined>, apart: boolean): (cell: GridCell | null | undefined) => number {
  const best = (of: (cell: GridCell) => boolean) => Math.max(1, ...cells.map((c) => (c?.counts && of(c) ? c.value ?? 0 : 0)));
  const ahead = (c: GridCell) => c.state === "upcoming";
  if (!apart) {
    const peak = best(() => true);
    return () => peak;
  }
  const [played, toCome] = [best((c) => !ahead(c)), best(ahead)];
  return (cell) => (cell && ahead(cell) ? toCome : played);
}
