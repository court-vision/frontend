/**
 * The terminal's stat window: `"season"`, or `"lN"` for a player's last N games,
 * N from 1 to 82 -- the range `:window` accepts. The backend computes averages
 * for any N; these helpers let every panel that slices or labels game logs do
 * the same, instead of each matching a hard-coded l5 / l10 / l20.
 */
import type { StatWindow } from "@/types/terminal";

const LAST_N = /^l(\d+)$/i;
/** A season's games: no window is longer. */
const MOST = 82;

/** Games a window covers, or null for the full season (and for anything unreadable). */
export function windowGames(window: StatWindow): number | null {
  const match = LAST_N.exec(window);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= MOST ? n : null;
}

/** "Season", or "L15" for the last 15 games. */
export function windowLabel(window: StatWindow): string {
  const n = windowGames(window);
  return n === null ? "Season" : `L${n}`;
}

/** The window's games from a list in date order: the last N, or all of them for the season. */
export function lastGames<T>(logs: readonly T[], window: StatWindow): T[] {
  const n = windowGames(window);
  return n === null ? [...logs] : logs.slice(-n);
}

/** The window for a number of games as typed ("7", "120" → the longest there is); null for none. */
export function typedWindow(text: string): StatWindow | null {
  const digits = text.replace(/\D/g, "");
  const n = Math.min(MOST, Number(digits));
  return digits && n >= 1 ? `l${n}` : null;
}
