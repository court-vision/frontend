import { useEffect, type ReactNode } from "react";
import { Pressable, useWindowDimensions } from "react-native";
import { ImpactFeedbackStyle, impactAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { T } from "~/ui/bits";
import { useGrounds } from "~/ui/theme";
import { ROW } from "./Need";

/** How wide "Dismiss" stands open, and the share of the row from which letting go is the press on it. */
const [BUTTON, THROUGH, FLICK] = [96, 0.5, 500];
const SLIDE = { duration: 190, easing: Easing.out(Easing.cubic) };
const FOLD = { duration: 170, easing: Easing.inOut(Easing.quad) };
const tick = () => void impactAsync(ImpactFeedbackStyle.Light);

interface DismissableProps {
  /** Its button stands open. One row's at a time. */
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Once it has folded away. */
  onDismiss: () => void;
  children: ReactNode;
}

/** A row that slides to the left for "Dismiss", as a mail does: a little of the way for the button, most of it does it at once. */
export function Dismissable({ open, onOpen, onDismiss, children }: DismissableProps) {
  const { page, theirs } = useGrounds();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const high = useSharedValue(ROW);
  const [from, came, held] = [useSharedValue(0), useSharedValue(0), useSharedValue(false)];
  useEffect(() => {
    if (!open) x.value = withTiming(0, SLIDE);
  }, [open, x]);

  const leave = () => {
    "worklet";
    x.value = withTiming(-width, SLIDE);
    high.value = withTiming(0, FOLD, (through) => {
      if (through) scheduleOnRN(onDismiss);
    });
  };
  useAnimatedReaction(
    () => x.value < -width * THROUGH,
    (far, was) => {
      if (was != null && far !== was && held.value) scheduleOnRN(tick);
    },
    [width]
  );
  const pan = usePanGesture({
    // Shut, it takes only a finger that goes to the left, and never the page's scrolling
    activeOffsetX: open ? [-7, 7] : -7,
    failOffsetX: open ? undefined : 7,
    failOffsetY: [-8, 8],
    onActivate: (e) => {
      held.value = true;
      came.value = e.translationX;
      from.value = x.value;
    },
    onUpdate: (e) => {
      x.value = Math.min(0, Math.max(-width, from.value + e.translationX - came.value));
    },
    onDeactivate: (e) => {
      held.value = false;
      if (!e.canceled && x.value < -width * THROUGH) return leave();
      const opens = e.canceled ? from.value < 0 : Math.abs(e.velocityX) > FLICK ? e.velocityX < 0 : x.value < -BUTTON / 2;
      x.value = withTiming(opens ? -BUTTON : 0, SLIDE);
      scheduleOnRN(onOpen, opens);
    },
  });
  const room = useAnimatedStyle(() => ({ height: high.value }));
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const beside = useAnimatedStyle(() => ({ width: -x.value }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View collapsable={false} style={[{ overflow: "hidden" }, room]}>
        <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"} style={[{ position: "absolute", right: 0, top: 0, height: ROW, overflow: "hidden", backgroundColor: theirs.bg }, beside]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" disabled={!open} onPress={leave} style={({ pressed }) => ({ width: BUTTON, height: ROW, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <T size={14} face="semi" lines={1} grows={1.05} style={{ color: theirs.ink }}>Dismiss</T>
          </Pressable>
        </Animated.View>
        <Animated.View style={[{ backgroundColor: page.bg }, moved]}>
          {children}
          {open ? <Pressable accessible={false} onPress={() => onOpen(false)} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
