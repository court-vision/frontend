import { useMemo } from "react";
import { PixelRatio, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { SeasonWeeks, WeekScore } from "@cv/core/desks/team/season";
import { T } from "~/ui/bits";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { Bar } from "~/screens/week/DayBars";
import { barsOf, type DayBar, type Three } from "~/screens/week/bars";
import type { Seam } from "~/screens/week/seam";

export const HIGH = 118;
/** The weeks' names over the bars, and a number on one. */
const [NAMES, TEXT] = [23, 14];
/** A number of four digits takes this much. With more weeks than have room, only every second or third one has its number. */
const NUMBER = 27;

/** What is there already of a bar that goes on: its foot, up to there. The difference has no such part. */
const hadOf = ({ top, foot }: DayBar, you: WeekScore, them: WeekScore): Three => {
  const share = (s: WeekScore) => (s.all ? Math.min(1, Math.max(0, s.had / s.all)) : 0);
  return [foot[0] - (foot[0] - top[0]) * share(you), top[1], foot[2] - (foot[2] - top[2]) * share(them)];
};

/**
 * The matchups to come as Week has its days: a solid bar each with its points, yours, then what you are ahead or behind
 * by as the other side is pulled in, then theirs. The one under way has what is there already in the darker color.
 */
export function Bars({ of: { weeks, you: yours, them }, seam }: { of: SeasonWeeks; seam: Seam }) {
  const { c, dark } = useTheme();
  const { you } = useGrounds();
  const { at, width } = seam;
  const each = width / Math.max(1, weeks.length);
  const { days, even } = useMemo(() => {
    const side = (of: readonly WeekScore[]) => of.map(({ all }) => ({ projected: all ?? undefined }));
    return barsOf({ days: weeks.map(() => ({ kind: "future" })), you: side(yours), opp: side(them) }, { top: NAMES, bottom: HIGH, text: TEXT, tenths: false, snap: PixelRatio.roundToNearestPixel });
  }, [weeks, yours, them]);
  const far = dark ? 0.75 : 0.6;
  // What is there already, and what is still expected
  const inks = { you: [you.bg, 1, 0.42], them: [c.text3, far, far * 0.45] } as const;
  const every = Math.ceil(NUMBER / each);
  // A number wider than its bar goes over the next one's as well, where that is only a little higher
  const over = (i: number, view: 0 | 1 | 2) => {
    const own = days[i]!.say[view];
    return every === 1 || view === 1 ? own : Math.min(own, ...[days[i - 1], days[i + 1]].map((d) => d?.say[view] ?? own).filter((y) => own - y < TEXT));
  };
  const left = (i: number) => PixelRatio.roundToNearestPixel(each * i);

  // The window's weeks stand out from the rest; over all of them, the one under way does
  const part = weeks.some((w) => !w.within);
  const lit = weeks.map((w) => (part ? w.within : w.now));
  const [from, to] = [lit.indexOf(true), lit.lastIndexOf(true) + 1];
  const last = weeks.findIndex((w) => w.playoffs && !w.now);
  const named = last >= 0 && each * (weeks.length - last) >= 46 ? last : weeks.length;

  const shown = [
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 2) })),
    useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 3) })),
  ];
  const zero = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(1 - at.value) }));
  const says = weeks.map((w, i) => `${w.now ? "this week" : `week ${w.matchup}`} ${days[i]!.text[0]} to ${days[i]!.text[2]}`).join(", ");
  return (
    <View accessible accessibilityLabel={`Points by week, yours and theirs: ${says}`} style={{ width, height: HIGH, overflow: "hidden" }}>
      {from >= 0 ? <View style={{ position: "absolute", left: left(from), width: left(to) - left(from), top: 0, bottom: 0, backgroundColor: alpha(c.text, 0.07) }} /> : null}
      {days.map((bar, i) => {
        // Lighter in its colors, and not see-through: each bar goes a hair under the next one
        const quiet = part && !weeks[i]!.within ? 0.4 : weeks[i]!.short ? 0.55 : 1;
        const [solid, light] = ([1, 2] as const).map((k) => (["you", bar.behind ? "them" : "you", "them"] as const).map((of) => mix(inks[of][0], c.bg, inks[of][k] * quiet))) as [string[], string[]];
        const had = weeks[i]!.now ? hadOf(bar, yours[i]!, them[i]!) : null;
        return (
          <View key={weeks[i]!.matchup} style={{ position: "absolute", left: left(i), top: 0, width: left(i + 1) - left(i), height: HIGH }}>
            <Bar at={at} from={bar.top} to={bar.foot} inks={light} />
            {had ? <Bar at={at} from={had} to={bar.foot} inks={solid} /> : null}
          </View>
        );
      })}
      {shown.map((style, view) => (
        <Animated.View key={view} style={[{ position: "absolute", left: 0, top: 0, width, height: HIGH }, style]}>
          {days.map(({ text }, i) =>
            i % every ? null : (
              <View key={weeks[i]!.matchup} style={{ position: "absolute", left: left(i) - 10, top: over(i, view as 0 | 1 | 2), width: each + 20, height: TEXT, justifyContent: "center" }}>
                <T size={10.5} face={lit[i] ? "monoSemi" : "monoMed"} ink={lit[i] ? "text" : "text2"} lines={1} grows={1} style={{ textAlign: "center", letterSpacing: -0.7 }}>{text[view]}</T>
              </View>
            )
          )}
        </Animated.View>
      ))}
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: even, height: 1, backgroundColor: c.text2 }, zero]} />
      {weeks.slice(0, named).map((w, i) => (
        <View key={w.matchup} style={{ position: "absolute", left: left(i) - 4, top: 4, width: each + 8 }}>
          <T size={each < 22 ? 10.5 : 11.5} face={lit[i] ? "semi" : "medium"} ink={lit[i] ? "text" : "text2"} lines={1} grows={1} style={{ textAlign: "center" }}>{w.now ? "Now" : w.matchup}</T>
        </View>
      ))}
      {named < weeks.length ? (
        <View style={{ position: "absolute", left: left(named) + 3, right: 3, top: 4, borderBottomWidth: 1, borderColor: c.text3, paddingBottom: 1 }}>
          <T size={11.5} face={lit[named] ? "semi" : "medium"} ink={lit[named] ? "text" : "text2"} lines={1} grows={1} fits={0.8} style={{ textAlign: "center" }}>Playoffs</T>
        </View>
      ) : null}
    </View>
  );
}
