import { useMemo, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from "react-native";
import { router, type Href } from "expo-router";
import { ACCOUNT, HOME_DESK } from "@cv/core/desks/desk/routes";
import { SportProvider, useGameTime } from "@cv/core/desks/desk/useSport";
import { draftingNow } from "@cv/core/desks/draft/format";
import { bandOf, countsOf, needsOf, noBandSay } from "@cv/core/desks/home/bands";
import { dismissKey, sortOut } from "@cv/core/desks/home/dismissed";
import { hasSlate, type HomeModel } from "@cv/core/desks/home/model";
import { useDraftSessionsQuery } from "@cv/core/hooks/useDrafts";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { userMessage } from "@cv/core/lib/api-error";
import type { MoveGame } from "@cv/core/lib/home-moves";
import { localClock, localClockBack, localDate } from "@cv/core/lib/local-time";
import { toast } from "@cv/core/platform/toast";
import type { OverviewItem, TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { setDemo } from "~/demo";
import { bringBack, dismiss, useDismissed } from "~/dismissed";
import { toAdd, toEspn } from "~/screens/account/add/go";
import { toWeek } from "~/to-week";
import { Btn, Icon, T } from "~/ui/bits";
import { Note, Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { BAND, Band, holds } from "./home/Band";
import { Counts } from "./home/Counts";
import { Dismissable } from "./home/Dismissable";
import { CoveredNeed, DismissedNeed, Need } from "./home/Need";

const mark = require("../../assets/mark.png") as number;

const DATE = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

const DRAFTS = `${HOME_DESK}/draft` as Href;
export const teamHref = (teamId: number) => `${HOME_DESK}/${teamId}` as Href;

/** While old numbers are read again, how old they are: the app was away for a while. As the website's Home says it. */
export const syncSay = ({ data, syncing, now }: HomeModel, tz: string): string | null =>
  data && syncing ? `as of ${localClockBack(Date.parse(data.as_of), now, { tz })} · syncing…` : null;

/** Every team at a glance: how each matchup stands, and under it what there is to do. Week does it. */
export function HomeScreen({ model }: { model: HomeModel }) {
  const { c } = useTheme();
  const tz = useViewerZone();
  const { data, now, demo } = model;
  const teams = data?.teams;
  const [pulled, setPulled] = useState(false);
  const when = syncSay(model, tz) ?? DATE.format(new Date(`${localDate(now, tz)}T12:00:00Z`));
  const pull = async () => {
    setPulled(true);
    const { error } = await model.refetch();
    setPulled(false);
    if (error) toast.error(userMessage(error, "Your teams could not be read."));
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: 24 }}
      refreshControl={demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}
    >
      <View style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 12, paddingRight: 10 }}>
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 30, height: 30 }} />
        <View accessible accessibilityRole="header" accessibilityLabel={`Home, ${when}`} style={{ flex: 1 }}>
          <T size={15} face="medium" ink="text2" lines={1} grows={1.15}>{when}</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Account and appearance" hitSlop={8} onPress={() => router.push(ACCOUNT.href as Href)} style={({ pressed }) => ({ width: 38, height: 38, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <Icon name="person.crop.circle" size={24} />
        </Pressable>
      </View>

      {demo || (model.stale && data) ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 6 }}>
          {demo ? <Note say="These are sample teams." door="Sign in" onPress={() => setDemo(false)} /> : <Note say={`Your teams couldn't be read again. Showing ${localClock(Date.parse(data!.as_of), { tz })}.`} door="Try again" onPress={() => void pull()} />}
        </View>
      ) : null}

      {model.status === "error" ? (
        <Unread message={model.message} busy={pulled} onAgain={() => void pull()} />
      ) : !data ? (
        <Waiting />
      ) : !teams!.length ? (
        <Say title="No teams yet" say="Add your ESPN team and it shows here, with every other team you add after it." door="Add a team" onPress={toAdd} />
      ) : (
        <Teams model={model} data={data} tz={tz} />
      )}
      {data ? <ToDraft now={now} /> : null}
    </ScrollView>
  );
}

