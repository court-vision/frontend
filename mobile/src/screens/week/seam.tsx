import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { ADJUSTED } from "@cv/core/lib/week-grid";
import { Icon, T } from "~/ui/bits";
import { mix, useGrounds } from "~/ui/theme";

/** The week's three views of one table: your roster, the matchup, their roster. */
export type Side = 0 | 1 | 2;

/** A tap: quick, and still seen to move. */
const TAP = { duration: 260, easing: Easing.bezier(0.3, 0, 0.12, 1) };
const SETTLE = { mass: 0.6, damping: 26, stiffness: 260, overshootClamping: true };
/** A flick this fast goes on to the next view, however short it was. */
const FLICK = 450;
/** Pulled this much of the way it goes on by itself. */
const FAR = 0.2;

export interface Seam {
  /** Which view is on, and where the finger has it in between. */
  at: SharedValue<number>;
  /** Where it was last sent: a pull that is cut short goes back there. */
  rest: SharedValue<Side>;
  width: number;
  /** Which one is on, or being moved to. */
  now: () => Side;
  go: (to: Side) => void;
  /** The finger let go: on to one of them. */
  leave: (to: Side) => void;
  /** It lies there. */
  land: (to: Side) => void;
  /** Where it last lay. Only what asks is drawn again when that changes (`useSide`), and never on the way. */
  lain: { get: () => Side; watch: (tell: () => void) => () => void };
}

export function useSeam(width: number, from: Side = 0): Seam {
  const at = useSharedValue<number>(from);
  const rest = useSharedValue<Side>(from);
  const [kept] = useState(() => {
    let [on, lies]: [Side, Side] = [from, from];
    const watchers = new Set<() => void>();
    return {
      now: () => on,
      leave: (to: Side) => {
        if (on === to) return;
        on = to;
        void impactAsync(ImpactFeedbackStyle.Light);
      },
      land: (to: Side) => {
        if (lies === to) return;
        lies = to;
        for (const tell of watchers) tell();
      },
      lain: {
        get: () => lies,
        watch: (tell: () => void) => {
          watchers.add(tell);
          return () => void watchers.delete(tell);
        },
      },
    };
  });
  return useMemo(() => {
    const { land, leave } = kept;
    const go = (to: Side) => {
      rest.value = to;
      leave(to);
      at.value = withTiming(to, TAP, (done) => {
        if (done) scheduleOnRN(land, to);
      });
    };
    return { ...kept, at, rest, width, go };
  }, [kept, at, rest, width]);
}

/** Which view the table lies on. */
export const useSide = ({ lain }: Seam): Side => useSyncExternalStore(lain.watch, lain.get, lain.get);

/** Where their side starts on the table, from the left: at its right edge, in the middle, at its left edge. */
export const edgeAt = (at: number, width: number, peek: number) => {
  "worklet";
  const [from, to] = at <= 1 ? [width - peek, width / 2] : [width / 2, peek];
  return from + (to - from) * (at <= 1 ? at : at - 1);
};

/**
 * A finger that takes the edge between the two along, to the next view either way. `last` is the last view there is, and
 * `step` how far the finger goes from one to the next: to the left, where that is less than nothing.
 */
export function useSeamPull({ at, rest, width, leave, land }: Seam, enabled: boolean, start = 14, last: Side = 2, step = -width / 2) {
  const from = useSharedValue(0);
  return usePanGesture({
    enabled,
    activeOffsetX: [-start, start],
    failOffsetY: [-14, 14],
    onActivate: () => {
      from.value = Math.round(at.value);
    },
    onUpdate: (e) => {
      // From one view of the week to the next the edge goes half the screen, and the finger with it
      at.value = Math.min(last, from.value + 1, Math.max(0, from.value - 1, from.value + e.translationX / step));
    },
    onDeactivate: (e) => {
      const by = at.value - from.value;
      const on = Math.abs(e.velocityX) > FLICK ? Math.sign(e.velocityX) * Math.sign(step) : Math.abs(by) > FAR ? Math.sign(by) : 0;
      // Taken from the finger (the other team is gone from the week), it goes where it was last sent
      const to = e.canceled ? rest.value : (Math.min(last, Math.max(0, from.value + (on * by >= 0 ? on : 0))) as Side);
      rest.value = to;
      at.value = withSpring(to, SETTLE, (done) => {
        if (done) scheduleOnRN(land, to);
      });
      scheduleOnRN(leave, to);
    },
  });
}

