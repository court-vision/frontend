import { useRef } from "react";
import { View, useWindowDimensions } from "react-native";
import { selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { shortDay } from "@cv/core/desks/scout/slate";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { dayAt, dayAtX, moveSpan, nearerHandle, spanDays, type Handle, type Span } from "@cv/core/lib/scout-glance";
import { alpha, useGrounds, useTheme } from "~/ui/theme";

const [HIGH, GRIP] = [38, 16];

interface TrimmerProps {
  /** The first day there is, and today. */
  first: string;
  today: string;
  span: Span;
  /** Where his games are, from 0 to 1. */
  ticks: readonly number[];
  onSpan: (span: Span) => void;
}

/**
 * The season as a strip with a tick for each game, and a part of it held between two grips. Either grip is dragged, and a
 * touch anywhere brings the nearer one there. The grips are read out as two dials.
 */
export function Trimmer({ first, today, span, ticks, onSpan }: TrimmerProps) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  const { width } = useWindowDimensions();
  const days = spanDays(first, today);
  // The days run between the grips' own middles, half a grip in from each end
  const inset = GRIP * 1.5;
  const x = (day: number) => inset + (days > 1 ? (day / (days - 1)) * (width - 2 * inset) : 0);
  const held = useRef<Handle | null>(null);

  const move = (which: Handle, day: number) => {
    const to = moveSpan(span, which, day);
    if (to.start === span.start && to.end === span.end) return;
    void selectionAsync();
    onSpan(to);
  };
  const press = useLatestCallback((px: number) => {
    held.current = nearerHandle(span, dayAtX(px, width, days, inset));
  });
  const drag = useLatestCallback((px: number) => {
    const day = dayAtX(px, width, days, inset);
    held.current ??= nearerHandle(span, day);
    if (held.current) move(held.current, day);
  });
  const tap = useLatestCallback((px: number) => {
    const day = dayAtX(px, width, days, inset);
    const which = nearerHandle(span, day);
    if (which) move(which, day);
  });
  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onBegin: (e) => {
      scheduleOnRN(press, e.x);
    },
    onUpdate: (e) => {
      scheduleOnRN(drag, e.x);
    },
  });
  const touch = useTapGesture({
    onActivate: (e) => {
      scheduleOnRN(tap, e.x);
    },
  });
  const both = useSimultaneousGestures(pan, touch);

  const [from, to] = [x(span.start), x(span.end)];
  const grip = (which: Handle) => {
    const day = span[which];
    return (
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={which === "start" ? "From" : "To"}
        accessibilityValue={{ text: which === "end" && day === days - 1 ? "today" : shortDay(dayAt(first, day)) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => move(which, Math.min(days - 1, Math.max(0, day + (nativeEvent.actionName === "increment" ? 1 : -1))))}
        style={{ position: "absolute", left: which === "start" ? from - GRIP : to, top: 0, width: GRIP, height: HIGH, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2.5, backgroundColor: you.bg }}
      >
        {[0, 1].map((i) => <View key={i} style={{ width: 1.5, height: 13, backgroundColor: you.ink2 }} />)}
      </View>
    );
  };
  return (
    <GestureDetector gesture={both}>
      <View collapsable={false} style={{ width, height: HIGH, backgroundColor: c.surface2 }}>
        <View pointerEvents="none" style={{ position: "absolute", left: from, width: Math.max(0, to - from), top: 0, height: HIGH, backgroundColor: alpha(c.text, 0.13), borderTopWidth: 2, borderBottomWidth: 2, borderColor: you.bg }} />
        <View pointerEvents="none" accessibilityElementsHidden style={{ position: "absolute", left: 0, top: 0, width, height: HIGH }}>
          {ticks.map((t, i) => {
            const day = Math.round(t * (days - 1));
            const inside = day >= span.start && day <= span.end;
            return <View key={i} style={{ position: "absolute", left: x(day) - 1, top: 12, width: 2, height: HIGH - 24, backgroundColor: inside ? page.ink : c.text3, opacity: inside ? 1 : 0.7 }} />;
          })}
        </View>
        {grip("start")}
        {grip("end")}
      </View>
    </GestureDetector>
  );
}