/** The way to the drafts, which need no team: a mock is there for anybody. It says when ESPN is drafting right now. */
function ToDraft({ now }: { now: number }) {
  const { page } = useGrounds();
  const rooms = useDraftSessionsQuery().data;
  const live = rooms != null && draftingNow(rooms, now);
  return (
    <Pressable
      testID="to-draft"
      accessible
      accessibilityRole="button"
      accessibilityLabel={live ? "Draft, live now" : "Draft"}
      onPress={() => router.push(DRAFTS)}
      style={({ pressed }) => ({ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, paddingHorizontal: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}
    >
      <T size={15} face="semi" lines={1} grows={1.15} style={{ flex: 1 }}>Draft</T>
      {live ? <T size={13} face="medium" ink="up" lines={1} grows={1.15}>Live now</T> : null}
      <Icon name="chevron.right" size={13} color={page.ink2} />
    </Pressable>
  );
}

/** The read of the teams failed, and there is none from before. */
export const Unread = ({ message, busy, onAgain }: { message: string | null; busy: boolean; onAgain: () => void }) => (
  <Say title="Your teams could not be read" say={message} door="Try again" onPress={onAgain} busy={busy} />
);

/** Bands with nothing in them while the first read is out. */
function Waiting() {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel="Reading your teams" style={{ gap: 8, paddingTop: 86 }}>
      {[0, 1, 2, 3].map((i) => <View key={i} style={{ height: BAND, backgroundColor: c.surface2, opacity: 1 - i * 0.2 }} />)}
    </View>
  );
}

/** Up to so many teams the bands have room to be tall: on any night, and on one with nothing to do. */
const [COUPLE, FEW] = [2, 5];

function Teams({ model, data: read, tz }: { model: HomeModel; data: TeamsOverviewData; tz: string }) {
  const { now } = model;
  const { page } = useGrounds();
  const demo = model.demo != null;
  const dismissed = useDismissed((s) => s.of);
  // Nothing on the page counts a move that was put away
  const { data, away, n } = useMemo(() => sortOut(read, dismissed, now, demo), [read, dismissed, now, demo]);
  const { teams } = data;
  const [aside, setAside] = useState(false);
  // The last one is back: the next one that is put away is out of sight again
  if (aside && !n) setAside(false);
  // The one row whose "Dismiss" stands open
  const [slid, setSlid] = useState<string | null>(null);
  const games = model.useGames(teams.find((t) => t.nba_date && hasSlate(t))?.nba_date ?? "");
  const [covers, setCovers] = useState(false);
  const counts = useMemo(() => countsOf(data, now, tz), [data, now, tz]);
  const quiet = counts.every((t) => t.tier === "covered");
  // The points of a night are green while any game of it is on
  const on = teams.some((t) => t.tonight?.counts.live) || [...(games?.values() ?? [])].some((g) => g.state === "live");
  return (
    <>
      <Counts data={data} counts={counts} now={now} tz={tz} open={covers} onOpen={() => setCovers(!covers)} />
      {teams.some((t) => bandOf(t, on)) ? <Heads /> : null}
      <View style={{ gap: 8 }}>
        {teams.map((team) => (
          <SportProvider key={team.team_id} sport={team.sport}>
            <Team team={team} model={model} games={games} on={on} covers={covers} away={aside ? away.get(team.team_id) : undefined} slid={slid} onSlid={setSlid} tall={teams.length <= (quiet ? FEW : COUPLE)} />
          </SportProvider>
        ))}
      </View>
      {n ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${n} dismissed`} accessibilityState={{ expanded: aside }} accessibilityHint={aside ? "Hides those moves" : "Shows those moves"} onPress={() => setAside(!aside)} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}>
          <T size={14} face="medium" ink="text2" lines={1} grows={1.15}>{n} dismissed</T>
          <Icon name={aside ? "chevron.up" : "chevron.down"} size={10} color={page.ink2} />
        </Pressable>
      ) : null}
    </>
  );
}

/** What stands where on the bands under it. */
function Heads() {
  const word = (say: string, textAlign: "left" | "center" | "right") => <T size={11.5} face="semi" ink="text2" lines={1} grows={1.15} style={{ flex: 1, textAlign }}>{say}</T>;
  return (
    <View accessibilityElementsHidden style={{ flexDirection: "row", alignItems: "center", minHeight: 22, paddingHorizontal: 12 }}>
      {word("You", "left")}
      {word("To win", "center")}
      {word("Them", "right")}
    </View>
  );
}

/** Moves under a team, until the rest are asked for. */
const MOST = 3;

interface TeamProps {
  team: TeamOverview;
  model: HomeModel;
  games: Map<string, MoveGame> | null;
  on: boolean;
  covers: boolean;
  /** The team with the moves that were put away, while those are shown. */
  away: TeamOverview | undefined;
  slid: string | null;
  onSlid: (key: string | null) => void;
  tall: boolean;
}

function Team({ team, model, games, on, covers, away, slid, onSlid, tall }: TeamProps) {
  const { width } = useWindowDimensions();
  const { page } = useGrounds();
  const gameTime = useGameTime();
  const band = useMemo(() => bandOf(team, on), [team, on]);
  const { open, covered } = useMemo(() => needsOf(team, games, gameTime), [team, games, gameTime]);
  const back = useMemo(() => (away ? needsOf(away, games, gameTime).open : []), [away, games, gameTime]);
  const keyOf = (item: OverviewItem) => dismissKey(team, item, model.demo != null);
  const [all, setAll] = useState(false);
  const more = all ? 0 : open.length - MOST;
  const week = () => toWeek(model, team);
  const log = () => {
    model.pick(team.team_id);
    router.push(teamHref(team.team_id));
  };
  return (
    <View>
      {band ? <Band band={band} width={width} tall={tall} testID={`team-${team.team_id}`} onPress={week} onHold={log} /> : <NoBand team={team} onPress={team.state === "cant_read" ? log : week} onHold={log} />}
      {open.slice(0, all ? undefined : MOST).map((need) => {
        const key = keyOf(need.item);
        const gone = () => {
          onSlid(null);
          dismiss(key, model.now);
        };
        return (
          <Dismissable key={key} open={slid === key} onOpen={(to) => onSlid(to ? key : null)} onDismiss={gone}>
            <Need need={need} onPress={() => toWeek(model, team, need.item)} onDismiss={gone} />
          </Dismissable>
        );
      })}
      {more > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}>
          <T size={14} face="medium" ink="text2">{more} more</T>
        </Pressable>
      ) : null}
      {covers ? covered.map((need) => <CoveredNeed key={need.key} need={need} onPress={log} />) : null}
      {back.map((need) => <DismissedNeed key={need.key} need={need} onBack={() => bringBack(keyOf(need.item))} />)}
    </View>
  );
}

/** A team with no matchup to show: it has none this week, or it can't be read. */
function NoBand({ team, onPress, onHold }: { team: TeamOverview; onPress: () => void; onHold: () => void }) {
  const { page } = useGrounds();
  const { say, detail, signIn } = noBandSay(team);
  return (
    <View style={{ minHeight: BAND, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: page.line }}>
      <Pressable testID={`team-${team.team_id}`} accessible accessibilityRole="button" accessibilityLabel={[team.team_name, say, detail].filter(Boolean).join(", ")} {...holds(onHold)} onPress={onPress} style={({ pressed }) => ({ flex: 1, gap: 3, opacity: pressed ? 0.6 : 1 })}>
        <T size={13.5} face="display" lines={1} grows={1.15}>{team.team_name}</T>
        <T size={13} ink={team.state === "cant_read" ? "text" : "text2"} grows={1.15}>{say}</T>
        {detail ? <T size={12} ink="text2" grows={1.15}>{detail}</T> : null}
      </Pressable>
      {signIn ? <Btn onPress={() => toEspn(team.team_id)}>Sign in</Btn> : null}
    </View>
  );
}
