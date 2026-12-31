import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { oppShort, pts, shortName, signed } from "@cv/core/desks/week/format";
import { GROUP_SAY, LANE_TAG, PICKUP_TAG, laneSummary, lineSay, pickupFor, playingText, seatSay } from "@cv/core/desks/week/say";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { pickupViews } from "@cv/core/lib/pickups";
import { daySpan, holdDays, holdTag, pinTitle, pinsByDay } from "@cv/core/lib/steering";
import { laneNote } from "@cv/core/lib/week-desk";
import { healthOf } from "@cv/core/lib/week-grid";
import type { DeskView, Seat, SlotRowDef, WeekGrid } from "@cv/core/types/week-desk";
import type { TeamHold } from "@cv/core/types/team-hold";
import { openPlayer } from "~/player";
import { Card, Chip, Face, Icon, Rule, SlotChip, T } from "~/ui/bits";
import { Section } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import type { Beside } from "./model";

const GROUPS = ["active", "bench", "ir"] as const;

/** One day's lineup, spot by spot, and what is set to run that day. */
export function LineupDay({ desk, grid, day, beside }: { desk: DeskView; grid: WeekGrid; day: number; beside: Beside }) {
  const { slots } = grid.lineups;
  const seats = grid.lineups.seats[day] ?? [];
  const pins = useMemo(() => pinsByDay(beside.holds, grid.days.map((d) => d.date))[day], [beside.holds, grid.days, day]);
  const you = grid.you[day]?.projected ?? 0;
  const opp = grid.opp[day]?.projected ?? 0;
  const edge = you - opp;
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 18 }}>
      <View accessible accessibilityLabel={`${playingText(grid, day)}, ${pts(you)} to ${pts(opp)}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2 }}>
        <T size={13} ink="text2" style={{ flex: 1 }}>{playingText(grid, day)}</T>
        <T size={13} face="mono">{pts(you)} <T size={13} ink="text3">vs</T> {pts(opp)}</T>
        <Chip tone={edge > 0.05 ? "up" : edge < -0.05 ? "down" : "text3"}>{signed(edge)}</Chip>
      </View>
      {GROUPS.map((group) => {
        const rows = slots.flatMap((def, i) => (def.group === group ? [{ def, seat: seats[i] ?? null }] : []));
        if (!rows.length) return null;
        const card = (
          <Card key={group}>
            {rows.map(({ def, seat }, i) => (
              <View key={def.key}>
                {i ? <Rule /> : null}
                <SeatRow def={def} seat={seat} shielded={!!seat && beside.protectedIds.has(seat.player.id)} pin={(seat && pins?.get(seat.player.id)) ?? null} />
              </View>
            ))}
          </Card>
        );
        return group === "active" ? card : <Section key={group} title={GROUP_SAY[group].label} aside={GROUP_SAY[group].note}>{card}</Section>;
      })}
      <SetToRun desk={desk} grid={grid} day={day} beside={beside} />
    </View>
  );
}

function SeatRow({ def, seat, shielded, pin }: { def: SlotRowDef; seat: Seat | null; shielded: boolean; pin: TeamHold | null }) {
  const { c } = useTheme();
  const { box, does } = useSport();
  const gameTime = useGameTime();
  if (!seat) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, height: 56 }}>
        <SlotChip>{def.slot}</SlotChip>
        <T size={14} ink={def.group === "active" ? "warn" : "text3"}>{def.group === "active" ? "Open" : "Empty"}</T>
      </View>
    );
  }
  const { player: p, cell } = seat;
  const say = seatSay(cell, box);
  const said = lineSay(cell, box);
  const facts = [
    p.team,
    said ?? (cell.opp ? oppShort(cell.opp) : null),
    cell.state === "live" ? cell.note : cell.state === "final" ? "final" : cell.state === "upcoming" && cell.note ? gameTime(cell.note, cell.date) : null,
  ].filter(Boolean);
  const health = healthOf(p.injury);
  const opens = p.nbaId != null && does.scout;
  const quiet = def.group !== "active" || say.points == null;
  return (
    <Pressable
      disabled={!opens}
      accessibilityRole={opens ? "link" : undefined}
      accessibilityLabel={[def.slot, p.name, health !== "ok" && p.injury?.replace(/_/g, " ").toLowerCase(), facts.join(", "), say.points == null ? say.why : `${say.points} ${say.under}`, shielded && "protected", pin && pinTitle(pin)].filter(Boolean).join(", ")}
      onPress={() => openPlayer(p.nbaId!)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, height: 56, opacity: pressed ? 0.6 : 1 })}
    >
      <SlotChip>{def.slot}</SlotChip>
      <Face id={p.nbaId} name={p.name} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={15} face="medium" lines={1} style={{ flexShrink: 1, color: quiet ? c.text2 : c.text }}>{p.name}</T>
          {health !== "ok" ? <T size={10.5} face="monoMed" ink={health === "out" ? "down" : "warn"}>{health === "out" ? "OUT" : "DTD"}</T> : null}
          {shielded ? <Icon name="shield.fill" size={11} ink="text3" /> : null}
          {pin ? <Icon name="pin.fill" size={11} ink="text3" /> : null}
        </View>
        <T size={12} ink={cell.state === "live" ? "live" : "text3"} lines={1}>{facts.join(" · ")}</T>
      </View>
      {say.points == null ? (
        <T size={12.5} ink="text3">{say.why}</T>
      ) : (
        <View style={{ alignItems: "flex-end", gap: 1 }}>
          <T size={16} face="monoMed" ink={say.live ? "live" : cell.state === "upcoming" ? "text2" : quiet ? "text3" : "text"}>{say.points}</T>
          <T size={10.5} ink="text3">{say.under}</T>
        </View>
      )}
    </Pressable>
  );
}

/** The pickups, the stream lanes and Dime's holds that touch the day: what happens without a tap. */
function SetToRun({ desk, grid, day, beside: { pickups, lanes, holds } }: { desk: DeskView; grid: WeekGrid; day: number; beside: Beside }) {
  const tz = useViewerZone();
  const open = lanes.open.flatMap((lane) => {
    const cell = desk.lanes.find((l) => l.id === lane.id)?.cells[day];
    return cell ? [{ lane, cell }] : [];
  });
  const scheduled = pickupViews(pickups, grid.days, lanes.open.map((l) => l.id)).filter((p) => p.day === day);
  const dates = grid.days.map((d) => d.date);
  const held = holds.filter((h) => h.kind !== "pin" && holdDays(h, dates).includes(day));
  return (
    <>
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
                  say={[`${shortName(lane.holder.name)}'s spot`, laneNote(cell) ?? laneSummary(lane, tz)].join(" · ")}
                  end={LANE_TAG[cell.state] || (cell.value ? `+${pts(cell.value)}` : "")}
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
    </>
  );
}

function RunRow({ chip, nbaId, name, say, end, bad }: { chip: string; nbaId: number | null | undefined; name: string; say: string; end: string; bad?: boolean }) {
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: 9, minHeight: 56 }}>
      <SlotChip>{chip}</SlotChip>
      <Face id={nbaId} name={name} size={32} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14.5} face="medium" lines={1}>{name}</T>
        <T size={12} ink="text3" lines={2}>{say}</T>
      </View>
      {end ? <T size={11} face="monoMed" ink={bad ? "down" : "accent"}>{end}</T> : null}
    </View>
  );
}
