import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSport } from "@cv/core/desks/desk/useSport";
import type { Pickup } from "@cv/core/desks/team/season";
import { gainText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName, signed } from "@cv/core/desks/week/format";
import { agentFacts, breakoutSignals, breakoutWhy, emptySay, gainFor, gainSign, injuryTag, marketModes, marketPositions, marketSummary, useMarketList, waiversTag, windowWords, type MarketMode } from "@cv/core/desks/week/market";
import type { MarketIo } from "@cv/core/desks/week/io";
import { usePlayerLines, type MarketStats } from "@cv/core/desks/week/usePlayerLines";
import { useStatWindow } from "@cv/core/desks/week/useStatWindow";
import { useWeekMarket, type MarketFailed } from "@cv/core/desks/week/useWeekDesk";
import { useSeason } from "@cv/core/hooks/useSeason";
import { oneDayTarget, type BreakoutRow, type MarketCol } from "@cv/core/lib/market";
import { fmtStat } from "@cv/core/lib/scout";
import { windowLabel } from "@cv/core/lib/statWindow";
import { unlikely } from "@cv/core/lib/turns";
import { pickAgain, weekRoster, type Pick } from "@cv/core/lib/week-desk";
import type { DeskView, MarketRow, StripState, WeekDay, WeekMarketAsk } from "@cv/core/types/week-desk";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { openPlayer } from "~/player";
import { Btn, Face, Icon, Label, Rule, Segments, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { MainButton } from "~/ui/main-button";
import { Name } from "~/ui/name";
import { Quiet } from "~/ui/page";
import { FACE, alpha, mix, useTheme } from "~/ui/theme";
import { Strip, useDayTabs } from "./Days";
import type { WeekModel } from "./model";

const NOBODY: StreamerPlayer[] = [];
const MODE_WORDS = { week: "Week", day: "One day", breakouts: "Breakouts" } satisfies Record<MarketMode, string>;
const WINDOWS = ["season", "l5", "l10", "l15", "l30"];
const GAIN_INK = { none: "text3", flat: "text3", up: "up", down: "down" } as const;

type Item = { key: string; fa: StreamerPlayer; row: MarketRow; breakout?: undefined } | { key: string; fa: StreamerPlayer | null; row: MarketRow | undefined; breakout: BreakoutRow };

/** Whose place a free agent is looked for: made now, or for the later day (`from`). */
export interface Replacing {
  player: number;
  from: number | null;
}

interface MarketProps {
  model: WeekModel;
  io: MarketIo;
  desk: DeskView;
  day: number;
  onDay: (day: number) => void;
  /** Null: whoever adds the most, for anybody of yours. */
  replacing: Replacing | null;
  /** Who stands first and open: another screen brought him. */
  first?: Pickup["add"];
  /** Puts it away, for what comes after it. */
  onClose: () => void;
}

/** The free agents on a sheet over the page. */
export function MarketSheet({ open, ...rest }: Omit<MarketProps, "io" | "desk"> & { open: boolean; io: MarketIo | null; desk: DeskView | null }) {
  const { c } = useTheme();
  const { io, desk, onClose } = rest;
  return (
    <Modal visible={open && io != null && desk != null} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: c.bg }}>{io && desk ? <Market {...rest} io={io} desk={desk} /> : null}</View>
    </Modal>
  );
}

