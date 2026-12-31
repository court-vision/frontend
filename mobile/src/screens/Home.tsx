import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, type Href } from "expo-router";
import { ACCOUNT, HOME_DESK } from "@cv/core/desks/desk/routes";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { hasSlate, type HomeModel } from "@cv/core/desks/home/model";
import { ROW_LINES, TIER_LABEL, plural, rowSay, scoreParts, tierHint, tierSub } from "@cv/core/desks/home/say";
import { signed } from "@cv/core/desks/week/format";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { userMessage } from "@cv/core/lib/api-error";
import { STATE_WORD, chanceText, edgeOf, nextInTier, seatParts, tapeOf, tiersOf, untilText, weekCells, type LastCheckin, type Tier } from "@cv/core/lib/home";
import { diffWords, type MoveGame } from "@cv/core/lib/home-moves";
import { localClock, localClockBack, localDate } from "@cv/core/lib/local-time";
import { toast } from "@cv/core/platform/toast";
import type { TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { setDemo } from "~/demo";
import { openOnSite } from "~/site";
import { Btn, Card, Chip, Icon, Label, Rule, T } from "~/ui/bits";
import { MoveRows } from "~/ui/moves";
import { alpha, mix, useTheme } from "~/ui/theme";

export const STATE_TONE = { needs_you: "warn", your_call: "warn", set: "up", autopilot: "up", cant_read: "down" } as const;
const TIER_INK = { lineup: "down", cant_read: "down", pickup: "warn", ir: "text", covered: "up" } as const satisfies Record<Tier, string>;

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const DAY = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export const teamHref = (teamId: number) => `${HOME_DESK}/${teamId}` as Href;

/** While old numbers are read again, how old they are: the app was away for a while. As the website's Home says it. */
export const syncSay = ({ data, syncing, now }: HomeModel, tz: string): string | null =>
  data && syncing ? `as of ${localClockBack(Date.parse(data.as_of), now, { tz })} · syncing…` : null;

/** Every team at a glance: what needs its person, how each matchup stands, and what is set to run without them. */
export function HomeScreen({ model }: { model: HomeModel }) {
  const { c } = useTheme();
  const tz = useViewerZone();
  const { data, now, demo } = model;
  const teams = data?.teams ?? [];
  const games = model.useGames(teams.find((t) => t.nba_date && hasSlate(t))?.nba_date ?? "");
  const [pulled, setPulled] = useState(false);
  const open = (team: TeamOverview) => {
    model.pick(team.team_id);
    router.push(teamHref(team.team_id));
  };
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
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 24, paddingHorizontal: 16, gap: 12 }}
      refreshControl={demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={c.text3} />}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View accessible accessibilityRole="header">
          <Label>{syncSay(model, tz) ?? DATE.format(at(localDate(now, tz)))}</Label>
          <T size={32} face="display">Home</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Account and appearance" hitSlop={8} onPress={() => router.push(ACCOUNT.href as Href)} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.surface2, opacity: pressed ? 0.6 : 1, marginBottom: 4 })}>
          <Icon name="person.crop.circle" size={21} />
        </Pressable>
      </View>

      {demo ? (
        <Note say="These are sample teams." door="Sign in" onPress={() => setDemo(false)} />
      ) : model.stale && data ? (
        <Note say={`Your teams couldn't be read again. Showing ${localClock(Date.parse(data.as_of), { tz })}.`} door="Try again" onPress={() => void pull()} />
      ) : null}

      {model.status === "error" ? (
        <Unread message={model.message} busy={pulled} onAgain={() => void pull()} />
      ) : !data ? (
        <Waiting />
      ) : !teams.length ? (
        <Say title="No teams yet" say="Add an ESPN or Yahoo team on the website and it shows here, with every other team you add after it." door="Add a team" onPress={() => openOnSite(`${ACCOUNT.href}?add`)} />
      ) : (
        <>
          <Tonight data={data} now={now} tz={tz} picked={model.picked} onOpen={open} />
          {teams.map((team) => (
            <SportProvider key={team.team_id} sport={team.sport}>
              <TeamCard team={team} last={model.lasts.get(team.team_id)} now={now} tz={tz} games={games} onOpen={() => open(team)} />
            </SportProvider>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function Note({ say, door, onPress }: { say: string; door: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, borderRadius: 12 * c.round, backgroundColor: alpha(c.warn, 0.12) }}>
      <T size={13} ink="text2" style={{ flex: 1 }}>{say}</T>
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ paddingHorizontal: 8, minHeight: 32, justifyContent: "center" }}>
        <T size={13} face="semi">{door}</T>
      </Pressable>
    </View>
  );
}

function Say({ title, say, door, onPress, busy }: { title: string; say: string | null; door: string; onPress: () => void; busy?: boolean }) {
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 72, paddingHorizontal: 20 }}>
      <T size={19} face="semi" style={{ textAlign: "center" }}>{title}</T>
      {say ? <T size={14.5} ink="text2" style={{ textAlign: "center", lineHeight: 21 }}>{say}</T> : null}
      <View style={{ height: 4 }} />
      <Btn primary busy={busy} onPress={onPress}>{door}</Btn>
    </View>
  );
}

