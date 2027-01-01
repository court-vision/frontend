import type { ComponentProps, ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { pts } from "@cv/core/desks/week/format";
import { daySide } from "@cv/core/desks/week/say";
import { scoreSay, sideSay, spotSay, type Spot, type Versus } from "@cv/core/desks/week/spots";
import type { DayTotal, DuelDay, StatLine } from "@cv/core/types/week-desk";
import { Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, useGrounds, useTheme, type Ground } from "~/ui/theme";
import { edgeAt, highOf, useSide, type Seam } from "./seam";

/** Its measures are for a phone this wide; on another they go with the width. */
const DRAWN = 390;
export const [HEADS, ROW, SUM] = [20, 41, 38];
/** What the stats leave free at the edge, the points' column, and a face. */
const [EDGE, POINTS, FACE] = [6, 53, 33];
/** Their points are read from the left, so their stats start this much nearer. */
const NEAR = 7;
/** A spot's name, where it starts beside your roster, and what stands between it and a score in the middle. */
const [CHIP, IN, BY] = [26, 5, 6];
/** Your names go this far to the left once the spots stand in the middle. */
const SHIFT = CHIP + IN;
/** The names' column beside the stats, and beside a score in the middle. */
const [NAME, LINE] = [80, 97];
/** How high a name is, and the line below it. */
const [NAMED, BELOW] = [17, 14];
/** The dot on the portrait of who is on the court, with the ring that cuts it out. */
const COURT = 12;
/** The ground under a score goes on beside it, over what it passes. */
const ROOM = 30;

const played = (s: Spot) => s.line != null && (s.state === "live" || s.state === "final");
/** What he has scored: nothing before his game. */
const scored = (s: Spot | null) => (s && s.state !== "upcoming" ? Math.max(0, s.points ?? 0) : 0);
const idle = (s: Spot) => s.state === "none" || s.state === "out" || s.state === "dnp";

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
  return (
    <View style={{ width, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, borderWidth: 1, borderStyle: soft ? "dashed" : "solid", borderColor: on ? you.bg : soft ? under.ink2 : c.slotLine, backgroundColor: on ? you.bg : soft ? under.bg : c.slotBg }}>
      <T size={children.length > 2 ? 9 : 11.5} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.4, color: on ? you.ink : soft ? under.ink2 : c.slotInk }}>{children}</T>
    </View>
  );
}

/** Whom he plays and how it stands, under his name. */
export function Game({ spot, ground, size = 11, right }: { spot: Spot; ground: Ground; size?: number; right?: boolean }) {
  const say = spotSay(spot, useGameTime());
  const loud = spot.state === "live" ? ground.live : spot.state === "out" ? ground.out : null;
  return (
    <T size={size} lines={1} grows={1.05} fits={0.82} style={{ color: ground.ink2, textAlign: right ? "right" : "left" }}>
      {spot.doubt && spot.state === "upcoming" ? <T size={size} face="semi" grows={1.05} ink="warn">{spot.doubt} </T> : null}
      {say.opp ? `${say.opp} ` : ""}
      <T size={size} face={loud ? "semi" : "sans"} grows={1.05} style={{ color: loud ?? ground.ink2 }}>{say.at}</T>
    </T>
  );
}

/** In the matchup it says what he is heading for, and the game's clock or its start. */
function Heading({ spot, ground, right }: { spot: Spot; ground: Ground; right?: boolean }) {
  const { at, opp } = spotSay(spot, useGameTime());
  const loud = spot.state === "live" ? ground.live : spot.state === "out" ? ground.out : null;
  const first = spot.finish != null ? `proj ${pts(spot.finish)}` : opp;
  return (
    <T size={11} lines={1} grows={1.05} fits={0.82} style={{ color: ground.ink2, textAlign: right ? "right" : "left" }}>
      {spot.doubt && spot.state === "upcoming" ? <T size={11} face="semi" grows={1.05} ink="warn">{spot.doubt} </T> : null}
      {first ? `${first}  ` : ""}
      <T size={11} face={loud ? "semi" : "medium"} grows={1.05} style={{ color: loud ?? ground.ink2 }}>{at}</T>
    </T>
  );
}

