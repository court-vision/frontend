import { Fragment, type ComponentProps, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { columnTotal } from "@cv/core/desks/week/categories";
import { pts } from "@cv/core/desks/week/format";
import { isIdle } from "@cv/core/desks/week/say";
import { aheadSay, doubtSay, headingSay, scoreSay, sideSay, spotSay, statSay, type Spot, type Versus } from "@cv/core/desks/week/spots";
import { lineSaid, pointTotals, statTotals, type Totals } from "@cv/core/desks/week/totals";
import { ADJUSTED, isUnlikely, playSay } from "@cv/core/lib/week-grid";
import type { DayTotal, DuelDay, StatLine } from "@cv/core/types/week-desk";
import { Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, useGrounds, useTheme, type Ground } from "~/ui/theme";
import { loweredBy, type Placed } from "./opened";
import { edgeAt, highOf, useSide, type Seam } from "./seam";

/** Its measures are for a phone this wide; on another they go with the width. */
export const DRAWN = 390;
export const [HEADS, ROW, SUM] = [20, 41, 38];
/** What the stats leave free at the edge, the points' column, and a face. */
export const [EDGE, POINTS, FACE] = [6, 53, 33];
/** Their points are read from the left, so their stats start this much nearer. */
const NEAR = 7;
/** A spot's name, where it starts beside your roster, and what stands between it and a score in the middle. */
export const [CHIP, IN, BY] = [26, 5, 6];
/** Your names go this far to the left once the spots stand in the middle. */
const SHIFT = CHIP + IN;
/** The names' column beside the stats, and the line below them beside a score in the middle, or under one that is a line of stats. */
const [NAME, LINE, LONG] = [80, 97, 137];
/** How much further a line of stats goes than a score, "31/12/10": towards his name. */
const MORE = 9;
/** How high a name is, and the line below it. */
const [NAMED, BELOW] = [17, 14];
/** The dot on the portrait of who is on the court, with the ring that cuts it out. */
const COURT = 12;
/** The ground under a score goes on beside it, over what it passes. */
const ROOM = 30;

const played = (s: Spot) => s.line != null && (s.state === "live" || s.state === "final");
/** What he has scored: nothing before his game. */
const scored = (s: Spot | null) => (s && s.state !== "upcoming" ? Math.max(0, s.points ?? 0) : 0);

/** The first row the starters don't have: the total stands before it. */
export const starters = (rows: readonly Pick<Versus, "group">[]) => rows.filter((r) => r.group === "active").length;
/** Where a row starts, under the stats' names. */
export const topOf = (row: number, active: number) => {
  "worklet";
  return HEADS + row * ROW + (row >= active ? SUM : 0);
};

/** A spot's name. `on`: whoever is in it was put there by a change that isn't sent. */
export function Slot({ children, soft, on, ground, width = CHIP }: { children: string; soft?: boolean; on?: boolean; ground?: Ground; width?: number }) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  const under = ground ?? page;
  // On your own ground, where his options are open, a spot is the other way round
  const [fill, ink, line] = on && ground !== you ? [you.bg, you.ink, you.bg] : soft ? [under.bg, under.ink2, under.ink2] : ground === you ? [you.ink, you.bg, you.ink] : [c.slotBg, c.slotInk, c.slotLine];
  return (
    <View style={{ width, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, borderWidth: 1, borderStyle: soft ? "dashed" : "solid", borderColor: line, backgroundColor: fill }}>
      <T size={children.length > 2 ? 9 : 11.5} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.4, color: ink }}>{children}</T>
    </View>
  );
}

/** Whom he plays and how it stands, under his name. `brief`: nothing else on the row says his chance to play, so it goes here. */
export function Game({ spot, ground, size = 11, right, brief }: { spot: Spot; ground: Ground; size?: number; right?: boolean; brief?: boolean }) {
  const say = spotSay(spot, useGameTime());
  const doubt = brief || spot.chance == null ? doubtSay(spot) : null;
  const loud = spot.state === "live" ? ground.live : spot.state === "out" ? ground.out : null;
  return (
    <T size={size} lines={1} grows={1.05} fits={0.82} style={{ color: ground.ink2, textAlign: right ? "right" : "left" }}>
      {doubt ? <T size={size} face="semi" grows={1.05} ink="warn">{doubt} </T> : null}
      {say.opp ? `${say.opp} ` : ""}
      <T size={size} face={loud ? "semi" : "sans"} grows={1.05} style={{ color: loud ?? ground.ink2 }}>{say.at}</T>
    </T>
  );
}

/** In the matchup it says what he is heading for, and the game's clock or its start. */
function Heading({ spot, ground, right, byStats }: { spot: Spot; ground: Ground; right?: boolean; byStats: boolean }) {
  const { box } = useSport();
  const { at, opp } = spotSay(spot, useGameTime());
  const loud = spot.state === "live" ? ground.live : spot.state === "out" ? ground.out : null;
  const first = headingSay(spot, box, byStats) ?? opp;
  const doubt = doubtSay(spot);
  return (
    <T size={11} lines={1} grows={1.05} fits={0.82} style={{ color: ground.ink2, textAlign: right ? "right" : "left" }}>
      {doubt ? <T size={11} face="semi" grows={1.05} ink="warn">{doubt} </T> : null}
      {first ? `${first}  ` : ""}
      <T size={11} face={loud ? "semi" : "medium"} grows={1.05} style={{ color: loud ?? ground.ink2 }}>{at}</T>
    </T>
  );
}

