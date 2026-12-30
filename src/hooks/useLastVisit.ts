import { useEffect } from "react";
import { guestViewer, useGuest } from "@/lib/guest";
import { isGuest, lastVisitFor, useLastVisit } from "@/lib/last-visit";
import { pageSessionHint } from "@/lib/session-hint";
import { useViewer } from "@/lib/viewer";
import type { TeamsOverviewData } from "@/types/team-overview";

/**
 * Home's numbers from the last visit, for the time it has none of its own: null once `fresh` is in, and
 * when nothing was kept for whoever is looking. Each fresh answer is kept in their place.
 */
export function useLastVisitHome(fresh: TeamsOverviewData | undefined, now: number): { data: TeamsOverviewData; guest: boolean } | null {
  const { isLoaded, userId } = useViewer();
  const guest = useGuest((g) => g.guest);
  const last = useLastVisit((v) => v.last);
  useEffect(() => {
    if (fresh && userId) useLastVisit.getState().keep(userId, fresh);
  }, [fresh, userId]);
  if (fresh || !last) return null;
  const mine = lastVisitFor(last, { isLoaded, viewer: userId, guest: guest && guestViewer(guest), sessionHint: !isLoaded && pageSessionHint() }, now);
  return mine && { data: mine.data, guest: isGuest(mine) };
}

/** Drops what is kept once its viewer is gone: signed out in another tab, another account, a guest who left. */
export function useLastVisitEnds(): void {
  const { isLoaded, userId } = useViewer();
  const viewer = useLastVisit((v) => v.last?.viewer);
  useEffect(() => {
    if (isLoaded && viewer && viewer !== userId) useLastVisit.getState().forget();
  }, [isLoaded, viewer, userId]);
}
