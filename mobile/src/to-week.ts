import { create } from "zustand";
import { router, type Href } from "expo-router";
import { WEEK_DESK } from "@cv/core/desks/desk/routes";
import type { HomeModel } from "@cv/core/desks/home/model";
import type { Pickup } from "@cv/core/desks/team/season";
import { stageable } from "@cv/core/lib/home";
import { useWeekStage } from "@cv/core/stores/useWeekStage";
import type { OverviewItem, TeamOverview } from "@cv/core/types/team-overview";

/** Week itself: the season, which may be open over it, closes. */
export const openWeek = () => router.dismissTo(WEEK_DESK as Href);

/** Opens Week on a team, with one of its moves ready in the tray there. Nothing is sent from here. */
export function toWeek({ demo, pick }: Pick<HomeModel, "demo" | "pick">, team: TeamOverview, item?: OverviewItem) {
  pick(team.team_id);
  if (item && stageable(team, item)) {
    const { action } = item;
    useWeekStage.getState().put(demo ? null : team.team_id, { id: action.id, kind: action.kind, title: action.title, whole: { action, period: team.scoring_period_id } });
  }
  openWeek();
}

/** A pickup another screen asked Week to open its free agents on: who would leave, and whom they start with. */
export interface AskedPickup {
  teamId: number;
  drop: number;
  add: Pickup["add"];
  /** When it was asked for. */
  at: number;
}
export const usePickup = create<{ asked: AskedPickup | null }>()(() => ({ asked: null }));

/** Opens Week's free agents in place of one of your players, at the one to add. He is staged there, by a press. */
export function toPickup(teamId: number, { add, drop }: Pickup) {
  usePickup.setState({ asked: { teamId, drop, add, at: Date.now() } });
  openWeek();
}
