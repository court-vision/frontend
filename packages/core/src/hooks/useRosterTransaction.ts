import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { applyRosterTransaction } from "@cv/core/lib/generated/calls";
import {
  ROSTER_TRANSACTION_INVALID,
  ROSTER_WRITE_REJECTED,
  needsAccount,
  toApiError,
  userMessage,
} from "@cv/core/lib/api-error";
import { catchUp, catchUpDelays } from "@cv/core/lib/catch-up-reads";
import { staleLineup } from "@cv/core/lib/lineup-editor";
import { STALE_POOL_REASONS, transactionError, transactionOutcomeCopy } from "@cv/core/lib/roster-transaction";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { teamDeskKeys } from "@cv/core/hooks/useTeamDesk";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { useViewer } from "@cv/core/lib/viewer";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { RosterTransactionData, RosterTransactionRequest } from "@cv/core/types/roster-transaction";

/**
 * After a refused add: a player who isn't a free agent any more means the Week
 * desk's market is out of date. The Week desk reads it again itself after a send;
 * this covers an add sent from another desk (AI's tray). The market is read again
 * when the week has been (`matchupKeys.deskMarket`), so it is the week that is marked.
 */
export function rereadMarketAfterRefusal(queryClient: QueryClient, teamId: number, error: unknown): void {
  const reason = transactionError(error)?.reason;
  if (reason && STALE_POOL_REASONS.has(reason)) {
    void queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
  }
}

/**
 * Add and/or drop one player on ESPN. Reports its own outcome
 * (`meta.toast: false`): success and "sent but not confirmed" as toasts; a stale board (409 ROSTER_STALE) replaces the
 * cached board with the fresh one the server hands back; a refusal the
 * dialog can explain (422 ROSTER_TRANSACTION_INVALID, 409
 * ROSTER_WRITE_REJECTED) stays on the mutation error for it to render
 * inline; anything else is a toast.
 *
 * On success the re-read board replaces the cached one, and everything that
 * lists the roster (today's moves, the matchup, the week and its market, the
 * overview, the Team desk) is invalidated. ESPN's reads can trail its writes,
 * so the roster's other reads (the later days, the matchup, the week) go
 * again a few seconds on, and today's board with them, twice, when the
 * transaction came back not confirmed (`catchUp`).
 *
 * The team rides with each write: a mutation's options are the latest render's, so a send still at its first
 * step when another team is opened would make its next one there.
 */
export function useRosterTransactionMutation(teamId: number) {
  const queryClient = useQueryClient();
  const { getToken } = useViewer();

  return useMutation<RosterTransactionData, Error, { teamId: number; body: RosterTransactionRequest }>({
    mutationKey: ["roster", "transaction", teamId],
    mutationFn: (sent) => applyRosterTransaction({ getToken, path: { team_id: sent.teamId }, body: sent.body }),
    meta: { toast: false },

    onSuccess: async (data, { teamId }) => {
      // A read of today's board that went out before the transaction answers with the roster from
      // before it: landing after the board below, it would put the old roster back on screen. Call it
      // off, as `writeLineupDay` does; the reads after the transaction go out fresh.
      await queryClient.cancelQueries({ queryKey: lineupKeys.state(teamId), exact: true });
      queryClient.setQueryData<LineupState | null>(lineupKeys.state(teamId), data.lineup);
      queryClient.invalidateQueries({ queryKey: lineupKeys.actions(teamId) });
      // Everything that renders the roster is now out of date.
      queryClient.invalidateQueries({ queryKey: matchupKeys.live(teamId) });
      queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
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

    onError: (error, { teamId }) => {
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
      if (needsAccount(err)) return;
      console.error("Roster transaction error:", error);
      toast.error(userMessage(err));
    },
  });
}
