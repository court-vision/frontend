import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import {
  ROSTER_TRANSACTION_INVALID,
  ROSTER_WRITE_REJECTED,
  toApiError,
  userMessage,
} from "@/lib/api-error";
import { catchUp, catchUpDelays } from "@/lib/catch-up-reads";
import { staleLineup } from "@/lib/lineup-editor";
import { STALE_POOL_REASONS, transactionError, transactionOutcomeCopy } from "@/lib/roster-transaction";
import { lineupKeys } from "@/hooks/useLineupEditor";
import { matchupKeys } from "@/hooks/useMatchup";
import { streamersKeys } from "@/hooks/useStreamers";
import { teamDeskKeys } from "@/hooks/useTeamDesk";
import { teamsKeys } from "@/hooks/useTeams";
import { overviewKeys } from "@/hooks/useTeamsOverview";
import type { LineupState } from "@/types/lineup-editor";
import type { RosterTransactionData, RosterTransactionRequest } from "@/types/roster-transaction";

/**
 * After a refused add: a player who isn't a free agent any more means the Week
 * desk's market is out of date. The market is read again when the week has been
 * (`matchupKeys.deskMarket`), so it is the week that is marked.
 */
export function rereadMarketAfterRefusal(queryClient: QueryClient, teamId: number, error: unknown): void {
  const reason = transactionError(error)?.reason;
  if (reason && STALE_POOL_REASONS.has(reason)) {
    void queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
  }
}

/**
 * Add and/or drop one player on ESPN. Mirrors `useApplyLineupMovesMutation`
 * and reports its own outcome (`meta.toast: false`): success and "sent but
 * not confirmed" as toasts; a stale board (409 ROSTER_STALE) replaces the
 * cached board with the fresh one the server hands back; a refusal the
 * dialog can explain (422 ROSTER_TRANSACTION_INVALID, 409
 * ROSTER_WRITE_REJECTED) stays on the mutation error for it to render
 * inline; anything else is a toast.
 *
 * On success the re-read board replaces the cached one, and everything that
 * lists the roster — insights, roster, matchups, the streamer pool this
 * player just left, the Team desk — is invalidated. ESPN's reads can trail its writes, so the
 * roster's other reads (the later days, the matchup, the week, the pool) go
 * again a few seconds on, and today's board with them, twice, when the
 * transaction came back not confirmed (`catchUp`).
 */
export function useRosterTransactionMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation<RosterTransactionData, Error, RosterTransactionRequest>({
    mutationKey: ["roster", "transaction", teamId],
    mutationFn: (body) => apiClient.applyRosterTransaction(getToken, teamId, body),
    meta: { toast: false },

    onSuccess: async (data) => {
      // A read of today's board that went out before the transaction answers with the roster from
      // before it: landing after the board below, it would put the old roster back on screen. Call it
      // off, as `writeLineupDay` does; the reads after the transaction go out fresh.
      await queryClient.cancelQueries({ queryKey: lineupKeys.state(teamId), exact: true });
      queryClient.setQueryData<LineupState | null>(lineupKeys.state(teamId), data.lineup);
      queryClient.removeQueries({ queryKey: lineupKeys.plan(teamId) });
      queryClient.invalidateQueries({ queryKey: lineupKeys.actions(teamId) });
      queryClient.invalidateQueries({ queryKey: streamersKeys.team(teamId) });
      // Everything that renders the roster is now out of date.
      queryClient.invalidateQueries({ queryKey: teamsKeys.insights(teamId) });
      queryClient.invalidateQueries({ queryKey: teamsKeys.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: [...matchupKeys.details(), teamId] });
      queryClient.invalidateQueries({ queryKey: matchupKeys.live(teamId) });
      queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
      queryClient.invalidateQueries({ queryKey: [...matchupKeys.all, "daily", teamId] });
      // What the Home desk says of this team (a move that needed making) is out of date too.
      queryClient.invalidateQueries({ queryKey: overviewKeys.all() });
      queryClient.invalidateQueries({ queryKey: teamDeskKeys.team(teamId) });
      catchUp(
        queryClient,
        teamId,
        [
          { queryKey: lineupKeys.days(teamId) },
          ...(data.verified ? [] : [{ queryKey: lineupKeys.state(teamId), exact: true }]),
          { queryKey: lineupKeys.actions(teamId) },
          { queryKey: streamersKeys.team(teamId) },
          { queryKey: teamsKeys.roster(teamId) },
          { queryKey: matchupKeys.live(teamId) },
          { queryKey: matchupKeys.week(teamId) },
          { queryKey: teamDeskKeys.team(teamId) },
        ],
        data.verified ? catchUpDelays.after : catchUpDelays.unconfirmed
      );
      const { tone, message } = transactionOutcomeCopy(data);
      if (tone === "success") toast.success(message);
      else toast.warning(message);
    },

    onError: (error) => {
      const err = toApiError(error);
      const fresh = staleLineup(err);
      if (fresh) {
        queryClient.setQueryData<LineupState | null>(lineupKeys.state(teamId), fresh);
        toast.info("Your roster changed on ESPN — review the refreshed board");
        return;
      }
      if (err.code === ROSTER_TRANSACTION_INVALID) {
        // Rendered inline by the dialog.
        rereadMarketAfterRefusal(queryClient, teamId, err);
        return;
      }
      if (err.code === ROSTER_WRITE_REJECTED) return; // ESPN's sentence, rendered inline
      console.error("Roster transaction error:", error);
      toast.error(userMessage(err));
    },
  });
}
