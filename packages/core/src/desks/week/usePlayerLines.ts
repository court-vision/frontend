import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { userMessage } from "@cv/core/lib/api-error";
import type { PlayerLine } from "@cv/core/types/player-lines";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { MarketIo } from "@cv/core/desks/week/io";
import type { MarketFailed } from "@cv/core/desks/week/useWeekDesk";
import { useStatWindow } from "@cv/core/desks/week/useStatWindow";

export interface MarketStats {
  /** By nba.com id; a player with no game that season has none. */
  lines: ReadonlyMap<number, PlayerLine>;
  /** The season they are from; null until they are in. */
  season: string | null;
  /** These are the last window's, standing in while the one picked is read. */
  stale: boolean;
  failed: MarketFailed | null;
}

const NO_LINES: ReadonlyMap<number, PlayerLine> = new Map();
/** Box scores land once a night, so a window read is good for a while. */
const FRESH_MS = 5 * 60_000;

/** The free agents' stats over the desk's window, read while the market shows them (`on`). */
export function usePlayerLines({ linesKey, readLines }: Pick<MarketIo, "linesKey" | "readLines">, pool: readonly StreamerPlayer[], on: boolean): MarketStats {
  const window = useStatWindow((st) => st.window);
  // In order, so the same free agents ranked anew ask nothing again.
  const ids = useMemo(() => [...new Set(pool.flatMap((fa) => (fa.nba_player_id != null ? [fa.nba_player_id] : [])))].sort((a, b) => a - b).join(), [pool]);
  const query = useQuery({
    queryKey: [...linesKey, window, ids],
    queryFn: ({ signal }) => readLines(ids.split(",").map(Number), window, signal),
    enabled: on && ids !== "",
    staleTime: FRESH_MS,
    // Another team's league scores the same games differently: only this one's stand in.
    placeholderData: (last, from) => (JSON.stringify(from?.queryKey.slice(0, linesKey.length)) === JSON.stringify(linesKey) ? last : undefined),
    // The market says so itself.
    meta: { toast: false },
  });
  const { data, refetch, isPlaceholderData: stale } = query;
  const lines = useMemo(() => (data ? new Map(data.lines.map((l) => [l.nba_player_id, l])) : NO_LINES), [data]);
  const again = useCallback(() => void refetch(), [refetch]);
  const why = query.isError ? userMessage(query.error, "Couldn't load their stats") : null;
  return useMemo(() => ({ lines, season: data?.season ?? null, stale, failed: why ? { why, again } : null }), [lines, data, stale, why, again]);
}

/** One player's averages over the season: null until they are in, or where they can't be read. `line` is null when he has played no game. */
export function useSeasonLine({ linesKey, readLines }: Pick<MarketIo, "linesKey" | "readLines">, nbaId: number | null): { line: PlayerLine | null; season: string | null } | null {
  const { data } = useQuery({
    queryKey: [...linesKey, "season", String(nbaId)],
    queryFn: ({ signal }) => readLines([nbaId!], "season", signal),
    enabled: nbaId != null,
    staleTime: FRESH_MS,
    meta: { toast: false },
  });
  return data ? { line: data.lines.find((l) => l.nba_player_id === nbaId) ?? null, season: data.season } : null;
}
