import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View, useWindowDimensions } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import type { Pickup } from "@cv/core/desks/team/season";
import { scoreAtEnd, scoreNow } from "@cv/core/desks/week/categories";
import { pts } from "@cv/core/desks/week/format";
import { userMessage } from "@cv/core/lib/api-error";
import { openGrid } from "@cv/core/lib/week-desk";
import { toast } from "@cv/core/platform/toast";
import type { WeekGrid } from "@cv/core/types/week-desk";
import { openOnSite } from "~/site";
import { Choose } from "~/ui/choose";
import { Say } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import { MarketSheet, type Replacing } from "./Market";
import { useBrought, usePickupBrought } from "./brought";
import { Doing, Lineups } from "./Lineups";
import { Facts } from "./Matchup";
import { Options } from "./Options";
import { Staged } from "./Staged";
import { Top, useDayWord } from "./Top";
import { useLaterWeek, type WeekModel } from "./model";
import { useScroller } from "./scroller";
import { Band, PEEK, Unders, useSeam, useSeamPull, useSide, type BandTeam, type Seam } from "./seam";

/** A team's week: its lineup of a day as a table, which the opponent's is pulled into from the right, for the matchup and then for theirs. */
export function WeekScreen({ model }: { model: WeekModel }) {
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { team, ahead } = model;
  const picked = model.weeks?.picked ?? null;
  const later = picked?.kind === "ahead" ? picked.period : null;
  return (
    <SportProvider sport={model.sport}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
        {later == null ? <Body key={`${team?.id}-${picked?.period ?? "now"}`} model={model} /> : null}
        {team && ahead ? ahead.periods.map((period) => <Later key={`${team.id}-${period}`} base={{ ...model, team, ahead }} period={period} shown={period === later} />) : null}
      </View>
    </SportProvider>
  );
}

/** A later week. Out of sight it is still there while something is staged on it. */
function Later({ base, period, shown }: { base: Parameters<typeof useLaterWeek>[0]; period: number; shown: boolean }) {
  const model = useLaterWeek(base, period);
  return shown ? <Body model={model} /> : null;
}

/** What each side has: so far, at the end of a finished week, or as it is expected of a later one. */
function scoresOf({ kind, weeks, desk }: WeekModel, grid: WeekGrid | null): readonly [Omit<BandTeam, "name">, Omit<BandTeam, "name">] {
  const none = { score: null };
  if (!grid) return [none, none];
  const ahead = kind === "ahead";
  const result = kind === "past" ? weeks?.choices.find((w) => w.kind === "past" && w.period === weeks.picked?.period)?.result : null;
  if (desk.data?.desk.source.format === "categories") {
    // Null: nobody can say how that week of theirs ends
    const score = result ?? (ahead ? scoreAtEnd(grid) : scoreNow(grid));
    const say = (n: number) => ({ score: String(Math.round(n)), unit: ahead ? "cats proj" : "cats" });
    return score ? [say(score.you), say(score.opp)] : [none, none];
  }
  if (ahead) return [{ score: pts(grid.projected.you), soon: true }, { score: pts(grid.projected.opp), soon: true }];
  const { you, opp } = result ?? grid.now;
  return [{ score: pts(you) }, { score: pts(opp) }];
}

