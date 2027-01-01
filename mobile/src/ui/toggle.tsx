import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { T } from "./bits";
import { mix, useGrounds, useTheme } from "./theme";

const [WIDE, KNOB, IN] = [52, 26, 3];

/** One thing that is on or off: its name, what that means, and the switch, all of it to touch. */
export function Toggle({ label, say, on, onChange, busy }: { label: string; say?: string; on: boolean; onChange: (on: boolean) => void; busy?: boolean }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const at = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    at.value = withTiming(on ? 1 : 0, { duration: 160 });
  }, [on, at]);
  const off = mix(c.text3, c.bg, 0.8);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(at.value, [0, 1], [off, c.up]) }), [off, c.up]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * (WIDE - KNOB - 2 * IN) }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={say}
      accessibilityState={{ checked: on, busy, disabled: busy }}
      disabled={busy}
      onPress={() => onChange(!on)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, minHeight: 60, paddingHorizontal: 16, paddingVertical: say ? 14 : 0, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <T size={16} face="semi">{label}</T>
        {say ? <T size={14} ink="text2" style={{ lineHeight: 20 }}>{say}</T> : null}
      </View>
      <Animated.View style={[{ width: WIDE, height: KNOB + 2 * IN, padding: IN, borderRadius: 9 * c.round }, track]}>
        <Animated.View style={[{ width: KNOB, height: KNOB, borderRadius: 6 * c.round, backgroundColor: "#ffffff" }, knob]} />
      </Animated.View>
    </Pressable>
  );
}