/** What a row says to a screen reader: the spot, who, his game, and what he did; in a category league (`byStats`) a game to come has its stats too, and no points. */
function useSpotLabel(byStats: boolean) {
  const { box } = useSport();
  const gameTime = useGameTime();
  return (spot: Spot, more: ReadonlyArray<string | null | false | undefined> = []): string => {
    const { player: p, points, finish, line, expected } = spot;
    if (!p) return `${spot.slot}, empty`;
    const { opp, at } = spotSay(spot, gameTime);
    const worth = byStats
      ? [spot.state === "upcoming" && expected && `projected ${lineSaid(expected, box)}`]
      : [points != null && `${pts(points)} ${spot.state === "upcoming" ? "projected" : "points"}`, spot.state === "live" && finish != null && `${pts(finish)} projected`];
    return [spot.slot, p.name, spot.doubt, playSay(spot.chance), [opp, at].filter(Boolean).join(" "), spot.onCourt && "on the court", ...worth, played(spot) && lineSaid(line!, box), spot.leaving && "drop not sent yet", ...more].filter(Boolean).join(", ");
  };
}

/** A line's numbers, each under its name. `soon`: they are only expected. */
function Cells({ line, k, ground, total, soon, byStats }: { line: StatLine; k: number; ground: Ground; total?: boolean; soon?: boolean; byStats: boolean }) {
  const { box } = useSport();
  return box.phone.map((col, i) => {
    // A category league goes by the rate of a whole side's shots
    const print = (of: typeof col | NonNullable<typeof col.under>) => (total && byStats ? columnTotal(of, line) : of.get(line));
    // The minutes of a whole side say nothing
    const says = total && i === 0 ? "" : print(col);
    const one = (say: string, size: number, quiet: boolean) => (
      <T size={size} face={total || (col.key === "pts" && !soon) ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: (byStats ? col.wide : col.width) * k, textAlign: "right", letterSpacing: size * -0.06, color: quiet || soon ? ground.ink2 : ground.ink, opacity: says === "0" ? 0.55 : 1 }}>{say}</T>
    );
    return <View key={col.key}>{one(says, col.under ? 12 : 13, i === 0)}{col.under ? one(print(col.under), 12, true) : null}</View>;
  });
}

type Place = ComponentProps<typeof Animated.View>["style"];
const LAID = { position: "absolute", left: 0, top: 0 } as const;
const RIGHT = { position: "absolute", right: 0, top: 0 } as const;

/** What a row's options take in a column, under it. */
function Room({ gap }: { gap: SharedValue<number> }) {
  const high = useAnimatedStyle(() => ({ height: gap.value }));
  return <Animated.View style={high} />;
}

/** Something over the table at a row (`row`), as low as that stands with what is open above it. */
export function Lowered({ folds, row, top, style, children, ...view }: { folds: readonly Placed[]; row: number; top: number } & Omit<ComponentProps<typeof Animated.View>, "children"> & { children?: ReactNode }) {
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: loweredBy(folds, row) }] }), [folds, row]);
  return <Animated.View {...view} style={[{ position: "absolute", left: 0, top }, style, moved]}>{children}</Animated.View>;
}

/** One column of every row, with room for the total: `head` over it, and what `of` says of each. With `folds` it makes room for what is open under a row. */
function Column({ rows, active, head, of, style, line, folds }: { rows: readonly Versus[]; active: number; head?: ReactNode; of?: (row: Versus, i: number) => ReactNode; style?: StyleProp<ViewStyle>; line?: string; folds?: readonly Placed[] }) {
  const lined = line ? ({ borderBottomWidth: 1, borderColor: line } as const) : null;
  return (
    <View style={style}>
      <View style={[{ height: HEADS, justifyContent: "center" }, lined]}>{head}</View>
      {rows.map((r, i) => (
        <Fragment key={r.key}>
          <View style={[{ height: ROW, justifyContent: "center", marginTop: i === active ? SUM : 0 }, lined]}>{of?.(r, i)}</View>
          {folds?.map((f) => (f.index === i ? <Room key={f.player} gap={f.gap} /> : null))}
        </Fragment>
      ))}
    </View>
  );
}

const Head = ({ children, width, ground, right }: { children: string; width?: number; ground: Ground; right?: boolean }) => (
  <T size={9.5} face="semi" lines={1} grows={1} style={{ width, textAlign: right === false ? "left" : "right", color: ground.ink2 }}>{children}</T>
);

