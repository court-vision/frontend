import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { misfit, sampleMove } from "@cv/core/desks/week/brought";
import { useDemoWeek } from "@cv/core/desks/week/useDemoWeek";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { postSampleActions } from "@cv/core/lib/generated/calls";
import { rowOf } from "@cv/core/lib/week-desk";
import type { BroughtMove } from "@cv/core/lib/week-trip";
import { toast } from "@cv/core/platform/toast";
import { useWeekStage } from "@cv/core/stores/useWeekStage";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { usePickup, type AskedPickup } from "~/to-week";
import type { WeekModel } from "./model";

/** The sample week's own move of the kind that was brought; null when there is none, or it couldn't be read. */
const fromSample = (move: BroughtMove) =>
  postSampleActions({ body: { sent: useDemoWeek.getState().sent } }).then(
    (today) => sampleMove(today?.actions ?? [], move),
    () => null
  );

/**
 * What goes with every ask of the week: a move brought from Home, and the open lanes' free agents. The move is staged as
 * soon as the week is here, as if it had been made on it, and `turn` brings today's lineup of yours into view for it.
 */
export function useBrought(model: WeekModel, turn: () => void) {
  const { demo, seen, kind, status, desk, team, weeks, marks, again } = model;
  const { link, data } = desk;
  const { press } = model.tray;
  const { lanes } = model.beside;
  const client = useQueryClient();
  const pending = useWeekStage((s) => s.pending);
  // A new one each time it is brought, though it be the same move
  const [brought, setBrought] = useState<{ action: DailyAction } | null>(null);

  const mine = demo ? null : (team?.id ?? null);
  const here = seen && pending != null && pending.teamId === mine;
  const today = data?.today_day ?? null;
  const board = today != null ? (data?.boards?.[today] ?? null) : null;
  useEffect(() => {
    if (!here) return;
    // It is the week under way's to stage, never another one's
    if (kind !== "current") return weeks?.pick(null);
    if (status !== "ready") return;
    const move = useWeekStage.getState().take(mine);
    if (!move) return;
    turn();
    const not = (why: string) => toast(`Not staged: ${move.title}`, { description: why });
    if (demo) {
      void fromSample(move).then((action) => (action ? setBrought({ action }) : not("The sample week has no move like it left.")));
      return;
    }
    const why = move.whole ? misfit(move.whole, board) : "It can't be staged from here.";
    if (!why) return setBrought({ action: move.whole!.action });
    not(why);
    void client.invalidateQueries({ queryKey: overviewKeys.all() });
    void again();
  }, [here, kind, status, weeks, mine, demo, board, turn, client, again]);

  useEffect(() => {
    if (!seen) return;
    const coming = brought?.action.transaction ? [brought.action.transaction.pickup as StreamerPlayer] : [];
    if (coming.length) link.learn("moves", coming);
    const planned = lanes.open.flatMap((l) => (l.projection?.days ?? []).map((d) => d.player.player_id));
    link.setKnown(brought ? [rowOf(brought.action)] : [], [...coming.map((f) => f.player_id), ...planned], marks);
  }, [link, lanes, marks, seen, brought]);

  // After the one above, so that the ask knows the move it stages
  useEffect(() => {
    if (!brought) return;
    const { id, title } = brought.action;
    void press({ do: "row", id }).then((after) => {
      // Null: the press has said itself why it couldn't be made
      if (after && !after.desk.rows.staged.includes(id)) toast(`Not staged: ${title}`, { description: "It can't be staged right now." });
    });
  }, [brought, press]);
}

/** A week that takes longer than this to read opens on itself, and not on what was asked for before. */
const WAITS = 120_000;

/** A pickup brought from Team: the free agents open in place of who would leave, once the week under way is here. */
export function usePickupBrought({ seen, kind, status, team, weeks }: WeekModel, open: (drop: number, add: AskedPickup["add"]) => void) {
  const asked = usePickup((s) => s.asked);
  const here = seen && asked?.teamId === team?.id ? asked : null;
  useEffect(() => {
    if (!here) return;
    if (kind !== "current") return weeks?.pick(null);
    if (status !== "ready") return;
    usePickup.setState({ asked: null });
    if (Date.now() - here.at < WAITS) open(here.drop, here.add);
  }, [here, kind, status, weeks, open]);
}