/** What is under the table in one of its views. The next one's comes in beside their side of the table, and this one's goes. */
function Under({ seam, of, children }: { seam: Seam; of: Side; children: ReactNode }) {
  const { at, width } = seam;
  const on = useSide(seam) === of;
  const moved = useAnimatedStyle(() => {
    const off = of - at.value;
    return { opacity: Math.max(0, 1 - Math.abs(off) * 1.6), transform: [{ translateX: (off * width) / 2 }] };
  });
  return (
    <Animated.View accessibilityElementsHidden={!on} importantForAccessibility={on ? "auto" : "no-hide-descendants"} pointerEvents={on ? "auto" : "none"} style={[{ width }, moved]}>
      {children}
    </Animated.View>
  );
}

/** Whichever of two views it is between, the higher one's height: what is in it is laid out once a move, not on every frame of it. */
export const highOf = (at: number, highs: readonly number[]) => {
  "worklet";
  return Math.max(highs[Math.floor(at)] ?? 0, highs[Math.ceil(at)] ?? 0);
};

/** The box what is under the table is in, a view each. */
export function Unders({ seam, children }: { seam: Seam; children: readonly [ReactNode, ReactNode, ReactNode] }) {
  const { at, width } = seam;
  const [first, second, third] = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const highs = [first, second, third];
  const high = useAnimatedStyle(() => ({ height: highOf(at.value, [first.value, second.value, third.value]) }));
  return (
    <Animated.View style={[{ width, overflow: "hidden" }, high]}>
      {children.map((under, i) => (
        <View key={i} pointerEvents="box-none" onLayout={(e) => (highs[i]!.value = e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, top: 0, width }}>
          <Under seam={seam} of={i as Side}>{under}</Under>
        </View>
      ))}
    </Animated.View>
  );
}

/** How high the two teams' band is. */
export const BAND = 42;
/** How much of their side is in view beside your roster, and of yours beside theirs. */
export const PEEK = 5;
/** The corner of theirs that stands over your roster, and what is left of yours over theirs. */
const [EAR, OWN] = [132, 152];
/** How wide the handle of theirs is to a finger, where a press on their name picks another team. */
const GRIP = 44;
/** A finger that goes this far along the band pulls it. A thumb that only taps a name can slide further than the first. */
const [PULL, PULL_BY_NAME] = [4, 10];
export interface BandTeam {
  name: string;
  score: string | null;
  /** It is only expected. */
  soon?: boolean;
  /** What it is, where that isn't the week's points: "a week". */
  unit?: string;
  /** What something tried on would change it by, said where there is room. */
  gain?: string | null;
}

/** What the band says of the other side to a screen reader, and where a press goes. */
interface BandWords {
  them: string;
  /** From your roster to the two side by side, on to theirs, and back again. */
  open: string;
  on: string;
  back: string;
  /** What the handle is called that opens their side, where a press on their name picks another team. */
  grip?: string;
}
const MATCHUP: BandWords = { them: "your opponent", open: "Opens the matchup", on: "Opens their roster", back: "Back to the matchup" };

const unitOf = ({ unit, soon }: BandTeam) => unit ?? (soon ? ADJUSTED : null);
const less = (gain: string) => gain.startsWith("−");
const says = ({ score, unit, gain }: BandTeam) => (score ? [score, unit, gain && `, ${gain}`].filter(Boolean).join(" ") : "no score");

/**
 * The two teams over the table: your ground from the left, theirs from the right, each with its name and score. The line
 * between them is the one between the two sides of the table, so either is what its roster is pulled by, or pressed for.
 * With `onOpp` their name picks who stands there, and only their handle opens their side.
 */