/** Who is in a spot: his name leaves room for the line below it (`Under`). */
function Who({ spot, ground, k, right, mark }: { spot: Spot; ground: Ground; k: number; right?: boolean; mark?: ReactNode }) {
  const { player: p } = spot;
  const way = right ? "row-reverse" : "row";
  const soft = spot.group !== "active";
  return (
    <View style={{ flexDirection: way, alignItems: "center", paddingLeft: right ? 0 : IN, paddingRight: right ? IN : 0 }}>
      <Slot soft={soft} on={spot.staged} ground={ground}>{spot.slot}</Slot>
      <View style={{ width: FACE * k }}>
        {p ? <Bust id={p.nbaId} name={p.name} width={FACE * k} height={ROW - 4} faded={isIdle(spot)} /> : null}
        {spot.onCourt ? <View style={{ position: "absolute", bottom: 1, [right ? "left" : "right"]: -1, width: COURT, height: COURT, borderRadius: COURT / 2, borderWidth: 2, borderColor: ground.bg, backgroundColor: ground.live }} /> : null}
      </View>
      <View style={{ width: NAME * k, height: NAMED, marginHorizontal: 1, marginBottom: p ? BELOW : 0, flexDirection: way, alignItems: "center", gap: 4 }}>
        {p ? <Name of={p} size={13.5} face="semi" grows={1.05} right={right} style={{ letterSpacing: -0.3, color: isIdle(spot) ? ground.ink2 : ground.ink }} /> : <T size={13.5} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.3, color: ground.ink2 }}>{soft ? "Empty" : "Open spot"}</T>}
        {mark}
      </View>
    </View>
  );
}

/** Under his name: whom he plays and how that stands beside his stats, and in the `middle` what he is heading for. */
function Under({ spot, ground, k, right, middle, byStats }: { spot: Spot | null; ground: Ground; k: number; right?: boolean; middle?: boolean; byStats: boolean }) {
  const { box } = useSport();
  if (!spot?.player) return null;
  const words = spot.line ? box.grid.find((col) => col.words) : undefined;
  const say = (text: string, face: "semi" | "sans", color: string) => <T size={11} face={face} lines={1} grows={1.05} style={{ color, textAlign: right ? "right" : "left" }}>{text}</T>;
  return (
    <View style={{ width: (!middle ? NAME : byStats ? LONG : LINE) * k, height: BELOW, marginTop: NAMED, justifyContent: "center", [right ? "marginRight" : "marginLeft"]: IN + CHIP + FACE * k + 1 }}>
      {spot.leaving ? say("Dropping", "semi", ground.out) : middle ? <Heading spot={spot} ground={ground} right={right} byStats={byStats} /> : words ? say(words.get(spot.line!), "sans", ground.ink2) : <Game spot={spot} ground={ground} right={right} brief={byStats} />}
    </View>
  );
}

/** `faint`: he will probably sit the game out. `long`: a line of stats in place of a number. It stands beside his name, and what is under that goes on under it. */
const Points = ({ children, ground, width, right, soon, long, faint }: { children: string; ground: Ground; width: number; right?: boolean; soon?: boolean; long?: boolean; faint?: boolean }) => (
  <T size={long ? 14 : 17} face={soon ? "monoMed" : "monoSemi"} lines={1} grows={1} fits={long ? 0.8 : undefined} style={{ width: long ? width + MORE : width, marginLeft: long && !right ? -MORE : 0, textAlign: right ? "left" : "right", letterSpacing: long ? -0.9 : -1, marginBottom: long ? BELOW : 0, color: soon ? ground.ink2 : ground.ink, opacity: faint ? 0.55 : 1 }}>{children}</T>
);

export interface TableProps {
  seam: Seam;
  rows: readonly Versus[];
  duel: DuelDay | null;
  /** Each side's day: yours stands for the matchup's until that is read. A category league's has the stats it comes to. */
  days: readonly [DayTotal | null, DayTotal | null];
  /** A category league: nobody has points. A roster is its stats, also of a game to come, and the matchup lines in short. */
  byStats: boolean;
  kind: DuelDay["kind"];
  width: number;
  /** The day as it is said over the names. */
  word: string;
  /** How much of the other side stands beside a roster; none without an opponent. */
  peek: number;
  /** Beside one of your names: a shield, a pin. */
  mark: (row: Versus, ground: Ground) => ReactNode;
  /** Read out with one of yours. */
  says: (row: Versus) => ReadonlyArray<string | null | false | undefined>;
  /** In place of one of your players' stats, on your roster. */
  end: (row: Versus, i: number) => ReactNode;
  faint: (row: Versus, i: number) => boolean;
  /** The row whose player is in hand: it is no longer pressed. */
  away: string | null;
  /** Your rows with something open under them, on your roster. Each is lit as that comes in. */
  folds: readonly Placed[];
  /** Whose options are open, and the rows that are no part of them: they step back as those come in. */
  opened: { row: string; idle: (row: Versus) => boolean; at: SharedValue<number> } | null;
  onYours: (row: Versus) => (() => void) | undefined;
  onTheirs: (row: Versus) => (() => void) | undefined;
  /** Over it all: the row under a finger. */
  children?: ReactNode;
}

