import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { BOARDS, SPOTS, addedBoard, restBoard, seasonBoard, tonightBoard, type BoardKey, type BoardRow, type SpotKey } from "@cv/core/desks/scout/boards";
import { usePeople, useNight, useYours } from "@cv/core/desks/scout/model";
import { namesOf } from "@cv/core/desks/scout/people";
import { useOwnershipTrendingQuery } from "@cv/core/hooks/useOwnershipTrending";
import { useLiveLeadersQuery, useLiveRankingsQuery } from "@cv/core/hooks/useScout";
import { hasPosition } from "@cv/core/lib/scout";
import { Btn, T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";
import { useHurtSay } from "./Game";
import { toPlayer } from "./go";
import { HEADS, Heads, Person, ROW, Switch } from "./parts";

const WEEK = { days: 7, limit: 50, sort_by: "change", direction: "both" } as const;
const NONE: BoardRow[] = [];
/** What stands between those being added and those being dropped. */
const DROPPED = { id: "dropped" as const };
type Shown = BoardRow | { id: "dropped" };

/** Every player in one table. What it is sorted by is picked over it: today's points, the season's, what is left of it, or who is being added. */
export function Players({ today }: { today: string }) {
  const { c } = useTheme();
  const [asked, setBoard] = useState<BoardKey | null>(null);
  const [spot, setSpot] = useState<SpotKey>("All");
  const { people, isError, refetch } = usePeople();
  // It opens on the night, or on the season before anybody has played
  const leaders = useLiveLeadersQuery((asked ?? "tonight") === "tonight");
  const board = asked ?? (leaders.data && !(leaders.data.gameDate === today && leaders.data.players.length) ? "season" : "tonight");
  const yours = useYours();
  const hurt = useHurtSay();
  const night = useNight(today, today);
  const ranked = useLiveRankingsQuery(board === "rest");
  const trending = useOwnershipTrendingQuery(WEEK);
  const moved = useMemo(() => (people && trending.data ? addedBoard(trending.data, people) : null), [people, trending.data]);
  const rows = useMemo<BoardRow[] | null>(() => {
    if (!people) return null;
    if (board === "tonight") return leaders.data ? tonightBoard(leaders.data.gameDate === today ? leaders.data.players : [], people, night.rows ?? []) : null;
    if (board === "season") return seasonBoard(people);
    if (board === "rest") return ranked.data ? restBoard(ranked.data.players, people) : null;
    return moved && [...moved.added, ...moved.dropped];
  }, [people, board, leaders.data, night.rows, ranked.data, moved, today]);
  const failed = !rows && (isError || (board === "tonight" ? leaders.isError : board === "rest" ? ranked.isError : board === "added" && trending.isError));
  const shown = useMemo<Shown[]>(() => {
    const of = (list: readonly BoardRow[]) => list.filter((r) => spot === "All" || hasPosition(r.position, spot));
    const down = board === "added" ? of(moved?.dropped ?? NONE) : NONE;
    return down.length ? [...of(moved!.added), DROPPED, ...down] : of(rows ?? NONE);
  }, [rows, moved, board, spot]);
  const cut = shown.indexOf(DROPPED);
  const names = useMemo(() => namesOf(rows ?? NONE), [rows]);
  const { head, value } = BOARDS.find((b) => b.key === board)!;
  const again = () => void Promise.all([refetch(), leaders.refetch(), ranked.refetch(), trending.refetch()].slice(0, board === "season" ? 1 : 4));
  const renderItem = useCallback(
    ({ item: r }: { item: Shown }) => {
      if (typeof r.id === "string") return <Heads value="7 DAYS">Dropped the most</Heads>;
      const doubt = r.player && board !== "tonight" ? hurt(r.player) : null;
      return <Person id={r.id} name={r.name} as={names.get(r.id)} spot={String(r.place)} yours={yours.has(r.id)} onCourt={r.onCourt} under={board === "tonight" ? { word: r.live ? r.say : null, tone: "live", say: r.live ? null : r.say } : board !== "added" && doubt ? doubt : { say: r.say }} row={r.row} onPress={() => toPlayer(r.id)} />;
    },
    [board, hurt, names, yours],
  );
  return (
    <FlatList
      key={board}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 28 }}
      data={shown}
      keyExtractor={(r) => String(r.id)}
      renderItem={renderItem}
      getItemLayout={(_, index) => ({ length: index === cut ? HEADS : ROW, offset: ROW * index - (cut >= 0 && index > cut ? ROW - HEADS : 0), index })}
      initialNumToRender={18}
      windowSize={7}
      stickyHeaderIndices={[0]}
      ListHeaderComponent={
        <View style={{ backgroundColor: c.bg }}>
          <Switch of={BOARDS} value={board} onPick={setBoard} />
          <Switch of={SPOTS.map((k) => ({ key: k, label: k === "All" ? "All positions" : k === "G" ? "Guards" : k === "F" ? "Forwards" : "Centers", wide: k === "All" ? 1.35 : 1 }))} value={spot} onPick={setSpot} high={30} />
          <Heads value={value}>{head}</Heads>
        </View>
      }
      ListEmptyComponent={
        failed ? (
          <View style={{ alignItems: "center", gap: 12, paddingVertical: 60 }}>
            <T size={15} ink="text2">The players could not be read.</T>
            <Btn onPress={again}>Try again</Btn>
          </View>
        ) : !rows ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading the players" style={{ paddingVertical: 80 }} />
        ) : (
          <View style={{ alignItems: "center", paddingVertical: 60, paddingHorizontal: 24 }}><T size={15} ink="text2" style={{ textAlign: "center" }}>{board === "tonight" ? "Nobody has played yet today." : "No players here."}</T></View>
        )
      }
    />
  );
}
