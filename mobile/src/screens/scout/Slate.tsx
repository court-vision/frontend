import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { selectionAsync } from "expo-haptics";
import { useCounts, useLeague, useNight, usePeople, useYours } from "@cv/core/desks/scout/model";
import { daysOf, gameSpan, longDay, mondayOf, weeksOf, type GameRow } from "@cv/core/desks/scout/slate";
import { useSeason } from "@cv/core/hooks/useSeason";
import { addDays } from "@cv/core/lib/calendar-day";
import { userMessage } from "@cv/core/lib/api-error";
import { toast } from "@cv/core/platform/toast";
import { Btn, T } from "~/ui/bits";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import { GAME, GameLine, OpenGameView } from "./Game";
import { Bar, HEADS } from "./parts";

const STRIP = 64;
const LETTERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A week's nights: each with how many games it has, which its bar is as high as. The picked one is white. */
function Week({ monday, day, today, onDay, seen }: { monday: string; day: string; today: string; onDay: (day: string) => void; seen: boolean }) {
  const { c, dark } = useTheme();
  const { you, page } = useGrounds();
  const { width } = useWindowDimensions();
  const days = useMemo(() => daysOf(monday), [monday]);
  const counts = useCounts(seen ? days : [], today);
  const most = Math.max(10, ...counts.map((n) => n ?? 0));
  return (
    <View accessibilityRole="tablist" style={{ width, height: STRIP, flexDirection: "row" }}>
      {days.map((d, i) => {
        const [on, n] = [d === day, counts[i] ?? null];
        const ink = on ? you.ink : d === today ? page.ink : page.ink2;
        return (
          <Pressable key={d} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${longDay(d)}${d === today ? ", today" : ""}${n != null ? `, ${n} ${n === 1 ? "game" : "games"}` : ""}`} onPress={() => onDay(d)} style={{ flex: 1, height: STRIP, alignItems: "center", backgroundColor: on ? you.bg : undefined }}>
            {n && !on ? <View style={{ position: "absolute", left: 0, right: -0.5, bottom: 0, height: 4 + (n / most) * 30, backgroundColor: d <= today ? mix(c.text, c.bg, dark ? 0.2 : 0.14) : c.surface2 }} /> : null}
            <T size={13} face={on || d === today ? "semi" : "medium"} lines={1} grows={1.1} style={{ marginTop: 6, color: ink }}>{d === today ? "Today" : LETTERS[i]!}</T>
            <T size={11} lines={1} grows={1} style={{ color: ink, opacity: on ? 0.75 : 0.8 }}>{String(Number(d.slice(8)))}</T>
            <T size={13} face="monoSemi" lines={1} grows={1} style={{ position: "absolute", bottom: 6, color: on ? you.ink : page.ink }}>{n == null ? "" : String(n)}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The season's weeks side by side: another is slid to, and the same night of it is picked. */
function Weeks({ day, today, onDay }: { day: string; today: string; onDay: (day: string) => void }) {
  const { width } = useWindowDimensions();
  const { regularSeasonStart, regularSeasonEnd } = useSeason();
  const weeks = useMemo(() => weeksOf(regularSeasonStart, regularSeasonEnd, today), [regularSeasonStart, regularSeasonEnd, today]);
  const at = Math.max(0, weeks.indexOf(mondayOf(day)));
  const list = useRef<FlatList<string>>(null);
  const shown = useRef(at);
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    list.current?.scrollToIndex({ index: at, animated: true });
  }, [at]);
  return (
    <FlatList
      ref={list}
      horizontal
      pagingEnabled
      style={{ height: STRIP, flexGrow: 0 }}
      showsHorizontalScrollIndicator={false}
      data={weeks}
      extraData={day}
      keyExtractor={(w) => w}
      initialScrollIndex={at}
      initialNumToRender={1}
      windowSize={3}
      getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
      renderItem={({ item, index }) => <Week monday={item} day={day} today={today} onDay={onDay} seen={Math.abs(index - at) < 2} />}
      onMomentumScrollEnd={({ nativeEvent }) => {
        const to = Math.round(nativeEvent.contentOffset.x / width);
        if (to === shown.current || !weeks[to]) return;
        shown.current = to;
        onDay(addDays(day, (to - at) * 7));
      }}
    />
  );
}

interface SlateProps {
  today: string;
  /** What is asked for from outside: a night, and maybe one of its games opened. */
  asked: { day: string; game: string | null; at: number } | null;
}

/** The night's games, a row each. One opens in place, and what is under it moves down. The night after follows. */
export function Slate({ today, asked }: SlateProps) {
  const { c } = useTheme();
  const { page, you } = useGrounds();
  const [picked, setPicked] = useState<string | null>(asked?.day ?? null);
  const [open, setOpen] = useState<{ day: string; key: string } | null>(asked?.game ? { day: asked.day, key: asked.game } : null);
  const [heard, setHeard] = useState(asked?.at);
  if (asked && asked.at !== heard) {
    setHeard(asked.at);
    setPicked(asked.day);
    setOpen(asked.game ? { day: asked.day, key: asked.game } : null);
  }
  // Left alone, the page is on today, whichever day that has become
  const day = picked ?? today;
  const after = addDays(day, 1);
  const [night, next] = [useNight(day, today), useNight(after, today)];
  const { league, refetch: readLeague } = useLeague();
  const { people, refetch: readPeople } = usePeople();
  const yours = useYours();
  const mine = useMemo(() => {
    const of = new Map<string, number>();
    for (const id of yours) {
      const team = people?.byId.get(id)?.team;
      if (team) of.set(team, (of.get(team) ?? 0) + 1);
    }
    return of;
  }, [yours, people]);
  const onDay = useCallback(
    (to: string) => {
      void selectionAsync();
      setPicked(to === today ? null : to);
      setOpen(null);
    },
    [today],
  );

  // ---- an opened game comes up under the week ----
  const scroll = useRef<ScrollViewInstance>(null);
  const nights = [
    { day, rows: night.rows, error: night.error },
    { day: after, rows: next.rows?.length ? next.rows : null, error: null },
  ];
  const at = open ? gameSpan(nights.map((n) => ({ day: n.day, count: n.rows?.length ?? 0, index: n.rows?.findIndex((g) => g.key === open.key) ?? -1 })), open.day) : null;
  const top = at && STRIP + at.nights * HEADS + at.games * GAME;
  const place = at && at.games > 0 ? (top ?? 0) - GAME : 0;
  const isOpen = top != null ? `${open!.day}:${open!.key}` : null;
  const target = useRef(place);
  target.current = place;
  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => scroll.current?.scrollTo({ y: target.current, animated: true }));
  }, [isOpen]);

  const [pulled, setPulled] = useState(false);
  const pull = async () => {
    setPulled(true);
    const [{ error }] = await Promise.all([night.refetch(), next.refetch(), readLeague(), readPeople()]);
    setPulled(false);
    if (error) toast.error(userMessage(error, "The games could not be read again."));
  };

  // ---- one list, so that the open game's row can stay at the top while its players go by ----
  const items: ReactElement[] = [<Weeks key="weeks" day={day} today={today} onDay={onDay} />];
  let stays: number | null = null;
  for (const [i, n] of nights.entries()) {
    if (i && !n.rows) continue;
    const count = n.rows?.length ?? null;
    const has = n.rows?.some((g) => mine.has(g.away) || mine.has(g.home));
    items.push(
      <Bar
        key={n.day}
        title={`${longDay(n.day)}${count ? `, ${count} ${count === 1 ? "game" : "games"}` : ""}`}
        aside={!i && has ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: you.bg }} /><T size={11.5} face="medium" grows={1.1} style={{ color: page.ink2 }}>Your players</T></View> : null}
      />,
    );
    if (!n.rows) items.push(n.error ? <Failed key="failed" onAgain={() => void pull()} /> : <ActivityIndicator key="reading" color={c.text3} accessibilityLabel="Reading the games" style={{ paddingVertical: 80 }} />);
    else if (!n.rows.length) items.push(<View key="none" style={{ paddingVertical: 44, alignItems: "center" }}><T size={15} ink="text2">No games on this day.</T></View>);
    for (const g of n.rows ?? []) {
      const on = open?.day === n.day && open.key === g.key;
      const count = [mine.get(g.away) ?? 0, mine.get(g.home) ?? 0] as const;
      if (on) stays = items.length;
      items.push(<GameLine key={`${n.day}:${g.key}`} game={g} league={league} yours={count} open={on} onPress={() => setOpen(on ? null : { day: n.day, key: g.key })} />);
      if (on) items.push(<OpenGameView key={`${n.day}:${g.key}:open`} row={g} today={today} yours={yours} count={count} />);
    }
  }
  return (
    <ScrollView ref={scroll} contentInsetAdjustmentBehavior="automatic" stickyHeaderIndices={stays == null ? undefined : [stays]} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }} refreshControl={<RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}>
      {items}
    </ScrollView>
  );
}

const Failed = ({ onAgain }: { onAgain: () => void }) => (
  <View style={{ alignItems: "center", gap: 12, paddingVertical: 44 }}>
    <T size={15} ink="text2">The games could not be read.</T>
    <Btn onPress={onAgain}>Try again</Btn>
  </View>
);