/**
 * A day's lineups, one table in three views (`Seam`): your roster with its stats, the matchup spot against spot, and
 * their roster with theirs. Between two of them the edge of their side goes over the table: as it comes in it takes the
 * room of your stats, your scores go ahead of it to the middle, and your names stay where they are. Then the same with
 * the sides changed over. It is in columns, and only these are moved: nobody is drawn twice, or again on the way.
 */
export function Table({ seam, rows, duel, days, byStats, kind, width, word, peek, mark, says, end, faint, away, folds, opened, onYours, onTheirs, children }: TableProps) {
  const { page, theirs, you, them } = useGrounds();
  const { box } = useSport();
  const { at } = seam;
  const k = width / DRAWN;
  const active = starters(rows);
  const [score, edge, half] = [POINTS * k, EDGE * k, width / 2];
  // Beside a roster's stats stand its points, or nothing: then the scores of the matchup wait behind the edge
  const [tail, rest, gone] = byStats ? [0, width - peek + score + MORE, -score - MORE] : [score, width - peek - edge, edge];

  // ---- how high each view is: a row nobody is in at the end of one is left out ----
  const upTo = (of: (r: Versus) => unknown) => Math.max(active, rows.findLastIndex((r) => !!of(r)) + 1);
  const highs = [upTo((r) => r.you), upTo((r) => r.you?.player || r.opp?.player), upTo((r) => r.opp?.player)].map((n) => HEADS + SUM + n * ROW);
  const high = useAnimatedStyle(() => ({ height: highOf(at.value, highs) + loweredBy(folds, rows.length) }), [highs.join(), folds, rows.length]);

  // ---- what is moved ----
  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) }));
  const middle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 2) }));
  // What is open makes way as soon as the other side is on its way in
  const near = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 8) }));
  const far = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 3) }));
  // Beside a score in the middle stands a bar that says how much it is: the ground of who plays steps back for it
  const wash = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(1 - at.value) }));
  // Your side ends at the edge. What is in it stays where it is until the edge is in the middle, and then goes with it
  const mine = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - Math.max(half, edgeAt(at.value, width, peek)) }] }), [width, peek]);
  const names = useAnimatedStyle(() => ({ transform: [{ translateX: -SHIFT * Math.min(1, at.value) }] }));
  const scores = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(Math.min(1, at.value), [0, 1], [rest, half - CHIP / 2 - BY]) - score }] }), [width, peek, rest]);
  const theirNames = useAnimatedStyle(() => ({ transform: [{ translateX: at.value <= 1 ? edgeAt(at.value, width, peek) - half : -SHIFT * (at.value - 1) }] }), [width, peek]);
  const theirScores = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - ROOM + interpolate(at.value, [0, 1, 2], [CHIP + 11, CHIP / 2 + BY, gone]) }] }), [width, peek, gone]);
  const spots = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1, 2], [width, half - CHIP / 2, -CHIP]) }] }), [width]);
  const reach = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value), transform: [{ translateX: Math.max(0, edgeAt(at.value, width, peek) - half) }] }), [width, peek]);
  const theirReach = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(1 - at.value), transform: [{ translateX: edgeAt(at.value, width, peek) - half }] }), [width, peek]);
  const yourEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value - 1) }));
  const theirEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value) }));

  const heads = (ground: Ground) => box.phone.map((col) => <Head key={col.key} width={(byStats ? col.wide : col.width) * k} ground={ground}>{col.label}</Head>);
  const day = (right?: boolean) => <T size={11.5} face="semi" lines={1} grows={1} style={{ color: right ? theirs.ink2 : page.ink2 }}>{word}</T>;
  const column = { rows, active } as const;
  // What is seen of your roster makes room under a row. The rest of the table is in only once nothing is open
  const yours = { rows, active, folds } as const;
  const ahead = kind === "future";
  const totals = byStats ? statTotals(duel, days, kind, box) : pointTotals(duel, days[0], kind);
  const beside = peek + edge + tail - NEAR * k;
  const most = Math.max(1, ...rows.flatMap((r) => [scored(r.you), scored(r.opp)]));
  const soon = (s: Spot | null | undefined) => s?.state === "upcoming";
  const shut = (r: Versus, i: number) => end(r, i) !== undefined;
  const number = (s: Spot) => (byStats ? statSay(s, box) : scoreSay(s, pts));
  /** How far a bar behind a row goes. Of stats there is no one number: who is playing is lit, and that is all. */
  const long = (s: Spot) => (!byStats ? scored(s) : s.state === "live" ? most : 0);
  /** His stats, or of a game to come what is expected of him. */
  const stats = (s: Spot | null, ground: Ground) => {
    const his = s && (played(s) ? s.line : soon(s) && byStats ? s.expected : null);
    return his ? <Cells line={his} k={k} ground={lit(ground, s)} soon={soon(s)} byStats={byStats} /> : s && soon(s) && !byStats ? <T size={12} lines={1} grows={1} ink={s.chance != null ? "warn" : undefined} style={s.chance != null ? undefined : { color: ground.ink2 }}>{aheadSay(s)}</T> : null;
  };
  const over = byStats ? (box.short?.label ?? "") : "FPTS";
  /** A row of your roster on your own ground: whose options are open. */
  const onYou = (r: Versus) => {
    const s = r.you;
    if (!s) return null;
    return (
      <>
        <View style={{ position: "absolute", top: 0, right: edge + tail, height: ROW - 1, flexDirection: "row", alignItems: "center" }}>{stats(s, you)}</View>
        <View style={{ position: "absolute", left: 0, top: 0, height: ROW - 1, justifyContent: "center" }}><Who spot={s} ground={you} k={k} mark={mark(r, you)} /></View>
        <View style={{ position: "absolute", left: 0, top: 0, height: ROW - 1, justifyContent: "center" }}><Under spot={s} ground={you} k={k} byStats={byStats} /></View>
        {byStats ? null : <View style={{ position: "absolute", right: edge, top: 0, height: ROW - 1, justifyContent: "center" }}><Points ground={you} width={score} soon={soon(s)} faint={isUnlikely(s.chance)}>{soon(s) ? pts(s.points) : number(s)}</Points></View>}
      </>
    );
  };
  const dim = (r: Versus, i: number, it: ReactNode) => <View style={{ opacity: faint(r, i) ? 0.32 : 1 }}>{it}</View>;
  return (
    <Animated.View style={[{ width, overflow: "hidden", backgroundColor: theirs.bg }, high]}>
      {/* A screen reader has the rows from what is pressed, each with its whole line */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[LAID, { width, bottom: 0 }]}>
        <Column
          {...column}
          line={theirs.line}
          head={<Animated.View style={[{ flexDirection: "row", alignItems: "center", paddingLeft: beside }, far]}>{heads(theirs)}<View style={{ flex: 1, alignItems: "flex-end", paddingRight: 7 }}>{day(true)}</View></Animated.View>}
          of={({ opp }) => <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: beside + (soon(opp) && !byStats ? 8 : 0) }}>{stats(opp, theirs)}</View>}
        />
        <Animated.View style={[LAID, theirScores]}>
          <Column {...column} line={theirs.line} style={{ width: ROOM + score - NEAR * k, backgroundColor: theirs.bg }} />
        </Animated.View>
        <Animated.View style={[LAID, { width }, wash]}><Column {...column} of={({ opp }) => <Glow spot={opp} right />} /></Animated.View>
        <Column {...column} style={[LAID, { width }]} of={({ opp }) => <Glow spot={opp} right edge />} />
        <Animated.View style={[LAID, { left: half }, theirReach]}>
          <Column {...column} of={({ opp }) => (opp ? <Reach points={long(opp)} most={most} live={opp.state === "live"} court={opp.onCourt} half={half} lit={byStats} /> : null)} />
        </Animated.View>
        <Animated.View style={[{ position: "absolute", right: -SHIFT, top: 0 }, theirNames]}>
          <Column {...column} of={({ opp }) => (opp ? <Who spot={opp} ground={theirs} k={k} right /> : null)} />
          <Animated.View style={[RIGHT, middle]}><Column {...column} of={({ opp }) => <Under spot={opp} ground={lit(theirs, opp)} k={k} right middle byStats={byStats} />} /></Animated.View>
          <Animated.View style={[RIGHT, far]}><Column {...column} of={({ opp }) => <Under spot={opp} ground={lit(theirs, opp)} k={k} right byStats={byStats} />} /></Animated.View>
        </Animated.View>
        <Animated.View style={[LAID, { paddingLeft: ROOM }, theirScores]}>
          <Column {...column} head={<Head width={score} ground={theirs} right={false}>{over}</Head>} of={({ opp }) => (opp && !soon(opp) ? <Points ground={theirs} width={score} right long={byStats}>{number(opp)}</Points> : null)} />
          <Animated.View style={[LAID, { left: ROOM }, middle]}><Column {...column} of={({ opp }) => (soon(opp) ? <Points ground={theirs} width={score} right soon long={byStats}>{number(opp!)}</Points> : null)} /></Animated.View>
          <Animated.View style={[LAID, { left: ROOM }, far]}><Column {...column} of={({ opp }) => (soon(opp) && !byStats ? <Points ground={theirs} width={score} right soon faint={isUnlikely(opp!.chance)}>{pts(opp!.points)}</Points> : null)} /></Animated.View>
        </Animated.View>

        <Animated.View style={[LAID, { width, bottom: 0, overflow: "hidden", backgroundColor: page.bg }, mine]}>
          <Animated.View style={[{ width }, still]}>
            <Column
              {...yours}
              line={page.line}
              head={<View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 7, paddingRight: peek + edge + tail }}><View style={{ flex: 1 }}>{day()}</View>{heads(page)}</View>}
              of={(r, i) => {
                if (!r.you || shut(r, i)) return null;
                const it = stats(r.you, page);
                return it && dim(r, i, <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingRight: peek + edge + tail }}>{it}</View>);
              }}
            />
            <Animated.View style={[LAID, scores]}>
              <Column {...yours} line={page.line} style={{ width: score + ROOM, backgroundColor: page.bg }} />
            </Animated.View>
            <Animated.View style={[LAID, { width }, wash]}><Column {...yours} of={(r, i) => <Glow spot={r.you} faint={faint(r, i)} />} /></Animated.View>
            <Column {...yours} style={[LAID, { width }]} of={(r, i) => <Glow spot={r.you} faint={faint(r, i)} edge />} />
            <Animated.View style={[LAID, reach]}>
              <Column {...column} of={({ you: s }) => (s ? <Reach points={long(s)} most={most} live={s.state === "live"} court={s.onCourt} half={half} right lit={byStats} /> : null)} />
            </Animated.View>
            <Animated.View style={[LAID, names]}>
              <Column {...yours} of={(r, i) => (r.you ? dim(r, i, <Who spot={r.you} ground={page} k={k} mark={mark(r, page)} />) : null)} />
              <Animated.View style={[LAID, own]}><Column {...yours} of={(r, i) => dim(r, i, <Under spot={r.you} ground={lit(page, r.you)} k={k} byStats={byStats} />)} /></Animated.View>
              <Animated.View style={[LAID, middle]}><Column {...column} of={({ you: s }) => <Under spot={s} ground={lit(page, s)} k={k} middle byStats={byStats} />} /></Animated.View>
            </Animated.View>
            <Animated.View style={[LAID, scores]}>
              <Column {...yours} head={<Head width={score} ground={page}>{over}</Head>} of={(r, i) => (r.you && !soon(r.you) && !shut(r, i) ? dim(r, i, <Points ground={page} width={score} long={byStats}>{number(r.you)}</Points>) : null)} />
              <Animated.View style={[LAID, own]}><Column {...yours} of={(r, i) => (soon(r.you) && !byStats && !shut(r, i) ? dim(r, i, <Points ground={page} width={score} soon faint={isUnlikely(r.you!.chance)}>{pts(r.you!.points)}</Points>) : null)} /></Animated.View>
              <Animated.View style={[LAID, middle]}><Column {...column} of={({ you: s }) => (soon(s) ? <Points ground={page} width={score} soon long={byStats}>{number(s!)}</Points> : null)} /></Animated.View>
            </Animated.View>
            <Animated.View style={[LAID, near]}>
              {opened ? <Back at={opened.at}><Column {...yours} of={(r) => (opened.idle(r) ? <View style={{ width, height: ROW - 1, backgroundColor: page.bg }} /> : null)} /></Back> : null}
              {folds.map((f) => <Lit key={f.player} fold={f} folds={folds} under={f.index === active} top={topOf(f.index, active)} width={width - peek}>{onYou(rows[f.index]!)}</Lit>)}
            </Animated.View>
          </Animated.View>
        </Animated.View>

        <Animated.View style={[LAID, spots]}>
          <Column {...column} of={({ slot, group, you: s }) => <Slot soft={group !== "active"} on={s?.staged}>{slot}</Slot>} />
        </Animated.View>
        {peek ? (
          <>
            <Animated.View style={[{ position: "absolute", right: 0, top: 0, bottom: 0, width: peek, backgroundColor: them.bg, borderLeftWidth: 1, borderColor: them.line }, theirEdge]} />
            <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: peek, backgroundColor: you.bg }, yourEdge]} />
          </>
        ) : null}
        <Lowered folds={folds} row={active} top={topOf(active, active + 1)}>
          <Sum seam={seam} of={totals} duel={duel} kind={kind} byStats={byStats} width={width} peek={peek} k={k} tail={tail} />
        </Lowered>
      </View>
      <Doors seam={seam} {...yours} open={opened?.row ?? null} width={width} total={totals.read} byStats={byStats} says={says} away={away} onYours={onYours} onTheirs={onTheirs} end={end} right={8 + peek} own={own} />
      {children}
    </Animated.View>
  );
}

