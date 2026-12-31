import { useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { pts } from "@cv/core/desks/week/format";
import { barShare, barText, daySide, scorerFacts, spotsNote, weekNote } from "@cv/core/desks/week/say";
import { shareOf, sideSay, sideSpots, spotSay, type Spot } from "@cv/core/desks/week/spots";
import { lastNames } from "@cv/core/lib/scout";
import type { DeskSource, DuelDay, DuelView, StatBar, WeekScorer } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Segments, T } from "~/ui/bits";
import { Quiet, Section } from "~/ui/page";
import { mix, useGrounds, useTheme, type Ground } from "~/ui/theme";
import { Slot, useSpotLabel } from "./Table";

const ROW = 51;
const SUM = 46;

interface TugProps {
  width: number;
  /** How far yours reaches from the left, 0 to 1; null leaves the row to the page. */
  share: number | null;
  /** Something of it is only expected. */
  soon?: boolean;
  /** Between the two. */
  mid: ReactNode;
  you: Puller | null;
  opp: Puller | null;
}

/** One side of a row. */
interface Puller {
  id: number | null;
  name: string;
  short: string;
  points: string;
  quiet: boolean;
  /** Beside his points, on whichever ground they are. */
  note: (ground: Ground) => ReactNode;
  label: string;
  onPress?: () => void;
}

/** A row of the matchup: yours comes in from the left over theirs, as far as his share of the two's points. */
function Tug({ width, share, soon, mid, you, opp }: TugProps) {
  const { you: mine, soon: expected, page } = useGrounds();
  const sides = (ground: Ground) => (
    <View style={{ width, height: ROW, flexDirection: "row", borderBottomWidth: 1, borderColor: ground.line }}>
      <Half of={you} ground={ground} />
      <Half of={opp} ground={ground} right />
    </View>
  );
  const ground = soon ? expected : mine;
  const door = (p: Puller | null) => <Pressable accessible={p != null} accessibilityRole={p?.onPress ? "button" : undefined} accessibilityLabel={p?.label} disabled={!p?.onPress} onPress={p?.onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "rgba(128,128,128,0.25)" : "transparent" })} />;
  return (
    <View style={{ width, height: ROW }}>
      {sides(page)}
      {share ? <View style={{ position: "absolute", left: 0, top: 0, width: width * share, height: ROW, overflow: "hidden", backgroundColor: ground.bg }}>{sides(ground)}</View> : null}
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
        {/* A ring of the page tells it from a ground of its own color */}
        <View style={{ padding: 1.5, borderRadius: 7, backgroundColor: page.bg }}>{mid}</View>
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row" }}>
        {door(you)}
        {door(opp)}
      </View>
    </View>
  );
}

function Half({ of: p, ground, right }: { of: Puller | null; ground: Ground; right?: boolean }) {
  if (!p) return <View style={{ flex: 1 }} />;
  const ink = p.quiet ? ground.ink2 : ground.ink;
  const way = right ? "row-reverse" : "row";
  return (
    <View accessibilityElementsHidden style={{ flex: 1, flexDirection: way, alignItems: "flex-end", paddingHorizontal: 2 }}>
      <Bust id={p.id} name={p.name} width={46} height={44} faded={p.quiet} />
      <View style={{ flex: 1, height: ROW, justifyContent: "center", gap: 1, alignItems: right ? "flex-end" : "flex-start", paddingRight: right ? 2 : 18, paddingLeft: right ? 18 : 2 }}>
        <T size={14.5} face="semi" lines={1} grows={1.05} fits={0.8} style={{ letterSpacing: -0.3, color: ink }}>{p.short}</T>
        <View style={{ flexDirection: way, alignItems: "baseline", gap: 6 }}>
          <T size={19} face={p.quiet ? "monoMed" : "monoSemi"} lines={1} grows={1.05} style={{ letterSpacing: -1.1, color: ink }}>{p.points}</T>
          {p.note(ground)}
        </View>
      </View>
    </View>
  );
}

