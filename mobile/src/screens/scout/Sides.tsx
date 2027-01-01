import { useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { T } from "~/ui/bits";
import { mix, useGrounds } from "~/ui/theme";
import { PEEK, useSeamPull, useSide, type Seam, type Side } from "../week/seam";
import { HEADS, ROW } from "./parts";

const HANDLES = 38;
/** What is left of a handle while the other team is on. */
const EAR = 132;
/** Until a side is measured: so much that the page under it has no gap to close. */
const GUESS = HEADS + 11 * ROW;

/** How many steps the line goes: between both teams are the plays, once there are some. */
export type Last = 1 | 2;

/** Where the line between the two stands, from the right edge to the left one, with so much left of either side. */
const lineAt = (at: number, last: Last, width: number, left: number) => {
  "worklet";
  return width - left - ((width - 2 * left) * at) / last;
};
/** From 0 to 1 while `at` goes from one to the other. */
const part = (at: number, from: number, to: number) => {
  "worklet";
  return Math.min(1, Math.max(0, (at - from) / (to - from)));
};

const usePull = (seam: Seam, last: Last, start?: number) => useSeamPull(seam, true, start, last, last === 2 ? -seam.width / 2 : -seam.width * 0.65);

interface HandlesProps {
  seam: Seam;
  last: Last;
  /** The away team's and the home team's. */
  names: readonly [string, string];
}

/** The two teams as Week's band has them, a handle each. The line between them is pulled, or a team is pressed for: then more of it comes in. */
export function Handles({ seam, last, names }: HandlesProps) {
  const { you, them } = useGrounds();
  const { at, width, now, go } = seam;
  const on = useSide(seam);
  const pull = usePull(seam, last, 4);
  // A press is of what stood there when the finger came down, whatever it pulled in since. VoiceOver's has no finger
  const came = useRef<Side | null>(null);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: lineAt(at.value, last, width, EAR) }] }), [width, last]);
  const grip = { position: "absolute", top: (HANDLES - 18) / 2, width: 3, height: 18, borderRadius: 1.5 } as const;
  const wide = (s: 0 | 1) => (on === (s ? 0 : last) ? EAR : on === (s ? last : 0) ? width - EAR : width / 2);
  const handle = (s: 0 | 1) => {
    const ground = s ? them : you;
    const whole = on === (s ? last : 0);
    return (
      <Pressable
        key={s}
        accessible
        disabled={whole}
        accessibilityRole="button"
        accessibilityState={{ selected: whole }}
        accessibilityLabel={names[s]}
        accessibilityHint={whole ? undefined : last === 2 && on !== 1 ? "Opens the plays" : "Opens its players"}
        onPressIn={() => {
          came.current = now();
        }}
        onPress={() => {
          const from = came.current ?? now();
          came.current = null;
          go(Math.min(last, Math.max(0, from + (s ? 1 : -1))) as Side);
        }}
        style={({ pressed }) => ({ position: "absolute", [s ? "right" : "left"]: 0, top: 0, bottom: 0, width: wide(s), [s ? "paddingRight" : "paddingLeft"]: 12, [s ? "paddingLeft" : "paddingRight"]: 17, justifyContent: "center", alignItems: s ? "flex-end" : "flex-start", opacity: pressed ? 0.6 : 1 })}
      >
        <T size={14} face="display" lines={1} grows={1.05} fits={0.8} style={{ color: ground.ink }}>{names[s]}</T>
      </Pressable>
    );
  };
  return (
    <GestureDetector gesture={pull}>
      <View collapsable={false} style={{ width, height: HANDLES, backgroundColor: you.bg, overflow: "hidden" }}>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: 0 }, line]}>
          <View style={{ ...grip, left: -11, backgroundColor: mix(you.ink, you.bg, 0.35) }} />
        </Animated.View>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width, backgroundColor: them.bg, borderTopLeftRadius: 11 }, line]}>
          <View style={{ ...grip, left: 8, backgroundColor: mix(them.ink, them.bg, 0.45) }} />
        </Animated.View>
        {handle(0)}
        {handle(1)}
      </View>
    </GestureDetector>
  );
}

/** What stands between two teams' players: a half on each one's side, what goes on the line between, and what is pressed and read out, over it all. */
export interface Between {
  halves: readonly [ReactNode, ReactNode];
  /** So wide, and out of sight while one team is on. */
  line: ReactNode;
  wide: number;
  over: ReactNode;
}
interface SidesProps {
  seam: Seam;
  last: Last;
  /** Each team's players; the home team's turned around. */
  teams: readonly [ReactNode, ReactNode];
  between: Between | null;
}

const ALL = { position: "absolute", left: 0, top: 0 } as const;

/**
 * What is under the handles. The edge between the two sides goes with the line over it. As the other team comes in, its half
 * of the plays comes with it and takes the room of the players' numbers, and the players give way to their own team's half,
 * each row in the place of one. Pulled on, the same with the sides changed over. Without plays one team goes over the other.
 */
