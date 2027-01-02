import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router, type Href } from "expo-router";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WEEK_DESK } from "@cv/core/desks/desk/routes";
import type { PartnerPickState, TeamModel } from "@cv/core/desks/team/model";
import { acrossOf, besides, change, foundGains, foundIn, foundOver, gainUnit, pickupsOf, seasonOf, shortSay, testedGains, toggled, tradesWith, triedOf, weeksOf, whole, windowsOf, type SeasonTeam, type Tried } from "@cv/core/desks/team/season";
import { useDebouncedValue } from "@cv/core/hooks/useDebouncedValue";
import { useMoveTestQuery } from "@cv/core/hooks/useTeamDesk";
import { userMessage } from "@cv/core/lib/api-error";
import { printedName } from "@cv/core/lib/names";
import { noTradesText, windowDef } from "@cv/core/lib/team-desk";
import { toast } from "@cv/core/platform/toast";
import type { ValueWindowKey } from "@cv/core/types/team-desk";
import { openPlayer } from "~/player";
import { toAdd } from "~/screens/account/add/go";
import { toPickup } from "~/to-week";
import { Choose } from "~/ui/choose";
import { Quiet, Say } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import { Band, PEEK, useSeam, useSeamPull } from "~/screens/week/seam";
import { Table } from "./Table";
import { Top } from "./Top";
import { TRYING_BAR, Trying, type TryingSay } from "./Trying";
import { Trades } from "./Trades";

const WORDS = { them: "beside your team", open: "Sets it beside your team", on: "Opens the standings", back: "Back to the two side by side", grip: "Standings" };
/** The average team in the list of who can stand across from yours. ESPN counts a league's teams from 1. */
const AVERAGE = 0;
/** A trade is asked about once nobody was tapped for this long. */
const HELD = 450;

export interface TeamScreenProps {
  model: TeamModel;
  window: ValueWindowKey;
  onWindow: (key: ValueWindowKey) => void;
  /** The team across from yours, where one is picked: the model has it too, once it is in the league that is read. */
  onPick: (pick: PartnerPickState | null) => void;
}

/**
 * A team over the season: its roster by what each player adds a week, which the league's average is pulled into from the
 * right, and then the standings, where one of its teams is picked to stand there instead.
 */
