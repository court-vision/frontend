import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FlatList, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { WALL_ROUNDS, cellSay, type Wall, type WallCell } from "@cv/core/desks/draft/wall";
import { Bust, T } from "~/ui/bits";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";

/** A round's height, a seat's name over its column, and the same with its grade. */
export const [ROUND, SEATS, GRADED] = [44, 20, 40];
export type Tone = "up" | "down" | null;

export interface WallScroll {
  list: React.RefObject<FlatList<WallCell[]> | null>;
  /** The first round in view. */
  first: number;
  /** Scrolled back from the newest rounds. */
  away: boolean;
  toEnd: () => void;
  begin: () => void;
  move: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  rest: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  release: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

const roundAt = (e: NativeSyntheticEvent<NativeScrollEvent>) => Math.round(e.nativeEvent.contentOffset.y / ROUND) + 1;

/**
 * Three rounds are in view. They stay at the newest one as the draft goes on; scrolled back, they stay where they are.
 * `follows` is off for a draft that is over, which is read from its first round.
 */
export function useWallScroll(rounds: number, follows: boolean): WallScroll {
  const last = Math.max(1, rounds - WALL_ROUNDS + 1);
  const list = useRef<FlatList<WallCell[]>>(null);
  const [at, setAt] = useState<number | null>(follows ? null : 1);
  // Only what a finger scrolls says where it is: on its own way to the newest round it passes the others
  const held = useRef(false);
  const toEnd = useCallback(() => {
    held.current = false;
    setAt(null);
    list.current?.scrollToOffset({ offset: (last - 1) * ROUND, animated: true });
  }, [last]);
  const was = useRef(last);
  useEffect(() => {
    if (was.current === last) return;
    was.current = last;
    if (at === null) toEnd();
  }, [last, at, toEnd]);
  const move = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!held.current) return;
    const first = roundAt(e);
    setAt(follows && first >= last ? null : Math.min(last, Math.max(1, first)));
  };
  const rest = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    move(e);
    held.current = false;
  };
  return {
    list,
    first: at ?? last,
    away: follows && at !== null,
    toEnd,
    begin: () => {
      held.current = true;
    },
    move,
    rest,
    // Let go of where it already lies, it doesn't move on, and nothing else says that it rests
    release: (e) => {
      const { contentOffset, targetContentOffset } = e.nativeEvent;
      if (targetContentOffset && Math.abs(targetContentOffset.y - contentOffset.y) < 1) rest(e);
    },
  };
}

interface WallProps {
  wall: Wall;
  /** So many of its rounds are there to scroll through. */
  rounds: number;
  scroll: WallScroll;
  width: number;
  /** In the cell being picked: your clock. */
  now?: string | null;
  /** Over the seats. */
  heads: ReactNode;
  toneOf?: (overall: number) => Tone;
  /** In place of the position on your picks. */
  chipOf?: (cell: WallCell) => string | null;
  onCell: (cell: WallCell) => void;
}

/** The draft: a column for each seat, a row for each round, three of them in view, and always whole ones. */
export function WallBoard({ wall, rounds, scroll, width, now = null, heads, toneOf, chipOf, onCell }: WallProps) {
  const { you } = useGrounds();
  const each = width / wall.size;
  const open = useRef(onCell);
  useEffect(() => {
    open.current = onCell;
  });
  const press = useCallback((cell: WallCell) => open.current(cell), []);
  return (
    <View>
      {heads}
      <FlatList
        ref={scroll.list}
        testID="wall"
        data={wall.rows.slice(0, rounds)}
        extraData={now}
        keyExtractor={(row) => String(row[0]!.round)}
        style={{ height: ROUND * Math.min(WALL_ROUNDS, rounds), flexGrow: 0 }}
        initialScrollIndex={Math.max(0, scroll.first - 1)}
        initialNumToRender={WALL_ROUNDS + 1}
        windowSize={5}
        getItemLayout={(_, index) => ({ length: ROUND, offset: ROUND * index, index })}
        snapToInterval={ROUND}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        onScrollBeginDrag={scroll.begin}
        onScroll={scroll.move}
        onScrollEndDrag={scroll.release}
        onMomentumScrollEnd={scroll.rest}
        renderItem={({ item }) => <Round cells={item} each={each} now={now} toneOf={toneOf} chipOf={chipOf} onCell={press} />}
      />
      {/* Your column comes down to your handle */}
      <View style={{ height: 3, backgroundColor: you.bg }} />
    </View>
  );
}

/** One round of it. */
export function Round({ cells, each, now = null, toneOf, chipOf, onCell }: { cells: readonly WallCell[]; each: number; now?: string | null; toneOf?: WallProps["toneOf"]; chipOf?: WallProps["chipOf"]; onCell: ((cell: WallCell) => void) | null }) {
  return (
    <View style={{ flexDirection: "row", height: ROUND }}>
      {cells.map((cell) => (
        <Cell key={cell.overall} cell={cell} width={each} say={cell.state === "now" ? now : null} tone={toneOf?.(cell.overall) ?? null} chip={chipOf?.(cell) ?? null} onPress={onCell} />
      ))}
    </View>
  );
}

interface CellProps {
  cell: WallCell;
  width: number;
  say: string | null;
  tone: Tone;
  chip: string | null;
  onPress: ((cell: WallCell) => void) | null;
}

