import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useGameOf, useLeague, usePeople, useToday, useYours } from "@cv/core/desks/scout/model";
import { namesOf, nth, signedOr } from "@cv/core/desks/scout/people";
import { averagedRow, teamRow } from "@cv/core/desks/scout/rows";
import { dayWord, fullOf, nickOf } from "@cv/core/desks/scout/slate";
import { placeOf, rankOf, recordOf } from "@cv/core/desks/scout/teams";
import { useTeamScheduleQuery } from "@cv/core/hooks/useTeamSchedule";
import type { ScheduleGame } from "@cv/core/types/games";
import { T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { Bars, type GameBar } from "./Bars";
import { GameLine, useHurtSay } from "./Game";
import { Head } from "./Head";
import { toGame, toPlayer, toTeam } from "./go";
import { Bar, Facts, Heads, None, Person, ROW, Total, spot } from "./parts";
import { B2B } from "./Tag";

const at = (g: Pick<ScheduleGame, "home" | "opponent">) => `${g.home ? "vs" : "at"} ${nickOf(g.opponent)}`;
const short = (g: Pick<ScheduleGame, "home" | "opponent">) => `${g.home ? "" : "@"}${g.opponent}`;

/** A team: its game tonight, how good it is, how its last games went, everybody on it, and whom it plays next. */
export function TeamPage({ team }: { team: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const today = useToday();
  const { league } = useLeague();
  const { people } = usePeople();
  const yours = useYours();
  const hurt = useHurtSay();
  const tonight = useGameOf(team, today, today);
  const [before, after] = [useTeamScheduleQuery(team, false, 82), useTeamScheduleQuery(team, true, 8)];
  const past = useMemo(() => (before.data?.schedule ?? []).filter((g) => g.date < today && g.team_score != null && g.opponent_score != null).sort((a, b) => a.date.localeCompare(b.date)).slice(-7), [before.data, today]);
  const next = useMemo(() => (after.data?.schedule ?? []).filter((g) => g.date > today).slice(0, 5), [after.data, today]);
  const players = useMemo(() => (people?.ofTeam.get(team) ?? []).filter((p) => p.gp > 0), [people, team]);
  const names = useMemo(() => namesOf(players.map((p) => ({ id: p.nba_player_id, name: p.name }))), [players]);
  const mine = (abbrev: string) => (people?.ofTeam.get(abbrev) ?? []).filter((p) => yours.has(p.nba_player_id)).length;

  const bars = useMemo<GameBar[]>(() => {
    const margin = (n: number) => signedOr(n, 0, "0");
    const s = tonight?.score;
    const now = !tonight ? null : s ? (tonight.home === team ? s[1] - s[0] : s[0] - s[1]) : null;
    return [
      ...past.map((g): GameBar => {
        const by = g.team_score! - g.opponent_score!;
        return { key: g.date, label: short(g), at: by, say: margin(by), says: `${at(g)}, ${dayWord(g.date)}, ${by > 0 ? "won" : "lost"} by ${Math.abs(by)}`, onPress: () => toTeam(g.opponent) };
      }),
      ...(tonight ? [{ key: today, label: `${tonight.home === team ? "" : "@"}${tonight.home === team ? tonight.away : tonight.home}`, at: now, say: now == null ? "–" : margin(now), on: true, live: tonight.state === "live", says: `Today, ${now == null ? tonight.clock : `${now >= 0 ? "ahead" : "behind"} by ${Math.abs(now)}, ${tonight.clock}`}`, onPress: () => toGame(tonight) }] : []),
      ...next.slice(0, Math.max(0, 10 - past.length - Number(!!tonight))).map((g): GameBar => ({ key: g.date, label: short(g), at: null, say: "–", says: `${at(g)}, ${dayWord(g.date)}`, onPress: () => toTeam(g.opponent) })),
    ];
  }, [past, next, tonight, today, team]);

  const t = league?.byTeam.get(team);
  const fact = (label: string, by: "off_rating" | "def_rating" | "net_rating" | "pace") => {
    const [v, rank] = [t?.[by], rankOf(league, team, by)];
    return { label, say: v == null ? "–" : by === "net_rating" ? signedOr(v, 1, "0.0") : v.toFixed(1), aside: rank ? nth(rank) : null };
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Head picture={<Logo team={team} size={56} />}>
        <View accessible accessibilityRole="header"><T size={20} face="display" lines={1} grows={1.1} fits={0.7}>{fullOf(team)}</T></View>
        <T size={12.5} lines={1} grows={1.1} ink="text2"><T size={13} face="monoSemi" grows={1.1}>{recordOf(league, team) ?? ""}</T>{`  ${placeOf(league, team) ?? ""}`}</T>
      </Head>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 28 }}>
        {tonight ? <GameLine game={tonight} league={league} yours={[mine(tonight.away), mine(tonight.home)]} open={null} onPress={() => toGame(tonight)} /> : null}
        <Facts of={[fact("Offense", "off_rating"), fact("Defense", "def_rating"), fact("Net", "net_rating"), fact("Pace", "pace")]} />
        {bars.length ? <Bars of={bars} least={24} /> : null}
        <Heads>Players, a game</Heads>
        {players.length ? (
          <>
            {players.map((p) => {
              const doubt = hurt(p);
              return <Person key={p.nba_player_id} id={p.nba_player_id} name={p.name} as={names.get(p.nba_player_id)} spot={spot(p.position)} yours={yours.has(p.nba_player_id)} away={doubt?.tone === "down"} under={doubt ?? { say: p.position }} row={averagedRow(p)} onPress={() => toPlayer(p.nba_player_id)} />;
            })}
            {t ? <Total title="The team" say="a game" row={teamRow(t)} /> : null}
          </>
        ) : people ? (
          <None>Nobody on this team has played yet this season.</None>
        ) : (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading the players" style={{ paddingVertical: 50 }} />
        )}
        {next.length ? (
          <>
            <Bar title="Next" aside="Their defense" />
            {next.map((g) => <Against key={g.date} game={g} say={dayWord(g.date)} b2b={g.back_to_back} value={((n) => (n ? nth(n) : "–"))(rankOf(league, g.opponent, "def_rating"))} />)}
          </>
        ) : null}
        {past.length ? (
          <>
            <Bar title="Played" aside="Result" />
            {[...past].reverse().map((g) => <Against key={g.date} game={g} say={dayWord(g.date)} value={`${g.team_score! > g.opponent_score! ? "Won" : "Lost"} ${g.team_score}–${g.opponent_score}`} ink={g.team_score! > g.opponent_score! ? page.ink : page.ink2} />)}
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
    <Pressable accessibilityRole="button" accessibilityLabel={[at(game), say, b2b && "back to back", value].filter(Boolean).join(", ")} onPress={() => toTeam(game.opponent)} style={({ pressed }) => ({ height: ROW, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 10, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}>
      <Logo team={game.opponent} size={30} />
      <View style={{ flex: 1, gap: 1 }}>
        <T size={13.5} face="semi" lines={1} grows={1.05}>{at(game)}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <T size={11} lines={1} grows={1.05} ink="text2" style={{ flexShrink: 1 }}>{say}</T>
          {b2b ? <B2B /> : null}
        </View>
      </View>
      <T size={14} face="semi" lines={1} grows={1.05} style={{ color: ink ?? page.ink }}>{value}</T>
    </Pressable>
  );
}
