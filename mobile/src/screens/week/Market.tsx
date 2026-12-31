import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { WEEK_DESK, deskHref } from "@cv/core/desks/desk/routes";
import { useSport } from "@cv/core/desks/desk/useSport";
import { monthDay, pts, signed } from "@cv/core/desks/week/format";
import { MARKET_MODES, MARKET_POSITIONS, agentFacts, breakoutSignals, breakoutWhy, emptySay, gainFor, gainSign, injuryTag, marketSummary, useMarketList, waiversTag, windowWords, type MarketMode } from "@cv/core/desks/week/market";
import type { MarketIo } from "@cv/core/desks/week/io";
import { usePlayerLines, type MarketStats } from "@cv/core/desks/week/usePlayerLines";
import { useStatWindow } from "@cv/core/desks/week/useStatWindow";
import { useWeekMarket, type MarketFailed } from "@cv/core/desks/week/useWeekDesk";
import { oneDayTarget, type BreakoutRow, type MarketCol } from "@cv/core/lib/market";
import { fmtStat } from "@cv/core/lib/scout";
import { windowLabel } from "@cv/core/lib/statWindow";
import { weekRoster } from "@cv/core/lib/week-desk";
import type { DeskView, MarketRow, StripState, WeekDay } from "@cv/core/types/week-desk";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { openPlayer } from "~/player";
import { openOnSite } from "~/site";
import { Btn, Face, Icon, Label, Rule, Segments, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Quiet } from "~/ui/page";
import { FACE, alpha, mix, useTheme } from "~/ui/theme";
import { Strip, useDayTabs } from "./Days";
import type { WeekModel } from "./model";

const NOBODY: StreamerPlayer[] = [];
const MODES = MARKET_MODES.map((m) => [m.id, { week: "Week", day: "One day", breakouts: "Breakouts" }[m.id]] as const);
const WINDOWS = ["season", "l5", "l10", "l15", "l30"];
const GAIN_INK = { none: "text3", flat: "text3", up: "up", down: "down" } as const;

type Item = { key: string; fa: StreamerPlayer; row: MarketRow; breakout?: undefined } | { key: string; fa: StreamerPlayer | null; row: MarketRow | undefined; breakout: BreakoutRow };

