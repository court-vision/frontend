import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { AI_DESK, WEEK_DESK, deskHref } from "@cv/core/desks/desk/routes";
import { SportProvider, useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { hasSlate, type ActivityRead, type DuelRead, type HomeModel } from "@cv/core/desks/home/model";
import { LEVEL_WORD, benchSay, cellValue, itemWhen, levelsOf, matchupLine, scoreParts } from "@cv/core/desks/home/say";
import { shortName, signed } from "@cv/core/desks/week/format";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { STATE_WORD, nextWord, stageable, type CountPart, type Duel, type DuelCell, type LastCheckin } from "@cv/core/lib/home";
import { ACTIVITY_DAYS_OPEN, activityDays, linesIn, type ActivityTone } from "@cv/core/lib/home-activity";
import { moveDiff, type MoveGame } from "@cv/core/lib/home-moves";
import { localClock, localClockAhead, localDate, localWeekdayTime, localizeProseClocks } from "@cv/core/lib/local-time";
import { weekHref } from "@cv/core/lib/week-address";
import type { OverviewItem, TeamOverview } from "@cv/core/types/team-overview";
import { openPlayer } from "~/player";
import { openOnSite } from "~/site";
import { Btn, Card, Chip, Icon, Label, Rule, T } from "~/ui/bits";
import { MoveRows } from "~/ui/moves";
import { useTheme } from "~/ui/theme";
import { Chance, STATE_TONE, Unread, syncSay } from "./Home";

/** One team's page: tonight's matchup seat against seat, today's moves, and what was done on it. */
export function TeamScreen({ model }: { model: HomeModel }) {
  const { c } = useTheme();
  const { team: asked } = useLocalSearchParams<{ team: string }>();
  const team = model.data?.teams.find((t) => String(t.team_id) === asked) ?? null;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 4, paddingBottom: 28, paddingHorizontal: 16, gap: 22 }}>
      <Stack.Screen options={{ title: team?.team_name ?? "" }} />
      {team ? (
        <SportProvider sport={team.sport}>
          <TeamPage team={team} model={model} />
        </SportProvider>
      ) : model.status === "error" ? (
        <Unread message={model.message} busy={model.fetching} onAgain={() => void model.refetch()} />
      ) : (
        // Opened before the teams are read, or on one that is no longer in the account
        <T ink="text2" style={{ paddingVertical: 60, textAlign: "center" }}>{model.status === "loading" ? "Reading your teams…" : "This team isn't in your account."}</T>
      )}
    </ScrollView>
  );
}

