import { useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { ImpactFeedbackStyle, impactAsync, selectionAsync } from "expo-haptics";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { gainText } from "@cv/core/desks/week/categories";
import { signed } from "@cv/core/desks/week/format";
import { gainSign } from "@cv/core/desks/week/market";
import { fixesOf, sideSpots, tradesOf, versus, yourSpots, type Fix, type Versus } from "@cv/core/desks/week/spots";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { PrintedName } from "@cv/core/lib/names";
import { pinTitle, pinsByDay } from "@cv/core/lib/steering";
import { samePlace, withTrade } from "@cv/core/lib/week-desk";
import type { DeskView, WeekGrid } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Icon, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { SetToRun } from "./SetToRun";
import { Game, HEADS, ROW, SUM, Slot, Table, starters, topOf } from "./Table";
import type { WeekModel } from "./model";
import { useDragScroll, type Scroller } from "./scroller";
import { useSide, type Seam } from "./seam";

/** Where the slab starts: beside the spot's name, which stays. */
const [IN, SETTLE] = [34, { duration: 230, dampingRatio: 0.85 }];
/** Slid this far and let go of on nobody, his options open; less than that puts him back. */
const SLID = 22;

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
 * The day's lineups. On your roster a row slides under a finger: over a row that would take him the two trade places at
 * once, and letting go there stages that. Let go of anywhere else, or only pressed, his options open.
 */
export function Lineups({ model, desk, grid, day, width, word, seam, peek, scroller, onPlayer, onAdd }: LineupsProps) {
  const { you: mine, page, them } = useGrounds();
  const { does } = useSport();
  const { beside, tray } = model;
  const duel = desk.matchup?.days[day] ?? null;
  const byStats = desk.source.format === "categories";
  const side = useSide(seam);
  const { slots } = grid.lineups;
  const [held, setHeld] = useState<{ player: number; row: string } | null>(null);
  // The same two as they are now: a quick finger is ahead of what was last drawn
  const inHand = useRef<typeof held>(null);
  const aim = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [sent, setSent] = useState<Going[]>([]);
  const going = sent.find((g) => g.day === day);

  const spots = useMemo(() => yourSpots(grid, day, duel), [grid, day, duel]);
  const theirs = useMemo(() => (duel ? sideSpots(duel, "opp", grid.days[day]?.date ?? null) : []), [duel, grid.days, day]);
  const trades = useMemo(() => (held ? tradesOf(desk, grid, day, held.player) : null), [held, desk, grid, day]);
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
  const slide = useSharedValue(0);
  const top = useSharedValue(0);
  const up = useSharedValue(0);
  // 1 once it lies on a row that takes him: it is where it would stay
  const lies = useSharedValue(0);
  const start = useSharedValue(0);
  const finger = useDragScroll(scroller);
  const high = (key: string) => topOf(rows.findIndex((r) => r.key === key), active);
  const lift = useLatestCallback((row: number) => {
    const { key, you } = rows[row] ?? {};
    // One at a time on a day: the last one there is still on its way
    if (!key || !you?.player || going) return;
    top.value = high(key);
    up.value = 1;
    lies.value = 0;
    void impactAsync(ImpactFeedbackStyle.Medium);
    inHand.current = { player: you.player.id, row: key };
    aim.current = null;
    setHeld(inHand.current);
  });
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
    top.value = withSpring(high(to ?? his.row), SETTLE);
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
      const it: Going = { day, from: trade.from, to: trade.to, on: samePlace(desk.choices.staged[day]) };
      setSent((all) => [...all, it]);
      void impactAsync(ImpactFeedbackStyle.Light);
      void tray.press({ do: "move", day, moves: trade.place.target.moves }).finally(() => setSent((all) => all.filter((g) => g !== it)));
    } else {
      top.value = high(his.row);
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
    enabled: side === 0,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onActivate: (e) => {
      start.value = e.translationX;
      const row = rowAt(e.y);
      // Nobody is slid while the other side is on its way in
      if (row < 0 || seam.at.value > 0.02) return;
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
  const holds = held && (onto ? over : held.row);

  // ---- the rows ----
  const shielded = ({ you }: Versus) => !!you?.player && beside.protectedIds.has(you.player.id);
  const pinned = ({ you }: Versus) => (you?.player && pins?.get(you.player.id)) ?? null;
  /** The row he was slid from, while he lies on another. */
  const left = (key: string) => onto != null && key === held?.row;
  const end = ({ key }: Versus) => {
    if (key === holds) return null;
    const [trade, fix] = [trades?.get(key), shown || held ? undefined : fixes.get(key)];
    if (trade && !left(key)) return <Worth gain={trade.place.target.gain} byStats={byStats} />;
    return fix ? <FixIt fix={fix} who={nameOf(fix.comesIn) ?? undefined} byStats={byStats} onPress={() => void tray.press({ do: "move", day, moves: fix.target.moves })} /> : undefined;
  };
  const who = held && drawn.find((s) => s.player?.id === held.player);
  const under = holds != null ? rows.findIndex((r) => r.key === holds) : -1;
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false}>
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
          faint={({ key }) => held != null && !trades?.get(key) && !left(key)}
          away={held?.row ?? null}
          onYours={({ you }) => (you?.player ? () => onPlayer(you.player!.id) : you?.group === "active" && model.market ? onAdd : undefined)}
          onTheirs={({ opp }) => (opp?.player?.nbaId != null && does.scout ? () => openPlayer(opp.player!.nbaId!) : undefined)}
        >
          {under >= 0 ? (
            <View pointerEvents="none" style={{ position: "absolute", left: 0, top: topOf(under, active), width: width - peek, height: ROW, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 5, backgroundColor: them.bg }}>
              <Slot soft={rows[under]!.group !== "active"} on={!!onto} ground={them}>{rows[under]!.slot}</Slot>
              {onto ? null : <T size={15} face="semi" grows={1.05} style={{ color: them.ink }}>Options</T>}
            </View>
          ) : null}
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: IN, top: 0, width: width - IN - peek, height: ROW - 1, flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: 12, gap: 4, backgroundColor: mine.bg }, slab]}>
            {who?.player ? (
              <>
                <Bust id={who.player.nbaId} name={who.player.name} width={38} height={ROW - 3} faded={who.state === "out"} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Name of={who.player} size={15} face="semi" grows={1.05} style={{ letterSpacing: -0.3, color: mine.ink }} />
                  <Game spot={who} ground={mine} />
                </View>
                {onto ? <T size={17} face="monoSemi" lines={1} grows={1.05} style={{ letterSpacing: -0.8, color: gainSign(onto.place.target.gain) === "down" ? mine.out : mine.ink }}>{signed(onto.place.target.gain)}</T> : null}
              </>
            ) : null}
          </Animated.View>
        </Table>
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