/** The free agents, by what each adds to the week or to one day of it. A tap opens who would leave for him. */
export function Market({ model, io, desk, day, onDay, head }: { model: WeekModel; io: MarketIo; desk: DeskView; day: number; onDay: (day: number) => void; head: ReactElement }) {
  const { c } = useTheme();
  const { source, addsFrom } = desk;
  const { days } = source;
  const tabs = useDayTabs(days, source.todayIndex);
  const [mode, setMode] = useState<MarketMode>("week");
  const [open, setOpen] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"sort" | "window" | null>(null);
  const { window, setWindow } = useStatWindow();
  useEffect(() => void useStatWindow.persist.rehydrate(), []);
  // Never a day an add made now no longer reaches
  const target = mode === "day" ? oneDayTarget(days, day, addsFrom) : null;
  const read = useWeekMarket(model.desk, io.marketKey, mode !== "day" ? { ask: "week" } : target != null ? { ask: "day", day: target } : null, model.marks);
  const pool = read.data?.pool ?? NOBODY;
  const stats = usePlayerLines(io, pool, true);
  const list = useMarketList({ mode, answer: read.data?.market ?? null, pool, lines: stats.lines, categories: source.format === "categories", breakouts: model.breakouts.rows });
  const { filters, setFilters, sort } = list;
  const { wantBreakouts } = model;
  useEffect(() => {
    if (mode === "breakouts") wantBreakouts();
  }, [mode, wantBreakouts]);

  const items = useMemo<Item[]>(
    () =>
      mode === "breakouts"
        ? list.breakoutRows.map((b) => ({ key: `b${b.candidate.beneficiary.player_id}`, fa: b.fa, row: b.fa ? list.rowOf.get(b.fa.player_id) : undefined, breakout: b }))
        : list.shown.map(({ fa, row }) => ({ key: String(fa.player_id), fa, row })),
    [mode, list.breakoutRows, list.rowOf, list.shown]
  );
  const waiting = read.loading || (mode === "breakouts" && model.breakouts.loading);

  const top = (
    <>
      {head}
      <View style={{ paddingHorizontal: 16, gap: 11, paddingBottom: 12 }}>
        <Segments value={mode} onChange={setMode} of={MODES} />
        {mode === "breakouts" ? (
          <Quiet>A starter is out and his minutes go to someone.</Quiet>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 12, borderRadius: 11 * c.round, backgroundColor: c.surface2 }}>
            <Icon name="magnifyingglass" size={14} ink="text3" />
            <TextInput
              accessibilityLabel="Search free agents"
              value={filters.query}
              onChangeText={(query) => setFilters({ query })}
              placeholder="Name or team"
              placeholderTextColor={c.text3}
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              maxFontSizeMultiplier={1.35}
              style={{ flex: 1, height: 40, fontFamily: FACE.sans, fontSize: 15, color: c.text }}
            />
          </View>
        )}
      </View>
      {mode === "day" && days.length > 1 && target != null ? <Strip tabs={tabs} at={target} onAt={onDay} shut={(i) => days[i].kind === "past" || i < (addsFrom ?? 0)} /> : null}
      {mode !== "breakouts" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: mode === "day" ? 11 : 0, gap: 7 }} style={{ flexGrow: 0 }}>
          <Pill on={sort != null} onPress={() => setSheet("sort")} more>{sort ? `By ${sort.label}` : "By gain"}</Pill>
          <Pill on={false} onPress={() => setSheet("window")} more>{windowLabel(window)}</Pill>
          {MARKET_POSITIONS.filter((p) => p !== "all").map((p) => (
            <Pill key={p} on={filters.position === p} onPress={() => setFilters({ position: filters.position === p ? "all" : p })}>{p}</Pill>
          ))}
          <Pill on={filters.hideInjured} onPress={() => setFilters({ hideInjured: !filters.hideInjured })}>Healthy</Pill>
          <Pill on={filters.hideWaivers} onPress={() => setFilters({ hideWaivers: !filters.hideWaivers })}>No waivers</Pill>
          <Pill on={filters.b2bOnly} onPress={() => setFilters({ b2bOnly: !filters.b2bOnly })}>B2B</Pill>
        </ScrollView>
      ) : null}
      <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 4 }}>
        {addsFrom != null ? <T size={12.5} ink="warn">Today&apos;s games have started, so an add counts from {days[addsFrom] ? `${days[addsFrom].dow} ${monthDay(days[addsFrom].date)}` : "next week"}.</T> : null}
        <T size={12.5} ink="text3">{read.data ? marketSummary({ mode, found: pool.length, breakouts: model.breakouts.rows, room: read.data.market.room }) : " "}</T>
        {stats.failed ? <Failed {...stats.failed} /> : null}
      </View>
      <Rule />
      <Choose
        title="Sort by"
        open={sheet === "sort"}
        onClose={() => setSheet(null)}
        of={[{ key: "gain", title: mode === "day" ? "What he adds that day" : "What he adds to your week" }, ...list.cols.map((s) => ({ key: s.key as string, title: s.name[0].toUpperCase() + s.name.slice(1), say: s.better === "low" ? "Fewest first" : null }))]}
        value={sort?.key ?? "gain"}
        onPick={(key) => list.setSort(list.cols.find((s) => s.key === key)?.key ?? null)}
      />
      <Choose title="Averages over" open={sheet === "window"} onClose={() => setSheet(null)} of={WINDOWS.map((w) => ({ key: w, title: w === "season" ? "The season" : `${windowWords(w, "each player's").replace(/^each/, "Each")}` }))} value={window} onPick={setWindow} />
    </>
  );

  const failed = read.failed ?? null;
  return (
    <FlatList
      data={failed ? [] : items}
      keyExtractor={(it) => it.key}
      extraData={[open, target, sort, window, stats, read.data]}
      renderItem={({ item }) => (
        <Agent
          item={item}
          model={model}
          io={io}
          desk={desk}
          target={target}
          sort={sort}
          cols={list.cols}
          stats={stats}
          open={item.fa != null && item.fa.player_id === open}
          onOpen={() => item.fa && setOpen(item.fa.player_id === open ? null : item.fa.player_id)}
        />
      )}
      ItemSeparatorComponent={Rule}
      ListHeaderComponent={top}
      ListEmptyComponent={
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 44, paddingHorizontal: 24 }}>
          {failed ? (
            <>
              <T size={14.5} ink="text2" style={{ textAlign: "center" }}>{failed.why}</T>
              <Btn onPress={failed.again}>Try again</Btn>
            </>
          ) : waiting ? (
            <ActivityIndicator color={c.text3} accessibilityLabel="Weighing the free agents" />
          ) : (
            <T size={14.5} ink="text2" style={{ textAlign: "center" }}>{emptySay({ mode, day: target, ranked: list.ranked.length })}</T>
          )}
        </View>
      }
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 28 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={12}
    />
  );
}

