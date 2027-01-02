import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { create } from "zustand";
import { setToaster, type ToastDraw } from "@cv/core/platform/toast.native";
import { T } from "./bits";
import { useTheme } from "./theme";

/** A second line takes longer to read, and may be one to act on. */
const shownMs = (more: string | null) => (more ? 8_000 : 4_500);

interface Said {
  /** Goes up with each toast, so the same words twice are shown twice. */
  n: number;
  kind: Parameters<ToastDraw>[0];
  text: string;
  more: string | null;
  /** What a touch does, besides putting it away. */
  onPress?: () => unknown;
}
const useSaid = create<{ said: Said | null }>()(() => ({ said: null }));
let n = 0;
const words = (x: unknown): string | null => (typeof x === "string" && x ? x : null);
setToaster((kind, text, more) => {
  const say = words(text);
  const { description, onPress } = (more ?? {}) as { description?: unknown; onPress?: () => unknown };
  if (say) useSaid.setState({ said: { n: ++n, kind, text: say, more: words(description), onPress } });
});
const close = () => useSaid.setState({ said: null });

/** What the shared code says by `toast`, one at a time under the clock. A touch puts it away. */
export function Toaster() {
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const said = useSaid((s) => s.said);
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!said) return;
    AccessibilityInfo.announceForAccessibility([said.text, said.more].filter(Boolean).join(". "));
    shown.setValue(0);
    Animated.spring(shown, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 4 }).start();
    const t = setTimeout(close, shownMs(said.more));
    return () => clearTimeout(t);
  }, [said, shown]);
  if (!said) return null;
  const dot = said.kind === "error" ? c.down : said.kind === "warning" ? c.warn : said.kind === "success" ? c.up : c.text3;
  return (
    // Over everything, a sheet that is up included
    <FullWindowOverlay>
      <View pointerEvents="box-none" style={{ position: "absolute", top: top + 6, left: 16, right: 16 }}>
        <Animated.View style={{ opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] }}>
          <Pressable accessibilityRole="alert" onPress={() => { close(); said.onPress?.(); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16 * c.round, borderWidth: 1, borderColor: c.line2, backgroundColor: c.raised, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
            <View style={{ flex: 1, gap: 2 }}>
              <T size={14} face="medium">{said.text}</T>
              {said.more ? <T size={13} ink="text2">{said.more}</T> : null}
            </View>
          </Pressable>
        </Animated.View>
      </View>
    </FullWindowOverlay>
  );
}