/** The free agents, by what each adds to the week or to one day of it. A tap opens who would leave for him, and one of those stages the two. */
function Market({ model, io, desk, day, onDay, replacing, first, onClose }: MarketProps) {
  const { c } = useTheme();
  const sport = useSport();
  const { source, addsFrom } = desk;
  const { days } = source;
  const tabs = useDayTabs(days, source.todayIndex);
  const under = useSafeAreaInsets().bottom;
  const [mode, setMode] = useState<MarketMode>("week");
  const out = replacing ? weekRoster(source).find((p) => p.id === replacing.player) : null;
  const [open, setOpen] = useState<number | null>(first?.espnId ?? null);
  const [sheet, setSheet] = useState<"sort" | "window" | null>(null);
  const { window, setWindow } = useStatWindow();
  useEffect(() => void useStatWindow.persist.rehydrate(), []);
  // Never a day an add made now no longer reaches
  const target = mode === "day" ? oneDayTarget(days, day, addsFrom) : null;
  const ask = useMemo<WeekMarketAsk | null>(
    () => (replacing ? { ask: "replace", ...replacing } : mode !== "day" ? { ask: "week" } : target != null ? { ask: "day", day: target } : null),
    [replacing, mode, target]
  );
  const read = useWeekMarket(model.desk, io.marketKey, ask, model.marks);
  const pool = read.data?.pool ?? NOBODY;
  const stats = usePlayerLines(io, pool, sport.does.stats);
  const list = useMarketList({ mode, answer: read.data?.market ?? null, pool, lines: stats.lines, categories: source.format === "categories", sport, breakouts: model.breakouts.rows });
  const { filters, setFilters, sort } = list;
  const { wantBreakouts } = model;
  useEffect(() => {
    if (mode === "breakouts") wantBreakouts();
  }, [mode, wantBreakouts]);

  const items = useMemo<Item[]>(
    () =>
      mode === "breakouts"
        ? list.breakoutRows.map((b) => ({ key: `b${b.candidate.beneficiary.player_id}`, fa: b.fa, row: b.fa ? list.rowOf.get(b.fa.player_id) : undefined, breakout: b }))
        : [...list.shown].sort((a, b) => Number(b.fa.player_id === first?.espnId) - Number(a.fa.player_id === first?.espnId)).map(({ fa, row }) => ({ key: String(fa.player_id), fa, row })),
    [mode, list.breakoutRows, list.rowOf, list.shown, first]
  );
  // Another screen looks over the season, and this list only over the week
  const missing = first && read.data && !pool.some((fa) => fa.player_id === first.espnId) ? first : null;
  const waiting = read.loading || (mode === "breakouts" && model.breakouts.loading);

  const { tray } = model;
  const pick = (add: Pick) => {
    void tray.pick(add);
    onClose();
  };
  const later = replacing?.from != null ? days[replacing.from]?.dow : null;

  const top = (
    <>
      <View style={{ paddingHorizontal: 16, gap: 11, paddingBottom: 12 }}>
        {replacing ? null : <Segments value={mode} onChange={setMode} of={marketModes(sport).map((m) => [m.id, MODE_WORDS[m.id]] as const)} />}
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
          {list.cols.length ? (
            <>
              <Pill on={sort != null} onPress={() => setSheet("sort")} more>{sort ? `By ${sort.label}` : source.format === "categories" ? "By value" : "By gain"}</Pill>
              <Pill on={false} onPress={() => setSheet("window")} more>{windowLabel(window)}</Pill>
            </>
          ) : null}
          {marketPositions(sport).filter((p) => p !== "all").map((p) => (
            <Pill key={p} on={filters.position === p} onPress={() => setFilters({ position: filters.position === p ? "all" : p })}>{p}</Pill>
          ))}
          <Pill on={filters.hideInjured} onPress={() => setFilters({ hideInjured: !filters.hideInjured })}>Healthy</Pill>
          <Pill on={filters.hideWaivers} onPress={() => setFilters({ hideWaivers: !filters.hideWaivers })}>No waivers</Pill>
          {sport.market.backToBacks ? <Pill on={filters.b2bOnly} onPress={() => setFilters({ b2bOnly: !filters.b2bOnly })}>B2B</Pill> : null}
        </ScrollView>
      ) : null}
      <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 4 }}>
        {addsFrom != null ? <T size={12.5} ink="warn">Today&apos;s games have started, so an add counts from {days[addsFrom] ? `${days[addsFrom].dow} ${monthDay(days[addsFrom].date)}` : "next week"}.</T> : null}
        {missing ? <T size={12.5} ink="warn">{shortName(missing.name)} isn&apos;t here. This list leaves out who is hurt or has no game left this week.</T> : null}
        <T size={12.5} ink="text3">{read.data ? out ? `What each would add in place of ${shortName(out.name)}.` : marketSummary({ mode, found: pool.length, breakouts: model.breakouts.rows, room: read.data.market.room }) : " "}</T>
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
    <>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 8, paddingTop: 14, paddingBottom: 8 }}>
        <View accessible accessibilityRole="header" style={{ flex: 1 }}>
          <T size={19} face="semi" lines={1} fits={0.75}>{out ? `Replace ${shortName(out.name)}${later ? ` from ${later}` : ""}` : "Add a player"}</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="xmark" size={16} />
        </Pressable>
      </View>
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
          replacing={replacing}
          onPick={pick}
          onScout={(id) => {
            onClose();
            openPlayer(id);
          }}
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
      contentContainerStyle={{ paddingBottom: under + 28 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={12}
    />
    </>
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
  replacing: Replacing | null;
  /** Stages him, and who leaves for him. */
  onPick: (add: Pick) => void;
  onScout: (nbaId: number) => void;
}

function Agent({ item, open, onOpen, ...rest }: AgentProps) {
  const { c } = useTheme();
  const { regularSeasonEnd } = useSeason();
  const { fa, row, breakout } = item;
  return (
    <View style={{ backgroundColor: open ? c.surface : "transparent" }}>
      {breakout ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 11, gap: 3 }}>
          <T size={12.5} ink="text2"><T size={11} face="monoMed" ink="down">{breakout.candidate.injured_player.status}</T>  {breakoutWhy(breakout.candidate, regularSeasonEnd)}</T>
        </View>
      ) : null}
      {fa && row ? <Row fa={fa} row={row} open={open} onOpen={onOpen} {...rest} /> : breakout ? <Elsewhere breakout={breakout} onScout={rest.onScout} /> : null}
      {breakout ? <T size={12} ink="text3" style={{ paddingHorizontal: 16, paddingBottom: 11 }}>{breakoutSignals(breakout.candidate, rest.desk.source.format === "categories")}</T> : null}
      {open && fa && row ? <Opened fa={fa} {...rest} /> : null}
    </View>
  );
}