function Body({ model }: { model: WeekModel }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { status, desk: line, again, team, teams, weeks } = model;
  const { link } = line;
  const data = status === "ready" ? line.data : null;
  const desk = data?.desk ?? null;
  const grid = useMemo(() => (desk ? openGrid(desk) : null), [desk]);
  // The matchup stands ready beside the roster: a finger can bring it in at any time
  useEffect(() => link.setLook({ matchup: true }), [link]);
  const [pulled, setPulled] = useState(false);
  const pull = async () => {
    setPulled(true);
    const { error } = await again();
    setPulled(false);
    if (error) toast.error(userMessage(error, "The week could not be read again."));
  };
  // A day is one of its own matchup's: when the next one starts, the desk opens on that one's today
  const period = desk?.source.period ?? null;
  const [asked, setAsked] = useState<{ period: number | null; day: number } | null>(null);
  const setDay = useCallback((to: number) => setAsked({ period, day: to }), [period]);
  const day = (asked?.period === period ? asked.day : null) ?? desk?.source.todayIndex ?? data?.today_day ?? desk?.grid.viewDay ?? 0;
  const dayWord = useDayWord();

  const seam = useSeam(width);
  const scroller = useScroller();
  const [player, setPlayer] = useState<number | null>(null);
  const [market, setMarket] = useState<{ open: boolean; replacing: Replacing | null; first?: Pickup["add"] }>({ open: false, replacing: null });
  const [picking, setPicking] = useState(false);
  /** How high what is staged stands over the page. */
  const [tall, setTall] = useState(0);
  const add = useCallback(() => setMarket({ open: true, replacing: null }), []);
  const closeMarket = useCallback(() => setMarket((m) => ({ ...m, open: false })), []);

  useBrought(model, useCallback(() => {
    seam.go(0);
    setAsked(null);
    setPlayer(null);
    closeMarket();
  }, [seam, closeMarket]));
  usePickupBrought(model, useCallback((drop, add) => setMarket({ open: true, replacing: { player: drop, from: null }, first: add }), []));

  const theirName = desk?.source.opp.name || weeks?.choices.find((w) => w.period === weeks.picked?.period)?.opp || null;
  // A week with nobody across from you has only your roster
  const alone = desk != null && !theirName;
  useEffect(() => {
    if (alone) seam.go(0);
  }, [alone, seam]);
  const [yours, theirs] = scoresOf(model, grid);
  const top = <Top model={model} desk={desk} grid={grid} seam={seam} day={day} onDay={setDay} />;
  const band = team ? <Band seam={seam} you={{ name: team.name, ...yours }} opp={theirName && desk ? { name: theirName, ...theirs } : null} onTeam={teams.length > 1 ? () => setPicking(true) : undefined} /> : null;
  const pick = <Choose title="Your teams" open={picking} onClose={() => setPicking(false)} of={teams.map((t) => ({ key: t.id, title: t.name, say: t.tag }))} value={team?.id ?? null} onPick={model.selectTeam} />;

  if (!desk || !grid) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {top}
        {band}
        {status === "loading" ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading the week" style={{ paddingVertical: 90 }} />
        ) : status === "no-team" ? (
          <Say title="No teams yet" say="Add an ESPN or Yahoo team on the website and its week shows here." door="Add a team" onPress={() => openOnSite(`${ACCOUNT.href}?add`)} />
        ) : status === "error" ? (
          <Say title="The week could not be read" say={model.message} door="Try again" onPress={() => void pull()} busy={pulled} />
        ) : (
          <Say title="No week to show" say="This team has no matchup now." door="Look again" onPress={() => void pull()} busy={pulled} />
        )}
        {pick}
      </ScrollView>
    );
  }

  const { matchup, source } = desk;
  const here = source.days[day];
  const word = here ? dayWord(here, source.todayIndex) : "";
  const peek = theirName ? PEEK : 0;
  const unread = line.undrawn ? (
    <Say title="The matchup could not be read" say={userMessage(line.undrawn, "Check your connection.")} door="Try again" onPress={() => link.redraw()} />
  ) : (
    <ActivityIndicator color={c.text3} accessibilityLabel="Reading the matchup" style={{ paddingVertical: 90 }} />
  );
  return (
    <>
      <Animated.ScrollView
        ref={scroller.ref}
        {...scroller.measures}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 28 + tall }}
        refreshControl={model.demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}
      >
        {top}
        <View style={{ zIndex: 1 }}>{band}</View>
        <Pulls seam={seam} enabled={!alone}>
          <Lineups model={model} desk={desk} grid={grid} day={day} width={width} word={word} seam={seam} peek={peek} scroller={scroller} onPlayer={setPlayer} onAdd={add} />
          <Unders seam={seam}>
            <Doing model={model} desk={desk} grid={grid} day={day} word={word} onAdd={add} />
            {matchup ? <Facts view={matchup} source={source} day={day} width={width} word={word} /> : theirName ? unread : null}
            {matchup || !theirName ? null : unread}
          </Unders>
        </Pulls>
      </Animated.ScrollView>
      <Staged model={model} desk={desk} grid={grid} onHeight={setTall} />
      <Options
        model={model}
        desk={desk}
        grid={grid}
        day={day}
        player={player}
        onClose={() => setPlayer(null)}
        onMarket={(drop, from) => setMarket({ open: true, replacing: drop != null ? { player: drop, from } : null })}
      />
      <MarketSheet open={market.open} model={model} io={model.market} desk={desk} day={day} onDay={setDay} replacing={market.replacing} first={market.first} onClose={closeMarket} />
      {pick}
    </>
  );
}

/** With the other side in view, a finger anywhere here moves the edge between the two. On your roster it slides a player. */
function Pulls({ seam, enabled, children }: { seam: Seam; enabled: boolean; children: ReactNode }) {
  const side = useSide(seam);
  return (
    <GestureDetector gesture={useSeamPull(seam, enabled && side > 0)}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  );
}
