import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { boardItems, catColumns, catSay, gamesOf, isMyTurn, positionsOf, valueSay, worthOf, type BoardItem, type CatColumn } from "@cv/core/desks/draft/tables";
import { useSport } from "@cv/core/desks/desk/useSport";
import { positionsAt } from "@cv/core/lib/draft-board";
import type { Sport } from "@cv/core/lib/sports";
import { printedName } from "@cv/core/lib/names";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { DraftBoardMeta, DraftBoardRow, DraftSession } from "@cv/core/types/draft";
import { Icon, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import { Heads, LINE, Line, MORE, ROW, Small, TOP, Value, Who, catNums, layOut, type Lay, type Num } from "./cells";
import type { Seam } from "../week/seam";
import type { Slide } from "./seam";

const POINTS: Num[] = [
  { key: "espn", label: "ESPN", width: 38 },
  { key: "cv", label: "CV", width: 32, strong: true },
  { key: "gp", label: "GP", width: 32 },
];
const FPTS: Num = { key: "fpts", label: "FPTS", width: 52, size: 17, strong: true };
/** In a category league the button to draft him has a line of its own. */
const UNDER = 44;

interface BoardProps {
  session: DraftSession;
  rows: readonly DraftBoardRow[];
  meta: DraftBoardMeta | null;
  /** Why there is no board. */
  error: string | null;
  loading: boolean;
  onAgain: () => void;
  seam: Seam;
  slide: Slide;
  search: string;
  onPlayer: (row: DraftBoardRow) => void;
  /** Null where nobody drafts from here. */
  onDraft: ((row: DraftBoardRow) => void) | null;
  busy: boolean;
  bottom: number;
}

const key = (item: BoardItem) => (item.kind === "row" ? String(item.row.player_id) : item.kind);
const dash = (n: number | null | undefined) => (n == null ? "-" : String(n));

/** Whoever is still there: in the order they will go while you wait, and by our own on your pick. */
export function Board({ session, rows, meta, error, loading, onAgain, seam, slide, search, onPlayer, onDraft, busy, bottom }: BoardProps) {
  const { c } = useTheme();
  const { page, you } = useGrounds();
  const { width } = seam;
  const [position, setPosition] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const mine = isMyTurn(session);
  // Everybody who is likely gone was asked for once, for this wait
  const [all, setAll] = useState<number | null>(null);
  const items = useMemo(() => boardItems(rows, session, { position, search, all: all != null && all === session.my_next_pick }), [rows, session, position, search, all]);
  const sport = useSport();
  const cats = useMemo(() => catColumns(meta, sport), [meta, sport]);
  const lay = useMemo(() => (cats.length ? layOut(width, catNums(cats, rows.map((r) => r.categories)), null, true) : layOut(width, POINTS, FPTS, false)), [cats, rows, width]);

  const list = useRef<FlatList<BoardItem>>(null);
  // What comes first has changed, so it is read from the top
  const head = `${mine}-${position}-${search}`;
  const was = useRef(head);
  useEffect(() => {
    if (was.current === head) return;
    was.current = head;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [head]);

  const under = cats.length && onDraft ? UNDER : 0;
  const highOf = (item: BoardItem) => (item.kind === "more" ? MORE : item.kind === "line" ? LINE : item.top ? TOP + under : ROW);
  const tops = useMemo(() => {
    let at = 0;
    return items.map((item) => {
      const top = at;
      at += item.kind === "more" ? MORE : item.kind === "line" ? LINE : item.top ? TOP + under : ROW;
      return top;
    });
  }, [items, under]);
  const show = useLatestCallback(onPlayer);
  const take = useLatestCallback((row: DraftBoardRow) => onDraft?.(row));
  const choices = useMemo(() => [{ key: "", title: "All positions" }, ...positionsOf(rows, sport).map((p) => ({ key: p, title: p }))], [rows, sport]);
  const showAll = useCallback(() => setAll(session.my_next_pick), [session.my_next_pick]);
  return (
    <>
      <Heads lay={lay} lead={slide.lead} fades={slide.fades}>
        <Pressable accessibilityRole="button" accessibilityLabel={position ?? "All positions"} accessibilityHint="Shows one position" hitSlop={{ top: 6, bottom: 10, left: 8, right: 20 }} onPress={() => setPicking(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
          <T size={11.5} face="semi" lines={1} grows={1} style={{ color: page.ink2 }}>{position ?? (lay.last ? "All positions" : "Positions")}</T>
          <Icon name="chevron.down" size={8} ink="text3" />
        </Pressable>
      </Heads>
      <FlatList
        ref={list}
        testID="board"
        data={items}
        keyExtractor={key}
        getItemLayout={(_, index) => ({ length: items[index] ? highOf(items[index]) : ROW, offset: tops[index] ?? 0, index })}
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: bottom }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={c.text3} accessibilityLabel="Reading the board" style={{ paddingVertical: 70 }} />
          ) : (
            <View style={{ padding: 24, gap: 14, alignItems: "center" }}>
              <T size={14.5} ink="text2" style={{ textAlign: "center", lineHeight: 21 }}>{error ?? (search ? `Nobody left is called "${search}".` : position ? `No ${position} is left.` : "Nobody is left on the board.")}</T>
              {error ? <Small onPress={onAgain}>Try again</Small> : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          if (item.kind === "more") return <More n={item.n} onPress={showAll} />;
          if (item.kind === "line") {
            return (
              <View style={{ height: LINE, justifyContent: "center", paddingHorizontal: 10, backgroundColor: you.bg }}>
                <Animated.View style={slide.lead}><T size={12} face="semi" lines={1} grows={1.05} style={{ color: you.ink }}>{`Should still be there at #${item.pick}`}</T></Animated.View>
              </View>
            );
          }
          return <Row row={item.row} gone={item.gone} top={item.top} mine={mine} lay={lay} cats={cats} slide={slide} onPress={show} onDraft={onDraft && item.top ? take : null} busy={busy} />;
        }}
      />
      <Choose title="Position" open={picking} onClose={() => setPicking(false)} of={choices} value={position ?? ""} onPick={(p) => setPosition(p || null)} />
    </>
  );
}

function More({ n, onPress }: { n: number; onPress: () => void }) {
  const { page } = useGrounds();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ height: MORE, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}>
      <T size={12} face="medium" lines={1} grows={1.05} style={{ color: page.ink2 }}>{`${n} more who ${n === 1 ? "is" : "are"} likely gone first`}</T>
      <Icon name="chevron.down" size={10} ink="text3" />
    </Pressable>
  );
}

