import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { hurtOf, type SeasonPlayer } from "@cv/core/desks/scout/people";
import { useBaskets, useOpenGame, type OpenGame, type Side } from "@cv/core/desks/scout/model";
import { averagedRow, countedRow, totalRow } from "@cv/core/desks/scout/rows";
import { fullOf, gameSay, nickOf, type GameRow, type Periods } from "@cv/core/desks/scout/slate";
import { recordOf } from "@cv/core/desks/scout/teams";
import type { League } from "@cv/core/desks/scout/model";
import { useReturnText } from "@cv/core/hooks/useSeason";
import { Btn, Bust, Icon, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { Name } from "~/ui/name";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { toPlayer, toTeam } from "./go";
import { Bar, Heads, None, Person, ROW, Switch, Total, spot, useScale, type Under } from "./parts";

export const GAME = 52;
/** The middle of a game's row: its clock, and what opens it. */
const MIDDLE = 78;
/** A bar's length for each point of the lead, and the most there is room for. */
const [POINT, MOST] = [5, 150];

/** Green while a game is on, gray once it is over: what is drawn behind the numbers. */
export function useStrong() {
  const { c, dark } = useTheme();
  return { live: mix(c.live, c.bg, dark ? 0.42 : 0.34), done: mix(c.text, c.bg, dark ? 0.2 : 0.14) };
}

interface GameLineProps {
  game: GameRow;
  league: League | null;
  /** How many of your players each side has. */
  yours: readonly [number, number];
  /** Open under it; null where the row leads to the slate instead. */
  open: boolean | null;
  onPress: () => void;
}

/** One game, one row: both teams with their score, the clock between them, and the lead as a bar out of the middle. */
export function GameLine({ game, league, yours, open, onPress }: GameLineProps) {
  const { c } = useTheme();
  const { page, you } = useGrounds();
  const strong = useStrong();
  const { width } = useWindowDimensions();
  const k = useScale();
  const { score } = game;
  const lead = score ? score[0] - score[1] : 0;
  const live = game.state === "live";
  const middle = MIDDLE * k;
  const team = (s: 0 | 1) => {
    const abbrev = s ? game.home : game.away;
    const behind = score != null && (s ? lead > 0 : lead < 0);
    return (
      <View style={{ flex: 1, flexDirection: s ? "row-reverse" : "row", alignItems: "center", paddingHorizontal: 8 * k }}>
        <Logo team={abbrev} size={36 * Math.min(1, k)} />
        <View style={{ flex: 1, paddingHorizontal: 7, gap: 1, alignItems: s ? "flex-end" : "flex-start" }}>
          <View style={{ flexDirection: s ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
            <T size={15.5} face="semi" lines={1} grows={1.05} style={{ color: page.ink }}>{abbrev}</T>
            {yours[s] ? (
              <View style={{ minWidth: 15, height: 15, borderRadius: 4, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", backgroundColor: you.bg }}>
                <T size={10.5} face="monoSemi" grows={1} style={{ color: you.ink }}>{yours[s]}</T>
              </View>
            ) : null}
          </View>
          <T size={11} lines={1} grows={1.05} style={{ color: page.ink2 }}>{recordOf(league, abbrev) ?? ""}</T>
        </View>
        <T size={22 * Math.min(1, k)} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -1.2, color: score && !behind ? page.ink : page.ink2, opacity: score ? 1 : 0.55 }}>{score ? score[s] : "–"}</T>
      </View>
    );
  };
  const mine = yours[0] + yours[1];
  return (
    <View style={{ width, height: GAME, backgroundColor: page.bg, borderBottomWidth: 1, borderColor: page.line }}>
      {lead ? <View style={{ position: "absolute", top: 0, bottom: 0, [lead > 0 ? "right" : "left"]: (width + middle) / 2, width: Math.min(MOST, Math.abs(lead) * POINT) * k, backgroundColor: live ? strong.live : strong.done }} /> : null}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1, flexDirection: "row" }}>
        {team(0)}
        <View style={{ width: middle, alignItems: "center", justifyContent: "center", gap: 3, backgroundColor: c.surface2 }}>
          <T size={13} face="monoSemi" lines={1} grows={1} fits={0.7} style={{ letterSpacing: -0.6, maxWidth: middle - 6, color: live ? page.live : page.ink2 }}>{game.clock}</T>
          <Icon name={open == null ? "chevron.right" : open ? "chevron.up" : "chevron.down"} size={13} />
        </View>
        {team(1)}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={open == null ? undefined : { expanded: open }}
        accessibilityLabel={`${gameSay(game)}${mine ? `, ${mine} of your players` : ""}`}
        onPress={onPress}
        style={({ pressed }) => ({ position: "absolute", left: 0, top: 0, width, height: GAME, backgroundColor: pressed ? alpha(c.text, 0.07) : undefined })}
      />
      {([0, 1] as const).map((s) => (
        <Pressable key={s} accessibilityRole="button" accessibilityLabel={fullOf(s ? game.home : game.away)} onPress={() => toTeam(s ? game.home : game.away)} style={{ position: "absolute", top: 0, [s ? "right" : "left"]: 0, width: 50 * k, height: GAME }} />
      ))}
    </View>
  );
}

/** The points by period, the better side of each lit. */
function ByPeriod({ game, periods }: { game: GameRow; periods: Periods }) {
  const { page, you } = useGrounds();
  const strong = useStrong();
  const score = game.score!;
  const cell = (key: string | number, say: string, ground: string | undefined, ink: string) => (
    <View key={key} style={{ flex: 1, height: 27, alignItems: "center", justifyContent: "center", backgroundColor: ground }}>
      <T size={15} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.7, color: ink }}>{say}</T>
    </View>
  );
  return (
    <View style={{ paddingBottom: 6 }}>
      <View accessibilityElementsHidden style={{ height: HEAD, flexDirection: "row", alignItems: "center", paddingLeft: NAME }}>
        {[...periods.names, "Total"].map((n) => <T key={n} size={11} face="medium" lines={1} grows={1} style={{ flex: 1, textAlign: "center", color: page.ink2 }}>{n}</T>)}
      </View>
      {([0, 1] as const).map((s) => {
        const ahead = s ? score[1] >= score[0] : score[0] >= score[1];
        const nick = nickOf(s ? game.home : game.away);
        return (
          <View key={s} accessible accessibilityLabel={`${nick}, ${periods.sides[s].map((p, i) => p.points != null && `${periods.names[i]} ${p.points}`).filter(Boolean).join(", ")}, total ${score[s]}`} style={{ height: 27, flexDirection: "row", alignItems: "center" }}>
            <T size={12.5} face="semi" lines={1} grows={1.05} fits={0.75} style={{ width: NAME, paddingLeft: 12, color: ahead ? page.ink : page.ink2 }}>{nick}</T>
            {periods.sides[s].map((p, i) => cell(i, p.points == null ? "" : String(p.points), p.won ? (p.now ? strong.live : strong.done) : undefined, p.won ? page.ink : page.ink2))}
            {cell("total", String(score[s]), ahead ? you.bg : undefined, ahead ? you.ink : page.ink2)}
          </View>
        );
      })}
    </View>
  );
}
const [HEAD, NAME] = [22, 96];

