import type { ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { pts, shortName, signed } from "@cv/core/desks/week/format";
import { GROUP_SAY, barShare, barText, daySide, gameNote, gameState, scorerFacts, spotsNote, weekNote, weekSide } from "@cv/core/desks/week/say";
import { healthOf } from "@cv/core/lib/week-grid";
import type { DeskSource, DuelDay, DuelRow, DuelView, Fighter, StatBar, WeekScorer } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Card, Chip, Rule, SlotChip, T } from "~/ui/bits";
import { Quiet, Section } from "~/ui/page";
import { mix, useTheme } from "~/ui/theme";

const GROUPS = ["active", "bench", "ir"] as const;

/** One day, spot against spot, and who is ahead in what. */
export function MatchupDay({ view, source, day }: { view: DuelView; source: DeskSource; day: number }) {
  const { words, weekly, dayName } = useSport();
  const md = view.days[day];
  if (!md) return null;
  const d = source.days[day];
  const [you, opp] = [daySide(md.you, md.kind), daySide(md.opp, md.kind)];
  const word = d.kind === "today" ? (weekly ? words.now : "Today") : d.kind === "past" ? "Final" : "Projected";
  const note = spotsNote(md);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 18 }}>
      <Sides
        you={{ name: source.you.name, points: you.points, facts: you.facts }}
        opp={{ name: source.opp.name, points: opp.points, facts: opp.facts }}
        word={word}
      />
      {GROUPS.map((group) => {
        // A spot neither side fills (an empty IR) is not worth a row
        const rows = md.rows.filter((r) => r.group === group && (r.you || r.opp));
        if (!rows.length) return null;
        const card = (
          <Card key={group}>
            {rows.map((r, i) => (
              <View key={r.key}>
                {i ? <Rule /> : null}
                <Duel row={r} past={md.kind === "past"} date={d.date} />
              </View>
            ))}
          </Card>
        );
        return group === "active" ? card : <Section key={group} title={GROUP_SAY[group].label} aside={GROUP_SAY[group].note}>{card}</Section>;
      })}
      {note ? <Quiet>{note}</Quiet> : null}
      <Bars title={`Who's winning · ${dayName(d)}`} bars={md.bars} />
      <Credit />
    </View>
  );
}

/** The week so far: each side's players by the points that counted, and every stat added up. */
export function MatchupWeek({ view, source }: { view: DuelView; source: DeskSource }) {
  const sport = useSport();
  const { week, now, projected, days } = view;
  const over = source.days.every((d) => d.kind === "past");
  const note = weekNote(week, source, now, sport.dayName);
  const rows = Math.max(week.you.players.length, week.opp.players.length);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 18 }}>
      <Sides
        you={{ name: source.you.name, points: now.you, facts: weekSide(week.you, over ? null : projected.you) }}
        opp={{ name: source.opp.name, points: now.opp, facts: weekSide(week.opp, over ? null : projected.opp) }}
        word={over ? "Final" : "So far"}
      />
      {week.started ? (
        <Card>
          {Array.from({ length: rows }, (_, i) => (
            <View key={i}>
              {i ? <Rule /> : null}
              <Versus narrow spine={<T size={11} face="mono" ink="text3">{i + 1}</T>} you={scorer(week.you.players[i])} opp={scorer(week.opp.players[i])} />
            </View>
          ))}
        </Card>
      ) : (
        <Quiet>{source.days[0] ? `The week starts ${sport.dayName(source.days[0])}: nothing has scored yet.` : "Nothing has scored yet."}</Quiet>
      )}
      {week.started && (week.you.benched || week.opp.benched) ? <Quiet>Left on the bench: {pts(week.you.benched)} and {pts(week.opp.benched)}.</Quiet> : null}
      {note ? <Quiet>{note}</Quiet> : null}
      <Bars title="Who's winning · the week" bars={view.bars} />
      {source.format !== "categories" && view.bars.length ? (
        <Quiet>
          Stats add up the box scores that counted so far
          {days.some((x) => x.kind === "past" && (x.spotsAsToday.you || x.spotsAsToday.opp)) ? ", a past day with no lineup on record in today's spots" : ""}.
        </Quiet>
      ) : null}
      <Credit />
    </View>
  );
}

interface SideHead {
  name: string;
  points: number | null;
  facts: string;
}

function Sides({ you, opp, word }: { you: SideHead; opp: SideHead; word: string }) {
  const lead = (you.points ?? 0) - (opp.points ?? 0);
  const side = (s: SideHead, right: boolean) => (
    <View accessible style={{ flex: 1, gap: 2, alignItems: right ? "flex-end" : "flex-start" }}>
      <T size={13} face="medium" ink="text2" lines={1}>{s.name}</T>
      <T size={24} face="mono">{pts(s.points)}</T>
      <T size={12} ink="text3" style={{ textAlign: right ? "right" : "left" }}>{s.facts || " "}</T>
    </View>
  );
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 2 }}>
      {side(you, false)}
      <View style={{ alignItems: "center", gap: 5, paddingTop: 2 }}>
        <T size={11.5} ink="text3">{word}</T>
        {you.points != null && opp.points != null ? <Chip tone={Math.abs(lead) < 0.05 ? "text3" : lead > 0 ? "up" : "down"}>{Math.abs(lead) < 0.05 ? "even" : signed(lead)}</Chip> : null}
      </View>
      {side(opp, true)}
    </View>
  );
}