function Row({ fa, row, desk, target, sort, stats, open, onOpen }: { fa: StreamerPlayer; row: MarketRow } & Omit<AgentProps, "item" | "model" | "io" | "cols" | "replacing" | "onPick" | "onScout">) {
  const byStats = desk.source.format === "categories";
  const facts = agentFacts(fa, row, { sport: useSport(), byStats, day: target });
  const gain = row.best ? gainFor(row.best, target) : null;
  const waivers = waiversTag(fa);
  const injured = injuryTag(fa);
  const line = fa.nba_player_id != null ? stats.lines.get(fa.nba_player_id) : undefined;
  // The last window's would be read as the new one's: nothing until those are in
  const stat = sort && line && !stats.stale ? fmtStat(line[sort.key], sort.digits) : null;
  const added = gain == null ? "–" : signed(gain);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={[fa.name, facts, waivers, injured, stat && `${stat} ${sort!.name}`, gain != null && `${gainText(gain, byStats)} to your ${target != null ? "day" : "week"}`].filter(Boolean).join(", ")}
      onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, minHeight: 62, opacity: pressed ? 0.6 : 1 })}
    >
      <Face id={fa.nba_player_id} name={fa.name} size={36} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Name of={fa.name} size={15} face="medium" />
          {injured ? <T size={10.5} face="monoMed" ink="warn">{injured}</T> : null}
        </View>
        <T size={12} ink="text3" lines={1}>{facts}{waivers ? <T size={12} ink="warn"> · {waivers.toLowerCase()}</T> : null}</T>
      </View>
      <DaysOf row={row} days={desk.source.days} target={target} />
      <View style={{ width: 58, alignItems: "flex-end", gap: 1 }}>
        {sort ? (
          <>
            <T size={15} face="monoMed">{stat ?? "–"}</T>
            <T size={11} face="mono" ink={GAIN_INK[gainSign(gain)]}>{added}</T>
          </>
        ) : (
          <T size={15} face="monoMed" ink={GAIN_INK[gainSign(gain)]}>{added}</T>
        )}
      </View>
    </Pressable>
  );
}

/** The week in a strip: a filled day is a game that would count, a pale one a game with no spot open for it, a low one a game he likelier sits out. */
function DaysOf({ row: { strip: states, turns }, days, target }: { row: MarketRow; days: readonly WeekDay[]; target: number | null }) {
  const { c } = useTheme();
  const fill = { open: c.preview, busy: mix(c.preview, c.bg, 0.3), past: c.line2, none: c.surface2 } satisfies Record<StripState, string>;
  // A long week goes on a second line rather than into his name
  return (
    <View accessibilityElementsHidden style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 2, width: 7 * 9 }}>
      {states.map((s, i) => (
        <View key={days[i]?.date ?? i} style={{ width: 7, height: unlikely(turns, i) ? 6 : 14, marginVertical: unlikely(turns, i) ? 4 : 0, borderRadius: 2 * c.round, backgroundColor: fill[s], opacity: target != null && target !== i ? 0.35 : 1 }} />
      ))}
    </View>
  );
}

