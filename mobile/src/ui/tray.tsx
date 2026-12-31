import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { initialWindowMetrics } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Icon } from "./bits";
import { useTheme } from "./theme";

/** The most of the screen it takes; what is in it scrolls from there. */
const MOST = 0.88;
const RISE = { duration: 260, easing: Easing.out(Easing.cubic) };
const SINK = { duration: 190, easing: Easing.in(Easing.quad) };
/** Pulled down this far, or flicked this fast, it closes. */
const [FAR, FLICK] = [90, 700];

interface TrayProps {
  open: boolean;
  onClose: () => void;
  /** It is off the screen: another sheet can come up now. The system shows one at a time. */
  onClosed?: () => void;
  /** What it is, for a screen reader. */
  label: string;
  /** Beside the X: who or what it is about. It is what a finger pulls down. */
  head: ReactNode;
  /** Stays under the part that scrolls. */
  foot?: ReactNode;
  children: ReactNode;
}

/** Comes up from the bottom over the page, as high as what is in it. A tap outside, a pull down on its head or its X closes it. */
export function Tray({ open, onClose, onClosed, label, head, foot, children }: TrayProps) {
  const { c, dark } = useTheme();
  const screen = useWindowDimensions().height;
  // Not the insets of where it is mounted: on a tab those count the tab bar, which this covers
  const under = initialWindowMetrics?.insets.bottom ?? 0;
  // Up from being asked for until it has gone down again; `shown` once the system has it on the screen
  const [up, setUp] = useState(open);
  const [shown, setShown] = useState(false);
  if (open && !up) setUp(true);

  const at = useSharedValue(0);
  const pulled = useSharedValue(0);
  const high = useSharedValue(screen);
  const gone = useCallback(() => {
    setShown(false);
    setUp(false);
  }, []);
  useEffect(() => {
    if (open && shown) {
      pulled.value = withTiming(0, RISE);
      at.value = withTiming(1, RISE);
    } else if (!open && shown) {
      at.value = withTiming(0, SINK, (done) => {
        if (done) scheduleOnRN(gone);
      });
    } else if (!open) {
      gone();
    }
  }, [open, shown, at, pulled, gone]);

  const pull = usePanGesture({
    activeOffsetY: [-6, 6],
    onUpdate: (e) => {
      pulled.value = Math.max(0, e.translationY);
    },
    onDeactivate: (e) => {
      if (e.translationY > FAR || (e.translationY > 0 && e.velocityY > FLICK)) scheduleOnRN(onClose);
      else pulled.value = withTiming(0, SINK);
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - at.value) * high.value + pulled.value }] }));
  const dimmed = useAnimatedStyle(() => ({ opacity: at.value * (1 - Math.min(1, pulled.value / high.value)) }));

  return (
    <Modal
      visible={up}
      transparent
      animationType="none"
      onShow={() => {
        pulled.value = 0;
        setShown(true);
      }}
      onRequestClose={onClose}
      onDismiss={onClosed}
    >
      <GestureHandlerRootView style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" }, dimmed]}>
          {/* A screen reader closes it by its X, or by the system's own way out */}
          <Pressable accessible={false} importantForAccessibility="no-hide-descendants" onPress={onClose} style={{ flex: 1 }} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={label}
          onAccessibilityEscape={onClose}
          onLayout={(e) => {
            high.value = e.nativeEvent.layout.height;
          }}
          style={[{ maxHeight: screen * MOST, backgroundColor: c.raised, borderTopLeftRadius: 16 * c.round, borderTopRightRadius: 16 * c.round, borderTopWidth: 1, borderColor: c.line2, boxShadow: `0px -5px 0px ${dark ? "#0b0c0e" : c.text}`, overflow: "hidden" }, moved]}
        >
          <GestureDetector gesture={pull}>
            <View collapsable={false} style={{ borderBottomWidth: 1, borderColor: c.line }}>
              <View style={{ alignSelf: "center", width: 40, height: 5, marginTop: 8, borderRadius: 3, backgroundColor: c.line2 }} />
              <View style={{ flexDirection: "row", alignItems: "center", minHeight: 60, paddingLeft: 16, paddingRight: 6, gap: 6 }}>
                <View style={{ flex: 1 }}>{head}</View>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
                  <Icon name="xmark" size={18} />
                </Pressable>
              </View>
            </View>
          </GestureDetector>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: foot ? 0 : under + 10 }}>{children}</ScrollView>
          {foot ? <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(under, 14), borderTopWidth: children ? 1 : 0, borderColor: c.line }}>{foot}</View> : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}