function TeamPage({ team, model }: { team: TeamOverview; model: HomeModel }) {
  const { now } = model;
  const tz = useViewerZone();
  const { words, does } = useSport();
  const duel = model.useDuel(team);
  const activity = model.useActivity(team);
  const games = model.useGames(hasSlate(team) ? (team.nba_date ?? "") : "");
  const last = model.lasts.get(team.team_id);
  const lockAt = team.tonight?.next_lock_at ? Date.parse(team.tonight.next_lock_at) : null;
  const levels = !model.guest && does.automation && team.automation ? levelsOf(team.automation) : [];
  /** The website's desks open on sample teams too while looking around. */
  const onSite = (href: string) => openOnSite(deskHref(href, model.demo));
  return (
    <>
      <Score team={team} />

      <Section title={`Matchup · ${words.during}`} aside={syncSay(model, tz) ?? (lockAt != null && lockAt > now ? `next lock ${localClockAhead(lockAt, now, { tz })}` : null)}>
        {duel.duel ? <DuelCard team={team} duel={duel.duel} loading={duel.loading} /> : <Quiet>{team.error?.message ?? `${words.now}'s lineup could not be read.`}</Quiet>}
      </Section>

      <Section title={words.day}>
        {team.items.length ? (
          <Card>
            {team.items.map((item, i) => (
              <View key={item.action.id}>
                {i ? <Rule /> : null}
                <Item team={team} item={item} now={now} tz={tz} games={games} onWeek={() => (model.demo ? onSite(WEEK_DESK) : openOnSite(weekHref(team.team_id)))} />
              </View>
            ))}
          </Card>
        ) : (
          <Quiet>{team.state === "cant_read" ? "Nothing can be planned until the team reads again." : "Nothing to do."}</Quiet>
        )}
        {team.next ? <T size={13} ink="text2">Next {nextWord(team.next)} {localWeekdayTime(Date.parse(team.next.at), { tz })} · {team.next.label}</T> : null}
      </Section>

      {last ? (
        <Section title="Dime" aside={`checked in ${localWeekdayTime(Date.parse(last.at), { tz })}`}>
          <CheckIn last={last} date={team.nba_date} tz={tz} onOpen={() => (model.demo ? onSite(AI_DESK) : openOnSite(`${AI_DESK}?c=${last.conversationId}`))} />
        </Section>
      ) : null}

      {levels.length ? (
        <Section title="Automation">
          <Card style={{ paddingHorizontal: 14 }}>
            {levels.map(([name, level], i) => (
              <View key={name}>
                {i ? <Rule /> : null}
                <View accessible style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 42 }}>
                  <T size={14.5}>{name}</T>
                  <T size={14.5} face={level === "off" ? "sans" : "medium"} ink={level === "off" ? "text3" : level === "notify" ? "warn" : "up"}>{LEVEL_WORD[level]}</T>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {activity ? <Activity activity={activity} now={now} tz={tz} /> : null}
    </>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string | null; children: ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: 2 }}>
        <View accessible accessibilityRole="header"><Label>{title}</Label></View>
        {aside ? <T size={12.5} ink="text3">{aside}</T> : null}
      </View>
      {children}
    </View>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <T size={14} ink="text2" style={{ paddingHorizontal: 2 }}>{children}</T>;

function Score({ team }: { team: TeamOverview }) {
  const m = team.matchup;
  const score = scoreParts(team);
  const margin = m && team.scoring_format !== "categories" ? m.your_score - m.opponent_score : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T size={13} ink="text3" lines={1} style={{ flex: 1 }}>{team.league_name}</T>
        <Chip tone={STATE_TONE[team.state]}>{STATE_WORD[team.state]}</Chip>
      </View>
      {score ? (
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
          <T size={34} face="mono">{score.you}</T>
          <T size={20} face="mono" ink="text3">{[score.opp, score.ties].filter(Boolean).join(" – ")}</T>
          <View style={{ flex: 1 }} />
          {margin != null ? <T size={17} face="monoMed" ink={Math.abs(margin) < 0.05 ? "text3" : margin > 0 ? "up" : "down"}>{signed(margin)}</T> : null}
        </View>
      ) : null}
      <T size={13.5} ink="text2">{matchupLine(team)}</T>
      {m?.win_chance != null ? <Chance chance={m.win_chance} /> : null}
    </View>
  );
}

const partsSay = (parts: CountPart[], none: string) => parts.map((p) => `${p.n} ${p.word}`).join(" · ") || none;

function DuelCard({ team, duel, loading }: { team: TeamOverview; duel: Duel; loading: boolean }) {
  const { c } = useTheme();
  const sport = useSport();
  const gameTime = useGameTime();
  const { during } = sport.words;
  const points = team.scoring_format !== "categories";
  const none = `no games ${during}`;
  const bench = benchSay(duel.bench.you, team.nba_date, during, gameTime);
  const side = (name: string, total: string | null, parts: string, right = false) => (
    <View accessible style={{ flex: 1, gap: 2, alignItems: right ? "flex-end" : "flex-start" }}>
      <T size={13} face="medium" ink="text2" lines={1}>{name}</T>
      {total != null ? <T size={21} face="mono">{total}</T> : null}
      <T size={11.5} ink="text3" style={{ textAlign: right ? "right" : "left" }}>{parts}</T>
    </View>
  );
  return (
    <Card>
      <View style={{ flexDirection: "row", gap: 16, padding: 14 }}>
        {side(team.team_name, points ? duel.you.points.toFixed(1) : null, partsSay(duel.you.parts, none))}
        {side(
          team.matchup?.opponent_name ?? "Opponent",
          points ? (duel.opp ? duel.opp.points.toFixed(1) : "—") : null,
          duel.opp ? partsSay(duel.opp.parts, none) : loading ? "reading their lineup…" : "their lineup could not be read",
          true
        )}
      </View>
      {duel.rows.map((r) => (
        <View key={r.key}>
          <Rule />
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 42, paddingHorizontal: 14, gap: 8 }}>
            <Seat cell={r.you} value={cellValue(r.you, team.nba_date, gameTime)} />
            <View style={{ minWidth: 38, alignItems: "center", paddingHorizontal: 5, paddingVertical: 3, borderRadius: 6 * c.round, borderWidth: 0.5, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
              <T size={10.5} face="monoMed" ink="slotInk">{r.slot}</T>
            </View>
            <Seat cell={r.opp} value={cellValue(r.opp, team.nba_date, gameTime)} right />
          </View>
        </View>
      ))}
      <Rule />
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 14, paddingVertical: 11 }}>
        <T size={12.5} ink="text2">Bench {duel.bench.you.length}</T>
        {bench ? <T size={12.5} ink={bench.playing ? "text" : "text3"} lines={1} style={{ flex: 1 }}>· {bench.say}</T> : null}
      </View>
    </Card>
  );
}

const DIM = new Set(["none", "empty", "out"]);