/** The read of the teams failed, and there is none from before. */
export const Unread = ({ message, busy, onAgain }: { message: string | null; busy: boolean; onAgain: () => void }) => (
  <Say title="Your teams could not be read" say={message} door="Try again" onPress={onAgain} busy={busy} />
);

/** Three cards' worth of blanks while the first read is out. */
function Waiting() {
  const { c } = useTheme();
  const bar = (width: `${number}%`, height: number) => <View style={{ width, height, borderRadius: 5, backgroundColor: c.surface2 }} />;
  return (
    <View accessible accessibilityLabel="Reading your teams" style={{ gap: 12 }}>
      {[0, 1, 2].map((i) => (
        <Card key={i} style={{ padding: 14, gap: 14 }}>
          {bar(`${52 - i * 8}%`, 17)}
          {bar("72%", 26)}
          {bar("100%", 5)}
          {bar("60%", 14)}
        </Card>
      ))}
    </View>
  );
}

/** Across the teams: what stands, most severe first, and the night's next lock. */
function Tonight({ data, now, tz, picked, onOpen }: { data: TeamsOverviewData; now: number; tz: string; picked: number | null; onOpen: (team: TeamOverview) => void }) {
  const { c } = useTheme();
  const tape = tapeOf(data, now);
  const tiers = tiersOf(data, now);
  const { seats, words } = tape;
  const playing = [seats.live && `${seats.live} live`, seats.toCome && `${seats.toCome} to come`, seats.final && `${seats.final} final`].filter(Boolean).join(" · ");
  const lock = tape.nextLockAt != null ? `${tape.lockSeats ? plural(tape.lockSeats, "starter locks", "starters lock") : "Next lock"} ${untilText(tape.nextLockAt - now) ?? "now"}` : null;
  return (
    <View style={{ gap: 10 }}>
      <Card style={{ flexDirection: "row" }}>
        {tiers.map((t, i) => {
          const to = nextInTier(t, data.teams, picked);
          const team = data.teams.find((x) => x.team_id === to);
          const sub = tierSub(t, now, tz);
          return (
            <Pressable
              key={t.tier}
              disabled={!team}
              onPress={() => team && onOpen(team)}
              accessibilityRole="button"
              accessibilityLabel={`${TIER_LABEL[t.tier]}: ${t.n}, ${sub}`}
              accessibilityHint={tierHint(t.tier, words)}
              style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 2, paddingVertical: 11, paddingHorizontal: 3, opacity: pressed ? 0.6 : 1, borderLeftWidth: i ? 0.5 : 0, borderColor: c.line2 })}
            >
              <T size={11.5} ink="text2" lines={1}>{TIER_LABEL[t.tier]}</T>
              <T size={24} face="mono" ink={t.n ? TIER_INK[t.tier] : "text3"}>{t.n}</T>
              <T size={11} ink="text3" lines={1}>{sub}</T>
            </Pressable>
          );
        })}
      </Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 2 }}>
        <T size={13} ink="text2">{lock ?? (seats.playing ? (tape.lockPending ? `More starters ${words.start} later` : `Every game of yours has ${words.started}`) : `No games ${words.during}`)}</T>
        <T size={13} ink="text3">{playing}</T>
      </View>
    </View>
  );
}

interface TeamCardProps {
  team: TeamOverview;
  last: LastCheckin | undefined;
  now: number;
  tz: string;
  games: Map<string, MoveGame> | null;
  onOpen: () => void;
}