/** What steps back while a row is open. */
function Back({ at, children }: { at: SharedValue<number>; children: ReactNode }) {
  const seen = useAnimatedStyle(() => ({ opacity: at.value * 0.55 }));
  return <Animated.View style={[LAID, seen]}>{children}</Animated.View>;
}

/** The row whose options are open, on your own ground: that comes in over it from the right, as they do under it. `under`: right under the total, which has the same ground. */
function Lit({ fold: { at, index, aside }, folds, under, top, width, children }: { fold: Placed; folds: readonly Placed[]; under: boolean; top: number; width: number; children: ReactNode }) {
  const { you, page } = useGrounds();
  const moved = useAnimatedStyle(() => ({ opacity: withTiming(aside ? 0 : 1, { duration: 130 }), transform: [{ translateX: (1 - at.value) * width }] }), [at, width, aside]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value - 1) * width }] }), [at, width]);
  return (
    <Lowered folds={folds} row={index} top={top} style={{ width, height: ROW - 1, overflow: "hidden" }}>
      <Animated.View style={[{ width, height: ROW - 1, overflow: "hidden", backgroundColor: you.bg }, moved]}>
        <Animated.View style={[{ width, height: ROW - 1 }, still]}>{children}</Animated.View>
        {under ? <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: 2, backgroundColor: page.bg }} /> : null}
      </Animated.View>
    </Lowered>
  );
}

