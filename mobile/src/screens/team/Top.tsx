import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { standSay, type Season, type SeasonWeeks } from "@cv/core/desks/team/season";
import { windowDef, type WindowDef } from "@cv/core/lib/team-desk";
import type { ValueWindowKey } from "@cv/core/types/team-desk";
import { setDemo } from "~/demo";
import { Icon, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note } from "~/ui/page";
import { openWeek } from "~/to-week";
import type { Seam } from "~/screens/week/seam";
import { Bars, HIGH } from "./Bars";

const HEAD = 44;

interface TopProps {
  demo: boolean;
  seam: Seam;
  season: Season | null;
  weeks: SeasonWeeks | null;
  window: ValueWindowKey;
  windows: readonly WindowDef[];
  onWindow: (key: ValueWindowKey) => void;
}

/** How much of the season it is about, how the team stands, and its matchups to come. */
export function Top({ demo, seam, season, weeks, window, windows, onWindow }: TopProps) {
  const [open, setOpen] = useState(false);
  const { label } = windowDef(window);
  return (
    <View style={{ width: seam.width }}>
      {demo ? <View style={{ paddingHorizontal: 14, paddingTop: 6 }}><Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
      <View style={{ height: HEAD, flexDirection: "row", alignItems: "center", paddingRight: 14 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={4} onPress={() => (router.canGoBack() ? router.back() : openWeek())} style={({ pressed }) => ({ width: 40, height: HEAD, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
          <Icon name="chevron.left" size={19} ink="text" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Picks how much of the season to look at" hitSlop={10} onPress={() => setOpen(true)} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}>
          <T size={15} face="medium" ink="text2" lines={1} grows={1.15}>{label}</T>
          <Icon name="chevron.down" size={11} ink="text3" />
        </Pressable>
        {season ? <T size={13} ink="text2" lines={1} grows={1.15}>{standSay(season)}</T> : null}
      </View>
      {weeks?.weeks.length ? <Bars of={weeks} seam={seam} /> : weeks ? null : <View style={{ height: HIGH }} />}
      <Choose title="How much of the season" open={open} onClose={() => setOpen(false)} of={windows.map((w) => ({ key: w.key, title: w.label }))} value={window} onPick={onWindow} />
    </View>
  );
}
