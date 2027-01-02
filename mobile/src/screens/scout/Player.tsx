import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { useGameOf, useLeague, usePeople, useToday, useYours } from "@cv/core/desks/scout/model";
import { hurtOf, nth, signedOr } from "@cv/core/desks/scout/people";
import { TO_PLAY, aboutOf, beatsRow, gamesOf, lookAt, opponentOf, ranksOf, resultOf } from "@cv/core/desks/scout/player";
import { averagedOf, averagedRow, countedRow, type Change, type Row } from "@cv/core/desks/scout/rows";
import { dayWord, nickOf, shortDay, type GameRow } from "@cv/core/desks/scout/slate";
import { monthsOf, movedOver, noneIn, ticksOf, type DayValue } from "@cv/core/desks/scout/window";
import { useNow } from "@cv/core/hooks/useNow";
import { usePlayerPercentilesQuery, usePlayerStatsQuery } from "@cv/core/hooks/usePlayer";
import { usePlayerNewsQuery } from "@cv/core/hooks/usePlayerNews";
import { usePlayerOwnershipQuery } from "@cv/core/hooks/usePlayerOwnership";
import { usePlayerStatusQuery } from "@cv/core/hooks/usePlayerStatus";
import { useLiveLeadersQuery, useLivePlayerRankQuery, usePlayerProfileQuery } from "@cv/core/hooks/useScout";
import { useReturnText } from "@cv/core/hooks/useSeason";
import { useTeamScheduleQuery } from "@cv/core/hooks/useTeamSchedule";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { newsAge, newsStories } from "@cv/core/lib/player-news";
import { lineFromAvg } from "@cv/core/lib/scout";
import { dayAt, rangeOf, type DateSpan } from "@cv/core/lib/scout-glance";
import { Btn, Bust, Icon, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { Bars, type GameBar } from "./Bars";
import { GameLine } from "./Game";
import { Head } from "./Head";
import { News } from "./News";
import { B2B } from "./Tag";
import { HIGH as SLIDER, Trimmer } from "./Trimmer";
import { toGame, toTeam } from "./go";
import { Bar, Cells, Dashes, Facts, Heads, None, ROW, Thin, WIDE, You, rowSay, useScale } from "./parts";

/** Whether somebody who is out still is on a day to come. */
const isAway = (day: string, returns: string | null) => !returns || day < returns;
const still = (say: string): Change => ({ say, tone: null });

/** Who he is against in a game of his team's: "@CHA". */
const against = (g: GameRow, team: string) => (g.home === team ? g.away : `@${g.home}`);

/**
 * A player. The slider on top picks a part of his season, and all but the news goes by it: how his ranks moved over it, its
 * games as bars and as a line against the whole season, and the list of them, with those to come on top.
 */
export function PlayerPage({ id }: { id: number }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const today = useToday();
  const now = useNow(60_000);
  const tz = useViewerZone();
  const { people } = usePeople();
  const { league } = useLeague();
  const yours = useYours();
  const person = people?.byId.get(id) ?? null;

  const stats = usePlayerStatsQuery(id, "nba");
  const status = usePlayerStatusQuery(id);
  const ownership = usePlayerOwnershipQuery(id);
  const rank = useLivePlayerRankQuery(id);
  const percentiles = usePlayerPercentilesQuery(id);
  const news = usePlayerNewsQuery(id);
  const profile = usePlayerProfileQuery(id);
  const about = aboutOf(profile.data?.profile, today);
  const name = person?.name ?? stats.data?.name ?? profile.data?.name ?? "";
  const team = person?.team ?? (stats.data?.team || null);
  const position = person?.position ?? rank.data?.position ?? profile.data?.position ?? null;
  const tonight = useGameOf(team, today, today);
  const leaders = useLiveLeadersQuery(tonight != null && tonight.state !== "scheduled");
  const line = leaders.data?.gameDate === today ? (leaders.data.players.find((p) => p.player_id === id) ?? null) : null;
  const schedule = useTeamScheduleQuery(team, true, 7);
  const next = useMemo(() => (schedule.data?.schedule ?? []).filter((g) => g.date > today).slice(0, 3), [schedule.data, today]);
  const second = schedule.data?.schedule.some((g) => g.date === today && g.back_to_back);
  const stories = useMemo(() => newsStories(news.data?.items ?? [], id), [news.data, id]);

  // ---- the part of his season that is looked at, and one game of it ----
  const games = useMemo(() => gamesOf(stats.data, today), [stats.data, today]);
  const [range, setRange] = useState<DateSpan | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const over = range ?? games?.opens ?? null;
  const look = useMemo(() => (stats.data && games && over ? lookAt(stats.data, games.logs, over, today, picked) : null), [stats.data, games, over, today, picked]);
  const ticks = useMemo(() => (games ? ticksOf(games.logs, today) : []), [games, today]);
  const months = useMemo(() => (games && look ? monthsOf(games.logs, games.first, today, look.span) : []), [games, look, today]);
  const pick = (to: DateSpan) => {
    setRange(to);
    setPicked(null);
  };

  const worth = rank.data?.points?.value ?? null;
  const moved = useMemo(() => {
    // Without a game of his there is no slider: a week
    const over = games && look ? { from: dayAt(games.first, look.span.start), to: dayAt(games.first, look.span.end) } : { from: dayAt(today, -6), to: today };
    const change = (days: readonly DayValue[], better: 1 | -1, digits: 0 | 1) => {
      const by = movedOver(days, over);
      const n = by && by.by * better;
      return { label: by?.since ? `Since ${shortDay(by.since)}` : (look?.over ?? "In 7 days"), say: signedOr(n, digits), tone: toneOf(n, digits ? 0.05 : 0.5) };
    };
    return { ours: change(ranksOf(rank.data, "points"), -1, 0), espn: change(ranksOf(rank.data, "espn_points"), -1, 0), rostered: change((ownership.data?.history ?? []).map((d) => ({ day: d.day, value: d.pct })), 1, 1) };
  }, [games, look, today, rank.data, ownership.data]);
  const [season, played] = [stats.data?.avg_stats, stats.data?.games_played ?? 0];
  const toToday = look != null && games != null && over?.to == null;
  // A finished night is in his games by the morning: until then it is told from the live line
  const inLog = games?.logs.some((g) => g.date === today) ?? false;
  const hurt = hurtOf(status.data?.status ?? person?.injury_status);
  const out = hurt?.out === true;
  const returns = status.data?.expected_return ?? person?.expected_return ?? null;
  const bars: GameBar[] = useMemo(() => {
    if (!look) return [];
    const mean = worth ?? season?.avg_fpts ?? null;
    return [
      ...look.games.map((g): GameBar => ({ key: g.date, label: opponentOf(g).replace("vs ", ""), at: g.fpts, say: String(g.fpts), on: picked === g.date, says: `${opponentOf(g)}, ${shortDay(g.date)}, ${g.fpts} fantasy points`, onPress: () => setPicked((p) => (p === g.date ? null : g.date)) })),
      ...(toToday && tonight && team && !inLog ? [{ key: today, label: against(tonight, team), at: line?.fpts ?? null, soon: out || tonight.state === "final" ? null : mean, say: line ? String(line.fpts) : out ? "Out" : "–", on: !picked, live: tonight.state === "live", says: `Tonight ${against(tonight, team)}, ${line ? `${line.fpts} fantasy points, ` : ""}${tonight.clock}`, onPress: () => toGame(tonight) }] : []),
      ...(toToday ? next : []).map((g): GameBar => {
        const away = out && isAway(g.date, returns);
        const soon = away ? null : mean;
        return { key: g.date, label: `${g.home ? "" : "@"}${g.opponent}`, at: null, soon, say: away ? "Out" : soon == null ? "" : String(Math.round(soon)), says: `Next, ${g.home ? "vs" : "at"} ${nickOf(g.opponent)}, ${dayWord(g.date)}${away ? ", out" : soon == null ? "" : `, ${Math.round(soon)} expected`}` };
      }),
    ];
  }, [look, worth, season, toToday, tonight, team, inLog, line, next, picked, today, out, returns]);

  // ---- the news part is jumped to from the top ----
  const scroll = useRef<ScrollViewInstance>(null);
  const newsAt = useRef(0);

  const back = useReturnText();
  const say = hurt ? [hurt.word, status.data?.injury_type?.toLowerCase(), back(returns)].filter(Boolean).join(", ") : status.data || person ? "Healthy" : "";
  const board = rank.data?.points ?? null;
  const mineOf = (abbrev: string) => (people?.ofTeam.get(abbrev) ?? []).filter((p) => yours.has(p.nba_player_id)).length;
  const espn = rank.data?.espn?.points?.rank ?? board?.espn_rank;
  const latest = stories[0];
  // What is to come belongs to a window that runs to today: the one game that is next, which is tonight's until it starts
  const onTonight = (!games || toToday) && tonight != null && !inLog && (line != null || tonight.state !== "final");
  const coming = (games && !toToday) || (onTonight && tonight?.state === "scheduled") ? undefined : next[0];
  const reading = stats.isLoading;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Head picture={<View style={{ height: 70, justifyContent: "flex-end" }}><Bust id={id} name={name || "?"} width={62} height={68} /></View>}>
        <View accessible accessibilityRole="header"><T size={20} face="display" lines={1} grows={1.1} fits={0.7}>{name}</T></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {team ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${nickOf(team)}, his team`} hitSlop={{ top: 6, bottom: 4, left: 4, right: 6 }} onPress={() => toTeam(team)} style={({ pressed }) => ({ height: 20, flexDirection: "row", alignItems: "center", gap: 5, opacity: pressed ? 0.5 : 1 })}>
              <Logo team={team} size={19} />
              <T size={12.5} lines={1} grows={1.1} ink="text2">{nickOf(team)}</T>
            </Pressable>
          ) : null}
          {position ? <T size={12.5} lines={1} grows={1.1} ink="text2">{position}</T> : null}
          {yours.has(id) ? <You /> : null}
        </View>
        {say ? <T size={12.5} face={hurt ? "semi" : "sans"} lines={1} grows={1.1} fits={0.8} ink={hurt ? (hurt.out ? "down" : "warn") : "text2"}>{say}</T> : null}
      </Head>
      {about.length || profile.isLoading ? <About of={about} /> : null}
      {games && look ? (
        <Trimmer first={games.first} today={today} span={look.span} ticks={ticks} months={months} onSpan={(span) => pick(rangeOf(span, games.first, today))} />
      ) : reading ? (
        <View style={{ height: SLIDER, backgroundColor: c.surface2 }} />
      ) : null}
      <ScrollView ref={scroll} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 28 }}>
        <Bar part title="Summary" />
        {latest ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`News, ${newsAge(latest.at, now, tz).text}, ${latest.headline}. ${stories.length} ${stories.length === 1 ? "story" : "stories"}`} onPress={() => scroll.current?.scrollTo({ y: newsAt.current, animated: true })} style={({ pressed }) => ({ height: 38, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}>
            <T size={11.5} face="medium" lines={1} grows={1.05} ink={newsAge(latest.at, now, tz).fresh ? "live" : "text2"}>{newsAge(latest.at, now, tz).text}</T>
            <T size={13} face="medium" lines={1} grows={1.1} style={{ flex: 1 }}>{latest.headline}</T>
            <T size={11.5} lines={1} grows={1.05} ink="text2">{stories.length > 1 ? `All ${stories.length}` : "News"}</T>
            <Icon name="chevron.down" size={12} />
          </Pressable>
        ) : null}
        {tonight ? <GameLine game={tonight} league={league} yours={[mineOf(tonight.away), mineOf(tonight.home)]} open={null} onPress={() => toGame(tonight)} /> : null}
        <Facts
          open
          of={[
            { label: "Rank", say: board ? nth(board.rank) : "–" },
            { label: "Since yesterday", says: "Rank since yesterday", say: signedOr(board?.move_1d), tone: toneOf(board?.move_1d) },
            { ...moved.ours, says: `Rank ${moved.ours.label.toLowerCase()}` },
            { label: "ESPN's rank", say: espn ? nth(espn) : "–", moved: espn && moved.espn.say !== "–" ? { ...moved.espn, says: `${moved.espn.say} ${moved.espn.label.toLowerCase()}` } : undefined },
          ]}
        />
        <Dashes />
        <Facts
          of={[
            { label: "Season FPTS", say: season && played ? season.avg_fpts.toFixed(1) : "–" },
            { label: "Rest of season", say: worth?.toFixed(1) ?? "–" },
            { label: "Rostered", say: ownership.data ? `${Math.round(ownership.data.current_ownership)}%` : "–" },
            { ...moved.rostered, says: `Rostered ${moved.rostered.label.toLowerCase()}` },
          ]}
        />
        {look ? (
          <>
            <Bar part title={look.name} />
            {bars.length ? <Bars of={bars} least={30} /> : null}
            <Heads of={WIDE}>{look.head}</Heads>
            {look.row ? (
              <>
                <Line title={picked ? look.title : "Average"} say={look.count} row={look.row} bare />
                {look.change ? <Thin title="vs season" cells={look.change.cells} shots={[look.change.fg, look.change.ft]} value={look.change.value} /> : null}
                {look.worth ? <Thin title="Worth" cells={look.worth.cells.map(still)} shots={still(look.worth.shots)} value={still(look.worth.value)} last /> : null}
              </>
            ) : (
              <None>{noneIn(look.name)}</None>
            )}
            {season && !look.whole ? <Line title="Season" say={`${played} ${played === 1 ? "game" : "games"}`} row={averagedRow(averagedOf(lineFromAvg(season, played)), 1)} /> : null}
            {((beats) => (beats ? <Line title="Beats" say="% of the NBA" row={beats} quiet unit="percent of players at fantasy points" /> : null))(beatsRow(percentiles.data))}
          </>
        ) : reading ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading his games" style={{ paddingVertical: 70 }} />
        ) : stats.isError && !stats.data ? (
          <View style={{ alignItems: "center", gap: 12, paddingVertical: 50 }}>
            <T size={15} ink="text2">His games could not be read.</T>
            <Btn onPress={() => void stats.refetch()}>Try again</Btn>
          </View>
        ) : (
          <None>He has not played yet this season.</None>
        )}
        <View onLayout={(e) => (newsAt.current = e.nativeEvent.layout.y)}>
          <News stories={stories} reading={news.isLoading} failed={news.isError && !news.data} name={name || "him"} now={now} tz={tz} />
        </View>
        {coming || onTonight || look?.games.length ? (
          <>
            <Heads part of={WIDE}>Games</Heads>
            {coming ? <Line title={coming.home ? `vs ${coming.opponent}` : `@${coming.opponent}`} say={shortDay(coming.date)} b2b={coming.back_to_back} row={out && isAway(coming.date, returns) ? MISSES : TO_PLAY} quiet onPress={() => toTeam(coming.opponent)} /> : null}
            {onTonight && tonight && team ? <Line title={tonight.home === team ? `vs ${tonight.away}` : `@${tonight.home}`} say={tonight.state === "scheduled" ? shortDay(today) : tonight.clock} b2b={second && tonight.state === "scheduled"} row={line ? countedRow(line) : out ? MISSES : TO_PLAY} quiet={!line} live={tonight.state === "live"} onPress={() => toGame(tonight)} /> : null}
            {[...(look?.games ?? [])].reverse().map((g) => (
              <Line key={g.date} title={opponentOf(g)} say={shortDay(g.date)} result={resultOf(g)} row={countedRow(g)} />
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const ABOUT = 29;
const MISSES = { ...TO_PLAY, value: "Out" };
const toneOf = (n: number | null | undefined, least = 0.5): "up" | "down" | null => (n == null || Math.abs(n) < least ? null : n > 0 ? "up" : "down");

/** Who he is, between his name and the slider: as much of it as fits on one line. */
function About({ of }: { of: readonly string[] }) {
  const { page } = useGrounds();
  return (
    <View accessible={of.length > 0} accessibilityLabel={of.join(", ")} style={{ height: ABOUT, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12, overflow: "hidden", paddingHorizontal: 12, borderTopWidth: 1, borderColor: page.line }}>
      {of.map((say) => (
        <View key={say} style={{ height: ABOUT - 1, justifyContent: "center" }}>
          <T size={12.5} lines={1} grows={1.05} ink="text2">{say}</T>
        </View>
      ))}
    </View>
  );
}

/** A row of his: a time or a game, and its numbers. */
function Line({ title, say, b2b, row, result, live, quiet, bare, unit, onPress }: { title: string; say: string; b2b?: boolean; row: Row; result?: string | null; live?: boolean; quiet?: boolean; bare?: boolean; unit?: string; onPress?: () => void }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const k = useScale();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={[title, say, b2b && "back to back", result, row === TO_PLAY ? null : row === MISSES ? "out" : rowSay(row, unit)].filter(Boolean).join(", ")}
      disabled={!onPress}
      onPress={onPress}
      style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 10 * k, borderBottomWidth: bare ? 0 : 1, borderColor: page.line, backgroundColor: live ? alpha(c.live, 0.2) : undefined }}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <T size={13.5} face="semi" lines={1} grows={1.05} fits={0.7} style={{ letterSpacing: -0.3 }}>{title}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <T size={11} face={live ? "semi" : "sans"} lines={1} grows={1.05} fits={0.7} ink={live ? "live" : "text2"} style={{ flexShrink: 1 }}>{result ? `${say} ${result[0]}` : say}</T>
          {b2b ? <B2B /> : null}
        </View>
      </View>
      <Cells row={row} of={WIDE} ground={page} quiet={quiet} />
    </Pressable>
  );
}
