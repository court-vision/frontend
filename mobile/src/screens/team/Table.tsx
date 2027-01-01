import type { ComponentProps, ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { change, gainUnit, tenths, whole, type Nth, type Pickup, type Season, type SeasonPlayer, type SeasonTeam, type Tried } from "@cv/core/desks/team/season";
import { listNames, printedName, type PrintedName } from "@cv/core/lib/names";
import { ordinal } from "@cv/core/lib/team-desk";
import { Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, useGrounds, useTheme, type Ground } from "~/ui/theme";
import { HEADS, ROW, Reach, SUM, Slot } from "~/screens/week/Table";
import { edgeAt, highOf, useSide, type Seam } from "~/screens/week/seam";
import { CUT, Standings } from "./Standings";
import { Sliding } from "./Sliding";

/** Its measures are for a phone this wide, as Week's are; on another they go with the width. */
const DRAWN = 390;
/** What is left free at the edge, a week's points, a face, and a place's chip with what stands between it and a score. */
const [EDGE, POINTS, FACE, CHIP, IN, BY] = [6, 56, 33, 26, 5, 6];
/** Your names go this far to the left once the places stand in the middle. */
const SHIFT = CHIP + IN;
/** The names' room beside the season's numbers, and beside another team's players. */
const [NAME, LESS] = [130, 91];
/** The season's numbers: the games he is expected to play, what he scores in one, and his rank. */
const STATS = [["GAMES", 40], ["A GAME", 50], ["RANK", 46]] as const;
/** The ground under a week's points goes on beside it, over what it passes. */
const ROOM = 30;

const LAID = { position: "absolute", left: 0, top: 0 } as const;

/** One column of every row under its head. */
function Column({ count, head, of, style, line }: { count: number; head?: ReactNode; of?: (i: number) => ReactNode; style?: StyleProp<ViewStyle>; line?: string }) {
  const lined = line ? ({ borderBottomWidth: 1, borderColor: line } as const) : null;
  return (
    <View style={style}>
      <View style={[{ height: HEADS, justifyContent: "center" }, lined]}>{head}</View>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[{ height: ROW, justifyContent: "center" }, lined]}>{of?.(i)}</View>
      ))}
    </View>
  );
}

const Head = ({ children, width, ground, left }: { children: string; width?: number; ground: Ground; left?: boolean }) => (
  <T size={9.5} face="semi" lines={1} grows={1} style={{ width, textAlign: left ? "left" : "right", color: ground.ink2 }}>{children}</T>
);
const Over = ({ children, ground, right }: { children: string; ground: Ground; right?: boolean }) => (
  <T size={11.5} face="medium" lines={1} grows={1} style={{ color: ground.ink2, textAlign: right ? "right" : "left" }}>{children}</T>
);
const Points = ({ children, ground, width, left, quiet }: { children: string; ground: Ground; width: number; left?: boolean; quiet?: boolean }) => (
  <T size={17} face={quiet ? "monoMed" : "monoSemi"} lines={1} grows={1} fits={0.8} style={{ width, textAlign: left ? "left" : "right", letterSpacing: -1, color: quiet ? ground.ink2 : ground.ink }}>{children}</T>
);

export interface TableProps {
  seam: Seam;
  season: Season;
  you: SeasonTeam;
  /** The team across from yours; null for the league's average. */
  them: SeasonTeam | null;
  peek: number;
  width: number;
  /** Who would leave for a free agent, by ESPN id. */
  pickups: ReadonlyMap<number, Pickup>;
  tried: Tried | null;
  onPlayer: (p: SeasonPlayer) => (() => void) | undefined;
  /** In or out of the trade that is tried. */
  onTry: (side: "give" | "get", p: SeasonPlayer) => void;
  onPickup: (it: Pickup) => void;
  /** A team of the standings; null for the average. */
  onTeam: (id: number | null) => void;
}

/**
 * Your roster over the season, in Week's table: what each player is expected to add a week. The other side comes in from
 * the right as Week's opponent does. It is the league's average team, or one of its teams, place against place; and
 * pulled in all the way it is the standings, where that team is picked. Only columns are moved, and nobody is drawn twice.
 */
