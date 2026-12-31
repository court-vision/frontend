import type { ScheduledPickupList } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneList } from "@cv/core/types/stream-lane";

/** What the server reads of a team beside its week. */
export interface BesideWeek {
  protectedIds: ReadonlySet<number>;
  pickups: ScheduledPickupList;
  lanes: StreamLaneList;
}

/** Changes with any of it, so the desk is drawn again (`WeekDeskLink.setKnown`). */
export const marksOf = ({ protectedIds, pickups, lanes }: BesideWeek): string =>
  JSON.stringify([
    [...protectedIds],
    pickups.pending.map((p) => p.id),
    lanes.open.map((l) => [l.id, l.status, l.holder.player_id, l.projection?.as_of, l.events.length]),
  ]);