/**
 * The ground of a row, by what its player is doing: nothing before his game and after it, a wash from his end of the row
 * once it is on, and while he is on the court a stronger one with an edge all around that thins out the same way.
 */
function Glow({ spot, right, faint, edge }: { spot: Spot | null; right?: boolean; faint?: boolean; edge?: boolean }) {
  const { c, dark } = useTheme();
  if (spot?.state !== "live") return null;
  const on = !!spot.onCourt;
  const tone = toneOf(c, on);
  const run = (from: number, to: number) => `linear-gradient(${right ? 270 : 90}deg, ${alpha(tone, from)}, ${alpha(tone, to)})`;
  const box = { position: "absolute", left: 0, right: 0, top: -1, height: ROW + 1, opacity: faint ? 0.32 : 1 } as const;
  if (!edge) return <View style={{ ...box, backgroundImage: on ? run(dark ? 0.36 : 0.32, dark ? 0.14 : 0.12) : run(dark ? 0.16 : 0.2, 0.04) }} />;
  const line = { position: "absolute", left: 0, right: 0, height: 1.5, backgroundImage: run(1, 0.35) } as const;
  return (
    <View style={box}>
      {on ? <><View style={{ ...line, top: 0 }} /><View style={{ ...line, bottom: 0 }} /></> : null}
      <View style={{ position: "absolute", top: 0, bottom: 0, width: on ? 4 : 3, [right ? "right" : "left"]: 0, backgroundColor: alpha(tone, on ? 1 : 0.6) }} />
    </View>
  );
}
/** What is written small on a row that is lit: its ground has the color that said it before. */
const lit = (ground: Ground, spot: Spot | null): Ground => (spot?.state === "live" ? { ...ground, ink2: alpha(ground.ink, 0.84), live: ground.ink } : ground);
/** His game is on, and he is on the court. */
const toneOf = (c: { live: string; warn: string }, court: boolean) => (court ? c.live : c.warn);