export function TeamScreen({ model, window, onWindow, onPick }: TeamScreenProps) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const top = useSafeAreaInsets().top;
  const { teams, teamId, status, partner } = model;
  const demo = model.demo != null;
  const [p, v, found] = [model.projections.data, model.values.data, model.trades.data];
  const team = teams.find((t) => t.id === teamId) ?? null;

  const season = useMemo(() => (p && v ? seasonOf(p, v) : null), [p, v]);
  const weeks = useMemo(() => (p ? weeksOf(p, v?.window ?? null, partner) : null), [p, v, partner]);
  const over = p && v && found ? foundOver(p, v, found) : 1;
  const pickups = useMemo(() => pickupsOf(found?.free_agent_moves ?? [], over), [found, over]);
  const you = season?.you ?? null;
  const them = season?.teams.find((t) => t.id === partner) ?? null;

  const seam = useSeam(width);
  const page = useRef<ScrollViewInstance>(null);
  const [picking, setPicking] = useState(false);
  const [across, setAcross] = useState(false);
  const [pulled, setPulled] = useState(false);
  const [bar, setBar] = useState(TRYING_BAR);
  const again = async () => {
    setPulled(true);
    const reads = await Promise.all([model.projections, model.values, model.trades].map((r) => r.refetch()));
    setPulled(false);
    const error = reads.find((r) => r.error)?.error;
    if (error) toast.error(userMessage(error, "The league could not be read again."));
  };

  // ---- a trade that is tried ----
  // Every league numbers its teams from 1, so a trade is one team's of yours, not only its partner's
  const [asked, setAsked] = useState<{ teamId: number | null; of: Tried } | null>(null);
  const setTried = (of: Tried | null) => setAsked(of && { teamId, of });
  const tried = asked && asked.teamId === teamId && asked.of.partner === partner ? asked.of : null;
  const trades = tradesWith(found, partner);
  // What was found over another stretch says nothing of this one
  const known = tried && found?.window.key === v?.window.key ? foundIn(trades, tried) : null;
  const both = tried != null && tried.give.length > 0 && tried.get.length > 0;
  const move = useMemo(() => (tried && both && !known && !demo ? { give: [...tried.give], get: [...tried.get], partner_league_team_id: tried.partner } : null), [tried, both, known, demo]);
  const held = useDebouncedValue(move, HELD);
  const test = useMoveTestQuery(teamId, held === move ? held : null);
  const answer = held && held === move ? test.data : undefined;
  const gains = known ? foundGains(known, over) : answer && v && season ? testedGains(answer, v, season.over) : null;
  const short = (name: string) => printedName(name).short;
  // A whole trade stands on one line, and with more than two in it there is only room for last names
  const many = tried != null && tried.give.length + tried.get.length > 2;
  const trying = ((): TryingSay | null => {
    if (!tried || !you || !them) return null;
    const names = (of: SeasonTeam, ids: readonly number[]) => ids.map((id) => of.players.find((x) => x.espnId === id)?.name).flatMap((n) => (n ? [many ? printedName(n).last : short(n)] : [])).join(" + ");
    const [give, get] = [names(you, tried.give), names(them, tried.get)];
    const say = !give
      ? "Tap who you'd give for it."
      : !get
        ? `Tap who you'd get from ${them.name.replace(/\.$/, "")}.`
        : demo
          ? "The sample league only knows the trades listed below."
          : held === move && test.error
            ? userMessage(test.error, "This trade could not be worked out.")
            : "Working it out…";
    return { title: give && get ? `${give} for ${get}` : give || get, gains, unit: gainUnit(season!.unit), also: gains ? besides(known ?? answer!.move, short) : null, say: gains ? null : say };
  })();

  // ---- the way around ----
  const pickTeam = (id: number | null) => {
    if (id != null && id === you?.id) return seam.go(0);
    onPick(id == null ? null : { teamId, id });
    seam.go(1);
  };
  const pick = <Choose title="Your teams" open={picking} onClose={() => setPicking(false)} of={teams.map((t) => ({ key: t.id, title: t.name, say: t.tag }))} value={teamId} onPick={model.onTeam} />;
  const pickAcross = season && <Choose title="Beside your team" open={across} onClose={() => setAcross(false)} of={acrossOf(season).map(({ id, name, say }) => ({ key: id ?? AVERAGE, title: name, say }))} value={them?.id ?? AVERAGE} onPick={(id) => pickTeam(id === AVERAGE ? null : id)} />;
  const head = <Top demo={demo} seam={seam} season={season} weeks={model.unsupported ? { weeks: [], you: [], them: [] } : weeks} window={window} windows={windowsOf(p)} onWindow={onWindow} />;
  const unit = season?.unit;
  const plus = (n: number | undefined) => (n != null && gains ? change(n) : null);
  const band = team ? (
    <Band
      seam={seam}
      you={{ name: team.name, score: you ? whole(you.week + (gains?.you ?? 0)) : null, unit, gain: plus(gains?.you) }}
      opp={season && you ? { name: them?.name ?? "League average", score: whole((them?.week ?? season.average) + (them ? (gains?.them ?? 0) : 0)), unit, gain: them ? plus(gains?.them) : null } : null}
      onTeam={teams.length > 1 ? () => setPicking(true) : undefined}
      onOpp={() => setAcross(true)}
      words={WORDS}
    />
  ) : null;
  const pull = useSeamPull(seam, you != null);

  const failed = model.projections.error ?? model.values.error;
  if (!season || !you) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          {head}
          {band}
          {status === "no-team" ? (
            <Say title="No teams yet" say="Add your ESPN team and its season shows here." door="Add a team" onPress={toAdd} />
          ) : status === "error" ? (
            <Say title="Your teams could not be read" say={model.message} door="Try again" onPress={() => void again()} busy={pulled} />
          ) : model.unsupported ? (
            <Say title="This league can't be read here yet" say={model.unsupported} door={teams.length > 1 ? "Pick another team" : "Open its week"} onPress={() => (teams.length > 1 ? setPicking(true) : router.navigate(WEEK_DESK as Href))} />
          ) : failed || season ? (
            <Say title="The league could not be read" say={failed ? userMessage(failed, "Check your connection.") : "Court Vision could not tell which team in this league is yours."} door="Try again" onPress={() => void again()} busy={pulled} />
          ) : (
            <ActivityIndicator color={c.text3} accessibilityLabel="Reading the league" style={{ paddingVertical: 90 }} />
          )}
          {pick}
        </ScrollView>
      </View>
    );
  }

  const low = weeks && shortSay(weeks.weeks);
  const none = model.trades.error ? userMessage(model.trades.error, "The trades could not be worked out.") : found ? noTradesText(found, windowDef(window).phrase, them?.name ?? null) : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
      <ScrollView
        ref={page}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 28 + (trying ? bar : 0) }}
        refreshControl={demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={again} tintColor={c.text3} />}
      >
        {head}
        <View style={{ zIndex: 1 }}>{band}</View>
        <GestureDetector gesture={pull}>
          <View collapsable={false}>
            <View style={{ opacity: model.values.fetching && v?.window.key !== window ? 0.5 : 1 }}>
              <Table
                seam={seam}
                season={season}
                you={you}
                them={them}
                peek={PEEK}
                width={width}
                pickups={pickups}
                tried={tried}
                onPlayer={({ nbaId }) => (nbaId != null ? () => openPlayer(nbaId) : undefined)}
                onTry={(side, { espnId }) => setTried(toggled(tried, them!.id, side, espnId!))}
                onPickup={(it) => teamId != null && toPickup(teamId, it)}
                onTeam={pickTeam}
              />
            </View>
            <Trades
              trades={trades}
              over={over}
              unit={found?.window.key === "this_week" ? "this week" : "a week"}
              partner={them?.name ?? null}
              width={width}
              none={none}
              loading={model.trades.fetching || (!found && !model.trades.error)}
              onTry={(t) => {
                setTried(triedOf(t));
                pickTeam(t.partner_league_team_id);
                // once the page has the height that the trade leaves it with
                requestAnimationFrame(() => page.current?.scrollTo({ y: 0, animated: true }));
              }}
            />
            {low ? <View style={{ paddingHorizontal: 10, paddingTop: 16 }}><Quiet>{low}</Quiet></View> : null}
          </View>
        </GestureDetector>
      </ScrollView>
      {trying ? <Trying of={trying} onClear={() => setTried(null)} onHigh={setBar} /> : null}
      {pick}
      {pickAcross}
    </View>
  );
}
