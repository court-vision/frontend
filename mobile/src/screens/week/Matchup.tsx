import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { pts } from "@cv/core/desks/week/format";
import { barLabel, barShare, barText, scorerFacts, spotsNote, weekNote } from "@cv/core/desks/week/say";
import { listNames } from "@cv/core/lib/names";
import type { DeskSource, DuelView, StatBar, WeekScorer } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Segments, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { Quiet, Section } from "~/ui/page";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import { ROW, Reach, Slot } from "./Table";

interface FactsProps {
  view: DuelView;
  source: DeskSource;
  day: number;
  width: number;
  /** The day as the table says it. */
  word: string;
}

/** Under the matchup: who leads in what, on the day or over the week, and who scored the week's points. */
export function Facts({ view, source, day, width, word }: FactsProps) {
  const { words } = useSport();
  const [span, setSpan] = useState<"day" | "week">("day");
  const md = view.days[day];
  if (!md) return null;
  const note = spotsNote(md);
  return (
    <View style={{ paddingBottom: 26 }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 18, gap: 16 }}>
        {note ? <Quiet>{note}</Quiet> : null}
        {source.days.length > 1 ? <Segments value={span} onChange={setSpan} of={[["day", word], ["week", `The ${words.spans[1].toLowerCase()} so far`]]} /> : null}
        <Bars bars={span === "day" ? md.bars : view.bars} />
      </View>
      {span === "week" ? <Scorers view={view} source={source} width={width} /> : null}
      <Credit />
    </View>
  );
}

/** The week so far: each side's players by the points that counted. A category league has none: each has his line in short, and who is playing is lit. */
function Scorers({ view: { week, now }, source, width }: { view: DuelView; source: DeskSource; width: number }) {
  const { dayName, does, box } = useSport();
  const byStats = source.format === "categories";
  const { page } = useGrounds();
  const note = weekNote(week, source, now, dayName);
  const [yours, theirs] = [week.you.players, week.opp.players];
  const names = listNames([...yours, ...theirs].map((p) => p.name));
  const most = Math.max(1, ...[...yours, ...theirs].map((p) => p.counted));
  const had = (p: WeekScorer) => (byStats ? ((p.line && box.short?.get(p.line)) ?? "") : pts(p.counted));
  const long = (p: WeekScorer | undefined) => (!p ? 0 : !byStats ? p.counted : p.live ? most : 0);
  const side = (p: WeekScorer | undefined, i: number, right: boolean) => {
    if (!p) return <View style={{ flex: 1 }} />;
    const press = p.nbaId != null && does.scout ? () => openPlayer(p.nbaId!) : undefined;
    const [way, to] = right ? (["row-reverse", "right"] as const) : (["row", "left"] as const);
    return (
      <Pressable accessible accessibilityRole={press ? "button" : undefined} accessibilityLabel={`${p.name}, ${byStats ? `${box.short?.label} ` : ""}${had(p)}, ${scorerFacts(p)}`} disabled={!press} onPress={press} style={({ pressed }) => ({ flex: 1, height: ROW, flexDirection: way, alignItems: "center", paddingHorizontal: 2, opacity: pressed ? 0.6 : 1 })}>
        <Bust id={p.nbaId} name={p.name} width={34} height={ROW - 4} faded={!p.games} />
        <View style={{ flex: 1, gap: 1 }}>
          <Name of={names[i]!} size={13.5} face="semi" grows={1.05} ink={p.games ? "text" : "text2"} right={right} style={{ letterSpacing: -0.3 }} />
          <T size={11} face={p.live ? "semi" : "sans"} ink={p.live ? "live" : "text2"} lines={1} grows={1.05} style={{ textAlign: to }}>{p.live ? "live" : p.gone ? "dropped" : scorerFacts({ ...p, benchGames: 0 })}</T>
        </View>
        <T size={byStats ? 14 : 17} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: byStats ? -0.9 : -1, marginHorizontal: 17 }}>{p.games ? had(p) : ""}</T>
      </Pressable>
    );
  };
  return (
    <View style={{ paddingTop: 18, gap: 14 }}>
      {week.started ? (
        <View>
          {byStats ? <View style={{ flexDirection: "row", justifyContent: "center", gap: 46, paddingBottom: 3 }}>{[0, 1].map((at) => <T key={at} size={9.5} face="semi" ink="text2" grows={1}>{box.short?.label}</T>)}</View> : null}
          {Array.from({ length: Math.max(yours.length, theirs.length) }, (_, i) => (
            <View key={i} style={{ width, height: ROW, flexDirection: "row", borderBottomWidth: 1, borderColor: page.line }}>
              <View style={{ position: "absolute", left: 0, top: 0, flexDirection: "row" }}>
                {[yours[i], theirs[i]].map((p, at) => <Reach key={at} points={long(p)} most={most} live={!!p?.live} half={width / 2} right={!at} lit={byStats} />)}
              </View>
              {side(yours[i], i, false)}
              {side(theirs[i], yours.length + i, true)}
              <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><Slot>{String(i + 1)}</Slot></View>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 14, gap: 14 }}>
        {week.started ? null : <Quiet>{source.days[0] ? `The week starts ${dayName(source.days[0])}: nothing has scored yet.` : "Nothing has scored yet."}</Quiet>}
        {week.started && !byStats && (week.you.benched || week.opp.benched) ? <Quiet>Left on the bench: {pts(week.you.benched)} and {pts(week.opp.benched)}.</Quiet> : null}
        {note ? <Quiet>{note}</Quiet> : null}
      </View>
    </View>
  );
}

/** Stat by stat: your number on the left, theirs on the right, and between them the share each one has. */
function Bars({ bars }: { bars: readonly StatBar[] }) {
  const { c } = useTheme();
  const sport = useSport();
  const { you: mine } = useGrounds();
  const theirs = mix(c.text3, c.bg, 0.45);
  return (
    <Section title="Who's winning">
      {bars.length ? (
        <View style={{ gap: 13 }}>
          {bars.map((b) => {
            const share = barShare(b);
            return (
              <View key={b.key} accessible accessibilityLabel={`${barLabel(b, sport)}: ${barText(b, "you", sport)} to ${barText(b, "opp", sport)}, ${b.leader === "you" ? "you lead" : b.leader === "opp" ? "they lead" : "even"}`} style={{ gap: 5 }}>
                <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                  <T size={15} face={b.leader === "you" ? "monoSemi" : "monoMed"} ink={b.leader === "you" ? "text" : "text2"} style={{ flex: 1 }}>{barText(b, "you", sport)}</T>
                  <T size={13} face="medium" ink="text2">{barLabel(b, sport)}{b.lowerIsBetter ? " ↓" : ""}{b.projected ? " proj" : ""}</T>
                  <T size={15} face={b.leader === "opp" ? "monoSemi" : "monoMed"} ink={b.leader === "opp" ? "text" : "text2"} style={{ flex: 1, textAlign: "right" }}>{barText(b, "opp", sport)}</T>
                </View>
                <View style={{ flexDirection: "row", height: 6, backgroundColor: theirs }}>
                  <View style={{ width: `${(share * 100).toFixed(1)}%` as `${number}%`, backgroundColor: mine.bg }} />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Quiet>Nothing to compare yet.</Quiet>
      )}
    </Section>
  );
}

/** Whose data the sport's numbers are, where its licence asks for it. */
function Credit() {
  const { credit, league } = useSport();
  if (!credit) return null;
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(credit.href)} style={{ paddingHorizontal: 14, paddingTop: 16 }}>
      <T size={12} ink="text3">{league} stats: {credit.name}, {credit.licence}</T>
    </Pressable>
  );
}
