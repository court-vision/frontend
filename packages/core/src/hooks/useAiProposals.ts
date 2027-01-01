import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDeskAuth } from "@cv/core/lib/demo-auth";
import { toast } from "@cv/core/platform/toast";
import { aiKeys, aiMessage } from "@cv/core/hooks/useAi";
import { lineupKeys, useTeamLineupQuery } from "@cv/core/hooks/useLineupEditor";
import { useRosterTransactionMutation } from "@cv/core/hooks/useRosterTransaction";
import { pickupKeys, useSchedulePickupMutation } from "@cv/core/hooks/useScheduledPickups";
import { laneKeys } from "@cv/core/hooks/useStreamLanes";
import { holdKeys, NO_HOLDS } from "@cv/core/hooks/useTeamHolds";
import {
  chipState,
  dropChipOf,
  lineupChipOf,
  liveMoves,
  sendOrder,
  stageProblem,
  startOf,
  swapChipOf,
  trayDaysOf,
  weekdayOf,
  withStaged,
  withoutStaged,
  type ChipPatch,
  type StagedChip,
} from "@cv/core/lib/ai-proposals";
import {
  applyHolds,
  applyLineupMoves,
  cancelPickup,
  dismissProposal,
  getLineup,
  getProposal,
  startStreamLane,
  stopStreamLane,
  updateStreamLane,
} from "@cv/core/lib/generated/calls";
import { toApiError } from "@cv/core/lib/api-error";
import { staleLineup } from "@cv/core/lib/lineup-editor";
import { settleLineupWrites, writeLineupDay, type SentDay } from "@cv/core/desks/week/lineup-send";
import type { TrayDay } from "@cv/core/desks/week/tray";
import type { AiConversation, AiProposalChip } from "@cv/core/types/ai";
import type { LineupState } from "@cv/core/types/lineup-editor";
import { sendBlock, type SendBlock } from "@cv/core/lib/send-block";

/** A chip's state written into the cached conversation, so its stored turn shows it at once. */
function patchConversation(c: AiConversation | undefined, patches: ReadonlyMap<number, ChipPatch>): AiConversation | undefined {
  if (!c) return c;
  return {
    ...c,
    history: c.history.map((t) => ({
      ...t,
      parts: t.parts.map((p) => {
        if (p.kind !== "block" || p.block.type !== "proposal") return p;
        const patch = patches.get(p.block.proposal_id);
        return patch ? { ...p, block: { ...p.block, ...patch } } : p;
      }),
    })),
  };
}

export interface ChipTray {
  staged: StagedChip[];
  stagedIds: ReadonlySet<number>;
  /** What the desk knows about chips since their turns were stored (sent, dismissed here). */
  patches: ReadonlyMap<number, ChipPatch>;
  /** The tray's columns; empty when nothing is staged. */
  days: TrayDay[];
  /** Why nothing can be sent (the team's roster writes are blocked, or its board can't be read). */
  blocked: SendBlock | null;
  /** The board is still being read: sending waits for it. */
  waiting: string | null;
  sendingDay: number | null;
  busy: boolean;
  stage: (chip: AiProposalChip) => void;
  unstage: (proposalId: number) => void;
  dismiss: (chip: AiProposalChip) => void;
  /** Apply one of Dime's steering chips through the Week desk's route for it (never the tray). */
  apply: (chip: AiProposalChip) => void;
  /** The steering chip being applied, while that request is out. */
  applying: number | null;
  /** The Week desk's tray's callbacks: a column's add / drop, a lone drop, a lineup move (its whole chip), a day, everything. */
  cancelSwap: (day: number) => void;
  /** The box of a day's scheduled pickup: whether he starts over a starter with no game. */
  setStart: (day: number, start: boolean) => void;
  undrop: (playerId: number) => void;
  unstageMove: (day: number, playerId: number) => void;
  discardDay: (day: number) => void;
  discardAll: () => void;
  /** Send these days, in order; stops at the first refusal, which stays on its column. */
  sendDays: (days: number[]) => Promise<void>;
}

/**
 * The chips staged in this conversation and the sends behind the tray's slider.
 * Staging asks the server to check the chip again (`GET /ai/proposals/{id}`);
 * sending is the Week desk's own writes — the roster transaction for a move
 * today, pinned to the board as it stands, the scheduled pickup for a later
 * day, or the lineup write for a lineup chip (`writeLineupDay`, against its
 * day's board: today's as the tray holds it, a later day's read first, each
 * move from the slot that board has the player in) — with `proposal_id` on the
 * request, so the server marks the chip sent. A refusal stays on the chip's
 * column for a retry; a stale board is read again.
 *
 * What is staged belongs to the conversation, or to what `owner` says: the app
 * has one tray for a team, which stays from chat to chat.
 */
