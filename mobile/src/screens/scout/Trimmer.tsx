import { useLayoutEffect, useRef } from "react";
import { PixelRatio, Pressable, View, useWindowDimensions } from "react-native";
import { selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { shortDay } from "@cv/core/desks/scout/slate";
import type { Month } from "@cv/core/desks/scout/window";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { dayAt, dayAtX, moveSpan, nearerHandle, spanDays, type Handle, type Span } from "@cv/core/lib/scout-glance";
import { FACE, alpha, contrast, mix, useGrounds, useTheme } from "~/ui/theme";

/** The months, the strip under them, and a grip on it. */
const [NAMES, STRIP, GRIP] = [28, 38, 16];
export const HIGH = NAMES + STRIP + 1;
/** The days run between the grips' own middles, half a grip in from each end. */
const INSET = GRIP * 1.5;
/** A month needs this much for its three letters, and below this much its touch reaches over its neighbors. */
const [NAMED, THIN] = [30, 44];
const GLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };
/** A month takes its new color while the grips are on their way. */
const FADE = { transitionDuration: GLIDE.duration, transitionTimingFunction: "ease-out" } as const;
const LAYER = { position: "absolute", left: 0, top: 0, height: STRIP } as const;

const DOT = PixelRatio.get();
/** Where a day lies, on a whole dot of the screen. */
const place = (day: number, days: number, width: number) => {
  "worklet";
  return Math.round((INSET + (days > 1 ? (day / (days - 1)) * (width - 2 * INSET) : 0)) * DOT) / DOT;
};

/** What `mix` answers, as `contrast` reads it. */
const hexOf = (rgb: string) => `#${rgb.match(/\d+/g)!.map((v) => Number(v).toString(16).padStart(2, "0")).join("")}`;
const HELD = { all: "all of it in the window", some: "part of it in the window", none: "not in the window" };

interface TrimmerProps {
  /** The first day there is, and today. */
  first: string;
  today: string;
  span: Span;
  /** Where his games are, from 0 to 1. */
  ticks: readonly number[];
  months: readonly Month[];
  onSpan: (span: Span) => void;
}

/**
 * The season as a strip with a tick for each game, and a part of it held between two grips. Either grip is dragged, and a
 * touch anywhere brings the nearer one there. Over it lie the months: a press on one brings both grips around it, and a
 * second press around the whole season. The grips are read out as two dials.
 */