/** A player's points as a bar from the middle out, in the color of his row while his game is on, gray once it is over, none before it. `lit`: it is no measure, and only says that he plays. */
export function Reach({ points, most, live, court = true, half, right, lit }: { points: number; most: number; live: boolean; court?: boolean; half: number; right?: boolean; lit?: boolean }) {
  const { c, dark } = useTheme();
  const shade = live ? (court ? 0.34 : 0.2) : dark ? 0.13 : 0.09;
  return (
    <View pointerEvents="none" style={{ width: half, height: ROW - 1, alignItems: right ? "flex-end" : "flex-start" }}>
      <View style={{ width: (half * Math.max(0, points)) / most, height: "100%", backgroundColor: alpha(live ? toneOf(c, court) : c.text, lit ? shade * 0.6 : shade) }} />
    </View>
  );
}

/**
 * What is pressed: the whole row of a roster, and either half of the matchup's. What stands in place of stats on your
 * roster (`end`) is beside its row's press, not over it: iOS leaves out of its screen reader what lies in a box with no
 * height of its own. It is gone before anything passes over it.
 */
function Doors({ seam, rows, active, folds, open, width, total, byStats, says, away, onYours, onTheirs, end, right, own }: Pick<TableProps, "seam" | "rows" | "folds" | "byStats" | "width" | "says" | "away" | "onYours" | "onTheirs" | "end"> & { active: number; open: string | null; total: readonly [string, string, string]; right: number; own: Place }) {
  const side = useSide(seam);
  const label = useSpotLabel(byStats);
  const door = (spot: Spot | null, press: (() => void) | undefined, more: ReadonlyArray<string | null | false | undefined>, expanded?: boolean) => (
    <Pressable
      accessible={spot != null}
      accessibilityRole={press ? "button" : undefined}
      accessibilityLabel={spot ? label(spot, [spot.staged && "not sent yet", ...more]) : undefined}
      accessibilityState={{ expanded }}
      disabled={!press}
      onPress={press}
      style={({ pressed }) => ({ flex: 1, height: ROW, backgroundColor: pressed ? "rgba(128,128,128,0.22)" : "transparent" })}
    />
  );
  const on = side === 0;
  return (
    <View pointerEvents="box-none" style={[LAID, { width }]}>
      <Column
        rows={rows}
        active={active}
        folds={folds}
        of={(r, i) => {
          const it = end(r, i);
          return (
            <View style={{ flexDirection: "row", height: ROW }}>
              {side < 2 && r.key !== away ? door(r.you, onYours(r), says(r), r.you?.player && side === 0 ? r.key === open : undefined) : <View style={{ flex: side < 2 ? 1 : 0 }} />}
              {side > 0 ? door(r.opp, onTheirs(r), []) : null}
              {it ? (
                <Animated.View pointerEvents={on ? "box-none" : "none"} accessibilityElementsHidden={!on} style={[{ height: ROW, justifyContent: "center", paddingRight: right }, on ? null : { position: "absolute", right: 0, top: 0 }, own]}>
                  {it}
                </Animated.View>
              ) : null}
            </View>
          );
        }}
      />
      <Lowered folds={folds} row={active} top={topOf(active, active + 1)} accessible accessibilityLabel={total[side]} pointerEvents="none" style={{ width, height: SUM }} />
    </View>
  );
}