/** What a row says to a screen reader: the spot, who, his game, and what he did. */
export function useSpotLabel() {
  const { box } = useSport();
  const gameTime = useGameTime();
  return (spot: Spot, more: ReadonlyArray<string | null | false | undefined> = []): string => {
    const { player: p, points, finish, line } = spot;
    if (!p) return `${spot.slot}, empty`;
    const { opp, at } = spotSay(spot, gameTime);
    const did = !played(spot) || !line ? null : box.phone.length ? box.phone.map((col) => `${col.label} ${col.get(line)}${col.under ? `, ${col.under.label} ${col.under.get(line)}` : ""}`).join(", ") : box.grid.find((col) => col.words)?.get(line);
    return [spot.slot, p.name, spot.doubt, [opp, at].filter(Boolean).join(" "), spot.onCourt && "on the court", points != null && `${pts(points)} ${spot.state === "upcoming" ? "projected" : "points"}`, spot.state === "live" && finish != null && `${pts(finish)} projected`, did, spot.leaving && "drop not sent yet", ...more].filter(Boolean).join(", ");
  };
}

/** A line's numbers, each under its name. */
function Cells({ line, k, ground, total }: { line: StatLine; k: number; ground: Ground; total?: boolean }) {
  const { box } = useSport();
  return box.phone.map((col, i) => {
    // The minutes of a whole side say nothing
    const says = total && i === 0 ? "" : col.get(line);
    const one = (say: string, size: number, quiet: boolean) => (
      <T size={size} face={total || col.key === "pts" ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: col.width * k, textAlign: "right", letterSpacing: size * -0.06, color: quiet ? ground.ink2 : ground.ink, opacity: says === "0" ? 0.55 : 1 }}>{say}</T>
    );
    return <View key={col.key}>{one(says, col.under ? 12 : 13, i === 0)}{col.under ? one(col.under.get(line), 12, true) : null}</View>;
  });
}

type Place = ComponentProps<typeof Animated.View>["style"];
const LAID = { position: "absolute", left: 0, top: 0 } as const;
const RIGHT = { position: "absolute", right: 0, top: 0 } as const;