interface MatchupProps {
  view: DuelView;
  source: DeskSource;
  day: number;
  width: number;
  /** The day as the table says it. */
  word: string;
  /** One of yours is pressed. */
  onYours: (player: number) => void;
}

/** A day of the matchup, spot against spot, and under it who leads in what, on the day or over the week. */
export function Matchup({ view, source, day, width, word, onYours }: MatchupProps) {
  const { does, words } = useSport();
  const gameTime = useGameTime();
  const label = useSpotLabel();
  const [span, setSpan] = useState<"day" | "week">("day");
  const md = view.days[day];
  if (!md) return null;
  const date = source.days[day]?.date ?? null;
  const [yours, theirs] = [sideSpots(md, "you", date), sideSpots(md, "opp", date)];
  const puller = (s: Spot, mine: boolean): Puller | null => {
    const p = s.player;
    if (!p) return null;
    const say = spotSay(s, gameTime);
    const loud = s.state === "live" ? "live" : s.state === "out" ? "out" : null;
    const quiet = s.points == null || s.state === "none" || s.state === "out" || s.state === "dnp";
    const opens = mine || (p.nbaId != null && does.scout);
    return {
      id: p.nbaId,
      name: p.name,
      short: p.short,
      points: quiet && !s.points ? "–" : pts(s.points),
      quiet,
      note: (g) => <T size={11.5} face={loud ? "semi" : "medium"} lines={1} grows={1} style={{ color: loud ? g[loud] : g.ink2 }}>{s.state === "upcoming" ? `proj ${say.at}` : say.at}</T>,
      label: label(s, [s.staged && "not sent yet"]),
      onPress: opens ? () => (mine ? onYours(p.id) : openPlayer(p.nbaId!)) : undefined,
    };
  };
  const row = (i: number) => {
    const { key, slot, group, you, opp } = md.rows[i]!;
    // A spot neither side fills (an empty IR) is not worth a row
    if (!you && !opp) return null;
    const counts = group === "active";
    const share = counts ? shareOf(you?.counts ? you.fpts : 0, opp?.counts ? opp.fpts : 0) : null;
    return <Tug key={key} width={width} share={share} soon={yours[i]!.state === "upcoming" || theirs[i]!.state === "upcoming"} mid={<Slot soft={!counts} width={28}>{slot}</Slot>} you={puller(yours[i]!, true)} opp={puller(theirs[i]!, false)} />;
  };
  const at = md.rows.map((_, i) => i);
  const note = spotsNote(md);
  return (
    <View style={{ paddingBottom: 26 }}>
      {at.filter((i) => md.rows[i]!.group === "active").map(row)}
      <Sum day={md} width={width} />
      {at.filter((i) => md.rows[i]!.group !== "active").map(row)}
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

/** What the starters come to, side against side: the day's own tug. */
function Sum({ day, width }: { day: DuelDay; width: number }) {
  const { you: mine, them } = useGrounds();
  const [you, opp] = [daySide(day.you, day.kind).points, daySide(day.opp, day.kind).points];
  const share = shareOf(you, opp) ?? 0.5;
  // Each number stands by the line, unless that is pulled too far for it
  const by = Math.min(width - 172, Math.max(172, width * share));
  const ahead = day.kind === "future";
  const side = (points: number | null, say: string, right: boolean) => {
    const g = right ? them : mine;
    return (
      <>
        <View style={{ position: "absolute", top: 0, bottom: 0, [right ? "right" : "left"]: 12, justifyContent: "center", alignItems: right ? "flex-end" : "flex-start" }}>
          <T size={15} face="semi" lines={1} grows={1.05} style={{ color: g.ink }}>{ahead ? "Projected" : "Total"}</T>
          {say ? <T size={12} lines={1} grows={1.05} style={{ color: g.ink2 }}>{say}</T> : null}
        </View>
        <View style={{ position: "absolute", top: 0, bottom: 0, justifyContent: "center", ...(right ? { left: by + 14 } : { right: width - by + 14 }) }}>
          <T size={22} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -1.3, color: g.ink }}>{pts(points)}</T>
        </View>
      </>
    );
  };
  // Only who is still to play: the week's projection has no room here
  const togo = (s: DuelDay["you"]) => sideSay({ ...s, projected: null }, day.kind, pts);
  return (
    <View accessible accessibilityLabel={`Total, ${pts(you)} to ${pts(opp)}`} style={{ width, height: SUM, backgroundColor: them.bg, borderBottomWidth: 1, borderColor: them.line }}>
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: width * share, backgroundColor: mine.bg }} />
      {side(you, togo(day.you), false)}
      {side(opp, togo(day.opp), true)}
    </View>
  );
}