/** What each side's starters come to: what counts stands over this line. In the matchup each has its number at its own end. */
function Sum({ seam, of: { numbers, lines, soon, under: says, name }, duel, kind, byStats, width, peek, k, tail }: Pick<TableProps, "seam" | "duel" | "kind" | "byStats" | "width" | "peek"> & { of: Totals; k: number; tail: number }) {
  const { you: mine, them, page } = useGrounds();
  const { c } = useTheme();
  const { at } = seam;
  const [yourWide, theirWide] = [useSharedValue(50), useSharedValue(50)];
  const last = width - peek - EDGE * k;

  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 3) }));
  const far = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 3 - 5) }));
  const ground = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - edgeAt(at.value, width, peek) }] }), [width, peek]);
  const middle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 1.8), transform: [{ translateX: edgeAt(at.value, width, peek) - width / 2 }] }), [width, peek]);
  // The other side pushes your number along, from under its stats to the far end; then yours pushes theirs
  // Nor has a roster's a place beside its stats where those are all there is
  const number = useAnimatedStyle(() => ({ opacity: byStats ? Math.min(1, at.value * 1.5) : 1, transform: [{ translateX: interpolate(at.value, [0, 1], [last - yourWide.value, 11], "clamp") }] }), [last, byStats]);
  const theirNumber = useAnimatedStyle(() => ({ opacity: byStats ? Math.min(1, (2 - at.value) * 1.5) : 1, transform: [{ translateX: interpolate(at.value, [0, 1, 2], [width, width - 11 - theirWide.value, width - last]) }] }), [width, last, byStats]);

  const roster = (g: Ground, i: 0 | 1, right: boolean) => {
    const [under, line] = [says[i], lines[i]];
    return (
      <>
        <View style={{ flex: 1, alignItems: right ? "flex-end" : "flex-start" }}>
          <T size={15} face="semi" lines={1} grows={1.05} style={{ color: g.ink }}>Total</T>
          {/* Its words run under the columns a whole side leaves empty */}
          {under ? <T size={11} lines={1} grows={1.05} style={{ color: g.ink2, [right ? "marginLeft" : "marginRight"]: -60 }}>{under}</T> : null}
        </View>
        {line ? <View style={{ flexDirection: "row" }}><Cells line={line} k={k} ground={g} total soon={soon[i]} byStats={byStats} /></View> : kind === "future" && !byStats ? <T size={12} lines={1} grows={1} style={{ color: g.ink2, marginLeft: right ? NEAR * k + 8 : 0 }}>{ADJUSTED}</T> : null}
      </>
    );
  };
  const toPlay = (g: Ground, side: DuelDay["you"] | undefined, right: boolean) => (
    <T size={12} face="medium" lines={1} grows={1.05} style={{ flex: 1, textAlign: right ? "left" : "right", color: g.ink2 }}>{side ? sideSay({ ...side, projected: null }, kind, pts) : ""}</T>
  );
  const points = (g: Ground, of: string, wide: SharedValue<number>) => (
    <View onLayout={(e) => (wide.value = e.nativeEvent.layout.width)}>
      <T size={18} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -1, color: g.ink }}>{of}</T>
    </View>
  );
  const beside = width - last + tail;
  return (
    <View style={{ width, height: SUM, overflow: "hidden", backgroundColor: them.bg }}>
      <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row-reverse", alignItems: "center", paddingLeft: beside - NEAR * k, paddingRight: 10 }, far]}>{roster(them, 1, true)}</Animated.View>
      <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, theirNumber]}>{points(them, numbers[1], theirWide)}</Animated.View>
      <Animated.View style={[LAID, { width, bottom: 0, overflow: "hidden", backgroundColor: mine.bg }, ground]}>
        <Animated.View style={[{ width, height: SUM }, still]}>
          <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row", alignItems: "center", paddingLeft: 10, paddingRight: beside }, own]}>{roster(mine, 0, false)}</Animated.View>
          <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, number]}>{points(mine, numbers[0], yourWide)}</Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row", alignItems: "center", gap: 8 }, middle]}>
        {toPlay(mine, duel?.you, false)}
        <View style={{ height: 24, paddingHorizontal: 9, justifyContent: "center", borderRadius: 5 * c.round, backgroundColor: page.bg }}>
          <T size={14} face="semi" lines={1} grows={1.05} style={{ color: page.ink }}>{name}</T>
        </View>
        {toPlay(them, duel?.opp, true)}
      </Animated.View>
    </View>
  );
}