export function Table({ seam, season, you, them, peek, width, pickups, tried, onPlayer, onTry, onPickup, onTeam }: TableProps) {
  const { page, theirs, you: mine, them: far } = useGrounds();
  const { at } = seam;
  const k = width / DRAWN;
  const [score, edge, half] = [POINTS * k, EDGE * k, width / 2];
  const count = you.players.length;
  const both = them ? Math.max(count, them.players.length) : count;
  const rosters = Math.max(count, both);
  const highs = [HEADS + count * ROW + SUM, HEADS + both * ROW + SUM, HEADS + (season.teams.length + 1) * ROW + (season.teams.length > season.cut ? CUT : 0)];
  const high = useAnimatedStyle(() => ({ height: highOf(at.value, highs) }), [highs.join()]);

  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 2) }));
  // Your side ends at the edge. What is in it stays until the edge is in the middle, and then goes with it
  const side = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - Math.max(half, edgeAt(at.value, width, peek)) }] }), [width, peek]);
  const names = useAnimatedStyle(() => ({ transform: [{ translateX: -SHIFT * Math.min(1, at.value) }] }));
  const scores = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(Math.min(1, at.value), [0, 1], [width - peek - edge, half - CHIP / 2 - BY]) - score }] }), [width, peek]);
  const reach = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value), transform: [{ translateX: Math.max(0, edgeAt(at.value, width, peek) - half) }] }), [width, peek]);
  const places = useAnimatedStyle(() => ({ opacity: Math.min(1, 2.5 - at.value * 1.5), transform: [{ translateX: interpolate(at.value, [0, 1, 2], [IN, half - CHIP / 2, peek]) }] }), [width, peek]);
  // Theirs rides on the edge, and gives way to the standings past the middle
  const across = useAnimatedStyle(() => ({ opacity: Math.min(1, 1 - (at.value - 1) * 2), transform: [{ translateX: edgeAt(at.value, width, peek) }] }), [width, peek]);
  const league = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value * 2 - 2.6), transform: [{ translateX: edgeAt(at.value, width, peek) - peek }] }), [width, peek]);
  const yourEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, at.value - 1) }));
  const theirEdge = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value) }));

  const most = Math.max(1, ...you.players.map((p) => p.week), ...(them ? them.players.map((p) => p.week) : season.nth.map((n) => n.average)));
  const [yourNames, theirNames] = [listNames(you.players.map((p) => p.name)), listNames((them?.players ?? []).map((p) => p.name))];
  const given = (p: SeasonPlayer | undefined) => p?.espnId != null && !!tried && tried.partner === them?.id && tried.give.includes(p.espnId);
  const got = (p: SeasonPlayer | undefined) => p?.espnId != null && !!tried && tried.partner === them?.id && tried.get.includes(p.espnId);
  const pickup = (p: SeasonPlayer) => (p.espnId != null ? pickups.get(p.espnId) : undefined);
  const unit = season.unit === "a week" ? "A WEEK" : "TO COME";
  return (
    <Animated.View style={[{ width, overflow: "hidden", backgroundColor: theirs.bg }, high]}>
      {/* A screen reader has the rows from what is pressed, each with its whole line */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[LAID, { width, bottom: 0 }]}>
        <Animated.View style={[LAID, { width: half }, across]}>
          {them ? (
            <Theirs team={them} names={theirNames} count={rosters} most={most} half={half} k={k} unit={unit} got={got} />
          ) : (
            <Average nth={season.nth} count={rosters} most={most} half={half} k={k} />
          )}
        </Animated.View>
        <Animated.View style={[LAID, { width }, league]}><Standings season={season} k={k} width={width} peek={peek} unit={unit} /></Animated.View>

        <Animated.View style={[LAID, { width, bottom: 0, overflow: "hidden", backgroundColor: page.bg }, side]}>
          <Animated.View style={[{ width }, still]}>
            <Column
              count={rosters}
              line={page.line}
              head={<View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 9, paddingRight: peek + edge + score }}><View style={{ flex: 1 }}><Over ground={page}>Your players</Over></View>{STATS.map(([say, w]) => <Head key={say} width={w * k} ground={page}>{say}</Head>)}</View>}
              of={(i) => {
                const p = you.players[i];
                if (!p || pickup(p)) return null;
                const cell = (say: string, w: number, quiet: boolean) => <T size={13} face={quiet ? "medium" : "monoMed"} lines={1} grows={1} style={{ width: w * k, textAlign: "right", letterSpacing: quiet ? 0 : -0.7, color: quiet ? page.ink2 : page.ink }}>{say}</T>;
                return <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingRight: peek + edge + score }}>{cell(String(p.games), STATS[0][1], false)}{cell(p.perGame.toFixed(1), STATS[1][1], false)}{cell(ordinal(p.rank), STATS[2][1], true)}</View>;
              }}
            />
            <Animated.View style={[LAID, scores]}><Column count={rosters} line={page.line} style={{ width: score + ROOM, backgroundColor: page.bg }} /></Animated.View>
            <Animated.View style={[LAID, reach]}>
              <Column count={rosters} of={(i) => (you.players[i] ? given(you.players[i]) ? <Chosen half={half} /> : <Reach points={you.players[i]!.week} most={most} live={false} half={half} right /> : null)} />
            </Animated.View>
            <Animated.View style={[LAID, names]}>
              <Column
                count={rosters}
                of={(i) => {
                  const p = you.players[i];
                  if (!p) return null;
                  return (
                    <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: IN + CHIP }}>
                      <Bust id={p.nbaId} name={p.name} width={FACE * k} height={ROW - 4} faded={!!p.hurt?.match(/^(back|out|susp)/)} />
                      <View style={{ width: NAME * k, marginLeft: 1 }}>
                        <Sliding of={yourNames[i]!} at={at} wide={NAME * k} narrow={LESS * k} color={page.ink} />
                        <View style={{ height: 14, marginRight: -12, flexDirection: "row", alignItems: "center" }}>
                          {given(p) ? <Way>you give</Way> : <T size={11} lines={1} grows={1.05} style={{ color: page.ink2 }}>{p.plays}</T>}
                          {p.hurt && !given(p) ? <Animated.View style={[{ flexShrink: 1, marginLeft: 4 }, own]}><T size={11} face="semi" lines={1} grows={1.05} fits={0.85} style={{ color: page.out }}>{p.hurt}</T></Animated.View> : null}
                        </View>
                      </View>
                    </View>
                  );
                }}
              />
            </Animated.View>
            <Animated.View style={[LAID, scores]}>
              <Column count={rosters} head={<Head width={score} ground={page}>{unit}</Head>} of={(i) => {
                const p = you.players[i];
                if (!p) return null;
                const it = <Points ground={page} width={score}>{tenths(p.week)}</Points>;
                return pickup(p) ? <Come at={at}>{it}</Come> : it;
              }} />
            </Animated.View>
          </Animated.View>
        </Animated.View>

        <Animated.View style={[LAID, places]}><Column count={rosters} of={(i) => <Slot>{String(i + 1)}</Slot>} /></Animated.View>
        <Animated.View style={[{ position: "absolute", right: 0, top: 0, bottom: 0, width: peek, backgroundColor: far.bg, borderLeftWidth: 1, borderColor: far.line }, theirEdge]} />
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: peek, backgroundColor: mine.bg }, yourEdge]} />
        <Sum seam={seam} tops={[HEADS + count * ROW, HEADS + both * ROW]} sums={[you.week, them?.week ?? season.average]} unit={season.unit === "a week" ? "points a week" : "points to come"} width={width} last={width - peek - edge} peek={peek} />
      </View>
      <Doors seam={seam} season={season} you={you} them={them} rows={rosters} tops={[count, both]} width={width} right={8 + peek} own={own} pickup={pickup} given={given} got={got} unit={season.unit} onPlayer={onPlayer} onTry={onTry} onPickup={onPickup} onTeam={onTeam} />
    </Animated.View>
  );
}