export function Trimmer({ first, today, span, ticks, months, onSpan }: TrimmerProps) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  const { width } = useWindowDimensions();
  const days = spanDays(first, today);
  const held = useRef<Handle | null>(null);

  // ---- where the grips are, and where they were last sent ----
  const [from, to] = [useSharedValue(span.start), useSharedValue(span.end)];
  const sent = useRef(span);
  const send = useLatestCallback((next: Span, glide: boolean) => {
    // Under a finger the other grip is put in its place too, should it still be on its way from a month
    if (!glide || next.start !== sent.current.start) from.value = glide ? withTiming(next.start, GLIDE) : next.start;
    if (!glide || next.end !== sent.current.end) to.value = glide ? withTiming(next.end, GLIDE) : next.end;
    sent.current = next;
  });
  // For a span that didn't come from here
  const { start: starts, end: ends } = span;
  useLayoutEffect(() => send({ start: starts, end: ends }, true), [send, starts, ends]);

  const move = (which: Handle, day: number, glide: boolean) => {
    const next = moveSpan(span, which, day);
    if (next.start === span.start && next.end === span.end) return;
    void selectionAsync();
    send(next, glide);
    onSpan(next);
  };
  const press = useLatestCallback((px: number) => {
    held.current = nearerHandle(span, dayAtX(px, width, days, INSET));
  });
  const drag = useLatestCallback((px: number) => {
    const day = dayAtX(px, width, days, INSET);
    held.current ??= nearerHandle(span, day);
    if (held.current) move(held.current, day, false);
  });
  const tap = useLatestCallback((px: number) => {
    const day = dayAtX(px, width, days, INSET);
    const which = nearerHandle(span, day);
    if (which) move(which, day, true);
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

  // ---- the months ----
  const some = hexOf(mix(you.bg, c.surface2, 0.4));
  const inkOn = contrast(you.ink, some) > contrast(c.text, some) ? you.ink : c.text;
  const looks = {
    all: { bg: you.bg, ink: you.ink, line: mix(you.ink, you.bg, 0.3) },
    some: { bg: some, ink: inkOn, line: mix(inkOn, some, 0.3) },
    none: { bg: c.surface2, ink: c.text2, line: c.line2 },
  };
  const edges = [0, ...months.slice(1).map((m) => place(m.span.start - 0.5, days, width)), width];
  const isOn = (m: Month) => m.span.start === span.start && m.span.end === span.end;
  const choose = (m: Month) => {
    const next = isOn(m) ? { start: 0, end: days - 1 } : m.span;
    void selectionAsync();
    send(next, true);
    onSpan(next);
  };

  // ---- what moves: the grips, and a window over the strip as it looks when it is held ----
  const start = useAnimatedStyle(() => ({ transform: [{ translateX: place(from.value, days, width) - GRIP }] }));
  const end = useAnimatedStyle(() => ({ transform: [{ translateX: place(to.value, days, width) }] }));
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: place(from.value, days, width) }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: place(to.value, days, width) - place(from.value, days, width) - width }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - place(to.value, days, width) }] }));
  const marks = (color: string, opacity: number) => ticks.map((t, i) => <View key={i} style={{ position: "absolute", left: place(Math.round(t * (days - 1)), days, width) - 1, top: 12, width: 2, height: STRIP - 24, backgroundColor: color, opacity }} />);
  const grip = (which: Handle) => {
    const day = span[which];
    return (
      <Animated.View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={which === "start" ? "From" : "To"}
        accessibilityValue={{ text: which === "end" && day === days - 1 ? "today" : shortDay(dayAt(first, day)) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => move(which, Math.min(days - 1, Math.max(0, day + (nativeEvent.actionName === "increment" ? 1 : -1))), true)}
        style={[{ ...LAYER, width: GRIP, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2.5, backgroundColor: you.bg }, which === "start" ? start : end]}
      >
        {[0, 1].map((i) => <View key={i} style={{ width: 1.5, height: 13, backgroundColor: you.ink2 }} />)}
      </Animated.View>
    );
  };
  return (
    <View style={{ width, height: HIGH, borderBottomWidth: 1, borderColor: page.line }}>
      <View style={{ width, height: NAMES }}>
        {months.map((m, i) => {
          const wide = edges[i + 1]! - edges[i]!;
          const look = looks[m.held];
          return (
            <Pressable
              key={m.key}
              accessibilityRole="button"
              accessibilityState={{ selected: m.held === "all" }}
              accessibilityLabel={`${m.name}, ${m.games || "no"} ${m.games === 1 ? "game" : "games"}, ${HELD[m.held]}`}
              accessibilityHint={isOn(m) ? "Shows the whole season" : undefined}
              hitSlop={wide < THIN ? { left: 8, right: 8 } : undefined}
              onPress={() => choose(m)}
              style={{ position: "absolute", left: edges[i], top: 0, width: wide, height: NAMES, zIndex: wide < THIN ? 1 : 0 }}
            >
              <Animated.View style={{ width: wide, height: NAMES, alignItems: "center", justifyContent: "center", backgroundColor: look.bg, transitionProperty: "backgroundColor", ...FADE }}>
                {wide < NAMED ? null : <Animated.Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: FACE.semi, fontSize: 12, color: look.ink, transitionProperty: "color", ...FADE }}>{m.label}</Animated.Text>}
              </Animated.View>
              {i < months.length - 1 ? <View style={{ position: "absolute", right: 0, top: 0, width: 1, height: NAMES, backgroundColor: look.line }} /> : null}
            </Pressable>
          );
        })}
      </View>
      <GestureDetector gesture={both}>
        <View collapsable={false} style={{ width, height: STRIP, overflow: "hidden", backgroundColor: c.surface2 }}>
          <View pointerEvents="none" accessibilityElementsHidden style={{ ...LAYER, width }}>
            {edges.slice(1, -1).map((x) => <View key={x} style={{ position: "absolute", left: x - 1, top: 0, width: 1, height: STRIP, backgroundColor: c.line2 }} />)}
            {marks(c.text3, 0.7)}
            <Animated.View style={[{ ...LAYER, width, overflow: "hidden" }, left]}>
              <Animated.View style={[{ ...LAYER, width, overflow: "hidden" }, right]}>
                <Animated.View style={[{ ...LAYER, width }, still]}>
                  <View style={{ ...LAYER, width, backgroundColor: alpha(c.text, 0.13), borderTopWidth: 2, borderBottomWidth: 2, borderColor: you.bg }} />
                  {marks(page.ink, 1)}
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </View>
          {grip("start")}
          {grip("end")}
        </View>
      </GestureDetector>
    </View>
  );
}
