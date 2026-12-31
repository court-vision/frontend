import { Pressable, View } from "react-native";
import { T } from "./bits";
import { mix, useTheme } from "./theme";

const OFF = 3;

/** The one thing to press: the theme's own button over a hard shadow, which a finger pushes it down onto. */
export function MainButton({ children, onPress, busy, wide, danger }: { children: string; onPress: () => void; busy?: boolean; wide?: boolean; danger?: boolean }) {
  const { c, dark } = useTheme();
  const bg = danger ? c.down : c.primaryBg;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onPress} style={{ flexGrow: wide ? 1 : 0, paddingRight: OFF, paddingBottom: OFF, opacity: busy ? 0.6 : 1 }}>
      {({ pressed }) => (
        <>
          <View style={{ position: "absolute", left: OFF, top: OFF, right: 0, bottom: 0, borderRadius: 12 * c.round, backgroundColor: mix(bg, c.bg, dark ? 0.35 : 0.6) }} />
          <View style={{ minHeight: 48, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", borderRadius: 12 * c.round, backgroundColor: bg, transform: pressed ? [{ translateX: OFF }, { translateY: OFF }] : [] }}>
            <T size={16} face="semi" lines={1} grows={1.2} style={{ color: danger ? c.bg : c.primaryInk }}>{children}</T>
          </View>
        </>
      )}
    </Pressable>
  );
}
