import { useEffect, useRef } from "react";
import { Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { monthDay } from "@cv/core/desks/week/format";
import type { WeekDay } from "@cv/core/types/week-desk";
import { T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

export interface Tab {
  key: string;
  top: string;
  under: string;
  /** Read out in place of the two. */
  say: string;
  today: boolean;
}

/** The days as tabs, today's marked. */
export function useDayTabs(days: readonly WeekDay[], todayIndex: number | null): Tab[] {
  const { weekly, dayName, words } = useSport();
  return days.map((d) => {
    const today = d.index === todayIndex;
    return { key: d.date, top: weekly ? d.dow : d.dow.slice(0, 3), under: today ? words.tag : monthDay(d.date), say: `${dayName(d)}${today ? `, ${weekly ? words.during : "today"}` : ""}`, today };
  });
}

/** How many tabs fit side by side: past that the strip scrolls. */
const FIT = 8;

/** The strip of tabs that stays on top while the page scrolls under it. */
export function Strip({ tabs, at, onAt, shut }: { tabs: readonly Tab[]; at: number; onAt: (i: number) => void; shut?: (i: number) => boolean }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const strip = useRef<ScrollViewInstance>(null);
  const each = tabs.length > FIT ? width / (FIT - 0.5) : width / tabs.length;
  useEffect(() => strip.current?.scrollTo({ x: Math.max(0, each * (at + 0.5) - width / 2), animated: true }), [at, each, width]);
  const row = tabs.map((t, i) => {
    const on = i === at;
    const off = shut?.(i) ?? false;
    return (
      <Pressable
        key={t.key}
        accessibilityRole="tab"
        disabled={off}
        accessibilityState={{ selected: on, disabled: off }}
        accessibilityLabel={t.say}
        onPress={() => onAt(i)}
        style={{ width: each, height: 48, opacity: off ? 0.4 : 1, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: on ? c.todayHead : "transparent", borderBottomWidth: 2, borderBottomColor: on ? c.accent : "transparent" }}
      >
        <T size={12} face="medium" ink={on ? "text" : "text2"} lines={1} caps>{t.top}</T>
        <T size={10} face="mono" ink={t.today ? "accent" : "text3"} lines={1}>{t.under}</T>
      </Pressable>
    );
  });
  return (
    <View accessibilityRole="tablist" style={{ backgroundColor: c.bg, borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: c.line2 }}>
      {tabs.length > FIT ? <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false}>{row}</ScrollView> : <View style={{ flexDirection: "row" }}>{row}</View>}
    </View>
  );
}
