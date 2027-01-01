import { useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { T } from "~/ui/bits";
import { mix, useGrounds } from "~/ui/theme";
import { useSeamPull, useSide, type Seam, type Side } from "../week/seam";

/** The two sheets under the wall. The board lies over your roster, which is pulled in from the left. */
export const [BOARD, ROSTER]: readonly [Side, Side] = [0, 1];

export const HANDLES = 40;
/** The narrower handle's width, and how far the line between the two goes: it is drawn for a phone 390 wide. */
const HANDLE = 134 / 390;
/** What a finger goes from one to the other. */
const PULL = 250 / 390;

const useBothPull = (seam: Seam, start?: number) => useSeamPull(seam, true, start, ROSTER, seam.width * PULL);

/** How the sheets are moved. The board's edge goes from the left of the screen to its right, and what is told by its name goes with it. */
export function useSlide({ at, width }: Seam) {
  const lead = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * width }] }), [width]);
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: -at.value * width }] }), [width]);
  const trail = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value - 1) * width }] }), [width]);
  const fades = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (190 / 390 - at.value) * 3.5)) }));
  return { at, lead, back, trail, fades };
}
export type Slide = ReturnType<typeof useSlide>;

/** Both sheets, in the one box: the board's edge goes over your roster. */
export function Sheets({ seam, slide, roster, board }: { seam: Seam; slide: Slide; roster: ReactNode; board: ReactNode }) {
  const { page } = useGrounds();
  const on = useSide(seam);
  const all = { position: "absolute", left: 0, top: 0, bottom: 0, width: seam.width, backgroundColor: page.bg } as const;
  const shown = (side: Side) => ({ accessibilityElementsHidden: on !== side, importantForAccessibility: on === side ? "auto" : "no-hide-descendants" }) as const;
  return (
    <GestureDetector gesture={useBothPull(seam)}>
      <View collapsable={false} style={{ flex: 1, overflow: "hidden" }}>
        <View {...shown(ROSTER)} style={all}>{roster}</View>
        <Animated.View {...shown(BOARD)} style={[all, { overflow: "hidden" }, slide.lead]}>
          <Animated.View style={[all, slide.back]}>{board}</Animated.View>
          <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1, backgroundColor: page.line }} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

interface HandleText {
  title: string;
  /** Under its name: how it stands. */
  children: ReactNode;
  /** All of it to a screen reader. */
  say: string;
}

/** The two handles, each named after the sheet it opens. The left one is your column on the wall, come down. */
export function Handles({ seam, roster, board }: { seam: Seam; roster: HandleText; board: HandleText }) {
  const { you, them } = useGrounds();
  const { at, width, now, go } = seam;
  const on = useSide(seam);
  const pull = useBothPull(seam, 4);
  // What a finger pulled in since it came down isn't pressed by it too
  const came = useRef<Side | null>(null);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: width * HANDLE * (1 + at.value) }] }), [width]);
  const grip = { position: "absolute", left: 0, top: (HANDLES - 18) / 2, width: 4, height: 18, borderRadius: 2 } as const;
  const handle = (side: Side, { title, children, say }: HandleText) => {
    const [mine, open] = [side === ROSTER, on === side];
    const ground = mine ? you : them;
    return (
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${say}`}
        accessibilityState={{ expanded: open }}
        testID={mine ? "handle-roster" : "handle-board"}
        onPressIn={() => {
          came.current = now();
        }}
        onPress={() => {
          if ((came.current ?? now()) === now()) go(side);
          came.current = null;
        }}
        style={({ pressed }) => ({ position: "absolute", [mine ? "left" : "right"]: 0, top: 0, bottom: 0, width: width * (mine === (on === ROSTER) ? 1 - HANDLE : HANDLE) - 8, paddingHorizontal: 14, justifyContent: "center", alignItems: mine ? "flex-start" : "flex-end", gap: 1, opacity: pressed ? 0.6 : 1 })}
      >
        <T size={13} face="semi" lines={1} grows={1.05} style={{ color: ground.ink, letterSpacing: -0.1 }}>{title}</T>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, maxWidth: "100%" }}>{children}</View>
      </Pressable>
    );
  };
  return (
    <GestureDetector gesture={pull}>
      <View collapsable={false} style={{ width, height: HANDLES, backgroundColor: you.bg, overflow: "hidden" }}>
        <Animated.View style={[{ position: "absolute", left: -11, top: 0 }, line]}><View style={{ ...grip, backgroundColor: mix(you.ink, you.bg, 0.35) }} /></Animated.View>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width, backgroundColor: them.bg, borderTopLeftRadius: 11 }, line]}>
          <View style={{ ...grip, left: 8, backgroundColor: mix(them.ink, them.bg, 0.45) }} />
        </Animated.View>
        {handle(ROSTER, roster)}
        {handle(BOARD, board)}
      </View>
    </GestureDetector>
  );
}

/** What stands under a handle's name: a word, a number, or a grade's letter. */
export const HandleWord = ({ children, mine, number, letter }: { children: string; mine?: boolean; number?: boolean; letter?: boolean }) => {
  const { you, them } = useGrounds();
  const ground = mine ? you : them;
  return letter ? (
    <T size={17} face="display" lines={1} grows={1.05} style={{ color: ground.ink, lineHeight: 19 }}>{children}</T>
  ) : number ? (
    <T size={15} face="monoSemi" lines={1} grows={1.05} style={{ color: ground.ink, letterSpacing: -0.7 }}>{children}</T>
  ) : (
    <T size={12} face="medium" lines={1} grows={1.05} fits={0.8} style={{ color: ground.ink2, flexShrink: 1 }}>{children}</T>
  );
};