/** One column of every row, with room for the total: `head` over it, and what `of` says of each. */
function Column({ rows, active, head, of, style, line }: { rows: readonly Versus[]; active: number; head?: ReactNode; of?: (row: Versus, i: number) => ReactNode; style?: StyleProp<ViewStyle>; line?: string }) {
  const lined = line ? ({ borderBottomWidth: 1, borderColor: line } as const) : null;
  return (
    <View style={style}>
      <View style={[{ height: HEADS, justifyContent: "center" }, lined]}>{head}</View>
      {rows.map((r, i) => (
        <View key={r.key} style={[{ height: ROW, justifyContent: "center", marginTop: i === active ? SUM : 0 }, lined]}>{of?.(r, i)}</View>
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
        {p ? <Bust id={p.nbaId} name={p.name} width={FACE * k} height={ROW - 4} faded={idle(spot)} /> : null}
        {spot.onCourt ? <View style={{ position: "absolute", bottom: 1, [right ? "left" : "right"]: -1, width: COURT, height: COURT, borderRadius: COURT / 2, borderWidth: 2, borderColor: ground.bg, backgroundColor: ground.live }} /> : null}
      </View>
      <View style={{ width: NAME * k, height: NAMED, marginHorizontal: 1, marginBottom: p ? BELOW : 0, flexDirection: way, alignItems: "center", gap: 4 }}>
        {p ? <Name of={p} size={13.5} face="semi" grows={1.05} right={right} style={{ letterSpacing: -0.3, color: idle(spot) ? ground.ink2 : ground.ink }} /> : <T size={13.5} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.3, color: ground.ink2 }}>{soft ? "Empty" : "Open spot"}</T>}
        {mark}
      </View>
    </View>
  );
}

/** Under his name: whom he plays and how that stands beside his stats, and in the `middle` what he is heading for. */
function Under({ spot, ground, k, right, middle }: { spot: Spot | null; ground: Ground; k: number; right?: boolean; middle?: boolean }) {
  const { box } = useSport();
  if (!spot?.player) return null;
  const words = spot.line ? box.grid.find((col) => col.words) : undefined;
  const say = (text: string, face: "semi" | "sans", color: string) => <T size={11} face={face} lines={1} grows={1.05} style={{ color, textAlign: right ? "right" : "left" }}>{text}</T>;
  return (
    <View style={{ width: (middle ? LINE : NAME) * k, height: BELOW, marginTop: NAMED, justifyContent: "center", [right ? "marginRight" : "marginLeft"]: IN + CHIP + FACE * k + 1 }}>
      {spot.leaving ? say("Dropping", "semi", ground.out) : middle ? <Heading spot={spot} ground={ground} right={right} /> : words ? say(words.get(spot.line!), "sans", ground.ink2) : <Game spot={spot} ground={ground} right={right} />}
    </View>
  );
}

const Points = ({ children, ground, width, right, soon }: { children: string; ground: Ground; width: number; right?: boolean; soon?: boolean }) => (
  <T size={17} face={soon ? "monoMed" : "monoSemi"} lines={1} grows={1} style={{ width, textAlign: right ? "left" : "right", letterSpacing: -1, color: soon ? ground.ink2 : ground.ink }}>{children}</T>
);

export interface TableProps {
  seam: Seam;
  rows: readonly Versus[];
  duel: DuelDay | null;
  /** Your side's day, where the matchup isn't read yet. */
  total: DayTotal | null;
  kind: DuelDay["kind"];
  width: number;
  /** The day as it is said over the names. */
  word: string;
  /** How much of the other side stands beside a roster; none without an opponent. */
  peek: number;
  /** Beside one of your names: a shield, a pin. */
  mark: (row: Versus) => ReactNode;
  /** Read out with one of yours. */
  says: (row: Versus) => ReadonlyArray<string | null | false | undefined>;
  /** In place of one of your players' stats, on your roster. */
  end: (row: Versus, i: number) => ReactNode;
  faint: (row: Versus, i: number) => boolean;
  /** The row whose player is in hand: it is no longer pressed. */
  away: string | null;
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
export function Table({ seam, rows, duel, total, kind, width, word, peek, mark, says, end, faint, away, onYours, onTheirs, children }: TableProps) {
  const { page, theirs, you, them } = useGrounds();
  const { box } = useSport();
  const { at } = seam;
  const k = width / DRAWN;
  const active = starters(rows);
  const [score, edge, half] = [POINTS * k, EDGE * k, width / 2];

  // ---- how high each view is: a row nobody is in at the end of one is left out ----
  const upTo = (of: (r: Versus) => unknown) => Math.max(active, rows.findLastIndex((r) => !!of(r)) + 1);
  const highs = [upTo((r) => r.you), upTo((r) => r.you?.player || r.opp?.player), upTo((r) => r.opp?.player)].map((n) => HEADS + SUM + n * ROW);
  const high = useAnimatedStyle(() => ({ height: highOf(at.value, highs) }), [highs.join()]);

  // ---- what is moved ----
  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) }));
  const middle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 2) }));
  const far = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 3) }));
  // Your side ends at the edge. What is in it stays where it is until the edge is in the middle, and then goes with it
  const mine = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - Math.max(half, edgeAt(at.value, width, peek)) }] }), [width, peek]);
  const names = useAnimatedStyle(() => ({ transform: [{ translateX: -SHIFT * Math.min(1, at.value) }] }));
  const scores = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(Math.min(1, at.value), [0, 1], [width - peek - edge, half - CHIP / 2 - BY]) - score }] }), [width, peek]);
  const theirNames = useAnimatedStyle(() => ({ transform: [{ translateX: at.value <= 1 ? edgeAt(at.value, width, peek) - half : -SHIFT * (at.value - 1) }] }), [width, peek]);
  const theirScores = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - ROOM + interpolate(at.value, [0, 1, 2], [CHIP + 11, CHIP / 2 + BY, edge]) }] }), [width, peek]);
  const spots = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1, 2], [width, half - CHIP / 2, -CHIP]) }] }), [width]);
  const reach = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value), transform: [{ translateX: Math.max(0, edgeAt(at.value, width, peek) - half) }] }), [width, peek]);
  const theirReach = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(1 - at.value), transform: [{ translateX: edgeAt(at.value, width, peek) - half }] }), [width, peek]);
  const yourEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value - 1) }));
  const theirEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value) }));

  const heads = (ground: Ground) => box.phone.map((col) => <Head key={col.key} width={col.width * k} ground={ground}>{col.label}</Head>);
  const day = (right?: boolean) => <T size={11.5} face="semi" lines={1} grows={1} style={{ color: right ? theirs.ink2 : page.ink2 }}>{word}</T>;
  const column = { rows, active } as const;
  const ahead = kind === "future";
  const sums = [duel ? daySide(duel.you, kind).points : ((ahead ? total?.projected : total?.actual) ?? null), duel ? daySide(duel.opp, kind).points : null] as const;
  const [unit, togo] = [ahead ? "projected" : "points", [duel?.you, duel?.opp].map((s) => s && sideSay(s, kind, pts))];
  const totals = [`Total, ${pts(sums[0])} ${unit}${togo[0] ? `, ${togo[0]}` : ""}`, `Total, ${pts(sums[0])} to ${pts(sums[1])}${ahead ? ", projected" : ""}`, `Total, ${pts(sums[1])} ${unit}${togo[1] ? `, ${togo[1]}` : ""}`] as const;
  const beside = peek + edge + score - NEAR * k;
  const most = Math.max(1, ...rows.flatMap((r) => [scored(r.you), scored(r.opp)]));
  const soon = (s: Spot | null | undefined) => s?.state === "upcoming";
  const shut = (r: Versus, i: number) => end(r, i) !== undefined;
  const dim = (r: Versus, i: number, it: ReactNode) => <View style={{ opacity: faint(r, i) ? 0.32 : 1 }}>{it}</View>;
  return (
    <Animated.View style={[{ width, overflow: "hidden", backgroundColor: theirs.bg }, high]}>
      {/* A screen reader has the rows from what is pressed, each with its whole line */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[LAID, { width, bottom: 0 }]}>
        <Column
          {...column}
          line={theirs.line}
          head={<Animated.View style={[{ flexDirection: "row", alignItems: "center", paddingLeft: beside }, far]}>{heads(theirs)}<View style={{ flex: 1, alignItems: "flex-end", paddingRight: 7 }}>{day(true)}</View></Animated.View>}
          of={({ opp }) => (opp && played(opp) ? <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: beside }}><Cells line={opp.line!} k={k} ground={theirs} /></View> : soon(opp) ? <T size={12} lines={1} grows={1} style={{ paddingLeft: beside + 8, color: theirs.ink2 }}>projected</T> : null)}
        />
        <Animated.View style={[LAID, theirScores]}>
          <Column {...column} line={theirs.line} style={{ width: ROOM + score - NEAR * k, backgroundColor: theirs.bg }} />
        </Animated.View>
        <Animated.View style={[LAID, { left: half }, theirReach]}>
          <Column {...column} of={({ opp }) => (opp ? <Reach points={scored(opp)} most={most} live={opp.state === "live"} half={half} /> : null)} />
        </Animated.View>
        <Animated.View style={[{ position: "absolute", right: -SHIFT, top: 0 }, theirNames]}>
          <Column {...column} of={({ opp }) => (opp ? <Who spot={opp} ground={theirs} k={k} right /> : null)} />
          <Animated.View style={[RIGHT, middle]}><Column {...column} of={({ opp }) => <Under spot={opp} ground={theirs} k={k} right middle />} /></Animated.View>
          <Animated.View style={[RIGHT, far]}><Column {...column} of={({ opp }) => <Under spot={opp} ground={theirs} k={k} right />} /></Animated.View>
        </Animated.View>
        <Animated.View style={[LAID, { paddingLeft: ROOM }, theirScores]}>
          <Column {...column} head={<Head width={score} ground={theirs} right={false}>FPTS</Head>} of={({ opp }) => (opp && !soon(opp) ? <Points ground={theirs} width={score} right>{scoreSay(opp, pts)}</Points> : null)} />
          <Animated.View style={[LAID, { left: ROOM }, middle]}><Column {...column} of={({ opp }) => (soon(opp) ? <Points ground={theirs} width={score} right soon>{scoreSay(opp!, pts)}</Points> : null)} /></Animated.View>
          <Animated.View style={[LAID, { left: ROOM }, far]}><Column {...column} of={({ opp }) => (soon(opp) ? <Points ground={theirs} width={score} right soon>{pts(opp!.points)}</Points> : null)} /></Animated.View>
        </Animated.View>

        <Animated.View style={[LAID, { width, bottom: 0, overflow: "hidden", backgroundColor: page.bg }, mine]}>
          <Animated.View style={[{ width }, still]}>
            <Column
              {...column}
              line={page.line}
              head={<View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 7, paddingRight: peek + edge + score }}><View style={{ flex: 1 }}>{day()}</View>{heads(page)}</View>}
              of={(r, i) => {
                if (!r.you || shut(r, i)) return null;
                const it = played(r.you) ? <Cells line={r.you.line!} k={k} ground={page} /> : soon(r.you) ? <T size={12} lines={1} grows={1} style={{ color: page.ink2 }}>projected</T> : null;
                return it && dim(r, i, <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingRight: peek + edge + score }}>{it}</View>);
              }}
            />
            <Animated.View style={[LAID, scores]}>
              <Column {...column} line={page.line} style={{ width: score + ROOM, backgroundColor: page.bg }} />
            </Animated.View>
            <Animated.View style={[LAID, reach]}>
              <Column {...column} of={({ you: s }) => (s ? <Reach points={scored(s)} most={most} live={s.state === "live"} half={half} right /> : null)} />
            </Animated.View>
            <Animated.View style={[LAID, names]}>
              <Column {...column} of={(r, i) => (r.you ? dim(r, i, <Who spot={r.you} ground={page} k={k} mark={mark(r)} />) : null)} />
              <Animated.View style={[LAID, own]}><Column {...column} of={(r, i) => dim(r, i, <Under spot={r.you} ground={page} k={k} />)} /></Animated.View>
              <Animated.View style={[LAID, middle]}><Column {...column} of={({ you: s }) => <Under spot={s} ground={page} k={k} middle />} /></Animated.View>
            </Animated.View>
            <Animated.View style={[LAID, scores]}>
              <Column {...column} head={<Head width={score} ground={page}>FPTS</Head>} of={(r, i) => (r.you && !soon(r.you) && !shut(r, i) ? dim(r, i, <Points ground={page} width={score}>{scoreSay(r.you, pts)}</Points>) : null)} />
              <Animated.View style={[LAID, own]}><Column {...column} of={(r, i) => (soon(r.you) && !shut(r, i) ? dim(r, i, <Points ground={page} width={score} soon>{pts(r.you!.points)}</Points>) : null)} /></Animated.View>
              <Animated.View style={[LAID, middle]}><Column {...column} of={({ you: s }) => (soon(s) ? <Points ground={page} width={score} soon>{scoreSay(s!, pts)}</Points> : null)} /></Animated.View>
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
        <Sum seam={seam} top={topOf(active, active + 1)} sums={sums} duel={duel} kind={kind} width={width} peek={peek} k={k} />
      </View>
      <Doors seam={seam} {...column} width={width} total={totals} says={says} away={away} onYours={onYours} onTheirs={onTheirs} end={end} right={8 + peek} own={own} />
      {children}
    </Animated.View>
  );
}