/** Why a part couldn't be read, and the way to ask again. */
function Failed({ why, again }: MarketFailed) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <T size={13} ink="text2" style={{ flex: 1 }}>{why}</T>
      <Btn onPress={again}>Try again</Btn>
    </View>
  );
}

function Pill({ children, on, more, onPress }: { children: ReactNode; on: boolean; more?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} hitSlop={{ top: 6, bottom: 6 }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16 * c.round, borderWidth: 1, borderColor: on ? c.accent : c.line2, backgroundColor: on ? alpha(c.accent, 0.14) : "transparent", opacity: pressed ? 0.6 : 1 })}>
      <T size={13} face="medium" ink={on ? "text" : "text2"}>{children}</T>
      {more ? <Icon name="chevron.down" size={9} ink="text3" /> : null}
    </Pressable>
  );
}

interface AgentProps {
  item: Item;
  model: WeekModel;
  io: MarketIo;
  desk: DeskView;
  target: number | null;
  sort: MarketCol | null;
  cols: readonly MarketCol[];
  stats: MarketStats;
  open: boolean;
  onOpen: () => void;
}

function Agent({ item, open, onOpen, ...rest }: AgentProps) {
  const { c } = useTheme();
  const { fa, row, breakout } = item;
  return (
    <View style={{ backgroundColor: open ? c.surface : "transparent" }}>
      {breakout ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 11, gap: 3 }}>
          <T size={12.5} ink="text2"><T size={11} face="monoMed" ink="down">{breakout.candidate.injured_player.status}</T>  {breakoutWhy(breakout.candidate)}</T>
        </View>
      ) : null}
      {fa && row ? <Row fa={fa} row={row} open={open} onOpen={onOpen} {...rest} /> : breakout ? <Elsewhere breakout={breakout} /> : null}
      {breakout ? <T size={12} ink="text3" style={{ paddingHorizontal: 16, paddingBottom: 11 }}>{breakoutSignals(breakout.candidate)}</T> : null}
      {open && fa && row ? <Opened fa={fa} {...rest} /> : null}
    </View>
  );
}

function Row({ fa, row, desk, target, sort, stats, open, onOpen }: { fa: StreamerPlayer; row: MarketRow } & Omit<AgentProps, "item" | "model" | "io" | "cols">) {
  const gain = row.best ? gainFor(row.best, target) : null;
  const waivers = waiversTag(fa);
  const injured = injuryTag(fa);
  const line = fa.nba_player_id != null ? stats.lines.get(fa.nba_player_id) : undefined;
  // The last window's stand in, pale, while the one picked is read
  const stat = sort && line ? fmtStat(line[sort.key], sort.digits) : null;
  const added = gain == null ? "–" : signed(gain);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={[fa.name, agentFacts(fa, row), waivers, injured, stat && !stats.stale && `${stat} ${sort!.name}`, gain != null && `${added} to your ${target != null ? "day" : "week"}`].filter(Boolean).join(", ")}
      onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, minHeight: 62, opacity: pressed ? 0.6 : 1 })}
    >
      <Face id={fa.nba_player_id} name={fa.name} size={36} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={15} face="medium" lines={1} style={{ flexShrink: 1 }}>{fa.name}</T>
          {injured ? <T size={10.5} face="monoMed" ink="warn">{injured}</T> : null}
        </View>
        <T size={12} ink="text3" lines={1}>{agentFacts(fa, row)}{waivers ? <T size={12} ink="warn"> · {waivers.toLowerCase()}</T> : null}</T>
      </View>
      <DaysOf states={row.strip} days={desk.source.days} target={target} />
      <View style={{ width: 58, alignItems: "flex-end", gap: 1 }}>
        {sort ? (
          <>
            <T size={15} face="monoMed" style={{ opacity: stats.stale ? 0.4 : 1 }}>{stat ?? "–"}</T>
            <T size={11} face="mono" ink={GAIN_INK[gainSign(gain)]}>{added}</T>
          </>
        ) : (
          <T size={15} face="monoMed" ink={GAIN_INK[gainSign(gain)]}>{added}</T>
        )}
      </View>
    </Pressable>
  );
}