export function Band({ seam, you, opp, onTeam, onOpp, words = MATCHUP }: { seam: Seam; you: BandTeam; opp: BandTeam | null; onTeam?: () => void; onOpp?: () => void; words?: BandWords }) {
  const { you: mine, them } = useGrounds();
  const { at, width, now, go } = seam;
  const side = useSide(seam);
  // A press is of what stood there when the finger came down, whatever it pulled in since. VoiceOver's has no finger
  const came = useRef<Side | null>(null);
  const down = () => {
    came.current = now();
  };
  const press = (then: (from: Side) => void) => () => {
    then(came.current ?? now());
    came.current = null;
  };
  const pull = useSeamPull(seam, opp != null, onOpp ? PULL_BY_NAME : PULL);
  const line = useDerivedValue(() => {
    const [p, half] = [at.value, width / 2];
    return p <= 1 ? half + (half - EAR) * (1 - p) : half + (OWN - half) * (p - 1);
  });
  const theirs = useAnimatedStyle(() => ({ transform: [{ translateX: line.value }] }));
  const mineGrip = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value), transform: [{ translateX: line.value - 11 }] }));
  const theirGrip = useAnimatedStyle(() => ({ opacity: Math.min(1, 2 - at.value), transform: [{ translateX: line.value + 8 }] }));
  const grip = { position: "absolute", left: 0, top: (BAND - 18) / 2, width: 3, height: 18, borderRadius: 1.5 } as const;
  // How wide each one's part is where it rests
  const [left, right] = side === 0 ? [width - (opp ? EAR : 0), EAR] : side === 1 ? [width / 2, width / 2] : [OWN, width - OWN];
  const picks = side === 0 && onTeam != null;
  const theyPick = side === 1 && onOpp != null;
  return (
    <GestureDetector gesture={pull}>
      <View collapsable={false} style={{ width, height: BAND, backgroundColor: mine.bg, overflow: "hidden" }}>
        {opp ? (
          <>
            <Animated.View style={[{ ...grip, backgroundColor: mix(mine.ink, mine.bg, 0.35) }, mineGrip]} />
            <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width, backgroundColor: them.bg, borderTopLeftRadius: 11 }, theirs]} />
            <Animated.View style={[{ ...grip, backgroundColor: mix(them.ink, them.bg, 0.45) }, theirGrip]} />
          </>
        ) : null}
        <Pressable
          accessible
          disabled={side === 0 && !picks}
          accessibilityRole={side > 0 || picks ? "button" : undefined}
          accessibilityLabel={`${you.name}, your team, ${says(you)}`}
          accessibilityHint={side > 0 ? (side === 1 ? "Opens your roster" : words.back) : picks ? "Pick a team" : undefined}
          onPressIn={down}
          onPress={press((from) => (from > 0 ? go((from - 1) as Side) : now() === 0 ? onTeam?.() : undefined))}
          style={({ pressed }) => ({ position: "absolute", left: 0, top: 0, bottom: 0, width: left, paddingLeft: 12, paddingRight: opp && side > 0 ? 17 : 12, justifyContent: "center", alignItems: "flex-start", opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={12.5} face="display" lines={1} grows={1.05} style={{ color: mine.ink, flexShrink: 1 }}>{you.name}</T>
            <View style={{ paddingHorizontal: 4, height: 13, justifyContent: "center", borderRadius: 3, backgroundColor: mine.ink }}>
              <T size={9} face="semi" lines={1} grows={1} style={{ color: mine.bg, letterSpacing: 0.3 }}>YOU</T>
            </View>
            {picks ? <Icon name="chevron.down" size={10} color={mine.ink2} /> : null}
          </View>
          {you.score ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ color: mine.ink, letterSpacing: -0.9 }}>{you.score}{unitOf(you) ? <T size={11} face="medium" grows={1.05} style={{ color: mine.ink2, letterSpacing: 0 }}> {unitOf(you)}</T> : null}{you.gain && side < 2 ? <T size={13} face="monoSemi" grows={1.05} style={{ color: less(you.gain) ? mine.out : mine.live, letterSpacing: -0.6 }}> {you.gain}</T> : null}</T> : null}
        </Pressable>
        {opp ? (
          <Pressable
            accessible
            disabled={side === 2}
            accessibilityRole={side < 2 ? "button" : undefined}
            accessibilityLabel={`${opp.name}, ${words.them}, ${says(opp)}`}
            accessibilityHint={side === 0 ? words.open : theyPick ? "Picks another team" : side === 1 ? words.on : undefined}
            onPressIn={down}
            onPress={press((from) => (from === 1 && onOpp ? now() === 1 && onOpp() : go(Math.min(2, from + 1) as Side)))}
            style={({ pressed }) => ({ position: "absolute", right: 0, top: 0, bottom: 0, width: right, paddingLeft: 17, paddingRight: 12, justifyContent: "center", alignItems: "flex-end", opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <T size={12.5} face="display" lines={1} grows={1.05} style={{ color: them.ink, flexShrink: 1 }}>{opp.name}</T>
              {theyPick ? <Icon name="chevron.down" size={10} color={them.ink2} /> : null}
            </View>
            {opp.score ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ color: them.ink, letterSpacing: -0.9 }}>{opp.gain && side > 0 ? <T size={13} face="monoSemi" grows={1.05} style={{ color: less(opp.gain) ? them.out : them.live, letterSpacing: -0.6 }}>{opp.gain} </T> : null}{unitOf(opp) ? <T size={11} face="medium" grows={1.05} style={{ color: them.ink2, letterSpacing: 0 }}>{unitOf(opp)} </T> : null}{opp.score}</T> : null}
          </Pressable>
        ) : null}
        {opp && theyPick ? (
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={words.grip}
            accessibilityHint={words.on}
            onPressIn={down}
            onPress={press((from) => go(Math.min(2, from + 1) as Side))}
            style={{ position: "absolute", left: width / 2, top: 0, bottom: 0, width: GRIP }}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
}
