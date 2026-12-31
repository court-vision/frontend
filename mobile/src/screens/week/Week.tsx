import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { SportProvider, useSport } from "@cv/core/desks/desk/useSport";
import { userMessage } from "@cv/core/lib/api-error";
import { openGrid } from "@cv/core/lib/week-desk";
import { toast } from "@cv/core/platform/toast";
import { openOnSite } from "~/site";
import { Say } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import { Pages, Strip, useDayTabs, type Tab } from "./Days";
import { Head, type WeekView } from "./Head";
import { LineupDay } from "./Lineup";
import { Market } from "./Market";
import { MatchupDay, MatchupWeek } from "./Matchup";
import type { WeekModel } from "./model";

/** A team's week: the lineup of each day, the matchup and the market. Everything in it is the server's answer; moves are made on the website for now. */
export function WeekScreen({ model }: { model: WeekModel }) {
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const [view, setView] = useState<WeekView>("lineup");
  const picked = model.weeks?.picked ?? null;
  return (
    <SportProvider sport={model.sport}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
        <Body key={`${model.team?.id}-${picked?.period ?? "now"}`} model={model} view={view === "market" && !model.market ? "lineup" : view} onView={setView} />
      </View>
    </SportProvider>
  );
}

function Body({ model, view, onView }: { model: WeekModel; view: WeekView; onView: (v: WeekView) => void }) {
  const { c } = useTheme();
  const { status, desk: line, again } = model;
  const { link } = line;
  const data = status === "ready" ? line.data : null;
  const desk = data?.desk ?? null;
  const grid = useMemo(() => (desk ? openGrid(desk) : null), [desk]);
  // The matchup, player against player, comes only when it is looked at
  useEffect(() => link.setLook({ matchup: view === "matchup" }), [link, view]);
  // The open lanes' players are named with every ask, and what the server reads itself is told of when it changes
  const { lanes } = model.beside;
  const { marks, seen } = model;
  useEffect(() => {
    if (seen) link.setKnown([], lanes.open.flatMap((l) => (l.projection?.days ?? []).map((d) => d.player.player_id)), marks);
  }, [link, lanes, marks, seen]);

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
  const setDay = (to: number) => setAsked({ period, day: to });
  const day = (asked?.period === period ? asked.day : null) ?? desk?.source.todayIndex ?? data?.today_day ?? desk?.grid.viewDay ?? 0;
  const days = desk?.source.days ?? [];
  const tabs = useDayTabs(days, desk?.source.todayIndex ?? null);
  const { words } = useSport();
  // The matchup's tabs start with the week as a whole, which a finished one opens on
  const [summed, setSummed] = useState(model.weeks?.picked?.kind === "past");
  const whole = view === "matchup" && days.length > 1;
  const week: Tab = { key: "week", top: words.spans[1], under: String(desk?.source.period ?? ""), say: "The whole week", today: false };
  const at = !whole ? day : summed ? 0 : day + 1;
  const turn = (i: number) => {
    if (whole) setSummed(i === 0);
    if (!whole || i > 0) setDay(whole ? i - 1 : i);
  };
  const head = <Head model={model} grid={grid} view={view} onView={onView} />;

  if (!desk || !grid) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {head}
        {status === "loading" ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading the week" style={{ paddingVertical: 90 }} />
        ) : status === "no-team" ? (
          <Say title="No teams yet" say="Add an ESPN or Yahoo team on the website and its week shows here." door="Add a team" onPress={() => openOnSite(`${ACCOUNT.href}?add`)} />
        ) : status === "error" ? (
          <Say title="The week could not be read" say={model.message} door="Try again" onPress={() => void pull()} busy={pulled} />
        ) : (
          <Say title="No week to show" say="This team has no matchup now." door="Look again" onPress={() => void pull()} busy={pulled} />
        )}
      </ScrollView>
    );
  }
  if (view === "market" && model.market) return <Market model={model} io={model.market} desk={desk} day={day} onDay={setDay} head={head} />;
  return (
    <ScrollView
      stickyHeaderIndices={days.length > 1 ? [1] : undefined}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 28 }}
      refreshControl={model.demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}
    >
      {head}
      {days.length > 1 ? <Strip tabs={whole ? [week, ...tabs] : tabs} at={at} onAt={turn} /> : null}
      <Pages
        // The two views have pages of their own, and so has each matchup
        key={`${view}-${period}`}
        count={tabs.length + (whole ? 1 : 0)}
        at={at}
        onAt={turn}
        page={(i) => {
          if (view === "lineup") return <LineupDay desk={desk} grid={grid} day={i} beside={model.beside} />;
          if (!desk.matchup && line.undrawn) return <Say title="The matchup could not be read" say={userMessage(line.undrawn, "Check your connection.")} door="Try again" onPress={() => link.redraw()} />;
          if (!desk.matchup) return <ActivityIndicator color={c.text3} accessibilityLabel="Reading the matchup" style={{ paddingVertical: 60 }} />;
          const on = whole ? i - 1 : i;
          return on < 0 ? <MatchupWeek view={desk.matchup} source={desk.source} /> : <MatchupDay view={desk.matchup} source={desk.source} day={on} />;
        }}
      />
    </ScrollView>
  );
}
