import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useGameOf, useLeague, usePeople, useToday, useYours } from "@cv/core/desks/scout/model";
import { hurtOf, namesOf, nth, signedOr } from "@cv/core/desks/scout/people";
import { dayWord, fullOf, nickOf, shortDay } from "@cv/core/desks/scout/slate";
import { againstOf, averagesOf, lookAtTeam, marginOf, playedOf } from "@cv/core/desks/scout/team";
import { placeOf, rankOf, recordOf } from "@cv/core/desks/scout/teams";
import { monthsOf, noneIn, ticksOf } from "@cv/core/desks/scout/window";
import { useTeamLinesQuery } from "@cv/core/hooks/useTeamLines";
import { useTeamScheduleQuery } from "@cv/core/hooks/useTeamSchedule";
import { rangeOf, type DateSpan } from "@cv/core/lib/scout-glance";
import type { ScheduleGame } from "@cv/core/types/games";
import { Btn, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { Bars, type GameBar } from "./Bars";
import { GameLine, useHurtSay } from "./Game";
import { Head } from "./Head";
import { HIGH as SLIDER, Trimmer } from "./Trimmer";
import { toGame, toPlayer, toTeam } from "./go";
import { Bar, Facts, Heads, None, Person, ROW, Total, spot } from "./parts";
import { B2B } from "./Tag";

const short = (g: Pick<ScheduleGame, "home" | "opponent">) => `${g.home ? "" : "@"}${g.opponent}`;
const SEASON = 82;

/**
 * A team. What is over the slider is its season: its record, and where its ratings stand in the league. The slider picks a
 * part of that, and all under it goes by it: how its games went, what its players did in them, and the list of them.
 */
export function TeamPage({ team }: { team: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const today = useToday();
  const { league } = useLeague();
  const { people } = usePeople();
  const yours = useYours();
  const hurt = useHurtSay();
  const tonight = useGameOf(team, today, today);
  const [before, after, lines] = [useTeamScheduleQuery(team, false, SEASON), useTeamScheduleQuery(team, true, 8), useTeamLinesQuery(team)];
  const next = useMemo(() => (after.data?.schedule ?? []).filter((g) => g.date > today).slice(0, 5), [after.data, today]);

  // ---- the part of its season that is looked at, and one game of it ----
  const played = useMemo(() => playedOf(before.data?.schedule ?? [], today), [before.data, today]);
  const [range, setRange] = useState<DateSpan | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const over = range ?? played?.opens ?? null;
  const look = useMemo(() => (played && over ? lookAtTeam(played.games, over, today, picked) : null), [played, over, today, picked]);
  const ticks = useMemo(() => (played ? ticksOf(played.games, today) : []), [played, today]);
  const months = useMemo(() => (played && look ? monthsOf(played.games, played.first, today, look.span) : []), [played, look, today]);
  const box = useMemo(() => (look && lines.data ? averagesOf(lines.data.players, look.days) : null), [look, lines.data]);
  const pick = (to: DateSpan) => {
    setRange(to);
    setPicked(null);
  };
  // What is to come belongs to a span that runs to today
  const toToday = !look || over?.to == null;

  // Who is out has no numbers, and is on the team all the same
  const out = useMemo(() => {
    const on = new Set(box?.players.map((p) => p.id));
    return toToday && !picked && box ? (people?.ofTeam.get(team) ?? []).filter((p) => !on.has(p.nba_player_id) && hurtOf(p.injury_status)?.out) : [];
  }, [box, people, team, toToday, picked]);
  const names = useMemo(() => namesOf([...(box?.players ?? []), ...out.map((p) => ({ id: p.nba_player_id, name: p.name }))]), [box, out]);
  const mine = (abbrev: string) => (people?.ofTeam.get(abbrev) ?? []).filter((p) => yours.has(p.nba_player_id)).length;

  const bars = useMemo<GameBar[]>(() => {
    const margin = (n: number) => signedOr(n, 0, "0");
    const s = tonight?.score;
    const now = tonight && s ? (tonight.home === team ? s[1] - s[0] : s[0] - s[1]) : null;
    // A finished night is among its games once the schedule has it
    const on = toToday && tonight && !look?.games.some((g) => g.date === today) ? tonight : null;
    return [
      ...(look?.games ?? []).map((g): GameBar => {
        const by = marginOf(g);
        return { key: g.date, label: short(g), at: by, say: margin(by), on: picked === g.date, says: `${againstOf(g)}, ${shortDay(g.date)}, ${by > 0 ? "won" : "lost"} by ${Math.abs(by)}`, onPress: () => setPicked((p) => (p === g.date ? null : g.date)) };
      }),
      ...(on ? [{ key: today, label: `${on.home === team ? "" : "@"}${on.home === team ? on.away : on.home}`, at: now, say: now == null ? "–" : margin(now), on: !picked, live: on.state === "live", says: `Today, ${now == null ? on.clock : `${now >= 0 ? "ahead" : "behind"} by ${Math.abs(now)}, ${on.clock}`}`, onPress: () => toGame(on) }] : []),
      ...(toToday ? next.slice(0, 3) : []).map((g): GameBar => ({ key: g.date, label: short(g), at: null, say: "–", says: `${againstOf(g)}, ${dayWord(g.date)}`, onPress: () => toTeam(g.opponent) })),
    ];
  }, [look, next, tonight, today, team, toToday, picked]);

  const t = league?.byTeam.get(team);
  const fact = (label: string, by: "off_rating" | "def_rating" | "net_rating" | "pace") => {
    const [v, rank] = [t?.[by], rankOf(league, team, by)];
    return { label, says: `${label} this season`, say: v == null ? "–" : by === "net_rating" ? signedOr(v, 1, "0.0") : v.toFixed(1), aside: rank ? nth(rank) : null };
  };
  const reading = before.isLoading || lines.isLoading;
  const failed = !reading && ((before.isError && !before.data) || (lines.isError && !lines.data));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Head picture={<Logo team={team} size={56} />}>
        <View accessible accessibilityRole="header"><T size={20} face="display" lines={1} grows={1.1} fits={0.7}>{fullOf(team)}</T></View>
        <T size={12.5} lines={1} grows={1.1} ink="text2"><T size={13} face="monoSemi" grows={1.1}>{recordOf(league, team) ?? ""}</T>{`  ${placeOf(league, team) ?? ""}`}</T>
      </Head>
      <View style={{ borderTopWidth: 1, borderColor: page.line }}>
        <Facts open of={[fact("Offense", "off_rating"), fact("Defense", "def_rating"), fact("Net", "net_rating"), fact("Pace", "pace")]} />
      </View>
      {played && look ? (
        <Trimmer first={played.first} today={today} span={look.span} ticks={ticks} months={months} onSpan={(span) => pick(rangeOf(span, played.first, today))} />
      ) : before.isLoading ? (
        <View style={{ height: SLIDER, backgroundColor: c.surface2 }} />
      ) : null}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 28 }}>
        {tonight ? <GameLine game={tonight} league={league} yours={[mine(tonight.away), mine(tonight.home)]} open={null} onPress={() => toGame(tonight)} /> : null}
        {look ? (
          <>
            <Bar part title={look.name} />
            <Facts of={look.facts} />
          </>
        ) : null}
        {bars.length ? <Bars of={bars} least={24} /> : null}
        {failed ? (
          <View style={{ alignItems: "center", gap: 12, paddingVertical: 50 }}>
            <T size={15} ink="text2">Its games could not be read.</T>
            <Btn onPress={() => void Promise.all([before.refetch(), lines.refetch()])}>Try again</Btn>
          </View>
        ) : reading ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading the players" style={{ paddingVertical: 50 }} />
        ) : !look ? (
          <None>This team has not played yet this season.</None>
        ) : !look.games.length ? (
          <None>{noneIn(look.name)}</None>
        ) : (
          <>
            {box?.players.length ? <Heads>{look.head}</Heads> : <None>{look.games.length === 1 ? "No box score of this game is in yet." : "No box scores of these games are in yet."}</None>}
            {box?.players.map((p) => {
              const person = people?.byId.get(p.id);
              const gone = person?.team && person.team !== team ? person.team : null;
              const doubt = toToday && !picked && !gone && person ? hurt(person) : null;
              const games = `${p.games} ${p.games === 1 ? "game" : "games"}`;
              return <Person key={p.id} id={p.id} name={p.name} as={names.get(p.id)} spot={spot(p.position)} yours={yours.has(p.id)} away={doubt?.tone === "down"} under={doubt ?? { say: gone ? `Now ${gone}` : picked ? p.position : games }} row={p.row} onPress={() => toPlayer(p.id)} />;
            })}
            {box?.total ? <Total title="The team" say={picked ? "the game" : "a game"} row={box.total} /> : null}
            {out.map((p) => <Person key={p.nba_player_id} id={p.nba_player_id} name={p.name} as={names.get(p.nba_player_id)} spot={spot(p.position)} yours={yours.has(p.nba_player_id)} away under={hurt(p) ?? {}} row={null} onPress={() => toPlayer(p.nba_player_id)} />)}
          </>
        )}
        {toToday && next.length ? (
          <>
            <Bar part title="Next" aside="Their defense" />
            {next.map((g) => <Against key={g.date} game={g} say={dayWord(g.date)} b2b={g.back_to_back} value={((n) => (n ? nth(n) : "–"))(rankOf(league, g.opponent, "def_rating"))} />)}
          </>
        ) : null}
        {look?.games.length ? (
          <>
            <Bar part title="Played" aside="Result" />
            {[...look.games].reverse().map((g) => <Against key={g.date} game={g} say={`${shortDay(g.date)}${g.cup_final ? ", NBA Cup final" : ""}`} b2b={g.back_to_back} value={`${marginOf(g) > 0 ? "Won" : "Lost"} ${g.team_score}–${g.opponent_score}`} ink={marginOf(g) > 0 ? page.ink : page.ink2} />)}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** One of a team's games by whom it is against, with a word at its end. It opens the other team. */
export function Against({ game, say, b2b, value, ink }: { game: Pick<ScheduleGame, "home" | "opponent">; say: string; b2b?: boolean; value: string; ink?: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[againstOf(game), say, b2b && "back to back", value].filter(Boolean).join(", ")} onPress={() => toTeam(game.opponent)} style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 10, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}>
      <Logo team={game.opponent} size={30} />
      <View style={{ flex: 1, gap: 1 }}>
        <T size={13.5} face="semi" lines={1} grows={1.05}>{againstOf(game)}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <T size={11} lines={1} grows={1.05} ink="text2" style={{ flexShrink: 1 }}>{say}</T>
          {b2b ? <B2B /> : null}
        </View>
      </View>
      <T size={14} face="semi" lines={1} grows={1.05} style={{ color: ink ?? page.ink }}>{value}</T>
    </Pressable>
  );
}
