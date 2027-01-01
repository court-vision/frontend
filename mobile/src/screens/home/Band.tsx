import { useEffect } from "react";
import { Pressable, View, type PressableProps } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { bandWords, type Band as BandSay, type BandSide } from "@cv/core/desks/home/bands";
import { T } from "~/ui/bits";
import { contrast, useGrounds, useTheme, type Ground } from "~/ui/theme";

/** How high a team's band is, and where there is room for more. */
export const [BAND, TALL] = [64, 97];
/** The line never goes out of view, however the week stands. */
const LEAST = 4;
/** The chance to win, on the middle of the band. */
const [CHIP, IN] = [46, 12];
const MOVE = { duration: 420, easing: Easing.bezier(0.3, 0, 0.12, 1) };

/** A team held down opens its log, and so does the screen reader's own list of actions. */
export const holds = (onHold: () => void): PressableProps => ({
  onLongPress: onHold,
  accessibilityActions: [{ name: "log", label: "Open its log" }],
  onAccessibilityAction: (e) => e.nativeEvent.actionName === "log" && onHold(),
});

interface BandProps {
  band: BandSay;
  width: number;
  tall: boolean;
  testID: string;
  onPress: () => void;
  onHold: () => void;
}

/**
 * A team's matchup as Week's band has it: your ground from the left, theirs from the right, and the line between the two
 * stands at the chance to win the week. What it runs through changes color with the ground under it: all of it is
 * drawn twice, and the line cuts the upper one off.
 */
export function Band({ band, width, tall, testID, onPress, onHold }: BandProps) {
  const { c } = useTheme();
  const { you, them, theirs, page } = useGrounds();
  // On a page as light as their side is, their side takes the gray of their lineup, or it would have no edge
  const far = contrast(them.bg, page.bg) < 1.15 ? theirs : them;
  const { chance } = band;
  const edge = Math.min(width - LEAST, Math.max(LEAST, (chance ?? 0.5) * width));
  const line = useSharedValue(edge);
  useEffect(() => {
    line.value = withTiming(edge, MOVE);
  }, [line, edge]);
  const cut = useAnimatedStyle(() => ({ width: line.value }));
  const height = tall ? TALL : BAND;
  return (
    <Pressable
      testID={testID}
      accessible
      accessibilityRole="button"
      accessibilityLabel={bandWords(band)}
      accessibilityHint="Opens its week"
      {...holds(onHold)}
      onPress={onPress}
      style={({ pressed }) => ({ width, height, overflow: "hidden", opacity: pressed ? 0.7 : 1 })}
    >
      <Sides band={band} width={width} height={height} tall={tall} ground={far} />
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, height, overflow: "hidden" }, cut]}>
        <Sides band={band} width={width} height={height} tall={tall} ground={you} />
      </Animated.View>
      {chance != null ? (
        <View pointerEvents="none" style={{ position: "absolute", left: (width - CHIP) / 2, top: (height - 24) / 2, width: CHIP, height: 24, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, backgroundColor: c.raised }}>
          <T size={13} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -0.5 }}>{Math.round(chance * 100)}%</T>
        </View>
      ) : null}
    </Pressable>
  );
}

function Sides({ band, width, height, tall, ground }: { band: BandSay; width: number; height: number; tall: boolean; ground: Ground }) {
  return (
    <View style={{ width, height, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: IN, backgroundColor: ground.bg }}>
      <Side of={band.you} band={band} most={(width - CHIP) / 2 - IN - 6} tall={tall} ground={ground} />
      <Side of={band.opp} band={band} most={(width - CHIP) / 2 - IN - 6} tall={tall} ground={ground} right />
    </View>
  );
}

function Side({ of, band, most, tall, ground, right }: { of: BandSide; band: BandSay; most: number; tall: boolean; ground: Ground; right?: boolean }) {
  const points = of.small?.startsWith("+");
  const score = <T size={tall ? 29 : 22} face="monoSemi" lines={1} grows={1.05} style={{ color: ground.ink, letterSpacing: tall ? -1.8 : -1.3 }}>{of.score}</T>;
  const small = of.small ? (
    <T size={tall ? 14 : 13} face={points ? "monoSemi" : "sans"} lines={1} grows={1.05} fits={0.8} style={{ flexShrink: 1, color: points && band.live ? ground.live : ground.ink2, letterSpacing: points ? -0.6 : 0 }}>{of.small}</T>
  ) : null;
  return (
    <View style={{ justifyContent: "center", gap: tall ? 5 : 1, alignItems: right ? "flex-end" : "flex-start" }}>
      <View style={{ maxWidth: most, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <T size={tall ? 15 : 13.5} face="display" lines={1} grows={1.05} fits={0.85} style={{ flexShrink: 1, color: ground.ink }}>{of.name}</T>
        {!right && band.dime ? (
          <View style={{ paddingHorizontal: 4, height: 13, justifyContent: "center", borderRadius: 3, backgroundColor: ground.ink }}>
            <T size={9} face="semi" lines={1} grows={1} style={{ color: ground.bg, letterSpacing: 0.3 }}>DIME</T>
          </View>
        ) : null}
      </View>
      <View style={{ maxWidth: most, flexDirection: "row", alignItems: "baseline", gap: 7 }}>
        {right ? <>{small}{score}</> : <>{score}{small}</>}
      </View>
    </View>
  );
}
