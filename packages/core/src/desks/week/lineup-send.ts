/**
 * Sending lineups to ESPN, a day or several in one request, and what a send reads again once it is
 * over.
 *
 * The server sends the days one after another, soonest first, and works each one's moves out on the
 * lineup ESPN has for it by then: ESPN carries an edit into the days after it, up to the next day with
 * an edit of its own. So a page says who goes where on a day, and nothing about where he comes from.
 * The answer says how each day went, with ESPN's board for each one sent.
 */
import type { InvalidateQueryFilters, QueryClient, QueryKey } from "@tanstack/react-query";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { ApiError, toApiError } from "@cv/core/lib/api-error";
import { formatNbaDate, staleLineup } from "@cv/core/lib/lineup-editor";
import type { DaySent, LineupDay, LineupState, SendLineupsData, SendLineupsRequest } from "@cv/core/types/lineup-editor";
import type { Staged } from "@cv/core/types/week-desk";

/** Who goes where, as a request carries it. */
export const slotsOf = (staged: Readonly<Staged>): LineupDay["slots"] =>
  Object.entries(staged).map(([player, slot]) => ({ player_id: Number(player), to_slot_id: slot }));

/** Why a day wasn't made, as the error a request for that day alone would have failed with. */
export function refusalOf(day: Pick<DaySent, "refusal"> | undefined): ApiError | null {
  const why = day?.refusal;
  return why ? new ApiError({ status: why.status_code, code: why.code, message: why.message, data: why.data }) : null;
}

/** What to say of a move to or from IR sent once the day's games have started: ESPN takes it for tomorrow. */
export function irLater(sent: readonly Pick<DaySent, "ir_counts_from">[]): string | null {
  const from = sent.find((d) => d.ir_counts_from)?.ir_counts_from;
  return from ? `Today's games have started, so the move to or from IR counts from ${formatNbaDate(from)}` : null;
}

type Period = Pick<LineupState, "scoring_period_id" | "current_scoring_period_id">;

/** A day after ESPN's today: its board is cached under `lineupKeys.day`, today's under `lineupKeys.state`. */
function isLaterDay(board: Period): boolean {
  return board.current_scoring_period_id != null && board.scoring_period_id !== board.current_scoring_period_id;
}

/** The ESPN day a `lineupKeys.day(teamId, period)` key reads. */
const periodOfKey = (key: QueryKey): number => key[3] as number;

/** Put a board where the desk reads its day from. */
function cacheLineup(queryClient: QueryClient, teamId: number, board: LineupState) {
  if (!isLaterDay(board)) queryClient.setQueryData(lineupKeys.state(teamId), board);
  else if (board.scoring_period_id != null) queryClient.setQueryData(lineupKeys.day(teamId, board.scoring_period_id), board);
}

/**
 * Send some days' lineups and cache the boards that come back. Reads nothing again: whoever sends calls
 * `settleLineups` once, after its last request. Rejects with the API error when no day was made; a
 * board that had moved on ESPN (ROSTER_STALE) is cached first.
 */
export async function sendLineupDays(
  queryClient: QueryClient,
  teamId: number,
  post: (body: SendLineupsRequest) => Promise<SendLineupsData>,
  body: SendLineupsRequest
): Promise<DaySent[]> {
  const cacheStale = (error: unknown) => {
    const fresh = staleLineup(error);
    if (fresh) cacheLineup(queryClient, teamId, fresh);
  };
  let days: DaySent[];
  try {
    ({ days } = await post(body));
  } catch (err) {
    cacheStale(err);
    throw err;
  }
  const boards = days.flatMap((d) => d.lineup ?? []);
  if (boards.length > 0) {
    // A read of one of these days or a later one that went out before its write answers with the lineup
    // from before it: landing after the boards below, it would put the old lineup back on screen. Call
    // those off; the reads after the send go out fresh.
    const from = Math.min(...boards.map((b) => b.scoring_period_id ?? Infinity));
    await queryClient.cancelQueries({ queryKey: lineupKeys.days(teamId), predicate: (q) => periodOfKey(q.queryKey) >= from });
    if (!boards.every(isLaterDay)) await queryClient.cancelQueries({ queryKey: lineupKeys.state(teamId), exact: true });
    boards.forEach((b) => cacheLineup(queryClient, teamId, b));
  }
  days.forEach((d) => cacheStale(refusalOf(d)));
  return days;
}

/**
 * After a send, once and without waiting on it: read again what it may have changed. `days` is how each
 * day went, `failed` the error a request ended in, if one did.
 *
 * - Later days from the first one made on. A write reaches its own day and the days after it, never one
 *   before. A board that came back verified is ESPN's lineup after its write, and no later day's write
 *   reaches back to it, so it stays; an unverified one may be the lineup from before the write. A day
 *   ESPN had so already wasn't on the page that way, so it is read too.
 * - Every later day, when a board had moved on ESPN some other way, or when nobody can tell what was
 *   made (no answer came, or the server failed).
 * - Today's board after a later day's write or one of its own that isn't confirmed, and everything else
 *   that shows the roster (today's moves, the matchup, the week, the overview).
 *
 * Nothing is read a second time on a timer: the server looks at the league right after a move, and an
 * open page hears of the change from the live wire (src/hooks/useLeagueWire.ts).
 */
export function settleLineups(queryClient: QueryClient, teamId: number, days: DaySent[], failed?: unknown) {
  const errors = [...(failed === undefined ? [] : [toApiError(failed)]), ...days.flatMap((d) => refusalOf(d) ?? [])];
  const stale = errors.some((e) => staleLineup(e) !== null);
  const unsure = errors.some((e) => e.status === 0 || e.status >= 500);
  const sent = days.filter((d) => d.outcome === "sent");
  const had = days.filter((d) => d.outcome === "had_it");
  if (sent.length + had.length === 0 && !stale && !unsure) return;
  const all = stale || unsure;
  const from = all ? -Infinity : Math.min(...[...sent, ...had].map((d) => d.scoring_period_id));
  const kept = new Set(all ? [] : sent.filter((d) => d.verified).map((d) => d.scoring_period_id));
  const laterDays: InvalidateQueryFilters = {
    queryKey: lineupKeys.days(teamId),
    predicate: (q) => {
      const period = periodOfKey(q.queryKey);
      return period >= from && !kept.has(period);
    },
  };
  void queryClient.invalidateQueries(laterDays);
  if (unsure || had.length > 0 || sent.some((d) => !d.verified || !d.lineup || isLaterDay(d.lineup)))
    void queryClient.invalidateQueries({ queryKey: lineupKeys.state(teamId) });
  if (sent.length === 0 && !unsure) return;
  void queryClient.invalidateQueries({ queryKey: lineupKeys.actions(teamId) });
  void queryClient.invalidateQueries({ queryKey: matchupKeys.live(teamId) });
  void queryClient.invalidateQueries({ queryKey: matchupKeys.week(teamId) });
  // What the Home desk says of this team (a move that needed making) is out of date too.
  void queryClient.invalidateQueries({ queryKey: overviewKeys.all() });
}
