import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { ImpactFeedbackStyle, NotificationFeedbackType, impactAsync, notificationAsync, selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { Icon, T } from "./bits";
import { alpha, mix, useTheme } from "./theme";

export const TRACK = 52;
const [THUMB, PAD] = [62, 3];
/** From here on a slide has reached the end; let go of past `NEARLY`, it goes there by itself. */
const [END, NEARLY] = [0.985, 0.9];
const BACK = { duration: 340, dampingRatio: 0.9 };
const EASE = { duration: 220, easing: Easing.out(Easing.cubic) };

/** A slide as it is now, for what is drawn beside it. */
export interface Slide {
  /** How far along the thumb is, 0 to 1. */
  at: SharedValue<number>;
  /** 1 while a finger has it. */
  held: SharedValue<number>;
  /** How far along the finger was last: it stays when the thumb goes back. */
  over: SharedValue<number>;
}
export function useSlide(): Slide {
  return { at: useSharedValue(0), held: useSharedValue(0), over: useSharedValue(0) };
}

/** `waits`: what it would send is still changing. */
export type SlideState = "ready" | "waits" | "sending" | "sent";

interface SlideToSendProps {
  slide: Slide;
  state: SlideState;
  /** What it sends, for a screen reader, which sends it with a double tap. */
  label: string;
  words?: string;
  /** Under the words: what it brings. */
  say?: string | null;
  /** How many things it passes: each is felt. */
  stops?: number;
  /** The thumb is at the end. False: nothing is on its way after all, and it goes back. */
  onSend: () => boolean;
}

/** The website's slide to send: the thumb is taken to the far end, and let go of before that nothing is sent. A finger can start anywhere on it. */
export function SlideToSend({ slide, state, label, words = "Slide to send", say, stops = 1, onSend }: SlideToSendProps) {
  const { c, dark } = useTheme();
  const { at, held, over } = slide;
  const far = useSharedValue(1);
  const from = useSharedValue(0);
  // The finger that has it brought it to the end: the rest of its way is nothing
  const done = useSharedValue(false);
  const touched = useSharedValue(0);
  const gone = state === "sending" || state === "sent";

  useEffect(() => {
    done.value = gone;
    at.value = gone ? withTiming(1, EASE) : withSpring(0, BACK);
    held.value = withTiming(0, EASE);
  }, [gone, at, held, done]);
  useEffect(() => {
    if (state === "sent") void notificationAsync(NotificationFeedbackType.Success);
  }, [state]);

  const send = useLatestCallback(() => {
    void impactAsync(ImpactFeedbackStyle.Medium);
    if (onSend()) return;
    done.value = false;
    at.value = withSpring(0, BACK);
    held.value = withTiming(0, EASE);
  });
  const tick = () => void selectionAsync();
  useAnimatedReaction(
    () => (held.value > 0 && !done.value ? Math.min(stops - 1, Math.floor(over.value * stops)) : -1),
    (stop, last) => {
      if (stop >= 0 && last != null && last >= 0 && stop !== last) scheduleOnRN(tick);
    }
  );

  const pan = usePanGesture({
    enabled: state === "ready",
    activeOffsetX: [-6, 6],
    failOffsetY: [-24, 24],
    onBegin: () => {
      touched.value = withTiming(1, { duration: 120 });
    },
    onActivate: (e) => {
      from.value = at.value * far.value - e.translationX;
      over.value = at.value;
      held.value = withTiming(1, EASE);
    },
    onUpdate: (e) => {
      if (done.value) return;
      at.value = Math.min(1, Math.max(0, (from.value + e.translationX) / far.value));
      over.value = at.value;
      if (at.value < END) return;
      done.value = true;
      scheduleOnRN(send);
    },
    onDeactivate: (e) => {
      if (done.value) return;
      if (!e.canceled && at.value >= NEARLY) {
        done.value = true;
        at.value = withTiming(1, EASE);
        scheduleOnRN(send);
        return;
      }
      at.value = withSpring(0, BACK);
      held.value = withTiming(0, EASE);
    },
    onFinalize: () => {
      touched.value = withTiming(0, { duration: 160 });
    },
  });

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * far.value }, { scale: 1 - touched.value * 0.04 }] }));
  const fill = useAnimatedStyle(() => ({ width: at.value * far.value + THUMB + PAD }));
  const rest = useAnimatedStyle(() => ({ opacity: interpolate(at.value, [0, 0.16], [1, 0], "clamp"), transform: [{ translateX: at.value * 26 }] }));
  const end = useAnimatedStyle(() => ({ opacity: interpolate(at.value, [0.08, 0.22, 0.6, 0.74], [0, 1, 1, 0], "clamp") }));
  const last = useAnimatedStyle(() => ({ opacity: interpolate(at.value, [0.94, 1], [0, 1], "clamp") }));
  const round = 13 * c.round;
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        onLayout={(e) => {
          far.value = Math.max(1, e.nativeEvent.layout.width - THUMB - 2 * PAD - 2);
        }}
        style={{ height: TRACK, borderRadius: round, borderWidth: 1, borderColor: dark ? c.line2 : c.line, backgroundColor: dark ? mix(c.raised, "#000000", 0.5) : c.surface2, overflow: "hidden", opacity: state === "waits" ? 0.6 : 1 }}
      >
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: round, backgroundColor: alpha(c.primaryBg, dark ? 0.24 : 0.18) }, fill]} />
        <Animated.View accessibilityElementsHidden pointerEvents="none" style={[{ position: "absolute", left: THUMB + PAD, right: 10, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 1 }, rest]}>
          <T size={16} face="semi" lines={1} grows={1.1}>{words}</T>
          {say ? <T size={12.5} ink="text2" lines={1} grows={1.1}>{say}</T> : null}
        </Animated.View>
        <Animated.View accessibilityElementsHidden pointerEvents="none" style={[{ position: "absolute", right: 18, top: 0, bottom: 0, justifyContent: "center" }, end]}>
          <T size={16} face="semi" lines={1} grows={1.1}>Send</T>
        </Animated.View>
        {gone ? (
          <Animated.View accessibilityElementsHidden pointerEvents="none" style={[{ position: "absolute", left: 10, right: THUMB + PAD, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }, last]}>
            <T size={16} face="semi" lines={1} grows={1.1}>{state === "sent" ? "Sent" : "Sending…"}</T>
          </Animated.View>
        ) : null}
        <Animated.View
          accessible
          accessibilityRole="button"
          accessibilityLabel={gone ? (state === "sent" ? "Sent" : "Sending") : `${words}: ${label}`}
          accessibilityState={{ disabled: state !== "ready", busy: state === "sending" }}
          accessibilityActions={[{ name: "activate", label: "Send" }]}
          onAccessibilityAction={() => {
            if (state === "ready") send();
          }}
          style={[{ position: "absolute", left: PAD, top: PAD, width: THUMB, height: TRACK - 2 * PAD - 2, borderRadius: round - PAD + 1, alignItems: "center", justifyContent: "center", backgroundColor: c.primaryBg }, thumb]}
        >
          {state === "sending" ? <ActivityIndicator color={c.primaryInk} /> : <Icon name={state === "sent" ? "checkmark" : "chevron.right.2"} size={18} ink="primaryInk" />}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
