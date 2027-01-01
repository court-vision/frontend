import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { ImpactFeedbackStyle, impactAsync, selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { gainText } from "@cv/core/desks/week/categories";
import { pts, signed } from "@cv/core/desks/week/format";
import { gainSign } from "@cv/core/desks/week/market";
import { fixesOf, scoreSay, sideSpots, tradesOf, versus, yourSpots, type Fix, type Spot, type Versus } from "@cv/core/desks/week/spots";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { PrintedName } from "@cv/core/lib/names";
import { pinTitle, pinsByDay } from "@cv/core/lib/steering";
import { samePlace, withTrade } from "@cv/core/lib/week-desk";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Icon, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { SetToRun } from "./SetToRun";
import { CHIP, DRAWN, EDGE, FACE, Game, HEADS, IN, ROW, SUM, Slot, Table, starters, topOf } from "./Table";
import type { WeekModel } from "./model";
import { useDragScroll, type Scroller } from "./scroller";
import { BAND, useSide, type Seam } from "./seam";

/** From where he is let go of into a row. */
const SETTLE = { duration: 180, dampingRatio: 0.85 };
/** Sideways he comes along less the further the finger goes, and never this far: to the left are the spot's name and the end of the screen. */
const [LEFT, RIGHT] = [30, 120];

interface LineupsProps {
  model: WeekModel;
  desk: DeskView;
  grid: WeekGrid;
  day: number;
  width: number;
  /** The day by name, over the table. */
  word: string;
  seam: Seam;
  /** Room for the edge of the other side's; none without an opponent. */
  peek: number;
  scroller: Scroller;
  /** One of yours is pressed. */
  onPlayer: (player: number) => void;
  onAdd: () => void;
}

/** A trade on the table that isn't in the server's answer: under the finger, or let go of and on its way. */
interface Shown {
  day: number;
  from: string;
  to: string;
}
/** Let go of: it stands while what is staged on its day is what it was (`samePlace`). */
type Going = Shown & { on: string };

/** Who is picked up, and out of which row: in hand, then on his way `to` a row, and `laid` there while what was in hand fades. */
interface Held {
  turn: number;
  player: number;
  row: string;
  to?: string;
  laid?: boolean;
}

/**
 * The day's lineups. On your roster a finger that goes sideways picks a player's row up and has it until it lets go. Over
 * a row that would take him the two trade places at once, and letting go there stages that; anywhere else he goes back to
 * his own. Only a press opens his options.
 */
export function Lineups({ model, desk, grid, day, width, word, seam, peek, scroller, onPlayer, onAdd }: LineupsProps) {
  const { you: mine, page, theirs: quiet } = useGrounds();
  const { does } = useSport();
  const { beside, tray } = model;
  const duel = desk.matchup?.days[day] ?? null;
  const byStats = desk.source.format === "categories";
  const side = useSide(seam);
  const { slots } = grid.lineups;
  const [held, setHeld] = useState<Held | null>(null);
  // The same two as they are now: a quick finger is ahead of what was last drawn
  const inHand = useRef<Held | null>(null);
  const aim = useRef<string | null>(null);
  const turns = useRef(0);
  const [over, setOver] = useState<string | null>(null);
  const [sent, setSent] = useState<Going[]>([]);
  const going = sent.find((g) => g.day === day);

  const spots = useMemo(() => yourSpots(grid, day, duel), [grid, day, duel]);
  const theirs = useMemo(() => (duel ? sideSpots(duel, "opp", grid.days[day]?.date ?? null) : []), [duel, grid.days, day]);
  const trades = useMemo(() => (held && !held.to ? tradesOf(desk, grid, day, held.player) : null), [held, desk, grid, day]);
  const onto = over != null ? trades?.get(over) : undefined;
  const shown: Shown | null = onto ? { day, from: onto.from, to: onto.to } : going?.on === samePlace(desk.choices.staged[day]) ? going : null;
  const [from, to] = [shown?.from, shown?.to];
  const drawn = useMemo(() => (from && to ? yourSpots(withTrade(grid, day, from, to), day, duel) : spots), [from, to, grid, day, duel, spots]);
  const rows = useMemo(() => versus(drawn, theirs), [drawn, theirs]);
  const active = starters(rows);

  const pins = useMemo(() => pinsByDay(beside.holds, grid.days.map((d) => d.date))[day], [beside.holds, grid.days, day]);
  const fixes = useMemo(() => fixesOf(desk, day, spots, slots), [desk, day, spots, slots]);
  const nameOf = (id: number) => spots.find((s) => s.player?.id === id)?.player;

  // ---- the slide ----
  const count = rows.length;
  const start = useSharedValue(0);
  const slide = useSharedValue(0);
  // Where his row is on the table, and how far down it the finger has him
  const own = useSharedValue({ top: 0, grab: 0 });
  const finger = useDragScroll(scroller, BAND);
  // Where he is in it: up and down he goes exactly as the finger does, only not under the band over the table
  const hand = useDerivedValue(() => ({ x: slide.value, y: Math.max(Math.min(own.value.top, finger.edge.value), finger.y.value - own.value.grab) }));
  const lift = useLatestCallback((row: number) => {
    const { key, you } = rows[row] ?? {};
    // One at a time on a day: the last one there is still on its way
    if (!key || !you?.player || going) return;
    void impactAsync(ImpactFeedbackStyle.Medium);
    inHand.current = { turn: ++turns.current, player: you.player.id, row: key };
    aim.current = null;
    setHeld(inHand.current);
  });
  // Called as he is in the row, and again as what was in hand is gone. By then somebody else may be picked up
  const land = useLatestCallback((turn: number) => setHeld((h) => (h?.turn !== turn ? h : h.laid ? null : { ...h, laid: true })));
  /** Whom the player in hand would trade places with on this row. */
  const tradeAt = (row: string, player: number) => (trades ?? tradesOf(desk, grid, day, player)).get(row);
  const pass = useLatestCallback((row: number) => {
    const his = inHand.current;
    if (!his) return;
    const key = rows[row]?.key;
    const to = key && tradeAt(key, his.player) ? key : null;
    if (to === aim.current) return;
    aim.current = to;
    if (to != null) void selectionAsync();
    setOver(to);
  });
  const down = useLatestCallback((row: number, off: boolean) => {
    const his = inHand.current;
    if (!his) return;
    if (!off) pass(row);
    const to = off ? null : aim.current;
    const trade = to == null ? undefined : tradeAt(to, his.player);
    inHand.current = null;
    aim.current = null;
    setHeld({ ...his, to: trade ? to! : his.row });
    setOver(null);
    if (!trade) return;
    const it: Going = { day, from: trade.from, to: trade.to, on: samePlace(desk.choices.staged[day]) };
    setSent((all) => [...all, it]);
    void impactAsync(ImpactFeedbackStyle.Light);
    void tray.press({ do: "move", day, moves: trade.place.target.moves }).finally(() => setSent((all) => all.filter((g) => g !== it)));
  });
  /** The row at this height of the table; -1 over what is none: the stats' names, the total, past either end. */
  const rowAt = (high: number) => {
    "worklet";
    const y = high - HEADS;
    const under = y - active * ROW - SUM;
    const row = y < active * ROW ? Math.floor(y / ROW) : under < 0 ? -1 : active + Math.floor(under / ROW);
    return row < 0 || row >= count ? -1 : row;
  };
  const rowUnder = useDerivedValue(() => (finger.on.value && finger.y.value > finger.edge.value ? rowAt(finger.y.value) : -1));
  useAnimatedReaction(
    () => rowUnder.value,
    (row, last) => {
      if (row !== last && finger.on.value) scheduleOnRN(pass, row);
    }
  );
  const pan = usePanGesture({
    enabled: side === 0,
    // Soon in hand, and the page still scrolls under a finger that goes more up or down than sideways
    activeOffsetX: [-7, 7],
    failOffsetY: [-8, 8],
    onActivate: (e) => {
      const row = rowAt(e.y);
      // Nobody is slid while the other side is on its way in
      if (row < 0 || seam.at.value > 0.02) return;
      const top = topOf(row, active);
      own.value = { top, grab: e.y - top };
      start.value = e.translationX;
      slide.value = 0;
      finger.take(e.absoluteY, e.y);
      scheduleOnRN(lift, row);
    },
    onUpdate: (e) => {
      if (!finger.on.value) return;
      const by = e.translationX - start.value;
      slide.value = by / (1 + (by < 0 ? -by / LEFT : by / RIGHT));
      finger.move(e.absoluteY);
    },
    onDeactivate: (e) => {
      if (!finger.on.value) return;
      const row = rowUnder.value;
      finger.drop();
      scheduleOnRN(down, row, e.canceled);
    },
  });
  // The row that stands empty for him: his own, the one he is held over, the one he goes to
  const vacant = held && !held.laid ? (held.to ?? (onto ? over : held.row)) : null;

  // ---- the rows ----
  const shielded = ({ you }: Versus) => !!you?.player && beside.protectedIds.has(you.player.id);
  const pinned = ({ you }: Versus) => (you?.player && pins?.get(you.player.id)) ?? null;
  /** The row he was slid from, while he lies on another. */
  const left = (key: string) => onto != null && key === held?.row;
  const end = ({ key }: Versus) => {
    if (key === vacant) return null;
    const [trade, fix] = [trades?.get(key), shown || vacant ? undefined : fixes.get(key)];
    if (trade && !left(key)) return <Worth gain={trade.place.target.gain} byStats={byStats} />;
    return fix ? <FixIt fix={fix} who={nameOf(fix.comesIn) ?? undefined} byStats={byStats} onPress={() => void tray.press({ do: "move", day, moves: fix.target.moves })} /> : undefined;
  };
  const who = held && drawn.find((s) => s.player?.id === held.player);
  const under = vacant ? rows.findIndex((r) => r.key === vacant) : -1;
  return (
    <GestureDetector gesture={pan}>
      {/* Over what is under the table: a row in hand goes there too */}
      <View collapsable={false} style={{ zIndex: 1 }}>
        <Table
          seam={seam}
          rows={rows}
          duel={duel}
          days={[grid.you[day] ?? null, grid.opp[day] ?? null]}
          byStats={byStats}
          kind={grid.days[day]?.kind ?? "future"}
          width={width}
          word={word}
          peek={peek}
          mark={(r) => (shielded(r) || pinned(r) ? <>{shielded(r) ? <Icon name="shield.fill" size={10} color={page.ink2} /> : null}{pinned(r) ? <Icon name="pin.fill" size={10} color={page.ink2} /> : null}</> : null)}
          says={(r) => [shielded(r) && "protected", pinned(r) && pinTitle(pinned(r)!)]}
          end={end}
          faint={({ key }) => trades != null && !trades.get(key) && !left(key)}
          away={held?.row ?? null}
          onYours={({ you }) => (you?.player ? () => onPlayer(you.player!.id) : you?.group === "active" && model.market ? onAdd : undefined)}
          onTheirs={({ opp }) => (opp?.player?.nbaId != null && does.scout ? () => openPlayer(opp.player!.nbaId!) : undefined)}
        >
          {under >= 0 ? (
            <View pointerEvents="none" style={{ position: "absolute", left: 0, top: topOf(under, active), width: width - peek, height: ROW - 1, justifyContent: "center", paddingLeft: IN, backgroundColor: vacant === held?.row ? quiet.bg : mix(mine.bg, page.bg, 0.2) }}>
              <Slot soft={rows[under]!.group !== "active"} on={vacant !== held?.row}>{rows[under]!.slot}</Slot>
            </View>
          ) : null}
        </Table>
        {held ? <Slab key={held.turn} held={held} who={who ?? null} gain={onto?.place.target.gain ?? null} byStats={byStats} hand={hand} high={topOf(rows.findIndex((r) => r.key === (held.to ?? held.row)), active)} width={width - peek} k={width / DRAWN} onLand={land} /> : null}
      </View>
    </GestureDetector>
  );
}

/** Under your roster: what else there is to do with the day's lineup, and what is set to run. */
export function Doing({ model, desk, grid, day, word, onAdd }: Pick<LineupsProps, "model" | "desk" | "grid" | "day" | "word" | "onAdd">) {
  const { words, does } = useSport();
  const { beside, tray } = model;
  const open = grid.lineups.editable[day] && grid.days[day]?.kind !== "past";
  const weekly = grid.days.length > 1;
  return (
    <>
      {open ? (
        <>
          {does.market && model.market ? <Do icon="plus" label="Add a player" onPress={onAdd} /> : null}
          <Do icon="wand.and.stars" label={`Set the best lineup for ${day === desk.source.todayIndex ? words.now.toLowerCase() : word}`} onPress={() => void tray.autoslot([day], "This lineup already starts everyone who plays.")} />
          {weekly && grid.lineups.editable.filter(Boolean).length > 1 ? (
            <Do icon="calendar" label={`Set the best lineup for every ${words.spans[0].toLowerCase()} left`} onPress={() => void tray.autoslot(grid.days.filter((d) => d.kind !== "past" && grid.lineups.editable[d.index]).map((d) => d.index), "Every lineup left already starts everyone who plays.")} />
          ) : null}
        </>
      ) : null}
      <SetToRun desk={desk} grid={grid} day={day} beside={beside} />
    </>
  );
}

/** A row that is picked up, all but its spot: where the finger has it (`hand`), and once it is let go of on its way into the row at `high`. */
function Slab({ held: { turn, to, laid }, who, gain, byStats, hand, high, width, k, onLand }: { held: Held; who: Spot | null; gain: number | null; byStats: boolean; hand: SharedValue<{ x: number; y: number }>; high: number; width: number; k: number; onLand: (turn: number) => void }) {
  const { c } = useTheme();
  const { you: mine } = useGrounds();
  const [raised, gone, seen] = [useSharedValue(0), useSharedValue(0), useSharedValue(1)];
  // Kept as it was let go of: the next one may be in the same hand before this one is down
  const way = useSharedValue<{ x: number; y: number; to: number } | null>(null);
  useEffect(() => {
    raised.value = withTiming(1, { duration: 130 });
  }, [raised]);
  useEffect(() => {
    if (!to) return;
    way.value = { ...hand.value, to: high };
    gone.value = withSpring(1, SETTLE, () => scheduleOnRN(onLand, turn));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- he goes once, to where that row is then
  }, [to]);
  useEffect(() => {
    if (laid) seen.value = withTiming(0, { duration: 130 }, () => scheduleOnRN(onLand, turn));
  }, [laid, seen, onLand, turn]);
  const at = useDerivedValue(() => {
    const [{ x, y }, p] = [way.value ?? hand.value, gone.value];
    return { x: x * (1 - p), y: y + ((way.value?.to ?? y) - y) * p, up: raised.value * (1 - Math.min(1, p)) };
  });
  const moved = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateX: at.value.x }, { translateY: at.value.y }, { scale: 1 + 0.02 * at.value.up }] }));
  const shade = useAnimatedStyle(() => ({ opacity: at.value.up }));
  // To the right the row leaves the screen, and the number on it doesn't
  const stays = useAnimatedStyle(() => ({ transform: [{ translateX: -Math.max(0, at.value.x) }] }));
  const soon = who?.state === "upcoming";
  const fill = { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, borderRadius: 7 * c.round } as const;
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ position: "absolute", left: IN + CHIP, top: 0, width: width - IN - CHIP, height: ROW - 1, flexDirection: "row", alignItems: "center", paddingRight: EDGE * k }, moved]}>
      <Animated.View style={[{ ...fill, boxShadow: "0px 7px 18px rgba(0,0,0,0.42)" }, shade]} />
      {/* The edge is for over the total, which has the same ground */}
      <View style={{ ...fill, backgroundColor: mine.bg, borderWidth: 1, borderColor: mix(mine.ink, mine.bg, 0.26) }} />
      {who?.player ? (
        <>
          <Bust id={who.player.nbaId} name={who.player.name} width={FACE * k} height={ROW - 4} faded={who.state === "out"} />
          <View style={{ flex: 1, marginLeft: 1 }}>
            <Name of={who.player} size={13.5} face="semi" grows={1.05} style={{ letterSpacing: -0.3, color: mine.ink }} />
            <Game spot={who} ground={mine} />
          </View>
          <Animated.View style={stays}>
            {gain != null ? (
              <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -1, color: gainSign(gain) === "down" ? mine.out : mine.ink }}>{signed(gain)}{byStats ? <T size={12} face="medium" grows={1.05} style={{ letterSpacing: 0, color: mine.ink2 }}> value</T> : null}</T>
            ) : byStats ? null : (
              <T size={17} face={soon ? "monoMed" : "monoSemi"} lines={1} grows={1} style={{ letterSpacing: -1, color: soon ? mine.ink2 : mine.ink }}>{soon ? pts(who.points) : scoreSay(who, pts)}</T>
            )}
          </Animated.View>
        </>
      ) : null}
    </Animated.View>
  );
}

