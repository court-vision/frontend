import { useMemo } from "react";
import { PixelRatio, Pressable, StyleSheet, View } from "react-native";
import { selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSport } from "@cv/core/desks/desk/useSport";
import type { DeskSource, WeekGrid } from "@cv/core/types/week-desk";
import { T } from "~/ui/bits";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { barsOf, type Three } from "./bars";
import type { Seam } from "./seam";

/** The days' names over the bars, and a number on one. */
const [NAMES, TEXT] = [22, 15];
/** This many days have room for their names and for tenths. */
const NAMED = 8;

interface DayBarsProps {
  source: DeskSource;
  grid: WeekGrid;
  seam: Seam;
  high: number;
  day: number;
  onDay: (day: number) => void;
}

/**
 * The week's points, a solid bar for each day, side by side. As the matchup is pulled in each one turns into what you are
 * ahead or behind by that day, and as their roster is, into their points. A day is picked on it.
 */
export function DayBars({ source, grid, seam, high, day, onDay }: DayBarsProps) {
  const { c, dark } = useTheme();
  const { you } = useGrounds();
  const { weekly, dayName, words } = useSport();
  const { at, width } = seam;
  const { days, todayIndex } = source;
  const count = days.length;
  const many = count > NAMED;
  const byCategory = source.format === "categories";
  const each = width / Math.max(1, count);
  const { even, days: bars } = useMemo(() => barsOf(grid, { top: NAMES, bottom: high, text: TEXT, tenths: !many, snap: PixelRatio.roundToNearestPixel }, byCategory), [grid, high, many, byCategory]);
  const theirs = dark ? 0.75 : 0.6;
  const inks = { you: [you.bg, mix(you.bg, c.bg, 0.42)], opp: [mix(c.text3, c.bg, theirs), mix(c.text3, c.bg, theirs * 0.45)] } as const;

  const over = useSharedValue(day);
  const pick = (to: number) => {
    void selectionAsync();
    onDay(to);
  };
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
  const zero = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(1 - at.value) }));
  const shown = [
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 3) })),
  ];
  const left = (i: number) => PixelRatio.roundToNearestPixel(each * i);
  return (
    <GestureDetector gesture={drag}>
      <View collapsable={false} style={{ width, height: high }}>
        {count > 1 ? <View style={{ position: "absolute", left: left(day), width: left(day + 1) - left(day), top: 0, bottom: 0, backgroundColor: alpha(c.text, 0.07) }} /> : null}
        <View accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height: high, overflow: "hidden" }}>
          {bars.map((bar, i) => {
            const place = { x: left(i), wide: left(i + 1) - left(i) };
            const [solid, light] = [0, 1].map((k) => [inks.you[k]!, inks[bar.behind ? "opp" : "you"][k]!, inks.opp[k]!]) as [string[], string[]];
            return (
              <View key={days[i]?.date ?? i} style={{ position: "absolute", left: place.x, top: 0, width: place.wide, height: high }}>
                {bar.rest[0] < bar.top[0] || bar.rest[2] < bar.top[2] ? <Bar at={at} from={bar.rest} to={bar.top} inks={light} /> : null}
                <Bar at={at} from={bar.top} to={bar.foot} inks={bar.soon ? light : solid} />
              </View>
            );
          })}
          {shown.map((style, view) => (
            <Animated.View key={view} style={[{ position: "absolute", left: 0, top: 0, width, height: high }, style]}>
              {bars.map(({ say, text }, i) => (
                <View key={days[i]?.date ?? i} style={{ position: "absolute", left: left(i) - 8, top: say[view], width: each + 16, height: TEXT, justifyContent: "center" }}>
                  <T size={many ? 9.5 : 11} face={i === day ? "monoSemi" : "monoMed"} ink={i === day ? "text" : "text2"} lines={1} grows={1} style={{ textAlign: "center", letterSpacing: -0.5 }}>{text[view]}</T>
                </View>
              ))}
            </Animated.View>
          ))}
          <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: even, height: 1, backgroundColor: c.text2 }, zero]} />
        </View>
        {count > 1
          ? days.map((d) => {
              const [on, today] = [d.index === day, d.index === todayIndex];
              const name = today && !many ? "Today" : weekly ? d.dow : many && !on ? d.dow[0] : d.dow.slice(0, 3);
              return (
                <Pressable
                  key={d.date}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={[`${dayName(d)}${today ? `, ${weekly ? words.during : "today"}` : ""}`, bars[d.index] && `you ${bars[d.index]!.text[0]}, them ${bars[d.index]!.text[2]}${byCategory ? " categories" : ""}${bars[d.index]!.soon ? " projected" : ""}`].filter(Boolean).join(", ")}
                  onPress={() => pick(d.index)}
                  style={{ position: "absolute", left: left(d.index), top: 0, width: each, height: high, alignItems: "center", paddingTop: 4 }}
                >
                  <T size={many ? 11.5 : 12.5} face={on ? "semi" : "medium"} ink={on ? "text" : "text2"} lines={1} grows={1.1}>{name}</T>
                </Pressable>
              );
            })
          : null}
      </View>
    </GestureDetector>
  );
}

/** Between two heights that go with the view. It is one point high and stretched, so nothing is laid out while it moves, and it goes a hair under the next one: no light between them. */
export function Bar({ at, from, to, inks }: { at: SharedValue<number>; from: Three; to: Three; inks: string[] }) {
  const style = useAnimatedStyle(() => {
    const [top, foot] = [interpolate(at.value, [0, 1, 2], [...from]), interpolate(at.value, [0, 1, 2], [...to])];
    const tall = Math.max(0.001, foot - top);
    // It stretches from its own middle
    return { backgroundColor: interpolateColor(at.value, [0, 1, 2], inks), transform: [{ translateY: top + (tall - 1) / 2 }, { scaleY: tall }] };
  }, [from.join(), to.join(), inks.join()]);
  return <Animated.View style={[{ position: "absolute", left: 0, right: -StyleSheet.hairlineWidth, top: 0, height: 1 }, style]} />;
}