const Cell = memo(
  function Cell({ cell, width, say, tone, chip, onPress }: CellProps) {
    const { c, dark } = useTheme();
    const { you, page, them } = useGrounds();
    const { mine, player, state, overall } = cell;
    // Only who comes in while it is looked at is seen to come
    const [wasOpen] = useState(!player);
    const on = state === "now";
    const bg = mine ? you.bg : on ? them.bg : tone ? mix(c[tone], c.bg, dark ? 0.36 : 0.3) : page.bg;
    const ink = mine ? you.ink : on ? them.ink : page.ink2;
    const text = say ?? String(overall);
    const label = chip ?? player?.position;
    return (
      <Pressable
        accessible
        accessibilityRole={player && onPress ? "button" : undefined}
        accessibilityLabel={cellSay(cell)}
        disabled={!player || !onPress}
        onPress={() => onPress?.(cell)}
        style={({ pressed }) => ({ width, height: ROUND, borderTopWidth: 1, borderColor: mine ? you.line : page.line, backgroundColor: bg, alignItems: "center", justifyContent: "center", overflow: "hidden", opacity: pressed ? 0.6 : 1 })}
      >
        {player ? (
          <Animated.View entering={wasOpen ? FadeIn.duration(220) : undefined} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "flex-end" }}>
            <Bust id={player.id} name={player.name} width={width - 2} height={41} />
            {label ? (
              <View style={{ position: "absolute", left: 1, bottom: 2, height: 11, paddingHorizontal: 2, justifyContent: "center", borderRadius: 3, backgroundColor: c.slotBg }}>
                <T size={chip && width < 34 ? 8 : 9} face="monoSemi" lines={1} grows={1} style={{ color: c.slotInk, letterSpacing: -0.4, lineHeight: 11 }}>{label}</T>
              </View>
            ) : null}
          </Animated.View>
        ) : (
          <T size={say ? (width < 34 ? 11 : 13.5) : width < 34 ? 11 : 12} face={say || mine ? "monoSemi" : "mono"} lines={1} grows={1} style={{ color: ink, letterSpacing: -0.4, opacity: mine || on ? 1 : 0.75 }}>{text}</T>
        )}
      </Pressable>
    );
  },
  (a, b) =>
    a.width === b.width && a.say === b.say && a.tone === b.tone && a.chip === b.chip && a.onPress === b.onPress &&
    a.cell.overall === b.cell.overall && a.cell.state === b.cell.state && a.cell.mine === b.cell.mine && a.cell.player?.id === b.cell.player?.id && a.cell.player?.name === b.cell.player?.name
);

interface SeatsProps {
  size: number;
  mine: number | null;
  width: number;
  /** Each seat's letter, once the draft is over. */
  grades?: ReadonlyMap<number, string | null>;
  /** To say which seat is yours. */
  onSeat?: (seat: number) => void;
}

/** The seats over their columns: a number each, and yours by name. */
export function Seats({ size, mine, width, grades, onSeat }: SeatsProps) {
  const { you, page } = useGrounds();
  return (
    <View style={{ flexDirection: "row", height: grades ? GRADED : SEATS }}>
      {Array.from({ length: size }, (_, i) => i + 1).map((seat) => {
        const own = seat === mine;
        const grade = grades?.get(seat);
        return (
          <Pressable
            key={seat}
            accessible
            accessibilityRole={onSeat ? "button" : undefined}
            accessibilityLabel={`${own ? "Your seat" : `Seat ${seat}`}${grade ? `, grade ${grade}` : ""}`}
            accessibilityState={onSeat ? { selected: own } : undefined}
            disabled={!onSeat}
            hitSlop={onSeat ? { top: 8 } : 0}
            onPress={() => onSeat?.(seat)}
            style={({ pressed }) => ({ width: width / size, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: own ? you.bg : "transparent", opacity: pressed ? 0.6 : 1 })}
          >
            {grades ? <T size={18} face="display" lines={1} grows={1} style={{ color: own ? you.ink : page.ink, lineHeight: 20 }}>{grade ?? "-"}</T> : null}
            <T size={10.5} face="semi" lines={1} grows={1} fits={0.7} style={{ color: own ? you.ink : page.ink2 }}>{own ? "YOU" : String(seat)}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What a small wall has in a cell: how that pick went, or only that it was made. */
export type MiniTone = Tone | "made" | "open";

/** A whole draft no larger than a stamp, your column white. */
export function MiniWall({ size, rounds, mine, width, height, toneOf }: { size: number; rounds: number; mine: number | null; width: number; height: number; toneOf: (round: number, seat: number) => MiniTone }) {
  const { c, dark } = useTheme();
  const { you } = useGrounds();
  const [w, h] = [width / size, height / rounds];
  const ground = (tone: MiniTone, own: boolean) => {
    if (tone === "up" || tone === "down") return own ? c[tone] : alpha(c[tone], dark ? 0.55 : 0.5);
    return tone === "open" ? (own ? "transparent" : alpha(c.text3, 0.12)) : alpha(own ? you.ink : c.text3, own ? 0.24 : 0.38);
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height }}>
      {mine ? <View style={{ position: "absolute", left: (mine - 1) * w - 1, top: -3, width: w + 1, height: height + 6, backgroundColor: you.bg }} /> : null}
      {Array.from({ length: rounds }, (_, r) => (
        <View key={r} style={{ flexDirection: "row", height: h }}>
          {Array.from({ length: size }, (_, s) => (
            <View key={s} style={{ width: w - 1, height: h - 1, marginRight: 1, backgroundColor: ground(toneOf(r + 1, s + 1), s + 1 === mine) }} />
          ))}
        </View>
      ))}
    </View>
  );
}
