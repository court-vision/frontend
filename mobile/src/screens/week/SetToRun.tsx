import { View } from "react-native";
import { gainText } from "@cv/core/desks/week/categories";
import { shortName } from "@cv/core/desks/week/format";
import { LANE_TAG, PICKUP_TAG, laneSummary, pickupFor } from "@cv/core/desks/week/say";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { pickupViews } from "@cv/core/lib/pickups";
import { daySpan, holdDays, holdTag } from "@cv/core/lib/steering";
import { laneNote } from "@cv/core/lib/week-desk";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { Card, Face, Rule, SlotChip, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { Section } from "~/ui/page";
import type { Beside } from "./model";

/** The pickups, the stream lanes and Dime's holds that touch the day: what happens without a tap. */
export function SetToRun({ desk, grid, day, beside: { pickups, lanes, holds } }: { desk: DeskView; grid: WeekGrid; day: number; beside: Beside }) {
  const tz = useViewerZone();
  const byStats = desk.source.format === "categories";
  const open = lanes.open.flatMap((lane) => {
    const cell = desk.lanes.find((l) => l.id === lane.id)?.cells[day];
    return cell ? [{ lane, cell }] : [];
  });
  const scheduled = pickupViews(pickups, grid.days, lanes.open.map((l) => l.id)).filter((p) => p.day === day);
  const dates = grid.days.map((d) => d.date);
  const held = holds.filter((h) => h.kind !== "pin" && holdDays(h, dates).includes(day));
  if (!scheduled.length && !open.length && !held.length) return null;
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 20, gap: 18 }}>
      {scheduled.length ? (
        <Section title="Scheduled" aside="made for you before the day's games">
          <Card>
            {scheduled.map((p, i) => (
              <View key={p.id}>
                {i ? <Rule /> : null}
                <RunRow chip="ADD" nbaId={p.add.nba_player_id} name={p.add.name} say={[pickupFor(p), p.note].filter(Boolean).join(" · ")} end={PICKUP_TAG[p.status]} bad={p.status === "failed" || p.status === "expired"} />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
      {open.length ? (
        <Section title="Stream">
          <Card>
            {open.map(({ lane, cell }, i) => (
              <View key={lane.id}>
                {i ? <Rule /> : null}
                <RunRow
                  chip="SPOT"
                  nbaId={cell.player.nba_player_id}
                  name={cell.player.name}
                  say={[`${shortName(lane.holder.name)}'s spot`, laneNote(cell) ?? laneSummary(lane, tz, byStats)].join(" · ")}
                  end={LANE_TAG[cell.state] || (cell.value ? gainText(cell.value, byStats) : "")}
                  bad={cell.state === "failed" || cell.state === "missed"}
                />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
      {held.length ? (
        <Section title="Dime's holds">
          <Card>
            {held.map((h, i) => (
              <View key={h.hold_id}>
                {i ? <Rule /> : null}
                <RunRow chip={holdTag(h.kind, h.share)} nbaId={h.player.nba_player_id} name={h.player.name} say={`${daySpan(h.starts_on, h.ends_on)} · ${h.reason}`} end="" />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </View>
  );
}

function RunRow({ chip, nbaId, name, say, end, bad }: { chip: string; nbaId: number | null | undefined; name: string; say: string; end: string; bad?: boolean }) {
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: 9, minHeight: 56 }}>
      <SlotChip>{chip}</SlotChip>
      <Face id={nbaId} name={name} size={32} />
      <View style={{ flex: 1, gap: 2 }}>
        <Name of={name} size={14.5} face="medium" />
        <T size={12} ink="text3" lines={2}>{say}</T>
      </View>
      {end ? <T size={11} face="monoMed" ink={bad ? "down" : "accent"}>{end}</T> : null}
    </View>
  );
}
