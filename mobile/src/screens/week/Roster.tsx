import { useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { ImpactFeedbackStyle, impactAsync, selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { signed } from "@cv/core/desks/week/format";
import { gainSign } from "@cv/core/desks/week/market";
import { fixesOf, tradesOf, yourSpots, type Fix, type Spot } from "@cv/core/desks/week/spots";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { pinTitle, pinsByDay } from "@cv/core/lib/steering";
import { samePlace, withTrade } from "@cv/core/lib/week-desk";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { Bust, Icon, T } from "~/ui/bits";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { SetToRun } from "./SetToRun";
import { Game, HEADS, Heads, ROW, Row, SUM, Slot, Total, starters } from "./Table";
import type { WeekModel } from "./model";
import { useDragScroll, type Scroller } from "./scroller";

/** Where the slab starts: beside the spot's name, which stays. */
const [IN, SETTLE] = [34, { duration: 230, dampingRatio: 0.85 }];
/** Slid this far and let go of on nobody, his options open; less than that puts him back. */
const SLID = 22;

interface RosterProps {
  model: WeekModel;
  desk: DeskView;
  grid: WeekGrid;
  day: number;
  width: number;
  /** The day by name, over the table. */
  word: string;
  /** Room at the right for the edge of the matchup's sheet. */
  right: number;
  scroller: Scroller;
  /** One of yours is pressed, or slid and let go of. */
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

/**
 * Your lineup of a day. A row slides under a finger: over a row that would take him the two trade places at once, and
 * letting go there stages that. Let go of anywhere else, or only pressed, his options open.
 */
export function Roster({ model, desk, grid, day, width, word, right, scroller, onPlayer, onAdd }: RosterProps) {
  const { you: mine, page, them } = useGrounds();
  const { words, does } = useSport();
  const { beside, tray } = model;
  const { slots } = grid.lineups;
  const [held, setHeld] = useState<{ player: number; row: number } | null>(null);
  // The same two as they are now: a quick finger is ahead of what was last drawn
  const inHand = useRef<typeof held>(null);
  const aim = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [going, setGoing] = useState<Going | null>(null);

  const spots = useMemo(() => yourSpots(grid, day), [grid, day]);
  const active = starters(spots);
  const trades = useMemo(() => (held ? tradesOf(desk, grid, day, held.player) : null), [held, desk, grid, day]);
  const onto = over != null ? trades?.get(slots[over]!.key) : undefined;
  const shown: Shown | null = onto ? { day, from: onto.from, to: onto.to } : going?.day === day && going.on === samePlace(desk.choices.staged[day]) ? going : null;
  const [from, to] = [shown?.from, shown?.to];
  const drawn = useMemo(() => (from && to ? yourSpots(withTrade(grid, day, from, to), day) : spots), [from, to, grid, day, spots]);

  const pins = useMemo(() => pinsByDay(beside.holds, grid.days.map((d) => d.date))[day], [beside.holds, grid.days, day]);
  const fixes = useMemo(() => fixesOf(desk, day, spots, slots), [desk, day, spots, slots]);
  const nameOf = (id: number) => spots.find((s) => s.player?.id === id)?.player;

  // ---- the slide ----
  const count = spots.length;
  const topOf = (row: number) => HEADS + row * ROW + (row >= active ? SUM : 0);
  const slide = useSharedValue(0);
  const top = useSharedValue(0);
  const up = useSharedValue(0);
  // 1 once it lies on a row that takes him: it is where it would stay
  const lies = useSharedValue(0);
  const start = useSharedValue(0);
  const finger = useDragScroll(scroller);
  const lift = useLatestCallback((row: number) => {
    const player = spots[row]?.player;
    if (!player || going) return;
    top.value = topOf(row);
    up.value = 1;
    lies.value = 0;
    void impactAsync(ImpactFeedbackStyle.Medium);
    inHand.current = { player: player.id, row };
    aim.current = null;
    setHeld(inHand.current);
  });
  /** Whom the player in hand would trade places with on this row. */
  const tradeAt = (row: number, player: number) => (trades ?? tradesOf(desk, grid, day, player))?.get(slots[row]?.key ?? "");
  const pass = useLatestCallback((row: number) => {
    const his = inHand.current;
    if (!his) return;
    const to = tradeAt(row, his.player) ? row : null;
    if (to === aim.current) return;
    aim.current = to;
    if (to != null) void selectionAsync();
    top.value = withSpring(topOf(to ?? his.row), SETTLE);
    lies.value = withSpring(to != null ? 1 : 0, SETTLE);
    setOver(to);
  });
  const down = useLatestCallback((row: number, slid: number, off: boolean) => {
    const his = inHand.current;
    if (!his) return;
    if (!off) pass(row);
    const trade = off || aim.current == null ? undefined : tradeAt(aim.current, his.player);
    inHand.current = null;
    aim.current = null;
    slide.value = withTiming(0, { duration: 160 });
    up.value = withTiming(0, { duration: 200 });
    if (trade) {
      setGoing({ day, from: trade.from, to: trade.to, on: samePlace(desk.choices.staged[day]) });
      void impactAsync(ImpactFeedbackStyle.Light);
      void tray.press({ do: "move", day, moves: trade.place.target.moves }).finally(() => setGoing(null));
    } else {
      top.value = topOf(his.row);
      if (!off && Math.abs(slid) > SLID) onPlayer(his.player);
    }
    setHeld(null);
    setOver(null);
  });
  /** The row at this height of the table; -1 over what is none: the stats' names, the total, past either end. */
  const rowAt = (high: number) => {
    "worklet";
    const y = high - HEADS;
    const under = y - active * ROW - SUM;
    const row = y < active * ROW ? Math.floor(y / ROW) : under < 0 ? -1 : active + Math.floor(under / ROW);
    return row < 0 || row >= count ? -1 : row;
  };
  const rowUnder = useDerivedValue(() => (finger.on.value ? rowAt(finger.y.value) : -1));
  useAnimatedReaction(
    () => rowUnder.value,
    (row, last) => {
      if (row !== last && finger.on.value) scheduleOnRN(pass, row);
    }
  );
  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onActivate: (e) => {
      start.value = e.translationX;
      const row = rowAt(e.y);
      if (row < 0) return;
      finger.take(e.absoluteY, e.y);
      scheduleOnRN(lift, row);
    },
    onUpdate: (e) => {
      if (!finger.on.value) return;
      slide.value = e.translationX - start.value;
      finger.move(e.absoluteY);
    },
    onDeactivate: (e) => {
      if (!finger.on.value) return;
      const row = rowAt(finger.y.value);
      finger.drop();
      scheduleOnRN(down, row, e.translationX - start.value, e.canceled);
    },
  });
  const slab = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateY: top.value }, { translateX: slide.value * (1 - lies.value) }] }));
  const holds = held && (onto ? over! : held.row);

  // ---- the rows ----
  const row = (spot: Spot, i: number) => {
    const { player: p } = spot;
    const pin = (p && pins?.get(p.id)) ?? null;
    const shielded = !!p && beside.protectedIds.has(p.id);
    const fix = shown ? undefined : fixes.get(spot.key);
    const trade = trades?.get(spot.key);
    if (i === holds) {
      return (
        <View key={spot.key} style={{ height: ROW, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 5, backgroundColor: them.bg }}>
          <Slot soft={spot.group !== "active"} on={!!onto} ground={them}>{spot.slot}</Slot>
          {onto ? null : <T size={15} face="semi" grows={1.05} style={{ color: them.ink }}>Options</T>}
        </View>
      );
    }
    return (
      <View key={spot.key} style={{ opacity: held && !trade && !(onto && i === held.row) ? 0.32 : 1 }}>
        <Row
          spot={spot}
          width={width}
          ground={page}
          right={right}
          onPress={p ? () => onPlayer(p.id) : spot.group === "active" && model.market ? onAdd : undefined}
          mark={shielded || pin ? <>{shielded ? <Icon name="shield.fill" size={10} color={page.ink2} /> : null}{pin ? <Icon name="pin.fill" size={10} color={page.ink2} /> : null}</> : undefined}
          says={[shielded && "protected", pin && pinTitle(pin)]}
          end={trade && !(onto && i === held?.row) ? <Worth gain={trade.place.target.gain} /> : fix && !held ? <FixIt fix={fix} name={nameOf(fix.comesIn)?.short ?? "him"} onPress={() => void tray.press({ do: "move", day, moves: fix.target.moves })} /> : undefined}
        />
      </View>
    );
  };
  const who = held && drawn.find((s) => s.player?.id === held.player);
  const sum = desk.matchup?.days[day] ?? null;
  const total = grid.you[day];
  const kind = grid.days[day]?.kind;
  const open = grid.lineups.editable[day] && kind !== "past";
  const weekly = grid.days.length > 1;
  return (
    <View style={{ width }}>
      <GestureDetector gesture={pan}>
        <View collapsable={false}>
          <Heads width={width} word={word} ground={page} right={right} />
          {drawn.slice(0, active).map(row)}
          <Total day={sum} side={sum?.you ?? null} points={(kind === "future" ? total?.projected : total?.actual) ?? null} width={width} ground={mine} right={right} />
          {drawn.slice(active).map((s, i) => row(s, active + i))}
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: IN, top: 0, width: width - IN - right, height: ROW - 1, flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: 12, gap: 4, backgroundColor: mine.bg }, slab]}>
            {who?.player ? (
              <>
                <Bust id={who.player.nbaId} name={who.player.name} width={38} height={ROW - 3} faded={who.state === "out"} />
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={15} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.3, color: mine.ink }}>{who.player.name}</T>
                  <Game spot={who} ground={mine} />
                </View>
                {onto ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -0.8, color: gainSign(onto.place.target.gain) === "down" ? mine.out : mine.ink }}>{signed(onto.place.target.gain)}</T> : null}
              </>
            ) : null}
          </Animated.View>
        </View>
      </GestureDetector>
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
    </View>
  );
}

/** What letting go of him here would add to the week. */
function Worth({ gain }: { gain: number }) {
  const { c } = useTheme();
  const sign = gainSign(gain);
  const ink = sign === "up" ? c.up : sign === "down" ? c.down : c.text2;
  return (
    <View pointerEvents="none" style={{ height: 27, paddingHorizontal: 8, justifyContent: "center", borderRadius: 6 * c.round, backgroundColor: sign === "up" ? alpha(c.up, 0.17) : "transparent" }}>
      <T size={15} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -0.7, color: ink }}>{signed(gain)}</T>
    </View>
  );
}

/** One press for a spot that will score nothing: who would start there. */
function FixIt({ fix, name, onPress }: { fix: Fix; name: string; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Start ${name}, ${signed(fix.target.gain)} to your week`} onPress={onPress} hitSlop={{ top: 6, bottom: 6, left: 6 }} style={({ pressed }) => ({ height: 31, paddingHorizontal: 11, justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: you.bg, opacity: pressed ? 0.7 : 1 })}>
      <T size={14} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.2, color: you.ink }}>Start {name}</T>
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