export function useChipTray(conversationId: number | null, owner: number | null = conversationId): ChipTray {
  const { getToken, userId } = useDeskAuth();
  const queryClient = useQueryClient();
  const [staged, setStaged] = useState<StagedChip[]>([]);
  const [patches, setPatches] = useState<ReadonlyMap<number, ChipPatch>>(() => new Map());
  const [sendingDay, setSendingDay] = useState<number | null>(null);
  // Chips expire with the clock: the columns are read against it when staging starts and every
  // minute after, so a chip that expires in the tray holds its column back as the thread shows it
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!staged.length) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [staged.length]);

  // Another owner: its own tray (the server's copy of the chips says what became of them)
  useEffect(() => {
    setStaged([]);
    setPatches(new Map());
  }, [owner]);

  const teamId = staged[0]?.chip.team_id ?? null;
  const board = useTeamLineupQuery(teamId, teamId != null ? "espn" : null);
  const boardRef = useRef(board.data);
  boardRef.current = board.data;
  const transaction = useRosterTransactionMutation(teamId ?? 0);
  const pickup = useSchedulePickupMutation(teamId ?? 0);

  const patch = useCallback(
    (proposalId: number, value: ChipPatch) => {
      setPatches((prev) => new Map(prev).set(proposalId, value));
      if (conversationId != null) {
        const key = aiKeys.conversation(userId, conversationId);
        queryClient.setQueryData<AiConversation>(key, (c) => patchConversation(c, new Map([[proposalId, value]])));
      }
    },
    [conversationId, queryClient, userId]
  );
  const reread = useCallback(() => {
    if (conversationId != null) void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(userId, conversationId) });
  }, [conversationId, queryClient, userId]);

  const unstage = useCallback((proposalId: number) => setStaged((s) => withoutStaged(s, proposalId)), []);

  const stage = useCallback(
    (chip: AiProposalChip) => {
      const problem = stageProblem(chip, staged);
      if (problem) {
        toast.info(problem);
        return;
      }
      setStaged((s) => withStaged(s, chip));
      void (async () => {
        try {
          const check = await getProposal({ getToken, path: { proposal_id: chip.proposal_id } });
          if (check.chip.state !== chip.state || check.chip.sent_at !== chip.sent_at) {
            patch(chip.proposal_id, { state: check.chip.state, sent_at: check.chip.sent_at });
          }
          if (chipState(check.chip) !== "proposed") {
            unstage(chip.proposal_id);
            toast.info(check.problems[0] ?? "This chip can't be staged any more");
            return;
          }
          setStaged((s) =>
            s.map((x) => (x.chip.proposal_id === chip.proposal_id ? { ...x, chip: check.chip, problems: check.problems, checking: false } : x))
          );
        } catch (err) {
          const e = toApiError(err);
          if (e.status === 404) {
            unstage(chip.proposal_id);
            toast.error("This chip is gone");
            return;
          }
          setStaged((s) =>
            s.map((x) =>
              x.chip.proposal_id === chip.proposal_id
                ? { ...x, checking: false, problems: [aiMessage(err, "The move couldn't be checked; try staging it again")] }
                : x
            )
          );
        }
      })();
    },
    [staged, getToken, patch, unstage]
  );

  const dismiss = useCallback(
    (chip: AiProposalChip) => {
      unstage(chip.proposal_id);
      void dismissProposal({ getToken, path: { proposal_id: chip.proposal_id } })
        .then((c) => patch(chip.proposal_id, { state: c.state, sent_at: c.sent_at }))
        .catch((err) => {
          const e = toApiError(err);
          // Sent in the meantime (from another tab, or a send that answered late): the chip says so
          if (e.code === "AI_PROPOSAL_SENT") patch(chip.proposal_id, { state: "sent", sent_at: chip.sent_at ?? new Date().toISOString() });
          else toast.error(aiMessage(err, "Couldn't dismiss the chip"));
          reread();
        });
    },
    [getToken, patch, reread, unstage]
  );

  // Dime's steering chips change no ESPN roster, so they skip the tray: Apply calls the Week desk's own
  // route for the chip (the holds route, the lane routes, the pickup's cancel) with its proposal_id, and
  // the server checks it is this very chip, still proposed, before anything changes
  const [applying, setApplying] = useState<number | null>(null);
  const apply = useCallback(
    (chip: AiProposalChip) => {
      const id = chip.proposal_id;
      const team = chip.team_id;
      setApplying(id);
      void (async () => {
        try {
          let done = "Applied";
          if (chip.kind === "steer") {
            const holding = { getToken, path: { team_id: team }, body: { proposal_id: id } };
            const holds = await applyHolds(holding, NO_HOLDS);
            queryClient.setQueryData(holdKeys.team(team), holds);
            done = "Applied: auto-lineup and the lanes plan with it now";
          } else if (chip.kind === "lane" && chip.lane) {
            const a = chip.lane;
            if (a.op === "start") {
              const body = { player_id: a.holder.espn_id, proposal_id: id };
              done = (await startStreamLane.whole({ getToken, path: { team_id: team }, body })).message;
            } else if (a.op === "stop" && a.lane_id != null) {
              const stop = { getToken, path: { team_id: team, lane_id: a.lane_id }, query: { proposal_id: id } };
              done = (await stopStreamLane.whole(stop)).message;
            } else if (a.lane_id != null) {
              const body = { status: a.op === "pause" ? ("paused" as const) : ("active" as const), proposal_id: id };
              const change = { getToken, path: { team_id: team, lane_id: a.lane_id }, body };
              done = (await updateStreamLane.whole(change)).message;
            }
          } else if (chip.kind === "cancel_pickup" && chip.pickup) {
            await cancelPickup({
              getToken,
              path: { team_id: team, pickup_id: chip.pickup.pickup_id },
              query: { proposal_id: id },
            });
            done = `Pickup of ${chip.pickup.add.name} cancelled`;
          } else {
            throw new Error("This chip can't be applied here");
          }
          patch(id, { state: "sent", sent_at: new Date().toISOString() });
          toast.success(done);
        } catch (err) {
          const e = toApiError(err);
          const state = (e.data as { state?: string } | undefined)?.state;
          if (e.code === "AI_PROPOSAL_NOT_PENDING" && (state === "sent" || state === "dismissed" || state === "expired")) {
            patch(id, { state, sent_at: state === "sent" ? new Date().toISOString() : null });
            toast.info(e.message);
          } else {
            toast.error(aiMessage(err, "Dime's change couldn't be applied"));
          }
          reread();
        } finally {
          setApplying(null);
          // A lane, a pickup or a hold changed: what shows them is read again
          void queryClient.invalidateQueries({ queryKey: laneKeys.team(team) });
          void queryClient.invalidateQueries({ queryKey: pickupKeys.team(team) });
          void queryClient.invalidateQueries({ queryKey: holdKeys.team(team) });
        }
      })();
    },
    [getToken, queryClient, patch, reread]
  );

  const cancelSwap = useCallback((day: number) => setStaged((s) => (swapChipOf(s, day) ? withoutStaged(s, swapChipOf(s, day)!.chip.proposal_id) : s)), []);
  const setStart = useCallback(
    (day: number, start: boolean) =>
      setStaged((s) => s.map((x) => (x === swapChipOf(s, day) ? { ...x, start } : x))),
    []
  );
  const undrop = useCallback((playerId: number) => setStaged((s) => (dropChipOf(s, playerId) ? withoutStaged(s, dropChipOf(s, playerId)!.chip.proposal_id) : s)), []);
  // A lineup chip is one write: taking one of its moves back takes the chip out of the tray
  const unstageMove = useCallback(
    (day: number, playerId: number) => setStaged((s) => (lineupChipOf(s, day, playerId) ? withoutStaged(s, lineupChipOf(s, day, playerId)!.chip.proposal_id) : s)),
    []
  );
  const discardDay = useCallback((day: number) => setStaged((s) => s.filter((x) => x.chip.day !== day)), []);
  const discardAll = useCallback(() => setStaged([]), []);

  const transactAsync = transaction.mutateAsync;
  const scheduleAsync = pickup.mutateAsync;
  const sendDays = useCallback(
    async (days: number[]) => {
      if (teamId == null) return;
      const fail = (proposalId: number, message: string) =>
        setStaged((s) => s.map((x) => (x.chip.proposal_id === proposalId ? { ...x, error: message } : x)));
      // The lineup writes made, and the error that stopped the send: what the re-reads after it go by
      const written: SentDay[] = [];
      let stopped: unknown;
      try {
        // Today's writes go one after another, each pinned to the board the one before handed back:
        // the mutation writes that board into the cache, but a ref only catches up on a render
        let board = boardRef.current;
        for (const day of days) {
          setSendingDay(day);
          for (const item of sendOrder(staged, day)) {
            const c = item.chip;
            const id = c.proposal_id;
            try {
              if (c.kind === "lineup") {
                if (!board || board.scoring_period_id == null) {
                  fail(id, "Your roster couldn't be read; try again in a moment");
                  return;
                }
                // The chip's day's board: today's as the tray holds it, a later day's read now
                const today = c.scoring_period_id === board.scoring_period_id;
                const day = { getToken, path: { team_id: teamId }, query: { scoring_period_id: c.scoring_period_id } };
                const dayBoard: LineupState | null = today ? board : await getLineup(day, null);
                if (!dayBoard) {
                  fail(id, "That day's lineup couldn't be read; try again in a moment");
                  return;
                }
                // The chip's moves from where this board has each player now, as the Week desk sends
                // its own: an earlier day's write may have carried into this day, or ESPN moved on
                const live = liveMoves(c, dayBoard);
                if (live.gone) {
                  fail(id, `${live.gone.name} is no longer on your roster`);
                  return;
                }
                if (live.moves.length === 0) {
                  // The board shows every move already (made in the Week desk, or carried forward from
                  // an earlier day's write): nothing to send, and the chip stays as proposed
                  toast.info(`${weekdayOf(c.date)}'s lineup is already set that way on ESPN; nothing to send`);
                  unstage(id);
                  continue;
                }
                const sent = await writeLineupDay(
                  queryClient,
                  teamId,
                  (body) =>
                    applyLineupMoves({ getToken, path: { team_id: teamId }, body: { ...body, proposal_id: id } }),
                  dayBoard,
                  live.moves
                );
                written.push(sent);
                if (today) board = sent.lineup;
                if (!sent.verified) toast.warning("Sent to ESPN — not confirmed yet, check your roster");
              } else if (c.kind === "scheduled") {
                if (!c.add) throw new Error("A drop on its own can't be scheduled");
                const box = startOf(item);
                await scheduleAsync({
                  teamId,
                  body: {
                    add_player_id: c.add.espn_id,
                    drop_player_id: c.drop?.espn_id ?? null,
                    scoring_period_id: c.scoring_period_id,
                    proposal_id: id,
                    start_over_idle: box != null && !box.bench,
                  },
                });
              } else {
                if (!board || board.scoring_period_id == null) {
                  fail(id, "Your roster couldn't be read; try again in a moment");
                  return;
                }
                const made = await transactAsync({
                  teamId,
                  body: {
                    add_player_id: c.add?.espn_id ?? null,
                    drop_player_id: c.drop?.espn_id ?? null,
                    expected_scoring_period_id: board.scoring_period_id,
                    roster_version: board.roster_version,
                    proposal_id: id,
                  },
                });
                board = made.lineup;
                // The later days' lineups hold the roster too; the shared mutation only refreshes today's
                void queryClient.invalidateQueries({ queryKey: lineupKeys.days(teamId) });
              }
              patch(id, { state: "sent", sent_at: new Date().toISOString() });
              unstage(id);
            } catch (err) {
              stopped = err;
              const e = toApiError(err);
              const state = (e.data as { state?: string } | undefined)?.state;
              if (e.code === "AI_PROPOSAL_NOT_PENDING" && (state === "sent" || state === "dismissed" || state === "expired")) {
                // Sent, dismissed or expired since it was staged: the chip says so and leaves the tray
                patch(id, { state, sent_at: state === "sent" ? new Date().toISOString() : null });
                unstage(id);
                toast.info(e.message);
                return;
              }
              if (staleLineup(err)) {
                // The mutation swapped the fresh board in; the move is checked against it again
                fail(id, "Your roster changed on ESPN; the board was refreshed, send again");
                return;
              }
              fail(id, aiMessage(err, "The move was refused"));
              return;
            }
          }
        }
      } finally {
        setSendingDay(null);
        // After a lineup write, the Week desk's one wave of re-reads (later days, today's moves, the matchup, the roster)
        settleLineupWrites(queryClient, teamId, written, stopped);
        reread();
      }
    },
    [teamId, staged, scheduleAsync, transactAsync, getToken, queryClient, patch, unstage, reread]
  );

  const days = useMemo(() => trayDaysOf(staged, now), [staged, now]);
  const stagedIds = useMemo(() => new Set(staged.map((x) => x.chip.proposal_id)), [staged]);
  const b = board.data;
  const waiting = teamId != null && !board.isError && b === undefined ? "Reading your roster…" : null;
  const blocked: SendBlock | null =
    teamId == null || waiting
      ? null
      : board.isError
        ? { title: "Can't send now", why: "Your roster couldn't be read from ESPN.", door: null }
        : !b
          ? sendBlock("provider_not_supported", teamId)
          : b.can_write
            ? null
            : sendBlock(b.write_blocked_reason, teamId);

  return {
    staged,
    stagedIds,
    patches,
    days,
    blocked,
    waiting,
    sendingDay,
    busy: sendingDay != null,
    stage,
    unstage,
    dismiss,
    apply,
    applying,
    cancelSwap,
    setStart,
    undrop,
    unstageMove,
    discardDay,
    discardAll,
    sendDays,
  };
}