/** One side of a row: a player and his points. */
interface SideSay {
  name: string;
  nbaId: number | null;
  /** Under his name. */
  note: string;
  noteInk: "text3" | "live" | "down" | "warn";
  points: string;
  ink: "text" | "text2" | "text3" | "live";
  /** Ahead in this spot. */
  leads: boolean;
}

function scorer(p: WeekScorer | undefined): SideSay | null {
  if (!p) return null;
  const more = p.live ? " · live" : p.gone ? " · dropped" : "";
  return { name: p.name, nbaId: p.nbaId, note: `${scorerFacts(p)}${more}`, noteInk: p.live ? "live" : "text3", points: p.games ? pts(p.counted) : "–", ink: p.live ? "live" : p.games ? "text" : "text3", leads: false };
}

function Duel({ row, past, date }: { row: DuelRow; past: boolean; date: string }) {
  const sport = useSport();
  const gameTime = useGameTime();
  const side = (p: Fighter | null, leads: boolean): SideSay | null => {
    if (!p) return null;
    const state = gameState(p.game);
    // His status is today's: on a day already played it would misdescribe the game
    const health = past ? "ok" : state === "out" ? "out" : healthOf(p.injury);
    const tag = health === "out" ? "OUT" : health === "dtd" ? "DTD" : null;
    return {
      name: p.name,
      nbaId: p.nbaId,
      note: [tag, state === "dnp" ? "didn't play" : gameNote(p.game, sport, gameTime, date)].filter(Boolean).join(" · "),
      noteInk: state === "live" ? "live" : health === "out" ? "down" : health === "dtd" ? "warn" : "text3",
      points: p.fpts == null ? "–" : pts(p.fpts),
      ink: state === "live" ? "live" : p.projected || !p.counts ? "text3" : "text",
      leads,
    };
  };
  return <Versus spine={<SlotChip>{row.slot}</SlotChip>} you={side(row.you, row.edge === "you")} opp={side(row.opp, row.edge === "opp")} />;
}

/** Your player on the left, theirs on the right, each one's points beside the middle; the one ahead is underlined. */
function Versus({ you, opp, spine, narrow }: { you: SideSay | null; opp: SideSay | null; spine: ReactNode; narrow?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: 12, gap: 8 }}>
      <Player side={you} />
      <View style={{ width: narrow ? 20 : 40, alignItems: "center" }}>{spine}</View>
      <Player side={opp} right />
    </View>
  );
}

function Player({ side, right = false }: { side: SideSay | null; right?: boolean }) {
  const { c } = useTheme();
  const { does } = useSport();
  if (!side) return <View style={{ flex: 1 }} />;
  const opens = side.nbaId != null && does.scout;
  return (
    <Pressable
      disabled={!opens}
      accessibilityRole={opens ? "link" : undefined}
      accessibilityLabel={`${side.name}, ${side.points}, ${side.note}${side.leads ? ", ahead" : ""}`}
      onPress={() => openPlayer(side.nbaId!)}
      style={({ pressed }) => ({ flex: 1, minHeight: 52, flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 2, alignItems: right ? "flex-end" : "flex-start" }}>
        <T size={13.5} face="medium" lines={1}>{shortName(side.name)}</T>
        <T size={11} ink={side.noteInk} lines={1}>{side.note}</T>
      </View>
      <View style={{ borderBottomWidth: 2, borderBottomColor: side.leads ? c.accent : "transparent", paddingTop: 2 }}>
        <T size={14.5} face={side.leads ? "monoMed" : "mono"} ink={side.ink}>{side.points}</T>
      </View>
    </Pressable>
  );
}

/** Stat by stat: your number on the left, theirs on the right, and between them the share each one has. */
function Bars({ title, bars }: { title: string; bars: readonly StatBar[] }) {
  const { c } = useTheme();
  const theirs = mix(c.text3, c.bg, 0.45);
  return (
    <Section title={title}>
      {bars.length ? (
        <Card style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 13 }}>
          {bars.map((b) => {
            const share = barShare(b);
            return (
              <View key={b.key} accessible accessibilityLabel={`${b.label}: ${barText(b, b.you)} to ${barText(b, b.opp)}, ${b.leader === "you" ? "you lead" : b.leader === "opp" ? "they lead" : "even"}`} style={{ gap: 5 }}>
                <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                  <T size={14} face={b.leader === "you" ? "monoMed" : "mono"} ink={b.leader === "you" ? "text" : "text3"} style={{ flex: 1 }}>{barText(b, b.you)}</T>
                  <T size={12} face="medium" ink="text2">{b.label}{b.lowerIsBetter ? " ↓" : ""}{b.projected ? " proj" : ""}</T>
                  <T size={14} face={b.leader === "opp" ? "monoMed" : "mono"} ink={b.leader === "opp" ? "text" : "text3"} style={{ flex: 1, textAlign: "right" }}>{barText(b, b.opp)}</T>
                </View>
                <View style={{ flexDirection: "row", gap: 2, height: 5 }}>
                  <View style={{ flex: Math.max(0.01, share), borderRadius: 3, backgroundColor: c.accent }} />
                  <View style={{ flex: Math.max(0.01, 1 - share), borderRadius: 3, backgroundColor: theirs }} />
                </View>
              </View>
            );
          })}
        </Card>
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
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(credit.href)}>
      <T size={11.5} ink="text3">{league} stats: {credit.name}, {credit.licence}</T>
    </Pressable>
  );
}
