import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from "react-native";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { T } from "~/ui/bits";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import { BAND } from "../week/seam";

/** A tap: quick, and still seen to move. As between Week's rosters. */
const TAP = { duration: 260, easing: Easing.bezier(0.3, 0, 0.12, 1) };
const SETTLE = { mass: 0.6, damping: 26, stiffness: 260, overshootClamping: true };
const FLICK = 450;
/** How wide the sidebar is, and its handle: the end of the band it is pulled in by. */
const [SIDE, EAR] = [322, 62];
/** What stays of the page beside it. */
const LEFT = 56;
const GRIP = { width: 3, height: 18, borderRadius: 1.5 };
/** A gesture can't take `Keyboard` itself along to its own thread. */
const hideKeyboard = () => Keyboard.dismiss();

export interface DrawerState {
  at: SharedValue<number>;
  /** How wide the sidebar is, and how far the page goes for it: its handle ends up at the sidebar's edge. */
  wide: number;
  travel: number;
  open: boolean;
  go: (open: boolean) => void;
  /** A finger left it so: it is on its way there already. */
  land: (open: boolean) => void;
}

export function useDrawer(width: number): DrawerState {
  const at = useSharedValue(0);
  const [open, setOpen] = useState(false);
  const wide = Math.min(SIDE, width - LEFT);
  const go = useCallback(
    (to: boolean) => {
      if (to) hideKeyboard();
      setOpen(to);
      at.value = withTiming(to ? 1 : 0, TAP);
    },
    [at]
  );
  return useMemo(() => ({ at, wide, travel: wide - EAR + 10, open, go, land: setOpen }), [at, wide, open, go]);
}

/** The page, and the sidebar that a finger pulls over it from the left. */
export function Drawer({ drawer, side, children }: { drawer: DrawerState; side: ReactNode; children: ReactNode }) {
  const { at, wide, travel, open, go, land } = drawer;
  const { c } = useTheme();
  const from = useSharedValue(0);
  const left = useCallback(
    (to: boolean) => {
      if (to !== open) void impactAsync(ImpactFeedbackStyle.Light);
      land(to);
    },
    [land, open]
  );
  const pull = usePanGesture({
    activeOffsetX: [-16, 16],
    failOffsetY: [-14, 14],
    onActivate: () => {
      from.value = Math.round(at.value);
      scheduleOnRN(hideKeyboard);
    },
    onUpdate: (e) => {
      at.value = Math.min(1, Math.max(0, from.value + e.translationX / travel));
    },
    onDeactivate: (e) => {
      const to = Math.abs(e.velocityX) > FLICK ? e.velocityX > 0 : at.value > 0.5;
      at.value = withSpring(to ? 1 : 0, SETTLE);
      scheduleOnRN(left, to);
    },
  });
  // Android's way back closes it first
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      go(false);
      return true;
    });
    return () => back.remove();
  }, [open, go]);
  const page = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * travel }] }));
  const shade = useAnimatedStyle(() => ({ opacity: at.value * 0.45 }));
  const beside = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value - 1) * wide }] }));
  return (
    <GestureDetector gesture={pull}>
      <View collapsable={false} style={{ flex: 1, backgroundColor: c.bg, overflow: "hidden" }}>
        <Animated.View accessibilityElementsHidden={open} importantForAccessibility={open ? "no-hide-descendants" : "auto"} style={[{ flex: 1 }, page]}>
          {children}
          <Animated.View pointerEvents={open ? "auto" : "none"} style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }, shade]}>
            <Pressable accessible={false} onPress={() => go(false)} style={{ flex: 1 }} />
          </Animated.View>
        </Animated.View>
        <Animated.View
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? "auto" : "no-hide-descendants"}
          onAccessibilityEscape={() => go(false)}
          pointerEvents={open ? "auto" : "none"}
          style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: wide }, beside]}
        >
          {side}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/**
 * The band over the page. Its left end is black like the sidebar it is part of, and pulls it in. In a chat the rest is
 * white and says the team; over what Dime knows and did, the black goes on.
 */
export function Band({ drawer, dot, dark: black, children }: { drawer: DrawerState; dot: boolean; dark?: boolean; children: ReactNode }) {
  const { c, dark } = useTheme();
  const { you, them } = useGrounds();
  const line = (wide: number) => <View style={{ width: wide, height: 2.4, borderRadius: 1.2, backgroundColor: them.ink }} />;
  return (
    <View style={{ height: BAND, flexDirection: "row", backgroundColor: black ? them.bg : you.bg, borderBottomWidth: black && !dark ? StyleSheet.hairlineWidth : 0, borderColor: c.line2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Dime's day, memory and your chats${dot ? ", a move waits for you" : ""}`}
        onPress={() => drawer.go(true)}
        style={({ pressed }) => ({ width: EAR, height: BAND, backgroundColor: them.bg, borderTopRightRadius: black ? 0 : 9, justifyContent: "center", paddingLeft: 17, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ gap: 4.6 }}>
          {line(17)}
          {line(11)}
        </View>
        <View style={[GRIP, { position: "absolute", left: EAR - 11, top: (BAND - GRIP.height) / 2, backgroundColor: mix(them.ink, them.bg, 0.45) }]} />
        {dot ? <View style={{ position: "absolute", left: 32, top: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: them.live, borderWidth: 1.5, borderColor: them.bg }} /> : null}
      </Pressable>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>{children}</View>
    </View>
  );
}

/** What a page of the black band is called. */
export function BandTitle({ children }: { children: string }) {
  const { them } = useGrounds();
  return (
    <View accessible accessibilityRole="header" style={{ flex: 1, paddingLeft: 13 }}>
      <T size={16.5} face="semi" lines={1} grows={1.1} style={{ color: them.ink }}>{children}</T>
    </View>
  );
}