/** What stands only once the other side is in. */
function Come({ at, children }: { at: SharedValue<number>; children: ReactNode }) {
  return <Animated.View style={useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, at.value * 2 - 1)) }))}>{children}</Animated.View>;
}

const Way = ({ children, right }: { children: string; right?: boolean }) => <T size={11} face="semi" ink="up" lines={1} grows={1.05} style={{ textAlign: right ? "right" : "left" }}>{children}</T>;

/** Behind a player who is in the trade that is tried. */
function Chosen({ half }: { half: number }) {
  const { c, dark } = useTheme();
  return <View style={{ width: half, height: ROW - 1, backgroundColor: alpha(c.up, dark ? 0.28 : 0.2) }} />;
}

interface HalfProps {
  count: number;
  most: number;
  half: number;
  k: number;
}

/** Another team's players from the middle out: what each adds, his name, his face. */
function Theirs({ team, names, count, most, half, k, unit, got }: HalfProps & { team: SeasonTeam; names: readonly PrintedName[]; unit: string; got: (p: SeasonPlayer) => boolean }) {
  const { theirs } = useGrounds();
  const beside = CHIP / 2 + BY;
  return (
    <Column
      count={count}
      line={theirs.line}
      head={<View style={{ flexDirection: "row", alignItems: "center", paddingLeft: beside, paddingRight: 9 }}><Head ground={theirs} left>{unit}</Head><View style={{ flex: 1 }}><Over ground={theirs} right>Their players</Over></View></View>}
      of={(i) => {
        const p = team.players[i];
        if (!p) return null;
        return (
          <View style={{ height: ROW, flexDirection: "row", alignItems: "center" }}>
            <View style={LAID}>{got(p) ? <Chosen half={half} /> : <Reach points={p.week} most={most} live={false} half={half} />}</View>
            <View style={{ paddingLeft: beside }}><Points ground={theirs} width={POINTS * k} left>{tenths(p.week)}</Points></View>
            <View style={{ flex: 1, marginRight: 1 }}>
              <Name of={names[i]!} size={13.5} face="semi" grows={1.05} right style={{ color: theirs.ink, letterSpacing: -0.3 }} />
              {got(p) ? <Way right>you get</Way> : <T size={11} lines={1} grows={1.05} style={{ height: 14, textAlign: "right", color: p.hurt ? theirs.out : theirs.ink2 }}>{p.hurt ?? p.plays}</T>}
            </View>
            <Bust id={p.nbaId} name={p.name} width={FACE * k} height={ROW - 4} faded={!!p.hurt?.match(/^(back|out|susp)/)} />
          </View>
        );
      }}
    />
  );
}