/** The week in a strip: a filled day is a game that would count, a pale one a game with no spot open for it. */
function DaysOf({ states, days, target }: { states: readonly StripState[]; days: readonly WeekDay[]; target: number | null }) {
  const { c } = useTheme();
  const fill = { open: c.preview, busy: mix(c.preview, c.bg, 0.3), past: c.line2, none: c.surface2 } satisfies Record<StripState, string>;
  // A long week goes on a second line rather than into his name
  return (
    <View accessibilityElementsHidden style={{ flexDirection: "row", flexWrap: "wrap", gap: 2, width: 7 * 9 }}>
      {states.map((s, i) => (
        <View key={days[i]?.date ?? i} style={{ width: 7, height: 14, borderRadius: 2 * c.round, backgroundColor: fill[s], opacity: target != null && target !== i ? 0.35 : 1 }} />
      ))}
    </View>
  );
}

/** A breakout who isn't on the team's market: somebody in the league has him, or the search didn't reach him. */
function Elsewhere({ breakout: { candidate } }: { breakout: BreakoutRow }) {
  const b = candidate.beneficiary;
  const opens = b.nba_player_id != null;
  return (
    <Pressable disabled={!opens} accessibilityRole={opens ? "link" : undefined} onPress={() => openPlayer(b.nba_player_id!)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
      <Face id={b.nba_player_id} name={b.name} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} face="medium" ink="text2" lines={1}>{b.name}</T>
        <T size={12} ink="text3">{b.team} · {b.position}</T>
      </View>
      <T size={12} ink="text3">Not on your market</T>
    </Pressable>
  );
}

/** Under a free agent: his averages, and everyone he could take the place of, the least to lose first. */
function Opened({ fa, model, io, desk, target, cols, stats }: { fa: StreamerPlayer } & Omit<AgentProps, "item" | "open" | "onOpen" | "sort">) {
  const { c } = useTheme();
  const { does } = useSport();
  const window = useStatWindow((s) => s.window);
  const roster = useMemo(() => new Map(weekRoster(desk.source).map((p) => [p.id, p])), [desk.source]);
  const offers = useWeekMarket(model.desk, io.marketKey, { ask: "drops", player: fa.player_id, day: target, from: null }, model.marks);
  const line = fa.nba_player_id != null ? stats.lines.get(fa.nba_player_id) : undefined;
  const market = offers.data?.market;
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 2, gap: 14 }}>
      {line ? (
        <View style={{ gap: 7 }}>
          <Label>{stats.stale ? `Reading ${windowWords(window, "his")}` : `A game, ${windowWords(window, "his")}`}</Label>
          <View accessibilityElementsHidden={stats.stale} style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 9, opacity: stats.stale ? 0.4 : 1 }}>
            {cols.map((s) => (
              <View key={s.key} accessible accessibilityLabel={`${fmtStat(line[s.key], s.digits)} ${s.name}`} style={{ width: "16.66%", gap: 1 }}>
                <T size={14} face="mono">{fmtStat(line[s.key], s.digits)}</T>
                <T size={10} face="monoMed" ink="text3">{s.label}</T>
              </View>
            ))}
          </View>
        </View>
      ) : stats.season ? (
        <Quiet>No games in {stats.season}.</Quiet>
      ) : null}
      <View style={{ gap: 7 }}>
        <Label>Make room{market ? ` · ${market.priced ? "least to lose the rest of the season" : "your weakest players"}` : ""}</Label>
        {offers.failed ? (
          <Failed {...offers.failed} />
        ) : !market ? (
          <ActivityIndicator color={c.text3} style={{ alignSelf: "flex-start", paddingVertical: 8 }} />
        ) : (
          market.drops.map((o) => {
            const p = o.drop != null ? roster.get(o.drop) : null;
            const gain = gainFor(o, target);
            const facts = [p && (p.season != null ? `${pts(p.season)} rest of season` : `${pts(p.avg)} a game`), target != null && `${signed(o.week)} week`].filter(Boolean).join(" · ");
            return (
              <View key={o.drop ?? "open"} accessible style={{ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 34 }}>
                <T size={14} face="medium" lines={1} style={{ flexShrink: 1 }}>{o.drop == null ? "Open roster spot" : (p?.name ?? `#${o.drop}`)}</T>
                <T size={12} ink="text3" lines={1} style={{ flex: 1 }}>{facts}</T>
                <T size={14} face="monoMed" ink={GAIN_INK[gainSign(gain)]}>{signed(gain)}</T>
              </View>
            );
          })
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Btn primary onPress={() => openOnSite(model.demo ? deskHref(WEEK_DESK, "nba") : `${WEEK_DESK}?market&team=${model.team!.id}`)}>Add him on the website</Btn>
        {fa.nba_player_id != null && does.scout ? <Btn onPress={() => openPlayer(fa.nba_player_id!)}>Scout him</Btn> : null}
      </View>
    </View>
  );
}
