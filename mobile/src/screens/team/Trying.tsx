import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { change, gainWords, type Gains } from "@cv/core/desks/team/season";
import { T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";

/** How high the bar stands over the tab bar at the least. */
export const TRYING_BAR = 72;

export interface TryingSay {
  /** "K. George + D. Clingan for L. Ball" */
  title: string;
  gains: Gains | null;
  /** What they are counted in: "a week". */
  unit: string;
  /** What else it takes: "They drop J. Hart." */
  also: string | null;
  /** In place of the gains: what is missing, or why there are none. */
  say: string | null;
}

/** Over the tab bar while a trade is tried: what it is, and what each team gains by it. It is never sent. */
export function Trying({ of: { title, gains, unit, also, say }, onClear, onHigh }: { of: TryingSay; onClear: () => void; onHigh: (high: number) => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const under = useSafeAreaInsets().bottom;
  const up = useSharedValue(TRYING_BAR);
  useEffect(() => {
    up.value = withTiming(0, { duration: 220, easing: Easing.bezier(0.3, 0, 0.12, 1) });
  }, [up]);
  const risen = useAnimatedStyle(() => ({ transform: [{ translateY: up.value }] }));
  const gain = (n: number) => <T size={14} face="semi" grows={1.15} ink={n >= 0.05 ? "up" : n <= -0.05 ? "down" : "text2"}>{change(n)}</T>;
  return (
    <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: under, backgroundColor: c.raised, borderTopWidth: 1, borderColor: c.line2 }, risen]}>
      <View onLayout={(e) => onHigh(e.nativeEvent.layout.height)} style={{ minHeight: TRYING_BAR, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 13, paddingVertical: 10, gap: 12 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, gap: 3 }}>
          <T size={15.5} face="semi" lines={2} grows={1.15}>{title}</T>
          {gains ? (
            <T size={14} ink="text2" lines={1} grows={1.15} fits={0.8}>{gainWords(gains)}: you {gain(gains.you)}, they {gain(gains.them)} {unit}</T>
          ) : say ? (
            <T size={14} ink="text2" lines={2} grows={1.15}>{say}</T>
          ) : null}
          {also ? <T size={13} ink="text2" lines={2} grows={1.15}>{also}</T> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Clear the trade" onPress={onClear} hitSlop={6} style={({ pressed }) => ({ height: 44, paddingHorizontal: 16, justifyContent: "center", borderRadius: 9 * c.round, backgroundColor: you.bg, opacity: pressed ? 0.7 : 1 })}>
          <T size={15.5} face="semi" lines={1} grows={1.1} style={{ color: you.ink }}>Clear</T>
        </Pressable>
      </View>
    </Animated.View>
  );
}