/** The average team, place by place, and what you are ahead or behind by. */
function Average({ nth, count, most, half, k }: HalfProps & { nth: readonly Nth[] }) {
  const { theirs } = useGrounds();
  const { c } = useTheme();
  const beside = CHIP / 2 + BY;
  return (
    <Column
      count={count}
      line={theirs.line}
      head={<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: beside, paddingRight: EDGE * k }}><Head ground={theirs} left>AVERAGE TEAM</Head><Head ground={theirs}>DIFFERENCE</Head></View>}
      of={(i) => {
        const n = nth[i];
        if (!n) return null;
        return (
          <View style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingRight: EDGE * k }}>
            <View style={LAID}><Reach points={n.average} most={most} live={false} half={half} /></View>
            <View style={{ flex: 1, paddingLeft: beside }}><Points ground={theirs} width={POINTS * k} left quiet>{tenths(n.average)}</Points></View>
            {n.by != null ? (
              <View style={{ alignItems: "flex-end" }}>
                <T size={15} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.8, color: n.by >= 0.05 ? c.up : n.by <= -0.05 ? c.down : theirs.ink2 }}>{change(n.by)}</T>
                {n.rank != null ? <T size={11} lines={1} grows={1.05} style={{ color: theirs.ink2 }}>{ordinal(n.rank)} of {n.teams}</T> : null}
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}