/** A player's points as a bar from the middle out: green while his game is on, gray once it is over, none before it. */
export function Reach({ points, most, live, half, right }: { points: number; most: number; live: boolean; half: number; right?: boolean }) {
  const { c, dark } = useTheme();
  return (
    <View pointerEvents="none" style={{ width: half, height: ROW - 1, alignItems: right ? "flex-end" : "flex-start" }}>
      <View style={{ width: (half * Math.max(0, points)) / most, height: "100%", backgroundColor: alpha(live ? c.live : c.text, live ? (dark ? 0.28 : 0.2) : dark ? 0.13 : 0.09) }} />
    </View>
  );
}

/**
 * What is pressed: the whole row of a roster, and either half of the matchup's. What stands in place of stats on your
 * roster (`end`) is beside its row's press, not over it: iOS leaves out of its screen reader what lies in a box with no
 * height of its own. It is gone before anything passes over it.
 */
function Doors({ seam, rows, active, width, total, says, away, onYours, onTheirs, end, right, own }: Pick<TableProps, "seam" | "rows" | "width" | "says" | "away" | "onYours" | "onTheirs" | "end"> & { active: number; total: readonly [string, string, string]; right: number; own: Place }) {
  const side = useSide(seam);
  const label = useSpotLabel();
  const door = (spot: Spot | null, press: (() => void) | undefined, more: ReadonlyArray<string | null | false | undefined>) => (
    <Pressable
      accessible={spot != null}
      accessibilityRole={press ? "button" : undefined}
      accessibilityLabel={spot ? label(spot, [spot.staged && "not sent yet", ...more]) : undefined}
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
        of={(r, i) => {
          const it = end(r, i);
          return (
            <View style={{ flexDirection: "row", height: ROW }}>
              {side < 2 && r.key !== away ? door(r.you, onYours(r), says(r)) : <View style={{ flex: side < 2 ? 1 : 0 }} />}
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
      <View accessible accessibilityLabel={total[side]} pointerEvents="none" style={{ position: "absolute", left: 0, top: topOf(active, active + 1), width, height: SUM }} />
    </View>
  );
}

/** What each side's starters come to: what counts stands over this line. In the matchup each has its number at its own end. */
function Sum({ seam, top, sums: [yours, theirs], duel, kind, width, peek, k }: Pick<TableProps, "seam" | "duel" | "kind" | "width" | "peek"> & { top: number; sums: readonly [number | null, number | null]; k: number }) {
  const { you: mine, them, page } = useGrounds();
  const { c } = useTheme();
  const { at } = seam;
  const ahead = kind === "future";
  const [yourWide, theirWide] = [useSharedValue(50), useSharedValue(50)];
  const last = width - peek - EDGE * k;

  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 3) }));
  const far = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 3 - 5) }));
  const ground = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - edgeAt(at.value, width, peek) }] }), [width, peek]);
  const middle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 1.8), transform: [{ translateX: edgeAt(at.value, width, peek) - width / 2 }] }), [width, peek]);
  // The other side pushes your number along, from under its stats to the far end; then yours pushes theirs
  const number = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1], [last - yourWide.value, 11], "clamp") }] }), [last]);
  const theirNumber = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1, 2], [width, width - 11 - theirWide.value, width - last]) }] }), [width, last]);

  const roster = (g: Ground, side: DuelDay["you"] | undefined, right: boolean) => {
    const under = side ? sideSay(side, kind, pts) : "";
    return (
      <>
        <View style={{ flex: 1, alignItems: right ? "flex-end" : "flex-start" }}>
          <T size={15} face="semi" lines={1} grows={1.05} style={{ color: g.ink }}>Total</T>
          {/* Its words run under the columns a whole side leaves empty */}
          {under ? <T size={11} lines={1} grows={1.05} style={{ color: g.ink2, [right ? "marginLeft" : "marginRight"]: -60 }}>{under}</T> : null}
        </View>
        {side?.hasLine && !ahead ? <View style={{ flexDirection: "row" }}><Cells line={side.line} k={k} ground={g} total /></View> : ahead ? <T size={12} lines={1} grows={1} style={{ color: g.ink2, marginLeft: right ? NEAR * k + 8 : 0 }}>projected</T> : null}
      </>
    );
  };
  const toPlay = (g: Ground, side: DuelDay["you"] | undefined, right: boolean) => (
    <T size={12} face="medium" lines={1} grows={1.05} style={{ flex: 1, textAlign: right ? "left" : "right", color: g.ink2 }}>{side ? sideSay({ ...side, projected: null }, kind, pts) : ""}</T>
  );
  const points = (g: Ground, of: number | null, wide: SharedValue<number>) => (
    <View onLayout={(e) => (wide.value = e.nativeEvent.layout.width)}>
      <T size={18} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -1, color: g.ink }}>{pts(of)}</T>
    </View>
  );
  const beside = width - last + POINTS * k;
  return (
    <View style={{ position: "absolute", left: 0, top, width, height: SUM, overflow: "hidden", backgroundColor: them.bg }}>
      <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row-reverse", alignItems: "center", paddingLeft: beside - NEAR * k, paddingRight: 10 }, far]}>{roster(them, duel?.opp, true)}</Animated.View>
      <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, theirNumber]}>{points(them, theirs, theirWide)}</Animated.View>
      <Animated.View style={[LAID, { width, bottom: 0, overflow: "hidden", backgroundColor: mine.bg }, ground]}>
        <Animated.View style={[{ width, height: SUM }, still]}>
          <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row", alignItems: "center", paddingLeft: 10, paddingRight: beside }, own]}>{roster(mine, duel?.you, false)}</Animated.View>
          <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, number]}>{points(mine, yours, yourWide)}</Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[LAID, { width, bottom: 0, flexDirection: "row", alignItems: "center", gap: 8 }, middle]}>
        {toPlay(mine, duel?.you, false)}
        <View style={{ height: 24, paddingHorizontal: 9, justifyContent: "center", borderRadius: 5 * c.round, backgroundColor: page.bg }}>
          <T size={14} face="semi" lines={1} grows={1.05} style={{ color: page.ink }}>{ahead ? "Projected" : "Total"}</T>
        </View>
        {toPlay(them, duel?.opp, true)}
      </Animated.View>
    </View>
  );
}
