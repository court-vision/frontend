import { useMemo, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Circle, Path, Line as Rule } from "react-native-svg";
import { useSport } from "@cv/core/desks/desk/useSport";
import { monthDay, periodRange } from "@cv/core/desks/week/format";
import { opens, weekOpp } from "@cv/core/lib/season-weeks";
import type { DeskView } from "@cv/core/types/week-desk";
import { setDemo } from "~/demo";
import { Chip, Icon, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note } from "~/ui/page";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import type { WeekModel, Weeks } from "./model";
import { lineOf } from "./race";

const mark = require("../../../assets/mark.png") as number;

const HEAD = 46;
/** The line over the band: its own strip under the head, which the day names reach up into. */
const HIGH = 160;
/** This many days have room for their names. */
const NAMED = 8;

/** Which week, and how it runs: over the line is theirs, under it is yours. A day is picked on it. */
export function Top({ model, desk, width, day, onDay }: { model: WeekModel; desk: DeskView | null; width: number; day: number; onDay: (day: number) => void }) {
  const [open, setOpen] = useState(false);
  const { weeks } = model;
  const source = desk?.source ?? null;
  const picked = weeks?.picked ? weeks.choices.find((w) => w.kind === weeks.picked!.kind && w.period === weeks.picked!.period) : null;
  const period = picked?.period ?? source?.period;
  const days = source?.days ?? [];
  const range = days.length ? periodRange(days[0]!.date, days[days.length - 1]!.date) : picked ? periodRange(picked.start, picked.end) : null;
  return (
    <View style={{ width }}>
      {model.demo ? <View style={{ paddingHorizontal: 14, paddingTop: 6 }}><Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
      <View style={{ height: desk ? HIGH : HEAD + 14 }}>
        {desk ? <Race desk={desk} width={width} day={day} onDay={onDay} /> : null}
        <View pointerEvents="box-none" style={{ height: HEAD, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 14, gap: 9 }}>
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
      </View>
      {weeks ? <WeekSheet weeks={weeks} open={open} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

function Race({ desk: { race, source }, width, day, onDay }: { desk: DeskView; width: number; day: number; onDay: (day: number) => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const { weekly, dayName, words } = useSport();
  const { days, todayIndex, format } = source;
  const each = width / Math.max(1, days.length);
  const line = useMemo(() => lineOf(race.points, { width, top: HEAD + 24, bottom: HIGH - 20, height: HIGH, days: days.length, floor: format === "categories" ? 2 : 30 }), [race.points, width, days.length, format]);
  const over = useSharedValue(day);
  const pick = (to: number) => {
    void selectionAsync();
    onDay(to);
  };
  const count = days.length;
  const drag = usePanGesture({
    enabled: count > 1,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: () => {
      over.value = -1;
    },
    onUpdate: (e) => {
      const to = Math.min(count - 1, Math.max(0, Math.floor(e.x / each)));
      if (to === over.value) return;
      over.value = to;
      scheduleOnRN(pick, to);
    },
  });
  const x = (i: number) => each * (i + 0.5);
  const many = count > NAMED;
  return (
    <GestureDetector gesture={drag}>
      <View style={{ position: "absolute", left: 0, top: 0, width, height: HIGH }}>
        <Svg width={width} height={HIGH} style={{ position: "absolute" }}>
          <Rule x1={0} x2={width} y1={line.even} y2={line.even} stroke={mix(c.text3, c.bg, 0.55)} strokeWidth={1} strokeDasharray="2 5" />
          <Path d={line.area} fill={you.bg} />
          <Path d={line.dots} fill={you.bg} />
          {count > 1 ? (
            <>
              <Circle cx={x(day)} cy={line.at(x(day))} r={6.5} fill={c.bg} />
              <Circle cx={x(day)} cy={line.at(x(day))} r={4} fill={c.text} />
            </>
          ) : null}
        </Svg>
        {count > 1
          ? days.map((d) => {
              const [at, on, today] = [x(d.index), d.index === day, d.index === todayIndex];
              const y = Math.min(line.at(at), line.at(at - each / 4), line.at(at + each / 4));
              const name = today && !many ? "Today" : weekly ? d.dow : many && !on ? d.dow[0] : d.dow.slice(0, 3);
              return (
                <Pressable
                  key={d.date}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${dayName(d)}${today ? `, ${weekly ? words.during : "today"}` : ""}`}
                  onPress={() => pick(d.index)}
                  style={{ position: "absolute", left: each * d.index, top: HEAD, width: each, height: HIGH - HEAD }}
                >
                  <T size={many ? 11.5 : 13} face={on ? "semi" : "medium"} ink={on ? "text" : "text2"} lines={1} grows={1.1} style={{ position: "absolute", left: -10, right: -10, top: y - HEAD - 24, textAlign: "center" }}>{name}</T>
                </Pressable>
              );
            })
          : null}
      </View>
    </GestureDetector>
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