export function Sides({ seam, last, teams, between }: SidesProps) {
  const { page, theirs, you, them } = useGrounds();
  const { at, width } = seam;
  const on = useSide(seam);
  const off = (between?.wide ?? 0) / 2;
  const [first, middle, second] = [useSharedValue(GUESS), useSharedValue(GUESS), useSharedValue(GUESS)];
  const high = useAnimatedStyle(() => {
    const highs = last === 2 ? [first.value, middle.value, second.value] : [first.value, second.value];
    const from = Math.min(last - 1, Math.floor(at.value));
    return { height: highs[from]! + (highs[from + 1]! - highs[from]!) * (at.value - from) };
  }, [last]);

  // The away side ends at the edge. What is in it stays where it is until the edge is in the middle, and then goes with it; the home side from the other end
  const cut = useAnimatedStyle(() => ({ transform: [{ translateX: lineAt(at.value, last, width, PEEK) - width }] }), [width, last]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - Math.max(width / 2, lineAt(at.value, last, width, PEEK)) }] }), [width, last]);
  const comes = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, lineAt(at.value, last, width, PEEK) - width / 2) }] }), [width, last]);
  const rides = useAnimatedStyle(() => ({ transform: [{ translateX: lineAt(at.value, last, width, -off) }] }), [width, last, off]);
  const over = useAnimatedStyle(() => ({ opacity: part(Math.min(at.value, 2 - at.value), 0.6, 1) }));
  const peeks = [useAnimatedStyle(() => ({ opacity: 1 - part(at.value, 0, 0.3) })), useAnimatedStyle(() => ({ opacity: part(at.value, last - 0.3, last) }), [last])];

  const shown = (side: Side) => ({ accessibilityElementsHidden: on !== side, importantForAccessibility: on === side ? "auto" : "no-hide-descendants", pointerEvents: on === side ? "auto" : "none" }) as const;
  const team = (s: 0 | 1) => (
    <Players at={at} home={s === 1} gives={between != null} onHigh={(h) => ((s ? second : first).value = h)}>
      <View {...shown(s ? last : 0)}>{teams[s]}</View>
    </Players>
  );
  const half = (s: 0 | 1) => between && <Half at={at} home={s === 1}>{between.halves[s]}</Half>;
  return (
    <GestureDetector gesture={usePull(seam, last)}>
      <Animated.View collapsable={false} style={[{ width, overflow: "hidden", backgroundColor: theirs.bg }, high]}>
        <Animated.View pointerEvents="box-none" style={[ALL, { bottom: 0, width }, comes]}>
          {half(1)}
          {team(1)}
        </Animated.View>
        <Animated.View pointerEvents="box-none" style={[ALL, { bottom: 0, width, overflow: "hidden", backgroundColor: page.bg }, cut]}>
          <Animated.View pointerEvents="box-none" style={[ALL, { bottom: 0, width }, still]}>
            {half(0)}
            {team(0)}
          </Animated.View>
        </Animated.View>
        {between ? (
          <>
            <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[ALL, { width: between.wide, marginLeft: -off }, rides]}>{between.line}</Animated.View>
            <Animated.View {...shown(1)} onLayout={(e) => (middle.value = e.nativeEvent.layout.height)} style={[ALL, { width }, over]}>{between.over}</Animated.View>
          </>
        ) : null}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", right: 0, top: 0, bottom: 0, width: PEEK, backgroundColor: them.bg, borderLeftWidth: 1, borderColor: them.line }, peeks[0]]} />
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: PEEK, backgroundColor: you.bg }, peeks[1]]} />
      </Animated.View>
    </GestureDetector>
  );
}

/** How far the line is from where this team is on by itself. */
const away = (at: number, home: boolean) => {
  "worklet";
  return home ? 2 - at : at;
};

/** A team's players. They give way to the plays, and the names over their numbers go first, so that a play comes where a player was. */
function Players({ at, home, gives, onHigh, children }: { at: SharedValue<number>; home: boolean; gives: boolean; onHigh: (high: number) => void; children: ReactNode }) {
  const moved = useAnimatedStyle(() => {
    const off = gives ? away(at.value, home) : 0;
    return { opacity: 1 - part(off, 0.2, 0.55), transform: [{ translateY: -HEADS * part(off, 0, 0.6) }] };
  }, [gives, home]);
  return <Animated.View onLayout={(e) => onHigh(e.nativeEvent.layout.height)} style={[ALL, { right: 0 }, moved]}>{children}</Animated.View>;
}

/** A team's half of the plays, both on the page's own ground. On its own side it comes up in its players' place. */
function Half({ at, home, children }: { at: SharedValue<number>; home: boolean; children: ReactNode }) {
  const { page } = useGrounds();
  const moved = useAnimatedStyle(() => ({ opacity: part(away(at.value, home), 0.5, 0.85) }), [home]);
  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[ALL, { right: 0, bottom: 0, backgroundColor: page.bg }, moved]}>
      <View style={{ width: "50%", marginLeft: home ? "50%" : 0 }}>{children}</View>
    </Animated.View>
  );
}
