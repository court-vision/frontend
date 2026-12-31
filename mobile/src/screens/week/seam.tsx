import { useCallback, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon, T } from "~/ui/bits";
import { mix, useGrounds } from "~/ui/theme";

/** The week's three screens, side by side: your roster, the matchup, their roster. */
export type Side = 0 | 1 | 2;

/** How much of the way of the screen that comes in, the one under it goes. */
const UNDER = 0.3;
const SETTLE = { mass: 0.6, damping: 26, stiffness: 260, overshootClamping: true };
/** A flick this fast goes on to the next screen, however short it was. */
const FLICK = 450;

const part = (at: number, from: number) => {
  "worklet";
  return Math.min(1, Math.max(0, at - from));
};

export interface Seam {
  /** Which screen is on, and where the finger has it in between. */
  at: SharedValue<number>;
  side: Side;
  width: number;
  go: (to: Side) => void;
  /** The finger let go: on to one of them. */
  settled: (to: Side) => void;
}

export function useSeam(width: number): Seam {
  const at = useSharedValue(0);
  const [side, setSide] = useState<Side>(0);
  const on = useRef<Side>(0);
  const settled = useCallback((to: Side) => {
    if (on.current === to) return;
    on.current = to;
    setSide(to);
    void impactAsync(ImpactFeedbackStyle.Light);
  }, []);
  const go = useCallback(
    (to: Side) => {
      at.value = withSpring(to, SETTLE);
      settled(to);
    },
    [at, settled]
  );
  return { at, side, width, go, settled };
}

/** Pulled this much of the way it goes on by itself. */
const FAR = 0.2;

/** A finger that takes the sheets along, to the next one either way. */
export function useSeamPull({ at, width, settled }: Seam, enabled: boolean, start = 14) {
  const from = useSharedValue(0);
  return usePanGesture({
    enabled,
    activeOffsetX: [-start, start],
    failOffsetY: [-14, 14],
    onActivate: () => {
      from.value = Math.round(at.value);
    },
    onUpdate: (e) => {
      at.value = Math.min(2, from.value + 1, Math.max(0, from.value - 1, from.value - e.translationX / width));
    },
    onDeactivate: (e) => {
      const by = at.value - from.value;
      const on = Math.abs(e.velocityX) > FLICK ? -Math.sign(e.velocityX) : Math.abs(by) > FAR ? Math.sign(by) : 0;
      const to = Math.min(2, Math.max(0, from.value + (on * by >= 0 ? on : 0))) as Side;
      at.value = withSpring(to, SETTLE);
      scheduleOnRN(settled, to);
    },
  });
}

/** One of the three, sliding over the one before it. The edge it comes in by stays in view beside your roster; the matchup has the whole width. */
export function Pane({ seam: { at, side, width }, of, children, style }: { seam: Seam; of: Side; children: ReactNode; style?: ViewStyle }) {
  const { them } = useGrounds();
  // Wholly under the next one it isn't drawn: that one may be shorter
  const moved = useAnimatedStyle(() => ({ opacity: at.value >= of + 0.999 ? 0 : 1, transform: [{ translateX: (of === 0 ? 0 : width * (1 - part(at.value, of - 1))) - width * UNDER * part(at.value, of) }] }));
  const edge = useAnimatedStyle(() => ({ opacity: of === 1 || at.value > 1 ? 1 : 0 }));
  const on = side === of;
  return (
    <Animated.View accessibilityElementsHidden={!on} importantForAccessibility={on ? "auto" : "no-hide-descendants"} pointerEvents={on ? "auto" : "none"} style={[{ width }, style, moved]}>
      {of > 0 ? <Animated.View style={[{ position: "absolute", left: -PEEK, top: 0, bottom: 0, width: PEEK, backgroundColor: them.bg, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: them.line }, edge]} /> : null}
      {children}
    </Animated.View>
  );
}

/** How high the two teams' band is. */
export const BAND = 42;
/** How much of the next sheet is in view beside yours, and of yours beside theirs. */
export const PEEK = 5;
/** The corner of theirs that stands out over your roster, and what is left of yours over theirs. */
const [EAR, OWN] = [132, 152];
export interface BandTeam {
  name: string;
  score: string | null;
  /** It is only expected. */
  soon?: boolean;
}

/**
 * The two teams over the table: your ground from the left, theirs from the right, each with its name and score. The line
 * between them is the edge of the sheet that comes in, so either side is what its roster is pulled by, or pressed for.
 */
