"use client";

import { createContext, useCallback, useContext } from "react";
import { localGameTime } from "@cv/core/lib/local-time";
import { SPORTS, sportOf, type Sport } from "@cv/core/lib/sports";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";

const SportContext = createContext<Sport>(SPORTS.nba);

/**
 * The sport everything under it is drawn in: a team's desk, or its row on a board of several teams.
 * Without one it is basketball, whose players and games the app's own pages (Scout, the landing) are of.
 */
export function SportProvider({ sport, children }: { sport: string | null | undefined; children: React.ReactNode }) {
  return <SportContext.Provider value={sportOf(sport)}>{children}</SportContext.Provider>;
}

export const useSport = (): Sport => useContext(SportContext);

/**
 * How a game's start prints here, off its ET wall time and date, in the viewer's zone: "6:30P" where a
 * lineup covers one day, "Sun 12:00P" where it covers a week of them.
 */
export function useGameTime() {
  const { weekly } = useSport();
  const tz = useViewerZone();
  return useCallback(
    (hhmm: string | null | undefined, date?: string | null, opts: { label?: boolean } = {}) => localGameTime(hhmm, date, { ...opts, tz, compact: true, weekday: weekly }),
    [tz, weekly]
  );
}