/** A seat's player and what he has: his points once he plays, his tip before. His name opens him on Scout. */
function Seat({ cell, value, right }: { cell: DuelCell | null; value: string; right?: boolean }) {
  const { does } = useSport();
  if (!cell) return <View style={{ flex: 1 }} />;
  const opens = cell.nbaId != null && does.scout;
  const scored = cell.points != null && (cell.mark === "live" || cell.mark === "final");
  return (
    <Pressable
      disabled={!opens}
      accessibilityRole={opens ? "link" : undefined}
      accessibilityLabel={`${cell.name}, ${value}`}
      onPress={() => openPlayer(cell.nbaId!)}
      style={({ pressed }) => ({ flex: 1, minHeight: 42, flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <T size={13.5} face="medium" ink={DIM.has(cell.mark) ? "text3" : "text"} lines={1} style={{ flex: 1, textAlign: right ? "right" : "left" }}>{shortName(cell.name)}</T>
      <T size={scored ? 14.5 : 12} face="mono" ink={cell.mark === "live" ? "live" : cell.mark === "out" ? "down" : scored ? "text" : "text3"}>{value}</T>
    </Pressable>
  );
}

function Item({ team, item, now, tz, games, onWeek }: { team: TeamOverview; item: OverviewItem; now: number; tz: string; games: Map<string, MoveGame> | null; onWeek: () => void }) {
  const diff = useMemo(() => moveDiff(item.action, team, games), [item.action, team, games]);
  const when = itemWhen(item, now, tz);
  return (
    <View style={{ padding: 14, gap: 7 }}>
      {when ? (
        <T size={12.5} ink={when.rest ? "text" : "text2"} face={when.rest ? "semi" : "sans"}>
          {when.lead}
          {when.rest ? <T size={12.5} ink="text2"> · {when.rest}</T> : null}
        </T>
      ) : null}
      {diff.rows.length ? <MoveRows rows={diff.rows} date={team.nba_date} tz={tz} /> : <T size={14.5}>{item.action.title}</T>}
      {diff.rows.length && diff.note ? <T size={12.5} ink="text3">{diff.note}</T> : null}
      {stageable(team, item) ? (
        <View style={{ alignItems: "flex-start", paddingTop: 2 }}>
          <Btn primary={item.standing === "needs_you"} onPress={onWeek}>Make it on the Week desk</Btn>
        </View>
      ) : null}
    </View>
  );
}

function CheckIn({ last, date, tz, onOpen }: { last: LastCheckin; date: string | null; tz: string; onOpen: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityHint="Opens the check-in on the website" onPress={onOpen} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14 }}>
        <T size={14.5} style={{ flex: 1, lineHeight: 20 }}>{localizeProseClocks(last.title, date, { tz })}</T>
        <Icon name="chevron.right" size={13} ink="text3" />
      </Card>
    </Pressable>
  );
}

const LINE_INK: Record<ActivityTone, "up" | "text3" | "warn" | "down"> = { done: "up", quiet: "text3", warn: "warn", down: "down" };

function Activity({ activity, now, tz }: { activity: ActivityRead; now: number; tz: string }) {
  const { c } = useTheme();
  const [all, setAll] = useState(false);
  const today = localDate(now, tz);
  const entries = activity.data?.entries;
  const days = useMemo(() => activityDays(entries, today, tz), [entries, today, tz]);
  const shown = all ? days : days.slice(0, ACTIVITY_DAYS_OPEN);
  const hidden = linesIn(days) - linesIn(shown);
  return (
    <Section title="Activity">
      {!activity.data ? (
        <Quiet>{activity.loading ? "Reading the log…" : "This team's log could not be read."}</Quiet>
      ) : !days.length ? (
        <Quiet>Nothing was done on this team in the last week.</Quiet>
      ) : (
        <Card>
          {shown.map((day, i) => (
            <View key={day.date}>
              {i ? <Rule /> : null}
              <View style={{ paddingHorizontal: 14, paddingVertical: 8, backgroundColor: c.surface }}><T size={12} face="medium" ink="text2">{day.label}</T></View>
              {day.lines.map((line) => (
                <View key={line.id}>
                  <Rule />
                  <View accessible style={{ padding: 14, paddingVertical: 11, gap: 3 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c[LINE_INK[line.tone]] }} />
                      <T size={12.5} ink="text2" lines={1} style={{ flex: 1 }}>{line.who}</T>
                      <T size={12} face="mono" ink="text3">{localClock(line.at, { tz })}</T>
                    </View>
                    <T size={14} style={{ lineHeight: 19 }}>{line.say}</T>
                    {line.why ? <T size={13} ink="text2" style={{ lineHeight: 18 }}>{line.why}</T> : null}
                  </View>
                </View>
              ))}
            </View>
          ))}
          {hidden ? (
            <>
              <Rule />
              <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
                <T size={13.5} face="medium" ink="text2">{hidden} earlier this week</T>
              </Pressable>
            </>
          ) : null}
        </Card>
      )}
      {activity.data?.more && !hidden ? <Quiet>The week held more than this. The oldest entries are not shown.</Quiet> : null}
      {activity.data?.espn_read === false ? <Quiet>ESPN couldn&apos;t be read just now, so a move made on ESPN itself may be missing here.</Quiet> : null}
    </Section>
  );
}