/** What is said under a hurt player's name. */
export function useHurtSay(): (p: Pick<SeasonPlayer, "injury_status" | "expected_return">) => Under | null {
  const back = useReturnText(true);
  return (p) => {
    const hurt = hurtOf(p.injury_status);
    return hurt && { word: hurt.word, tone: hurt.out ? "down" : "warn", say: hurt.out ? back(p.expected_return) : null };
  };
}

/** One side of a game: its players and what they did, or before the tip what they do in a game. */
function Box({ open, side, yours }: { open: OpenGame; side: Side; yours: ReadonlySet<number> }) {
  const hurt = useHurtSay();
  const { game, reading } = open;
  const live = game.state === "live";
  const { people } = open;
  if (reading) return <ActivityIndicator accessibilityLabel="Reading the game" style={{ paddingVertical: 50 }} />;
  const out = side.out.map((p) => <Person key={p.nba_player_id} id={p.nba_player_id} name={p.name} as={side.names.get(p.nba_player_id)} spot={spot(p.position)} yours={yours.has(p.nba_player_id)} away under={hurt(p) ?? {}} row={null} onPress={() => toPlayer(p.nba_player_id)} />);
  if (game.state === "scheduled") {
    return (
      <View>
        <Heads>Season, a game</Heads>
        {side.ahead.length ? side.ahead.map((p) => <Person key={p.nba_player_id} id={p.nba_player_id} name={p.name} as={side.names.get(p.nba_player_id)} spot={spot(p.position)} yours={yours.has(p.nba_player_id)} under={hurt(p) ?? { say: p.position }} row={averagedRow(p)} onPress={() => toPlayer(p.nba_player_id)} />) : <None>Their players could not be read.</None>}
        {out}
      </View>
    );
  }
  if (!side.lines.length) return <None>{game.state === "live" ? "Nobody has a line in this game yet." : "No box score is stored for this game."}</None>;
  return (
    <View>
      <Heads>{live ? "On the court first" : "Most points first"}</Heads>
      {side.lines.map((l) => {
        const position = people.byId.get(l.id)?.position;
        return <Person key={l.id} id={l.id} name={l.name} as={side.names.get(l.id)} spot={spot(position)} yours={yours.has(l.id)} onCourt={l.onCourt} under={l.onCourt ? { word: "On court", tone: "live" } : { say: live ? "Bench" : position }} row={countedRow(l.line)} onPress={() => toPlayer(l.id)} />;
      })}
      <Total title="Total" say={`${side.lines.length} played`} row={totalRow(side.lines.map((l) => l.line))} />
      {out}
    </View>
  );
}

