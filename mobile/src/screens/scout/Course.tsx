import { useMemo, useState } from "react";
import { PixelRatio, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { createAnimatedComponent, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { chanceSay, leadSay, leadsOf, momentSay, type Course as Went } from "@cv/core/desks/scout/course";
import { nickOf, type GameRow } from "@cv/core/desks/scout/slate";
import { periodName } from "@cv/core/lib/scout";
import { T } from "~/ui/bits";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import { useSide, type Seam } from "../week/seam";
import { curveOf } from "./curve";
import { HEADS } from "./parts";

/** The chart, the periods' names under it, a number on it, and the dot where the finger is. */
const [HIGH, NAMES, TEXT, DOT] = [80, 16, 15, 9];
/** A number over the line keeps this far from the edge of the page. */
const WIDE = 34;

const Line = createAnimatedComponent(Path);
const LAYER = { position: "absolute", left: 0, top: 0 } as const;
const NOTHING = "M0 0";
/** Between two of the three views. */
const between = (at: number, [a, b, c]: readonly [number, number, number]) => {
  "worklet";
  return at <= 1 ? a + (b - a) * at : b + (c - b) * (at - 1);
};

/**
 * How the game went, under the two teams' handles: one team's points as a hill, and as the other team is pulled in, what
 * one of them was ahead by. The ground comes up to the middle with it, and whoever was behind is under it. Along the chart
 * a finger goes through the game.
 */
export function Course({ of, game, seam }: { of: Went; game: GameRow; seam: Seam }) {
  const { c, dark } = useTheme();
  const { page, you } = useGrounds();
  const { width } = useWindowDimensions();
  const { at } = seam;
  const on = useSide(seam);
  const { x, y, base, runs, stops, ends, marks } = useMemo(() => curveOf(of, { width, top: 2, bottom: HIGH, text: TEXT, snap: PixelRatio.roundToNearestPixel }), [of, width]);
  const { moments } = of;

  // ---- the line, and what is between it and the ground ----
  const home = mix(c.text3, c.bg, dark ? 0.75 : 0.6);
  const [y0, y1, y2] = y;
  // Worked out once a frame, for the line and both sides' parts of what is under it
  const drawn = useDerivedValue(() => {
    const ground = Math.round(between(at.value, base) * 10) / 10;
    const points = x.map((px, i) => `${px} ${Math.round(between(at.value, [y0[i]!, y1[i]!, y2[i]!]) * 10) / 10}`);
    const sides: [string, string] = [NOTHING, NOTHING];
    for (const run of runs) sides[run.side] += `M${x[run.from]} ${ground}L${points.slice(run.from, run.to + 1).join("L")}L${x[run.to]} ${ground}Z`;
    return { line: `M${points.join("L")}`, sides };
  }, [x, y0, y1, y2, base, runs]);
  const line = useAnimatedProps(() => ({ d: drawn.value.line }));
  // Each side's part in its own color, and over it the color of the team that is being looked at alone
  const areas = [useAnimatedProps(() => ({ d: drawn.value.sides[0] })), useAnimatedProps(() => ({ d: drawn.value.sides[1] }))];
  const over = [useAnimatedProps(() => ({ d: at.value < 1 ? drawn.value.sides[1] : NOTHING })), useAnimatedProps(() => ({ d: at.value > 1 ? drawn.value.sides[0] : NOTHING }))];
  const alone = [useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value) })), useAnimatedStyle(() => ({ opacity: Math.max(0, at.value - 1) }))];
  const even = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(1 - at.value), transform: [{ translateY: between(at.value, base) }] }), [base]);
  const shown = [
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 3) })),
  ];

  // ---- the finger: the moment nearest to it ----
  const [held, setHeld] = useState<number | null>(null);
  const finger = useSharedValue(-1);
  const places = useMemo(() => stops.map((i) => x[i]!), [stops, x]);
  const drag = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      let near = 0;
      // Two scores can stand at one place, as free throws do: the later one is what the score came to
      for (let i = 1; i < places.length; i++) if (Math.abs(places[i]! - e.x) <= Math.abs(places[near]! - e.x)) near = i;
      if (near === finger.value) return;
      finger.value = near;
      scheduleOnRN(setHeld, near);
    },
    onFinalize: () => {
      finger.value = -1;
      scheduleOnRN(setHeld, null);
    },
  });
  const live = game.state === "live";
  const end = stops.length - 1;
  const dot = useAnimatedStyle(() => {
    const i = stops[finger.value < 0 ? end : Math.min(end, finger.value)]!;
    return { opacity: live || finger.value >= 0 ? 1 : 0, transform: [{ translateX: Math.min(width - DOT, x[i]! - DOT / 2) }, { translateY: between(at.value, [y0[i]!, y1[i]!, y2[i]!]) - DOT / 2 }] };
  }, [x, y0, y1, y2, stops, live, width]);
  const cross = useAnimatedStyle(() => ({ opacity: finger.value < 0 ? 0 : 1, transform: [{ translateX: x[stops[Math.min(end, Math.max(0, finger.value))]!]! }] }), [x, stops]);

  // ---- what is said over it ----
  const then = held == null ? null : moments[Math.min(held, end)]!;
  const now = moments[end]!;
  const tip = moments[0]!.chance;
  const words = (view: number): [string, string | null] => {
    if (view !== 1) return [then?.clock ?? "Points", then ? `${nickOf(view ? game.home : game.away)} ${then.score[view ? 1 : 0]}` : null];
    if (then) return [then.clock, momentSay(then, game)];
    return ["Lead", live ? chanceSay(now.chance, game) : tip == null ? null : `${chanceSay(tip, game)} at the tip`];
  };
  const [most, least] = leadsOf(of);
  const biggest = [most, least].filter((m) => m != null).map((m) => leadSay(m.score, game));
  const says = on === 1 ? [`Lead, ${leadSay(now.score, game)}`, biggest.length && `most ${biggest.join(", ")}`, words(1)[1]] : [`${nickOf(on ? game.home : game.away)}, points through the game`, ...marks[on].map((m, i) => `${m.say} after ${i + 1}`)];
  return (
    <GestureDetector gesture={drag}>
      <View collapsable={false} accessible accessibilityRole="image" accessibilityLabel={says.filter(Boolean).join(", ")} style={{ width, height: HEADS + HIGH + NAMES, borderBottomWidth: 1, borderColor: page.line }}>
        {shown.map((style, view) => {
          const [left, right] = words(view);
          return (
            <Animated.View key={view} pointerEvents="none" style={[{ position: "absolute", left: 12, right: 12, top: 0, height: HEADS, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, style]}>
              <T size={11.5} face={then ? "monoMed" : "medium"} lines={1} grows={1.1} style={{ color: page.ink2 }}>{left}</T>
              {right ? <T size={11.5} face={then ? "semi" : "medium"} lines={1} grows={1.1} style={{ color: then ? page.ink : page.ink2 }}>{right}</T> : null}
            </Animated.View>
          );
        })}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, top: HEADS, width, height: HIGH }}>
          {ends.slice(0, -1).map((px) => <View key={px} style={{ position: "absolute", left: px, top: 0, bottom: -NAMES, width: 1, backgroundColor: page.line }} />)}
          {ends.map((px, i) => (
            <View key={px} style={{ position: "absolute", left: ends[i - 1] ?? 0, top: HIGH, width: px - (ends[i - 1] ?? 0), height: NAMES, alignItems: "center", justifyContent: "center" }}>
              <T size={10.5} face="medium" ink="text2" lines={1} grows={1}>{periodName(i + 1)}</T>
            </View>
          ))}
          <Svg width={width} height={HIGH} style={LAYER}>
            <Line animatedProps={areas[0]} fill={you.bg} />
            <Line animatedProps={areas[1]} fill={home} />
          </Svg>
          {alone.map((style, s) => (
            <Animated.View key={s} style={[LAYER, style]}>
              <Svg width={width} height={HIGH}><Line animatedProps={over[s]} fill={s ? home : you.bg} /></Svg>
            </Animated.View>
          ))}
          <Svg width={width} height={HIGH} style={LAYER}>
            <Line animatedProps={line} fill="none" stroke={c.text} strokeWidth={2} strokeLinejoin="round" />
          </Svg>
          <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: c.text2 }, even]} />
          {shown.map((style, view) => (
            <Animated.View key={view} style={[{ position: "absolute", left: 0, top: 0, width, height: HIGH }, style]}>
              {marks[view]!.map((m) => (
                <T key={m.key} size={11} face="monoMed" ink="text2" lines={1} grows={1} style={{ position: "absolute", top: m.y, left: Math.min(width - WIDE, Math.max(2, m.x - WIDE + (view === 1 ? WIDE / 2 : 0))), width: WIDE, height: TEXT, textAlign: view === 1 ? "center" : "right", letterSpacing: -0.5 }}>{m.say}</T>
              ))}
            </Animated.View>
          ))}
          <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1, backgroundColor: c.text2 }, cross]} />
          <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 1.5, borderColor: page.bg, backgroundColor: live && held == null ? c.live : c.text }, dot]} />
        </View>
      </View>
    </GestureDetector>
  );
}
