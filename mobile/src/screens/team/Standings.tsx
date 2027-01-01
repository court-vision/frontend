import { View } from "react-native";
import { whole, type Season, type SeasonTeam } from "@cv/core/desks/team/season";
import { pct } from "@cv/core/lib/team-desk";
import { T } from "~/ui/bits";
import { useGrounds, useTheme, type Ground } from "~/ui/theme";
import { HEADS, ROW, Slot } from "~/screens/week/Table";

/** The line under the last team that makes the playoffs, with what it says. */
export const CUT = 21;
const COLUMNS = [["PLAYOFFS", 64], ["TITLE", 50]] as const;
const FIRST = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** The league as it stands, with what each team is heading for. It is only drawn here: what is pressed lies over the table (`Doors`). */
export function Standings({ season, k, width, peek, unit }: { season: Season; k: number; width: number; peek: number; unit: string }) {
  const { theirs, them, page } = useGrounds();
  const { teams, cut } = season;
  const head = (say: string, w?: number) => <T key={say} size={9.5} face="semi" lines={1} grows={1} style={{ width: w && w * k, textAlign: "right", color: theirs.ink2 }}>{say}</T>;
  const row = (t: SeasonTeam, i: number) => <Row key={t.id} team={t} place={t.place ?? i + 1} k={k} />;
  return (
    <View style={{ width, paddingLeft: peek, backgroundColor: theirs.bg }}>
      <View style={{ height: HEADS, flexDirection: "row", alignItems: "center", paddingLeft: 8, paddingRight: 11 * k, borderBottomWidth: 1, borderColor: theirs.line }}>
        <T size={11.5} face="medium" lines={1} grows={1} style={{ flex: 1, color: theirs.ink2 }}>Standings</T>
        {head(unit)}
        {COLUMNS.map(([say, w]) => head(say, w))}
      </View>
      {teams.slice(0, cut).map(row)}
      {teams.length > cut ? (
        <View style={{ height: CUT, justifyContent: "center", paddingLeft: 12, backgroundColor: them.bg, borderTopWidth: 2, borderTopColor: page.ink, borderBottomWidth: 1, borderBottomColor: them.line }}>
          <T size={11} face="medium" lines={1} grows={1.1} style={{ color: them.ink2 }}>The first {FIRST[cut] ?? cut} make the playoffs</T>
        </View>
      ) : null}
      {teams.slice(cut).map((t, i) => row(t, cut + i))}
      <View style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 8 + 26 + 10, paddingRight: (11 + COLUMNS[0][1] + COLUMNS[1][1]) * k, borderBottomWidth: 1, borderColor: theirs.line }}>
        <T size={13.5} face="display" lines={1} grows={1.05} style={{ flex: 1, color: theirs.ink }}>League average</T>
        <T size={15.5} face="monoMed" lines={1} grows={1} style={{ letterSpacing: -0.9, color: theirs.ink }}>{whole(season.average)}</T>
      </View>
    </View>
  );
}

function Row({ team, place, k }: { team: SeasonTeam; place: number; k: number }) {
  const { theirs, you } = useGrounds();
  const { c } = useTheme();
  const g: Ground = team.mine ? you : theirs;
  const number = (say: string, w: number | undefined, loud: boolean, quiet?: boolean) => <T size={15.5} face={loud ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: w && w * k, textAlign: "right", letterSpacing: -0.9, color: quiet ? g.ink2 : g.ink }}>{say}</T>;
  return (
    <View style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 8, paddingRight: 11 * k, gap: 0, backgroundColor: g.bg, borderBottomWidth: 1, borderColor: g.line }}>
      {team.mine ? (
        <View style={{ width: 26, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, backgroundColor: g.ink }}><T size={11.5} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.4, color: g.bg }}>{place}</T></View>
      ) : (
        <Slot>{String(place)}</Slot>
      )}
      <View style={{ flex: 1, marginLeft: 10, marginRight: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={13.5} face="display" lines={1} grows={1.05} fits={0.85} style={{ flexShrink: 1, color: g.ink }}>{team.name}</T>
          {team.mine ? <View style={{ paddingHorizontal: 4, height: 13, justifyContent: "center", borderRadius: 3, backgroundColor: g.ink }}><T size={9} face="semi" lines={1} grows={1} style={{ letterSpacing: 0.3, color: g.bg }}>YOU</T></View> : null}
        </View>
        <T size={11} lines={1} grows={1.05} style={{ color: g.ink2 }}>{team.record}</T>
      </View>
      {number(whole(team.week), undefined, false)}
      {number(pct(team.playoffs), COLUMNS[0][1], true)}
      {number(pct(team.title), COLUMNS[1][1], false, true)}
    </View>
  );
}