export function Band({ seam, you, opp, onTeam }: { seam: Seam; you: BandTeam; opp: BandTeam | null; onTeam?: () => void }) {
  const { you: mine, them } = useGrounds();
  const { at, side, width, go } = seam;
  // A press is of what stood there when the finger came down, whatever it pulled in since
  const from = useRef<Side>(side);
  const down = () => {
    from.current = side;
  };
  const pull = useSeamPull(seam, opp != null, 4);
  // Their corner goes ahead of the matchup until it is under your half; their roster's own edge takes the rest of that
  const line = useDerivedValue(() => {
    const p = at.value;
    const half = width / 2;
    return p <= 1 ? Math.min(width - EAR, Math.max(half, width * (1 - p) - EAR)) : Math.min(half, Math.max(OWN, width * (2 - p)));
  });
  const theirs = useAnimatedStyle(() => ({ transform: [{ translateX: line.value }] }));
  const mineGrip = useAnimatedStyle(() => ({ opacity: part(at.value, 0), transform: [{ translateX: line.value - 11 }] }));
  const theirGrip = useAnimatedStyle(() => ({ opacity: 1 - part(at.value, 1), transform: [{ translateX: line.value + 8 }] }));
  const grip = { position: "absolute", left: 0, top: (BAND - 18) / 2, width: 3, height: 18, borderRadius: 1.5 } as const;
  // How wide each one's part is where it rests
  const [left, right] = side === 0 ? [width - (opp ? EAR : 0), EAR] : side === 1 ? [width / 2, width / 2] : [OWN, width - OWN];
  const picks = side === 0 && onTeam != null;
  return (
    <GestureDetector gesture={pull}>
      <View collapsable={false} style={{ width, height: BAND, backgroundColor: mine.bg, overflow: "hidden" }}>
        {opp ? (
          <>
            <Animated.View style={[{ ...grip, backgroundColor: mix(mine.ink, mine.bg, 0.35) }, mineGrip]} />
            <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width, backgroundColor: them.bg, borderTopLeftRadius: 11 }, theirs]} />
            <Animated.View style={[{ ...grip, backgroundColor: mix(them.ink, them.bg, 0.45) }, theirGrip]} />
          </>
        ) : null}
        <Pressable
          accessible
          disabled={side === 0 && !picks}
          accessibilityRole={side > 0 || picks ? "button" : undefined}
          accessibilityLabel={`${you.name}, your team, ${you.score ?? "no score"}`}
          accessibilityHint={side > 0 ? (side === 1 ? "Opens your roster" : "Back to the matchup") : picks ? "Pick a team" : undefined}
          onPressIn={down}
          onPress={() => (from.current > 0 ? go((from.current - 1) as Side) : side === 0 ? onTeam?.() : undefined)}
          style={({ pressed }) => ({ position: "absolute", left: 0, top: 0, bottom: 0, width: left, paddingLeft: 12, paddingRight: opp && side > 0 ? 17 : 12, justifyContent: "center", alignItems: "flex-start", opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={12.5} face="display" lines={1} grows={1.05} style={{ color: mine.ink, flexShrink: 1 }}>{you.name}</T>
            <View style={{ paddingHorizontal: 4, height: 13, justifyContent: "center", borderRadius: 3, backgroundColor: mine.ink }}>
              <T size={9} face="semi" lines={1} grows={1} style={{ color: mine.bg, letterSpacing: 0.3 }}>YOU</T>
            </View>
            {picks ? <Icon name="chevron.down" size={10} color={mine.ink2} /> : null}
          </View>
          {you.score ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ color: mine.ink, letterSpacing: -0.9 }}>{you.score}{you.soon ? <T size={11} face="medium" grows={1.05} style={{ color: mine.ink2, letterSpacing: 0 }}> proj</T> : null}</T> : null}
        </Pressable>
        {opp ? (
          <Pressable
            accessible
            disabled={side === 2}
            accessibilityRole={side < 2 ? "button" : undefined}
            accessibilityLabel={`${opp.name}, your opponent, ${opp.score ?? "no score"}`}
            accessibilityHint={side === 0 ? "Opens the matchup" : side === 1 ? "Opens their roster" : undefined}
            onPressIn={down}
            onPress={() => go(Math.min(2, from.current + 1) as Side)}
            style={({ pressed }) => ({ position: "absolute", right: 0, top: 0, bottom: 0, width: right, paddingLeft: 17, paddingRight: 12, justifyContent: "center", alignItems: "flex-end", opacity: pressed ? 0.6 : 1 })}
          >
            <T size={12.5} face="display" lines={1} grows={1.05} style={{ color: them.ink }}>{opp.name}</T>
            {opp.score ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ color: them.ink, letterSpacing: -0.9 }}>{opp.soon ? <T size={11} face="medium" grows={1.05} style={{ color: them.ink2, letterSpacing: 0 }}>proj </T> : null}{opp.score}</T> : null}
          </Pressable>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** The box the three are in: as high as the one in view, in between on the way, and never less than `least`. */
export function Panes({ seam: { at, width }, least, children }: { seam: Seam; least: number; children: readonly [ReactNode, ReactNode, ReactNode] }) {
  const heights = [useSharedValue(least), useSharedValue(least), useSharedValue(least)] as const;
  const [first, second, third] = heights;
  const high = useAnimatedStyle(() => {
    const p = at.value;
    const now = p <= 1 ? first.value + (second.value - first.value) * p : second.value + (third.value - second.value) * (p - 1);
    return { height: Math.max(least, now) };
  });
  return (
    <Animated.View style={[{ width, overflow: "hidden" }, high]}>
      {children.map((pane, i) => (
        <View key={i} pointerEvents="box-none" onLayout={(e) => (heights[i]!.value = e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, top: 0, width }}>{pane}</View>
      ))}
    </Animated.View>
  );
}
