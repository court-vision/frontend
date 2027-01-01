import { useMemo } from "react";
import { PixelRatio, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { selectionAsync } from "expo-haptics";
import { T } from "~/ui/bits";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { placeBars, type Column } from "./columns";

const [HIGH, NAMES, TEXT] = [112, 22, 15];
/** So many have room for a name and a number each, and so many for both in small, as a month's games are. */
const [NAMED, SMALL] = [11, 18];
/** Bars narrower than this have the thinnest line there is between them, or a season of them would look gray. */
const NARROW = 8;
/** How much ink is in that line: on every theme's bars it can just be seen. */
const SEAM = 0.16;

export interface GameBar extends Column {
  /** The game being played, or picked: its column is lit. */
  on?: boolean;
  live?: boolean;
  /** Read out for it. */
  says: string;
  onPress?: () => void;
}

/** Solid bars side by side, one a game, the oldest first, with what is expected of the next ones behind. */
export function Bars({ of, least }: { of: readonly GameBar[]; least: number }) {
  const { c, dark } = useTheme();
  const { you, page } = useGrounds();
  const { width } = useWindowDimensions();
  const { zero, bars } = useMemo(() => placeBars(of, { width, top: NAMES, bottom: HIGH, text: TEXT, least, snap: PixelRatio.roundToNearestPixel }), [of, width, least]);
  const [many, small] = [of.length > SMALL, of.length > NAMED];
  // A number wider than its bar stands over its neighbors too; one below zero is under its own
  const over = (i: number) => (many && (of[i]!.at ?? 0) >= 0 ? Math.min(...[-2, -1, 0, 1, 2].flatMap((n) => (bars[i + n] && Math.abs(n) * bars[i]!.wide < 14 ? [bars[i + n]!.say] : []))) : bars[i]!.say);
  const down = of.some((b) => (b.at ?? 0) < 0);
  const thin = width / of.length < NARROW ? StyleSheet.hairlineWidth : 1;
  const [soon, behind] = [mix(c.text, c.bg, dark ? 0.36 : 0.24), mix(c.text3, c.bg, dark ? 0.75 : 0.6)];
  return (
    <View style={{ width, height: HIGH, borderBottomWidth: 1, borderColor: page.line }}>
      {of.map((b, i) => {
        const p = bars[i]!;
        const raised = b.on && many;
        // A bar that is over its neighbors would hide the line after it
        const fill = { position: "absolute", left: 0, right: raised ? 0 : -StyleSheet.hairlineWidth } as const;
        const says = !many || b.on;
        // Between two white ones the ink that reads on white; a gray one is the page's
        const ink = (b.at ?? 0) > 0 && (of[i - 1]?.at ?? 0) > 0 ? you.ink : c.text;
        return (
          <Pressable
            key={b.key}
            accessibilityRole={b.onPress ? "button" : "text"}
            accessibilityLabel={b.says}
            disabled={!b.onPress}
            onPress={() => {
              void selectionAsync();
              b.onPress?.();
            }}
            style={{ position: "absolute", left: p.left, top: 0, width: p.wide, height: HIGH, zIndex: raised ? 1 : 0, backgroundColor: b.on ? alpha(c.text, 0.1) : undefined }}
          >
            {p.soonTall ? <View style={[fill, { top: p.soonTop, height: p.soonTall, backgroundColor: soon }]} /> : null}
            {p.tall ? <View style={[fill, { top: p.top, height: p.tall, backgroundColor: b.live ? c.live : (b.at ?? 0) < 0 ? behind : you.bg }]} /> : null}
            {p.seamTall ? <View style={{ position: "absolute", left: 0, width: thin, top: p.seamTop, height: p.seamTall, backgroundColor: alpha(ink, SEAM) }} /> : null}
            {says ? (
              <View pointerEvents="none" style={{ position: "absolute", left: many ? -20 : 0, right: many ? -20 : 0, top: 0, height: HIGH }}>
                <T size={small && !many ? 9.5 : 11} face={b.on ? "semi" : "medium"} lines={1} grows={1} fits={0.75} style={{ position: "absolute", top: small && !many ? 5 : 4, left: 0, right: 0, textAlign: "center", color: b.on ? page.ink : page.ink2 }}>{small && !many ? b.label.replace("@", "") : b.label}</T>
                <T size={11} face="monoMed" lines={1} grows={1} fits={0.75} style={{ position: "absolute", top: over(i), left: 0, right: 0, height: TEXT, textAlign: "center", letterSpacing: -0.5, color: b.on ? page.ink : page.ink2 }}>{b.say}</T>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      {down ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: zero, height: 1, backgroundColor: c.text2 }} /> : null}
    </View>
  );
}
