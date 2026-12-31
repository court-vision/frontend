import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { monthDay, periodRange } from "@cv/core/desks/week/format";
import { opens, weekOpp } from "@cv/core/lib/season-weeks";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { setDemo } from "~/demo";
import { Chip, Icon, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note } from "~/ui/page";
import { DayBars } from "./DayBars";
import type { WeekModel, Weeks } from "./model";
import type { Seam } from "./seam";

const mark = require("../../../assets/mark.png") as number;

const HEAD = 44;
/** The days under it, down to the band. */
const DAYS = 124;

/** Which week, and its days: a bar for each, to pick one on. */
export function Top({ model, desk, grid, seam, day, onDay }: { model: WeekModel; desk: DeskView | null; grid: WeekGrid | null; seam: Seam; day: number; onDay: (day: number) => void }) {
  const [open, setOpen] = useState(false);
  const { weeks } = model;
  const source = desk?.source ?? null;
  const picked = weeks?.picked ? weeks.choices.find((w) => w.kind === weeks.picked!.kind && w.period === weeks.picked!.period) : null;
  const period = picked?.period ?? source?.period;
  const days = source?.days ?? [];
  const range = days.length ? periodRange(days[0]!.date, days[days.length - 1]!.date) : picked ? periodRange(picked.start, picked.end) : null;
  return (
    <View style={{ width: seam.width }}>
      {model.demo ? <View style={{ paddingHorizontal: 14, paddingTop: 6 }}><Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
      <View style={{ height: HEAD, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 14, gap: 9 }}>
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 30, height: 30 }} />
        <Pressable
          disabled={!weeks}
          accessibilityRole={weeks ? "button" : undefined}
          accessibilityLabel={[period != null ? `Week ${period}` : "This week", range].filter(Boolean).join(", ")}
          accessibilityHint={weeks ? "Pick a week" : undefined}
          hitSlop={10}
          onPress={() => { weeks?.want(); setOpen(true); }}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <T size={15} face="medium" ink="text2" lines={1} grows={1.15}>{period != null ? `Week ${period}` : "This week"}</T>
          {weeks ? <Icon name="chevron.down" size={11} ink="text3" /> : null}
        </Pressable>
      </View>
      {desk && grid ? <DayBars source={desk.source} grid={grid} seam={seam} high={DAYS} day={day} onDay={onDay} /> : null}
      {weeks ? <WeekSheet weeks={weeks} open={open} onClose={() => setOpen(false)} /> : null}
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
      foot={weeks.reading || weeks.error ? <T size={13} ink="text3" style={{ padding: 20 }}>{weeks.error ?? "Reading the other weeks…"}</T> : null}
    />
  );
}
