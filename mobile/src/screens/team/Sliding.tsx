import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { initialOf, type PrintedName } from "@cv/core/lib/names";
import { T } from "~/ui/bits";

/** Smaller than this a surname is cut instead. */
const LEAST = 0.72;

/** Where the surname goes in a room this wide: after its initial, or alone from the left and as small as it takes. */
const fitOf = (initial: number, last: number, room: number) => {
  "worklet";
  const alone = initial + last > room;
  return { shift: alone ? -initial : 0, scale: alone && last > 0 ? Math.max(LEAST, Math.min(1, room / last)) : 1, seen: alone ? 0 : 1 };
};

/**
 * A name that has more room on your roster than beside another team's: "V. Wembanyama", then "Wembanyama". It is drawn
 * once. As the room gets less the initial goes, and the surname slides to where it stood. `Name` is the one that stands still.
 */
export function Sliding({ of, at, wide, narrow, color }: { of: PrintedName; at: SharedValue<number>; wide: number; narrow: number; color: string }) {
  const [before, after] = [useSharedValue(0), useSharedValue(0)];
  const initial = initialOf(of);
  const last = initial ? of.last : of.short;
  const style = { color, letterSpacing: -0.3 } as const;
  const gone = useAnimatedStyle(() => {
    const p = Math.min(1, at.value);
    const [a, b] = [fitOf(before.value, after.value, wide), fitOf(before.value, after.value, narrow)];
    return { opacity: a.seen + (b.seen - a.seen) * Math.min(1, p * 1.8) };
  }, [wide, narrow]);
  const slid = useAnimatedStyle(() => {
    const p = Math.min(1, at.value);
    const [a, b] = [fitOf(before.value, after.value, wide), fitOf(before.value, after.value, narrow)];
    return { transform: [{ translateX: a.shift + (b.shift - a.shift) * p }, { scale: a.scale + (b.scale - a.scale) * p }] };
  }, [wide, narrow]);
  return (
    <View style={{ width: wide, height: 17, overflow: "hidden" }}>
      {/* Wider than any name, so that neither word is cut before it is measured */}
      <View style={{ position: "absolute", left: 0, top: 0, width: 400, height: 17, flexDirection: "row", alignItems: "center" }}>
        {initial ? (
          <Animated.View onLayout={(e) => (before.value = e.nativeEvent.layout.width)} style={[{ paddingRight: 3.5 }, gone]}>
            <T size={13.5} face="semi" lines={1} grows={1.05} style={style}>{initial}</T>
          </Animated.View>
        ) : null}
        <Animated.View onLayout={(e) => (after.value = e.nativeEvent.layout.width)} style={[{ transformOrigin: "left" }, slid]}>
          <T size={13.5} face="semi" lines={1} grows={1.05} style={style}>{last}</T>
        </Animated.View>
      </View>
    </View>
  );
}