/** What each side's players come to. Your number goes to your end as the other side comes in, and theirs stands at its own. */
function Sum({ seam, tops, sums: [yours, theirs], unit, width, last, peek }: { seam: Seam; tops: readonly [number, number]; sums: readonly [number, number]; unit: string; width: number; last: number; peek: number }) {
  const { you: mine, them, page } = useGrounds();
  const { c } = useTheme();
  const { at } = seam;
  const [yourWide, theirWide] = [useSharedValue(60), useSharedValue(60)];
  const [from, to] = tops;
  const place = useAnimatedStyle(() => ({ opacity: Math.min(1, 1 - (at.value - 1) * 3), transform: [{ translateY: from + (to - from) * Math.min(1, at.value) }] }), [from, to]);
  const ground = useAnimatedStyle(() => ({ transform: [{ translateX: edgeAt(at.value, width, peek) - width }] }), [width, peek]);
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: width - edgeAt(at.value, width, peek) }] }), [width, peek]);
  const own = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - at.value * 3) }));
  const middle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(1 - at.value) * 1.8), transform: [{ translateX: edgeAt(at.value, width, peek) - width / 2 }] }), [width, peek]);
  const number = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1], [last - yourWide.value, 11], "clamp") }] }), [last]);
  const theirNumber = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value, [0, 1], [width, width - 11 - theirWide.value], "clamp") }] }), [width]);
  const points = (g: Ground, of: number, wide: SharedValue<number>) => (
    <View onLayout={(e) => (wide.value = e.nativeEvent.layout.width)}>
      <T size={18} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -1, color: g.ink }}>{tenths(of)}</T>
    </View>
  );
  return (
    <Animated.View style={[LAID, { width, height: SUM, overflow: "hidden", backgroundColor: them.bg, borderTopWidth: 1, borderBottomWidth: 1, borderColor: them.line }, place]}>
      <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, theirNumber]}>{points(them, theirs, theirWide)}</Animated.View>
      <Animated.View style={[LAID, { width, top: -1, bottom: -1, overflow: "hidden", backgroundColor: mine.bg }, ground]}>
        <Animated.View style={[{ width, height: SUM }, still]}>
          <Animated.View style={[LAID, { bottom: 0, justifyContent: "center", paddingLeft: 12 }, own]}>
            <T size={15} face="semi" lines={1} grows={1.05} style={{ color: mine.ink }}>Total</T>
            <T size={11} lines={1} grows={1.05} style={{ color: mine.ink2 }}>{unit}</T>
          </Animated.View>
          <Animated.View style={[LAID, { bottom: 0, justifyContent: "center" }, number]}>{points(mine, yours, yourWide)}</Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[LAID, { width, bottom: 0, alignItems: "center", justifyContent: "center" }, middle]}>
        <View style={{ height: 24, paddingHorizontal: 9, justifyContent: "center", borderRadius: 5 * c.round, backgroundColor: page.bg }}><T size={14} face="semi" lines={1} grows={1.05} style={{ color: page.ink }}>Total</T></View>
      </Animated.View>
    </Animated.View>
  );
}

/** A row as a screen reader says it. */
const sayOf = (p: SeasonPlayer, i: number, unit: string, more?: string | false) => [`${i + 1}`, p.name, p.plays, p.hurt, `${tenths(p.week)} points ${unit}`, `${p.games} games`, `${p.perGame.toFixed(1)} a game`, `ranked ${ordinal(p.rank)}`, more].filter(Boolean).join(", ");

interface DoorsProps extends Pick<TableProps, "seam" | "season" | "you" | "them" | "width" | "onPlayer" | "onTry" | "onPickup" | "onTeam"> {
  rows: number;
  tops: readonly [number, number];
  right: number;
  own: ComponentProps<typeof Animated.View>["style"];
  pickup: (p: SeasonPlayer) => Pickup | undefined;
  given: (p: SeasonPlayer) => boolean;
  got: (p: SeasonPlayer) => boolean;
  unit: string;
}

/**
 * What is pressed. On your roster a row opens the player, and the one to replace has a button beside the press, never
 * over it: iOS leaves out of its screen reader what lies in a box with no height of its own. Beside a team each half puts its player in the
 * trade that is tried. In the standings a row picks the team.
 */
