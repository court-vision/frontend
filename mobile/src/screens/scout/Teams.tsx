import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useLeague } from "@cv/core/desks/scout/model";
import { nickOf } from "@cv/core/desks/scout/slate";
import type { StandingRow } from "@cv/core/lib/scout";
import { Btn, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { Slot } from "~/screens/week/Table";
import { toTeam } from "./go";
import { HEADS, ROW, Switch, useScale } from "./parts";

const CONFS = [
  { key: "West", label: "West" },
  { key: "East", label: "East" },
] as const;
const COLUMNS = [52, 42, 42, 42, 50];

const one = (n: number | null) => (n == null ? "–" : n.toFixed(1));
const net = (n: number | null) => (n == null ? "–" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`);

/** The standings: each team's record, and how good it is at both ends. */
export function Teams() {
  const { c } = useTheme();
  const { page } = useGrounds();
  const k = useScale();
  const [conf, setConf] = useState<"West" | "East">("West");
  const { league, isError, refetch } = useLeague();
  const [pulled, setPulled] = useState(false);
  const pull = async () => {
    setPulled(true);
    await refetch();
    setPulled(false);
  };
  const cells = (row: StandingRow) => [`${row.w}–${row.l}`, one(row.off), one(row.def), one(row.pace), net(row.net)];
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" stickyHeaderIndices={[0]} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }} refreshControl={<RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}>
      <View style={{ backgroundColor: c.bg }}>
        <Switch of={CONFS} value={conf} onPick={setConf} />
        <View style={{ height: HEADS, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 10 * k, borderBottomWidth: 1, borderColor: page.line }}>
          <T size={11.5} face="medium" grows={1.1} style={{ flex: 1, color: page.ink2 }}>Standings</T>
          {["W–L", "OFF", "DEF", "PACE", "NET"].map((h, i) => <T key={h} size={9.5} face="semi" lines={1} grows={1} style={{ width: COLUMNS[i]! * k, textAlign: "right", color: page.ink2 }}>{h}</T>)}
        </View>
      </View>
      {league ? (
        league.standings[conf].map((r, i) => {
          const say = cells(r);
          return (
            <Pressable key={r.abbrev} accessibilityRole="button" accessibilityLabel={`${i + 1}, ${r.name}, ${r.w} wins, ${r.l} losses, offense ${say[1]}, defense ${say[2]}, pace ${say[3]}, net ${say[4]}`} onPress={() => toTeam(r.abbrev)} style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 7, paddingRight: 10 * k, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}>
              <Slot>{String(i + 1)}</Slot>
              <View style={{ marginLeft: 8, marginRight: 7 }}><Logo team={r.abbrev} size={32} /></View>
              <T size={13.5} face="semi" lines={1} grows={1.05} fits={0.76} style={{ flex: 1, letterSpacing: -0.3, color: page.ink }}>{nickOf(r.abbrev)}</T>
              {say.map((v, j) => <T key={j} size={j === 4 ? 15.5 : 13} face={j === 4 ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: COLUMNS[j]! * k, textAlign: "right", letterSpacing: -0.8, color: j === 3 ? page.ink2 : page.ink }}>{v}</T>)}
            </Pressable>
          );
        })
      ) : isError ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 60 }}>
          <T size={15} ink="text2">The standings could not be read.</T>
          <Btn onPress={() => void refetch()}>Try again</Btn>
        </View>
      ) : (
        <ActivityIndicator color={c.text3} accessibilityLabel="Reading the standings" style={{ paddingVertical: 80 }} />
      )}
    </ScrollView>
  );
}
