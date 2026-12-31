import { useQuery } from "@tanstack/react-query";
import { getDailyActions } from "@cv/core/lib/generated/calls";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { shareActions } from "@cv/core/lib/lineup-sharing";
import { useViewer } from "@cv/core/lib/viewer";
import { actionsPollMs } from "@cv/core/lib/week-polling";
import type { DailyActionsData } from "@cv/core/types/daily-actions";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { FantasyProvider } from "@cv/core/types/team";

/**
 * Today's recommended moves for an ESPN team (starts, IR, the day's streamer
 * swap). Only ESPN teams have them, so the query is off for every other
 * provider. The free-agent search behind it is the slow part (1–2 s), so it
 * re-polls every five minutes while your players are locking (from just before
 * the first tip on today's `board` until the last) and every fifteen otherwise;
 * a roster write invalidates it with the rest of the lineup family, and the desk
 * refetches when its board moves on. `enabled` lets the desk hold it back until
 * the week it renders first has loaded: it is the heaviest read on the desk.
 */
export function useDailyActionsQuery(
  teamId: number | null,
  provider: FantasyProvider | null | undefined,
  opts: { enabled?: boolean; board?: LineupState | null } = {}
) {
  const { getToken, isSignedIn } = useViewer();
  const board = opts.board ?? null;
  return useQuery<DailyActionsData>({
    queryKey: lineupKeys.actions(teamId!),
    queryFn: ({ signal }) => getDailyActions({ getToken, signal, path: { team_id: teamId! } }),
    enabled: (opts.enabled ?? true) && !!teamId && isSignedIn === true && provider === "espn",
    staleTime: 2 * 60_000,
    refetchInterval: () => actionsPollMs(board, Date.now()),
    // Its `lineup` is a fresh read, stamped anew each time: an unchanged answer keeps the cached one.
    structuralSharing: shareActions,
    refetchOnWindowFocus: true,
    // The strip shows its own failure in place.
    meta: { toast: false },
  });
}