function TeamCard({ team, last, now, tz, games, onOpen }: TeamCardProps) {
  const { c } = useTheme();
  const row = useMemo(() => rowSay(team, last, now, tz, games), [team, last, now, tz, games]);
  const m = team.matchup;
  const score = scoreParts(team);
  const cats = team.scoring_format === "categories";
  const lead = m ? (cats ? Number(score!.you) - Number(score!.opp) : m.your_score - m.opponent_score) : 0;
  const stands = m && score ? ` ${score.you} to ${score.opp}${score.ties ? `, ${score.ties} tied` : ""} against ${m.opponent_name}${m.win_chance != null ? `, ${chanceText(m.win_chance)}` : ""}.` : "";
  const week = weekCells(team.week);
  const live = (team.tonight?.counts.live ?? 0) > 0;
  return (
    <Pressable
      testID={`team-${team.team_id}`}
      accessibilityRole="button"
      accessibilityLabel={`${team.team_name}: ${STATE_WORD[team.state]}.${stands} ${row.say}${row.diff ? ` (${diffWords(row.diff)})` : ""}`}
      accessibilityHint="Opens the team"
      onPress={onOpen}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    >
      <Card>
        <View style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <T size={17} face="semi" lines={1} style={{ flexShrink: 1 }}>{team.team_name}</T>
            <T size={12} ink="text3" lines={1} style={{ flex: 1 }}>{team.league_name}</T>
            <Chip tone={STATE_TONE[team.state]}>{STATE_WORD[team.state]}</Chip>
          </View>
          {m && score ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              {live ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.live, alignSelf: "center" }} /> : null}
              <T size={26} face="mono">{score.you}</T>
              <T size={15} face="mono" ink="text3">{[score.opp, score.ties].filter(Boolean).join(" – ")}</T>
              <T size={13} ink="text2" lines={1} style={{ flex: 1 }}>{m.opponent_name}</T>
              <T size={14} face="monoMed" ink={Math.abs(lead) < 0.05 ? "text3" : lead > 0 ? "up" : "down"}>{cats ? (lead ? `${lead > 0 ? "+" : "−"}${Math.abs(lead)}` : "level") : signed(lead)}</T>
            </View>
          ) : team.state !== "cant_read" ? (
            <T size={14} ink="text3">No matchup this week</T>
          ) : null}
          {m?.win_chance != null ? <Chance chance={m.win_chance} say={seatParts(team.tonight?.counts).slice(0, 3).map((p) => `${p.n} ${p.word}`).join(" · ")} /> : null}
        </View>
        <Rule />
        <View style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 6, backgroundColor: row.open ? alpha(c.warn, 0.07) : "transparent" }}>
          {row.before ? (
            <T size={12.5} ink="text2"><T size={12.5} face="semi">{row.before}</T> · {row.until}</T>
          ) : row.quiet && row.diff ? (
            <T size={12.5} ink="text2">{row.quiet}</T>
          ) : null}
          {row.diff ? (
            <>
              <MoveRows rows={row.diff.rows} date={team.nba_date} tz={tz} max={ROW_LINES} linked={false} />
              {row.diff.rows.length < ROW_LINES && row.diff.note ? <T size={12.5} ink="text3">{row.diff.note}</T> : null}
            </>
          ) : (
            <>
              <T size={14} ink={team.state === "cant_read" ? "text" : "text2"}>{row.say}</T>
              {row.detail ? <T size={12.5} ink="text3" lines={3}>{row.detail}</T> : null}
            </>
          )}
        </View>
        {week.length > 1 ? (
          <>
            <Rule />
            <View style={{ flexDirection: "row" }}>
              {week.map((d) => (
                <View key={d.date} style={{ flex: 1, alignItems: "center", paddingVertical: 8, gap: 2, backgroundColor: d.kind === "today" ? c.today : "transparent" }}>
                  <T size={10} face="mono" ink="text3">{DAY.format(at(d.date))}</T>
                  <T size={12} face="monoMed" ink={d.tone === "up" || d.tone === "hi" ? "up" : d.tone === "down" || d.tone === "lo" ? "down" : "text2"}>{d.text}</T>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </Card>
    </Pressable>
  );
}

/** The chance to win the week as a bar, in the same colours the website's rows take from it. Without `say` it is the bar alone. */
export function Chance({ chance, say }: { chance: number; say?: string }) {
  const { c } = useTheme();
  const edge = edgeOf(chance);
  return (
    <View style={{ gap: 5 }}>
      <View style={{ height: 5, borderRadius: 3, backgroundColor: c.surface2, overflow: "hidden" }}>
        <View style={{ width: `${Math.max(2, chance * 100)}%`, height: 5, borderRadius: 3, backgroundColor: edge ? mix(c[edge.tone], c.warn, edge.lean / 100) : c.text3 }} />
      </View>
      {say != null ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T size={12} ink="text2">{chanceText(chance)}</T>
          <T size={12} ink="text3">{say}</T>
        </View>
      ) : null}
    </View>
  );
}