/** This many baskets are drawn before the rest is asked for. */
const FIRST = 20;

/** The baskets, newest first: each on the side of who made it, with the score it left between them and the lead as a bar. */
function Baskets({ open, today }: { open: OpenGame; today: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const strong = useStrong();
  const { width } = useWindowDimensions();
  const k = useScale();
  const [all, setAll] = useState(false);
  const { baskets, failed } = useBaskets(open, today);
  const { game } = open;
  if (!baskets) return failed ? <None>The plays could not be read.</None> : <ActivityIndicator accessibilityLabel="Reading the plays" style={{ paddingVertical: 50 }} />;
  if (!baskets.length) return <None>No plays of this game yet.</None>;
  return (
    <View>
      <View style={{ height: 22, justifyContent: "center", borderBottomWidth: 1, borderColor: page.line }}>
        <T size={11.5} face="medium" lines={1} grows={1.1} style={{ textAlign: "center", color: page.ink2 }}>Every basket, newest first</T>
      </View>
      {(all ? baskets : baskets.slice(0, FIRST)).map((b, i) => {
        const lead = b.score[0] - b.score[1];
        const who = (
          <View style={{ flex: 1, paddingHorizontal: 5, gap: 1, alignItems: b.side ? "flex-end" : "flex-start" }}>
            <Name of={b.name} right={b.side === 1} size={13.5} face="semi" grows={1.05} fits={0.76} style={{ letterSpacing: -0.3, color: page.ink }} />
            <T size={11} lines={1} grows={1.05} fits={0.7} style={{ color: page.ink2 }}>{b.say}</T>
          </View>
        );
        return (
          <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={`${b.name.short}, ${b.say}, ${b.clock}, ${nickOf(game.away)} ${b.score[0]}, ${nickOf(game.home)} ${b.score[1]}`} onPress={() => toPlayer(b.id)} style={({ pressed }) => ({ height: ROW, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}>
            {lead ? <View style={{ position: "absolute", top: 0, bottom: 0, [lead > 0 ? "right" : "left"]: width / 2, width: (30 + Math.min(MOST, Math.abs(lead) * POINT)) * k, backgroundColor: i === 0 && game.state === "live" ? strong.live : strong.done }} /> : null}
            <View style={{ flex: 1, flexDirection: b.side ? "row-reverse" : "row", alignItems: "center" }}>
              <View style={{ width: (width - 66 * k) / 2, height: ROW - 1, flexDirection: b.side ? "row-reverse" : "row", alignItems: "center", paddingHorizontal: 4 }}>
                <View style={{ height: ROW - 1, justifyContent: "flex-end" }}><Bust id={b.id} name={b.name.short} width={33 * k} height={ROW - 4} /></View>
                {who}
              </View>
              <View style={{ width: 66 * k, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, borderWidth: 1, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
                <T size={12.5} face="monoSemi" lines={1} grows={1} ink="slotInk" style={{ letterSpacing: -0.7 }}>{`${b.score[0]}–${b.score[1]}`}</T>
                <T size={10.5} face="monoMed" lines={1} grows={1} ink="slotInk" style={{ letterSpacing: -0.4, opacity: 0.75 }}>{b.clock}</T>
              </View>
            </View>
          </Pressable>
        );
      })}
      {!all && baskets.length > FIRST ? <View style={{ alignItems: "center", paddingVertical: 10 }}><Btn onPress={() => setAll(true)}>{`Show all ${baskets.length}`}</Btn></View> : null}
    </View>
  );
}

/** An open game, under its row: the points by period, then a side's players, the baskets, or the other side's. */
export function OpenGameView({ row, today, yours, count }: { row: GameRow; today: string; yours: ReadonlySet<number>; count: readonly [number, number] }) {
  const open = useOpenGame(row, today);
  const [asked, setAsked] = useState<"away" | "plays" | "home" | null>(null);
  const { game } = open;
  // It opens on the side with more of yours
  const part = asked ?? (count[1] > count[0] ? "home" : "away");
  const parts = useMemo(() => [{ key: "away" as const, label: nickOf(game.away) }, ...(game.state === "scheduled" ? [] : [{ key: "plays" as const, label: "Plays" }]), { key: "home" as const, label: nickOf(game.home) }], [game.away, game.home, game.state]);
  return (
    <Animated.View entering={FadeIn.duration(160)}>
      {open.periods ? <ByPeriod game={game} periods={open.periods} /> : null}
      <Switch of={parts} value={part} onPick={setAsked} />
      {open.failed ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 34 }}>
          <T size={14.5} ink="text2">This game could not be read.</T>
          <Btn onPress={open.again}>Try again</Btn>
        </View>
      ) : part === "plays" ? (
        <Baskets open={open} today={today} />
      ) : (
        <Box open={open} side={open.sides[part === "home" ? 1 : 0]} yours={yours} />
      )}
      <Bar title="" style={{ height: 12 }} />
    </Animated.View>
  );
}
