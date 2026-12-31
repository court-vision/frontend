import { useEffect, useRef, useState, type ReactNode } from "react";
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

/**
 * One page a tab, side by side: a swipe turns to the next. Only the one in view and its neighbours are drawn. The
 * strip follows the finger, and a tab pressed takes the pages there without the ones passed on the way counting.
 */
export function Pages({ count, at, onAt, page }: { count: number; at: number; onAt: (i: number) => void; page: (i: number) => ReactNode }) {
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [start] = useState({ x: at * width, y: 0 });
  const shown = useRef(at);
  // Where the pages are on their way to: the first one shown, until they are laid out and there
  const goingTo = useRef<number | null>(at);
  const placed = useRef(false);
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = goingTo.current = at;
    pager.current?.scrollTo({ x: at * width, animated: true });
  }, [at, width]);
  const settle = (x: number) => {
    const i = Math.max(0, Math.min(count - 1, Math.round(x / width)));
    if (goingTo.current != null) {
      if (i !== goingTo.current) return;
      goingTo.current = null;
    }
    if (i === shown.current) return;
    shown.current = i;
    onAt(i);
  };
  return (
    <ScrollView
      ref={pager}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      contentOffset={start}
      onContentSizeChange={() => {
        if (!placed.current) pager.current?.scrollTo({ x: shown.current * width, animated: false });
        placed.current = true;
      }}
      scrollEventThrottle={16}
      onScroll={(e) => settle(e.nativeEvent.contentOffset.x)}
      // A finger on the pages takes over from a tab's own scroll
      onScrollBeginDrag={() => (goingTo.current = null)}
      contentContainerStyle={{ alignItems: "flex-start" }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} accessibilityElementsHidden={i !== at} style={{ width }}>{Math.abs(i - at) <= 1 ? page(i) : null}</View>
      ))}
    </ScrollView>
  );
}