/** A breakout who isn't on the team's market: somebody in the league has him, or the search didn't reach him. */
function Elsewhere({ breakout: { candidate }, onScout }: { breakout: BreakoutRow; onScout: (nbaId: number) => void }) {
  const b = candidate.beneficiary;
  const opens = b.nba_player_id != null;
  return (
    <Pressable disabled={!opens} accessibilityRole={opens ? "link" : undefined} onPress={() => onScout(b.nba_player_id!)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
      <Face id={b.nba_player_id} name={b.name} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <Name of={b.name} size={15} face="medium" ink="text2" />
        <T size={12} ink="text3">{b.team} · {b.position}</T>
      </View>
      <T size={12} ink="text3">Not on your market</T>
    </Pressable>
  );
}

/** Under a free agent: his averages, and everyone he could take the place of, the least to lose first. */
function Opened({ fa, model, io, desk, target, cols, stats, replacing, onPick, onScout }: { fa: StreamerPlayer } & Omit<AgentProps, "item" | "open" | "onOpen" | "sort">) {
  const { c } = useTheme();
  const sport = useSport();
  const window = useStatWindow((s) => s.window);
  const roster = useMemo(() => new Map(weekRoster(desk.source).map((p) => [p.id, p])), [desk.source]);
  const asked = useMemo<WeekMarketAsk | null>(() => (replacing ? null : { ask: "drops", player: fa.player_id, day: target, from: null }), [replacing, fa.player_id, target]);
  const offers = useWeekMarket(model.desk, io.marketKey, asked, model.marks);
  const staged = model.desk.choices.add;
  const line = fa.nba_player_id != null ? stats.lines.get(fa.nba_player_id) : undefined;
  const market = offers.data?.market;
  const byStats = desk.source.format === "categories";
  const priced = (n: number | null) => `${pts(n)}${byStats ? " value" : ""}`;
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 2, gap: 14 }}>
      {stats.stale ? (
        <ActivityIndicator color={c.text3} accessibilityLabel={`Reading ${windowWords(window, "his")}`} style={{ alignSelf: "flex-start", paddingVertical: 8 }} />
      ) : line ? (
        <View style={{ gap: 7 }}>
          <Label>A game, {windowWords(window, "his")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 9 }}>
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
      {replacing ? (
        <MainButton onPress={() => onPick({ player: fa.player_id, drop: replacing.player, from: replacing.from })}>{`Add him, drop ${shortName(roster.get(replacing.player)?.name ?? "him")}`}</MainButton>
      ) : (
        <View>
          <Label>Make room{market ? ` · ${market.priced ? "least to lose the rest of the season" : "your weakest players"}` : ""}</Label>
          {offers.failed ? (
            <Failed {...offers.failed} />
          ) : !market ? (
            <ActivityIndicator color={c.text3} style={{ alignSelf: "flex-start", paddingVertical: 8 }} />
          ) : (
            market.drops.map((o) => {
              const p = o.drop != null ? roster.get(o.drop) : null;
              const gain = gainFor(o, target);
              const facts = [p && (p.season != null ? `${priced(p.season)}${sport.takesTurns ? " a day, " : " "}rest of season` : `${priced(p.avg)} a game`), target != null && `${signed(o.week)} week`].filter(Boolean).join(" · ");
              const name = o.drop == null ? "Open roster spot" : (p?.name ?? `#${o.drop}`);
              const on = staged?.player === fa.player_id && staged.drop === o.drop;
              return (
                <Pressable
                  key={o.drop ?? "open"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={[o.drop == null ? "Add him into the open roster spot" : `Add him, drop ${name}`, facts, gainText(gain, byStats)].filter(Boolean).join(", ")}
                  onPress={() => onPick(pickAgain({ player: fa.player_id, drop: o.drop }, staged))}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 46, borderBottomWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}
                >
                  <T size={15} face="medium" lines={1} style={{ flexShrink: 1 }}>{o.drop == null ? name : `Drop ${shortName(name)}`}</T>
                  <T size={12} ink="text3" lines={1} style={{ flex: 1 }}>{facts}</T>
                  <T size={15} face="monoMed" ink={GAIN_INK[gainSign(gain)]}>{signed(gain)}</T>
                  <Icon name={on ? "checkmark" : "chevron.right"} size={12} ink={on ? "text" : "text3"} />
                </Pressable>
              );
            })
          )}
        </View>
      )}
      {fa.nba_player_id != null && sport.does.scout ? <View style={{ flexDirection: "row" }}><Btn onPress={() => onScout(fa.nba_player_id!)}>Scout him</Btn></View> : null}
    </View>
  );
}
