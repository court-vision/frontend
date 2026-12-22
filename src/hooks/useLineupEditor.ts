import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@/lib/api-error";
import { staleLineup } from "@/lib/lineup-editor";
import { shareLineup } from "@/lib/lineup-sharing";
import { lineupPollMs } from "@/lib/week-polling";
import { matchupKeys } from "@/hooks/useMatchup";
import { teamsKeys } from "@/hooks/useTeams";
import { overviewKeys } from "@/hooks/useTeamsOverview";
import type { FantasyProvider } from "@/types/team";
import type {
  ApplyLineupMovesData,
  ApplyLineupMovesRequest,
  LineupState,
} from "@/types/lineup-editor";

// Query keys
export const lineupKeys = {
  all: ["lineup"] as const,
  state: (teamId: number) => [...lineupKeys.all, "state", teamId] as const,
  plan: (teamId: number) => [...lineupKeys.all, "plan", teamId] as const,
  /** A later day's lineup (ESPN scoring period); today's stays under `state`. */
  days: (teamId: number) => [...lineupKeys.all, "day", teamId] as const,
  day: (teamId: number, period: number) => [...lineupKeys.all, "day", teamId, period] as const,
  /** Today's moves (the Week desk's strip); in the lineup family so a write invalidates them too. */
  actions: (teamId: number) => [...lineupKeys.all, "actions", teamId] as const,
};

/**
 * Today's ESPN board for a team. Only ESPN teams have one (Yahoo answers
 * `null`), so the query is off for every other provider. While the board is
 * writable it re-polls every minute from just before your first tip until your
 * last player has locked (tip-offs lock players as the evening goes), and every
 * ten minutes otherwise; see `lineupPollMs`. A read that only re-stamps its
 * read time keeps the cached board (`shareLineup`), so an unchanged poll
 * leaves the desk as it was.
 */
export function useTeamLineupQuery(
  teamId: number | null,
  provider: FantasyProvider | null | undefined,
  opts: { enabled?: boolean } = {}
) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery<LineupState | null>({
    queryKey: lineupKeys.state(teamId!),
    queryFn: ({ signal }) => apiClient.getTeamLineup(getToken, teamId!, { signal }),
    enabled: (opts.enabled ?? true) && !!teamId && isSignedIn === true && provider === "espn",
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => lineupPollMs(query.state.data, Date.now()),
    structuralSharing: shareLineup,
  });
}
