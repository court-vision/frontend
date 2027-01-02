import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { TEAM_DESK } from "@cv/core/desks/desk/routes";
import { useSport } from "@cv/core/desks/desk/useSport";
import { monthDay, periodRange } from "@cv/core/desks/week/format";
import { opens, weekOpp } from "@cv/core/lib/season-weeks";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { setDemo } from "~/demo";
import { Chip, Icon, Rule, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note } from "~/ui/page";
import { DayBars } from "./DayBars";
import type { WeekModel, Weeks } from "./model";
import type { Seam } from "./seam";

const mark = require("../../../assets/mark.png") as number;

const HEAD = 44;
/** The days under it, down to the band. */
const DAYS = 124;

/** What a press picks another of: its name, and a chevron where there are others. */
function Pick({ children, label, hint, strong, onPress }: { children: string; label?: string; hint: string; strong?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessible
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label ?? children}
      accessibilityHint={onPress ? hint : undefined}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => ({ flexShrink: strong ? 1 : 0, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <T size={strong ? 16 : 15} face={strong ? "display" : "medium"} ink={strong ? "text" : "text2"} lines={1} grows={1.15} style={{ flexShrink: 1 }}>{children}</T>
      {onPress ? <Icon name="chevron.down" size={11} ink="text3" /> : null}
    </Pressable>
  );
}

/** Whose week and which, and its days: a bar for each, to pick one on. */
export function Top({ model, desk, grid, seam, day, onDay }: { model: WeekModel; desk: DeskView | null; grid: WeekGrid | null; seam: Seam; day: number; onDay: (day: number) => void }) {
  const [open, setOpen] = useState<"teams" | "weeks" | null>(null);
  const { weeks, team, teams } = model;
  const source = desk?.source ?? null;
  const picked = weeks?.picked ? weeks.choices.find((w) => w.kind === weeks.picked!.kind && w.period === weeks.picked!.period) : null;
  const period = picked?.period ?? source?.period;
  const days = source?.days ?? [];
  const range = days.length ? periodRange(days[0]!.date, days[days.length - 1]!.date) : picked ? periodRange(picked.start, picked.end) : null;
  const week = period != null ? `Week ${period}` : "This week";
  const shut = () => setOpen(null);
  return (
    <View style={{ width: seam.width }}>
      {model.demo ? <View style={{ paddingHorizontal: 14, paddingTop: 6 }}><Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
      <View style={{ height: HEAD, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 14, gap: 9 }}>
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 30, height: 30 }} />
        {team ? <Pick strong hint="Pick a team" onPress={teams.length > 1 ? () => setOpen("teams") : undefined}>{team.name}</Pick> : null}
        <View style={{ flex: 1 }} />
        <Pick label={[week, range].filter(Boolean).join(", ")} hint="Pick a week" onPress={weeks ? () => { weeks.want(); setOpen("weeks"); } : undefined}>{week}</Pick>
      </View>
      {desk && grid ? <DayBars source={desk.source} grid={grid} seam={seam} high={DAYS} day={day} onDay={onDay} /> : null}
      <Choose title="Your teams" open={open === "teams"} onClose={shut} of={teams.map((t) => ({ key: t.id, title: t.name, say: t.tag }))} value={team?.id ?? null} onPick={model.selectTeam} />
      {weeks ? <WeekSheet weeks={weeks} open={open === "weeks"} onClose={shut} /> : null}
    </View>
  );
}

/** The day on screen by name: "Tonight", "Thu 1/1". */
export function useDayWord() {
  const { weekly, dayName, words } = useSport();
  return (d: { dow: string; date: string; index: number }, todayIndex: number | null) => (d.index === todayIndex ? words.now : weekly ? dayName(d) : `${d.dow.slice(0, 3)} ${monthDay(d.date)}`);
}

function WeekSheet({ weeks, open, onClose }: { weeks: Weeks; open: boolean; onClose: () => void }) {
  const { choices, picked, staged } = weeks;
  const { does } = useSport();
  const season = does.team ? (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          onClose();
          router.push(TEAM_DESK as Href);
        }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 20, paddingVertical: 9, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <T size={15.5} face="medium">Rest of season</T>
          <T size={12.5} ink="text2" lines={1}>Each player’s worth, the standings and trades</T>
        </View>
        <Icon name="chevron.right" size={14} ink="text3" />
      </Pressable>
      <Rule />
    </>
  ) : null;
  return (
    <Choose
      title="Weeks"
      open={open}
      onClose={onClose}
      of={choices.map((w) => ({
        key: w.period,
        title: `Week ${w.period} · ${periodRange(w.start, w.end)}`,
        say: [w.kind === "current" && "This week", w.playoffs && "Playoffs", weekOpp(w), w.partial, staged.has(w.period) && "Changes not sent"].filter(Boolean).join(" · "),
        aside: w.result ? <Chip tone={w.result.kind === "win" ? "up" : w.result.kind === "loss" ? "down" : "text3"}>{`${w.result.letter} ${w.result.score}`}</Chip> : null,
        shut: !opens(w),
      }))}
      value={picked?.period ?? choices.find((w) => w.kind === "current")?.period ?? null}
      onPick={(period) => {
        const kind = choices.find((w) => w.period === period)?.kind;
        weeks.pick(kind && kind !== "current" ? { period, kind } : null);
      }}
      head={season}
      foot={weeks.reading || weeks.error ? <T size={13} ink="text3" style={{ padding: 20 }}>{weeks.error ?? "Reading the other weeks…"}</T> : null}
    />
  );
}