/** What letting go of him here would add to the week: in a category league it says that this is value, not points. */
function Worth({ gain, byStats }: { gain: number; byStats: boolean }) {
  const { c } = useTheme();
  const sign = gainSign(gain);
  const ink = sign === "up" ? c.up : sign === "down" ? c.down : c.text2;
  return (
    <View pointerEvents="none" style={{ height: 27, paddingHorizontal: 8, justifyContent: "center", borderRadius: 6 * c.round, backgroundColor: sign === "up" ? alpha(c.up, 0.17) : "transparent" }}>
      <T size={15} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -0.7, color: ink }}>{signed(gain)}{byStats ? <T size={12} face="medium" grows={1.05} style={{ letterSpacing: 0, color: ink }}> value</T> : null}</T>
    </View>
  );
}

/** One press for a spot that will score nothing: who would start there. */
function FixIt({ fix, who = { short: "him", last: "him" }, byStats, onPress }: { fix: Fix; who?: PrintedName; byStats: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Start ${who.short}, ${gainText(fix.target.gain, byStats)} to your week`} onPress={onPress} hitSlop={{ top: 6, bottom: 6, left: 6 }} style={({ pressed }) => ({ height: 31, paddingHorizontal: 11, justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: you.bg, opacity: pressed ? 0.7 : 1 })}>
      <Name of={who} lead="Start" size={14} face="semi" grows={1.05} style={{ letterSpacing: -0.2, color: you.ink }} />
    </Pressable>
  );
}

/** A row under the table that does something to the lineup. */
function Do({ icon, label, onPress }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void }) {
  const { page } = useGrounds();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 10, paddingRight: 14, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 26, alignItems: "center" }}><Icon name={icon} size={17} color={page.ink} /></View>
      <T size={15} face="semi" lines={1} grows={1.2} fits={0.8} style={{ flex: 1, color: page.ink }}>{label}</T>
    </Pressable>
  );
}