interface RowProps {
  row: DraftBoardRow;
  gone: boolean;
  /** The one to draft now. */
  top: boolean;
  mine: boolean;
  lay: Lay;
  cats: readonly CatColumn[];
  slide: Slide;
  onPress: (row: DraftBoardRow) => void;
  onDraft: ((row: DraftBoardRow) => void) | null;
  busy: boolean;
}

/** What a row says to a screen reader. */
const says = (r: DraftBoardRow, gone: boolean, cats: readonly CatColumn[], sport: Sport) =>
  [
    r.name,
    positionsAt(r, sport).join(" and "),
    r.team,
    r.injury_status && r.injury_status.toLowerCase().replaceAll("_", " "),
    gone && "likely gone first",
    r.cap_blocked && "your position cap is full",
    r.market_rank != null && `ESPN ${r.market_rank}`,
    r.cv_rank != null && `Court Vision ${r.cv_rank}`,
    ...(cats.length ? cats.map((col) => `${col.label} ${catSay(r.categories, col)}`) : [r.value != null && `${valueSay(worthOf(r), sport)} fantasy points`]),
  ].filter(Boolean).join(", ");

const Row = memo(function Row({ row: r, gone, top, mine, lay, cats, slide, onPress, onDraft, busy }: RowProps) {
  const { page } = useGrounds();
  const { c } = useTheme();
  const sport = useSport();
  const bg = top ? mix(c.text, c.bg, 0.09) : page.bg;
  const faint = gone || r.cap_blocked;
  const rank = mine ? r.market_rank != null && `ESPN ${r.market_rank}` : r.cv_rank != null && `CV ${r.cv_rank}`;
  const sub = [r.team, cats.length > 0 && rank, r.cap_blocked && "cap full"].filter(Boolean).join(" · ");
  const value = (n: Num): string => (n.key === "espn" ? dash(r.market_rank) : n.key === "cv" ? dash(r.cv_rank) : n.key === "gp" ? dash(gamesOf(r)) : n.key === "fpts" ? valueSay(worthOf(r), sport) : catSay(r.categories, cats.find((col) => col.key === n.key)!));
  const beside = lay.last != null;
  const button = top && onDraft ? <Small busy={busy} onPress={() => onDraft(r)}>{`Draft ${printedName(r.name).short}`}</Small> : null;
  // The button stands beside the row's press, not in it, so that a screen reader has both
  const [wide, setWide] = useState(0);
  const at = slide.at;
  const makesRoom = useAnimatedStyle(() => ({ transform: [{ translateX: button && beside ? -(wide - lay.edge) * Math.min(1, Math.max(0, (190 / 390 - at.value) * 3.5)) : 0 }] }), [wide, beside, lay.edge, button != null]);
  return (
    <View style={{ borderBottomWidth: 1, borderColor: page.line, height: top ? TOP + (button && !beside ? UNDER : 0) : ROW, backgroundColor: bg }}>
      <Pressable accessible accessibilityRole="button" accessibilityLabel={says(r, gone, cats, sport)} testID={top ? "board-top" : undefined} onPress={() => onPress(r)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <Line
          lay={button && beside ? { ...lay, nums: [] } : lay}
          high={(top ? TOP : ROW) - 1}
          bg={bg}
          lead={slide.lead}
          fades={slide.fades}
          trail={button && beside ? makesRoom : undefined}
          who={<Who lay={lay} slot={positionsAt(r, sport)[0] ?? "-"} id={r.player_id} name={r.name} sub={sub} ground={page} faint={faint} />}
          num={(n) => <Value n={n} ground={page} faint={faint || (n.key === "fpts" && r.value == null)}>{value(n)}</Value>}
        />
      </Pressable>
      {button ? (
        beside ? (
          <Animated.View onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={[{ position: "absolute", right: 0, top: 0, bottom: 0, paddingLeft: 7, paddingRight: lay.edge, justifyContent: "center", backgroundColor: bg }, slide.fades]}>{button}</Animated.View>
        ) : (
          <Animated.View style={[{ paddingHorizontal: lay.edge + 2, height: UNDER, justifyContent: "center" }, slide.fades]}>{button}</Animated.View>
        )
      ) : null}
    </View>
  );
});