function Doors({ seam, season, you, them, rows, tops, width, right, own, pickup, given, got, unit, onPlayer, onTry, onPickup, onTeam }: DoorsProps) {
  const side = useSide(seam);
  const look = ({ pressed }: { pressed: boolean }): ViewStyle => ({ height: ROW, backgroundColor: pressed ? "rgba(128,128,128,0.22)" : "transparent" });
  if (side === 2) {
    const team = (t: SeasonTeam) => (
      <Pressable key={t.id} accessible accessibilityRole="button" accessibilityLabel={[t.place && ordinal(t.place), t.name, t.mine && "your team", t.record, `${whole(t.week)} points ${unit}`].filter(Boolean).join(", ")} accessibilityHint={t.mine ? "Opens your roster" : "Sets it beside your team"} onPress={() => onTeam(t.id)} style={(s) => [look(s), { width }]} />
    );
    return (
      <View style={[LAID, { width, paddingTop: HEADS }]}>
        {season.teams.slice(0, season.cut).map(team)}
        {season.teams.length > season.cut ? <View accessible accessibilityLabel={`The first ${season.cut} make the playoffs`} style={{ height: CUT, width }} /> : null}
        {season.teams.slice(season.cut).map(team)}
        <Pressable accessible accessibilityRole="button" accessibilityLabel={`League average, ${whole(season.average)} points ${unit}`} accessibilityHint="Sets it beside your team" onPress={() => onTeam(null)} style={(s) => [look(s), { width }]} />
      </View>
    );
  }
  const door = (p: SeasonPlayer | undefined, i: number, half: "give" | "get") => {
    if (!p) return <View style={{ flex: 1, height: ROW }} />;
    const trying = side === 1 && them != null;
    const on = half === "give" ? given(p) : got(p);
    const press = trying ? (p.espnId != null ? () => onTry(half, p) : undefined) : onPlayer(p);
    return <Pressable accessible accessibilityRole={press ? "button" : undefined} accessibilityState={trying ? { selected: on } : undefined} accessibilityLabel={sayOf(p, i, unit)} accessibilityHint={trying ? (on ? "Takes him out of the trade" : "Tries a trade with him") : undefined} disabled={!press} onPress={press} style={(s) => [look(s), { flex: 1 }]} />;
  };
  return (
    <View pointerEvents="box-none" style={[LAID, { width }]}>
      <Column
        count={rows}
        of={(i) => {
          const p = you.players[i];
          const it = side === 0 && p ? pickup(p) : undefined;
          return (
            <View style={{ flexDirection: "row", height: ROW }}>
              {door(p, i, "give")}
              {side === 1 && them ? door(them.players[i], i, "get") : null}
              {it ? <Animated.View pointerEvents="box-none" style={[{ height: ROW, justifyContent: "center", paddingRight: right }, own]}><Add of={it} unit={gainUnit(season.unit)} onPress={() => onPickup(it)} /></Animated.View> : null}
            </View>
          );
        }}
      />
      <View accessible accessibilityLabel={side ? `Total, ${tenths(you.week)} to ${tenths(them?.week ?? season.average)}` : `Total, ${tenths(you.week)} points ${unit}`} pointerEvents="none" style={{ position: "absolute", left: 0, top: HEADS + tops[side ? 1 : 0] * ROW, width, height: SUM }} />
    </View>
  );
}

/** One press for the player a free agent would do better than. */
function Add({ of: { add, gain }, unit, onPress }: { of: Pickup; unit: string; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const name = printedName(add.name).short;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Add ${name}, ${change(gain)} ${unit}`} accessibilityHint="Opens Week's free agents" onPress={onPress} hitSlop={{ top: 6, bottom: 6, left: 6 }} style={({ pressed }) => ({ height: 31, paddingHorizontal: 11, justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: you.bg, opacity: pressed ? 0.7 : 1 })}>
      <T size={14} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.2, color: you.ink }}>Add {name} {change(gain)}</T>
    </Pressable>
  );
}
