import { useCallback, useMemo } from "react";
import { useScheduleWeeksQuery } from "@cv/core/hooks/useLineups";
import { returnText } from "@cv/core/lib/injury-report";
import { resolveSeason, type ResolvedSeason } from "@cv/core/lib/season";

/**
 * The active season as the server sees it (`GET /schedule/weeks` → `season`),
 * with its labels. Returns the fallback season while the query
 * is loading (or when the API predates the `season` block), so SSR and static
 * output are unchanged.
 */
export function useSeason(): ResolvedSeason {
  const { data } = useScheduleWeeksQuery();
  const info = data?.season;
  return useMemo(() => resolveSeason(info), [info]);
}

/** Says when a hurt player is expected back: `returnText`, told when this season ends. */
export function useReturnText(short = false): (day: string | null | undefined) => string | null {
  const { regularSeasonEnd } = useSeason();
  return useCallback((day) => returnText(day, regularSeasonEnd, short), [regularSeasonEnd, short]);
}