/** The week so far: each side's players by the points that counted. */
function Scorers({ view: { week, now }, source, width }: { view: DuelView; source: DeskSource; width: number }) {
  const { dayName, does } = useSport();
  const note = weekNote(week, source, now, dayName);
  const [yours, theirs] = [week.you.players, week.opp.players];
  const names = lastNames([...yours, ...theirs].map((p) => p.name));
  const side = (p: WeekScorer | undefined, i: number): Puller | null =>
    p
      ? {
          id: p.nbaId,
          name: p.name,
          short: names[i]!,
          points: p.games ? pts(p.counted) : "–",
          quiet: !p.games,
          note: (g) => <T size={11.5} face="medium" lines={1} grows={1} style={{ color: p.live ? g.live : g.ink2 }}>{p.live ? "live" : p.gone ? "dropped" : scorerFacts({ ...p, benchGames: 0 })}</T>,
          label: `${p.name}, ${pts(p.counted)}, ${scorerFacts(p)}`,
          onPress: p.nbaId != null && does.scout ? () => openPlayer(p.nbaId!) : undefined,
        }
      : null;
  return (
    <View style={{ paddingTop: 18, gap: 14 }}>
      {week.started ? (
        <View>
          {Array.from({ length: Math.max(yours.length, theirs.length) }, (_, i) => (
            <Tug key={i} width={width} share={shareOf(yours[i]?.counted ?? 0, theirs[i]?.counted ?? 0)} mid={<Slot width={28}>{String(i + 1)}</Slot>} you={side(yours[i], i)} opp={side(theirs[i], yours.length + i)} />
          ))}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 14, gap: 14 }}>
        {week.started ? null : <Quiet>{source.days[0] ? `The week starts ${dayName(source.days[0])}: nothing has scored yet.` : "Nothing has scored yet."}</Quiet>}
        {week.started && (week.you.benched || week.opp.benched) ? <Quiet>Left on the bench: {pts(week.you.benched)} and {pts(week.opp.benched)}.</Quiet> : null}
        {note ? <Quiet>{note}</Quiet> : null}
      </View>
    </View>
  );
}

/** Stat by stat: your number on the left, theirs on the right, and between them the share each one has. */
function Bars({ bars }: { bars: readonly StatBar[] }) {
  const { c } = useTheme();
  const { you: mine } = useGrounds();
  const theirs = mix(c.text3, c.bg, 0.45);
  return (
    <Section title="Who's winning">
      {bars.length ? (
        <View style={{ gap: 13 }}>
          {bars.map((b) => {
            const share = barShare(b);
            return (
              <View key={b.key} accessible accessibilityLabel={`${b.label}: ${barText(b, b.you)} to ${barText(b, b.opp)}, ${b.leader === "you" ? "you lead" : b.leader === "opp" ? "they lead" : "even"}`} style={{ gap: 5 }}>
                <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                  <T size={15} face={b.leader === "you" ? "monoSemi" : "monoMed"} ink={b.leader === "you" ? "text" : "text2"} style={{ flex: 1 }}>{barText(b, b.you)}</T>
                  <T size={13} face="medium" ink="text2">{b.label}{b.lowerIsBetter ? " ↓" : ""}{b.projected ? " proj" : ""}</T>
                  <T size={15} face={b.leader === "opp" ? "monoSemi" : "monoMed"} ink={b.leader === "opp" ? "text" : "text2"} style={{ flex: 1, textAlign: "right" }}>{barText(b, b.opp)}</T>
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
