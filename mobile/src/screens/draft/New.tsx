import { useMemo, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectionAsync } from "expo-haptics";
import { NO_TEAM, createFormStart, newRoomBody, roomInTheWay, seatFromEspn, type LobbyModel } from "@cv/core/desks/draft/model";
import { useTeamLeagueQuery } from "@cv/core/hooks/useTeams";
import { DEMO_POOL } from "@cv/core/lib/draft-demo";
import { draftableSpots } from "@cv/core/lib/draft-roster";
import { DRAFT_SPORTS, draftSportOf, sportOf, type SportKey } from "@cv/core/lib/sports";
import { snakeSeat } from "@cv/core/lib/draft-tape";
import type { DraftKind, ScoringFormat } from "@cv/core/types/draft";
import { Icon, Rule, Segments, T } from "~/ui/bits";
import { Choose, type Choice } from "~/ui/choose";
import { MainButton } from "~/ui/main-button";
import { useGrounds, useTheme } from "~/ui/theme";
import { CLOCKS, USUAL, setClock } from "./clock";
import { Page, Title, TitleWords } from "./Frame";
import { ROUND, Seats } from "./Wall";

const SIZES = [4, 6, 8, 10, 12, 14, 16, 18, 20];
type Asked = "team" | "kind" | "size" | "rounds" | null;

/** Where the other picks come from, said for a phone. */
const KINDS: Array<{ kind: DraftKind; title: string; say: string; espn?: boolean }> = [
  { kind: "live", title: "Follow my ESPN draft", say: "ESPN's room on your computer sends every pick here", espn: true },
  { kind: "mock", title: "Court Vision drafts for them", say: "A mock you can finish in a few minutes" },
  { kind: "manual", title: "I enter every pick", say: "For a draft held somewhere else" },
];

/** A new draft: the wall with nobody on it, where you tap your seat, and what there is to settle about it. */
export function NewDraftScreen({ model }: { model: LobbyModel }) {
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const start = createFormStart(model.teams, model.selectedTeamId);
  const [teamId, setTeamId] = useState<number | null>(null);
  const [asked, setAsked] = useState<Asked>(null);
  const team = model.teams.find((t) => t.id === (teamId ?? start.teamId)) ?? null;
  const [wanted, setKind] = useState<DraftKind>("mock");
  const kind = wanted === "live" && !team?.espn ? "mock" : wanted;
  const [noLeague, setNoLeague] = useState<SportKey | null>(null);
  const sport = sportOf(team ? team.sport : (noLeague ?? draftSportOf(model.teams.find((t) => t.id === start.teamId))));
  const [size, setSize] = useState(10);
  const [rounds, setRounds] = useState<number | null>(null);
  const [format, setFormat] = useState<ScoringFormat>("points");
  const [seconds, setSeconds] = useState<number>(USUAL);
  const [seat, setSeat] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const league = useTeamLeagueQuery(team?.id ?? null);
  const reading = team != null && league.isPending;
  const unread = team != null && league.isLoadingError;
  const order = league.data?.draft_settings.pick_order?.length ?? 0;
  const seats = team ? order : size;
  const mine = seat != null && seat <= seats ? seat : null;
  const usual = (team ? draftableSpots(league.data?.roster_slots) : null) ?? sport.draft.rounds;
  const long = rounds ?? usual;
  // The sample's players are enough for so many picks
  const most = model.demo ? Math.min(20, Math.floor(DEMO_POOL / size)) : 25;

  const begin = async () => {
    setBusy(true);
    try {
      const session = await model.create(newRoomBody({ team, sport: model.demo ? undefined : sport.key, kind, draftType: null, seats: team ? null : size, slot: mine, rounds: rounds == null ? null : Math.min(rounds, most), format, demo: model.demo }));
      if (session.kind === "mock") setClock(session.id, seconds);
      router.replace(model.hrefFor(session.id) as Href);
    } catch (error) {
      // One room per league's draft: the one there is has it already
      const there = roomInTheWay(error);
      if (there != null) router.replace(model.hrefFor(there) as Href);
    }
    setBusy(false);
  };

  const teams: Array<Choice<number>> = [...model.teams.map((t) => ({ key: t.id, title: t.name, say: t.tag })), { key: NO_TEAM, title: "No league", say: "Any number of teams, points or categories" }];
  const kinds = KINDS.filter((k) => !k.espn || team?.espn);
  const counts = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const espnSeat = seatFromEspn(kind);
  const needs = seats > 0 && mine == null && !espnSeat;
  return (
    <Page>
      <Title><TitleWords first="New draft" then={seats > 0 ? (mine ? `seat ${mine} of ${seats}` : espnSeat ? "seat from ESPN" : "tap your seat") : null} loud={needs} /></Title>
      {seats > 0 ? <EmptyWall size={seats} rounds={Math.min(3, long)} mine={mine} width={width} onSeat={(s) => { void selectionAsync(); setSeat(s); }} /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        {model.demo ? null : <Ask title="League" value={team?.name ?? "No league"} onPress={() => setAsked("team")} />}
        {model.demo ? null : <Ask title="Other seats" value={KINDS.find((k) => k.kind === kind)!.title} onPress={() => setAsked("kind")} />}
        {team || model.demo || DRAFT_SPORTS.length < 2 ? null : <Pick title="Sport"><Segments value={sport.key} onChange={(key) => { setNoLeague(key); setRounds(null); }} of={DRAFT_SPORTS.map((s) => [s.key, s.name] as const)} /></Pick>}
        {team ? null : <Ask title="Teams" value={String(size)} onPress={() => setAsked("size")} />}
        <Ask title="Rounds" value={reading || unread ? "…" : String(Math.min(long, most))} onPress={() => setAsked("rounds")} />
        {team ? null : <Pick title="Scoring"><Segments value={format} onChange={setFormat} of={[["points", "Points"], ["categories", "Categories"]]} /></Pick>}
        {kind === "mock" ? <Pick title="Your clock"><Segments value={String(seconds)} onChange={(v) => setSeconds(Number(v))} of={CLOCKS.map((s) => [String(s), s ? `${s}s` : "Off"] as const)} /></Pick> : null}
        {unread ? <T size={13} ink="text2" style={{ padding: 16, lineHeight: 19 }}>This league’s draft order could not be read, so there are no seats to pick from yet.</T> : null}
        {espnSeat && !reading && !unread && mine == null ? <T size={13} ink="text2" style={{ padding: 16, lineHeight: 19 }}>{`Your seat comes from ESPN once its draft room is open on your computer.${order ? " Or tap it above." : ""}`}</T> : null}
        {team && !espnSeat && !reading && !unread && !order ? <T size={13} ink="text2" style={{ padding: 16, lineHeight: 19 }}>This league has no draft order yet. Start the draft now and say your seat once ESPN has set it.</T> : null}
        {model.leftOut ? <T size={13} ink="text2" style={{ paddingHorizontal: 16, paddingTop: 14, lineHeight: 19 }}>{model.leftOut}</T> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(bottom, 14) }}>
        <MainButton wide busy={busy || reading || needs || model.creating || (unread && league.isFetching)} onPress={() => void (unread ? league.refetch() : begin())}>{unread ? "Read the league again" : needs ? "Tap your seat first" : kind === "mock" ? "Start drafting" : "Open the draft"}</MainButton>
      </View>
      <Choose title="League" open={asked === "team"} onClose={() => setAsked(null)} of={teams} value={team?.id ?? NO_TEAM} onPick={(id) => { setTeamId(id); setSeat(null); setRounds(null); }} />
      <Choose title="Other seats" open={asked === "kind"} onClose={() => setAsked(null)} of={kinds.map((k) => ({ key: k.kind, title: k.title, say: k.say }))} value={kind} onPick={setKind} />
      <Choose title="Teams" open={asked === "size"} onClose={() => setAsked(null)} of={SIZES.filter((n) => !model.demo || n <= 16).map((n) => ({ key: n, title: `${n} teams` }))} value={size} onPick={(n) => { setSize(n); setSeat(null); }} />
      <Choose title="Rounds" open={asked === "rounds"} onClose={() => setAsked(null)} of={counts(1, most).map((n) => ({ key: n, title: `${n} ${n === 1 ? "round" : "rounds"}`, say: n === usual ? (team ? "As many as your league's roster takes" : "The usual") : null }))} value={Math.min(long, most)} onPick={setRounds} />
    </Page>
  );
}

function Ask({ title, value, onPress }: { title: string; value: string; onPress: () => void }) {
  return (
    <>
      <Pressable accessible accessibilityRole="button" accessibilityLabel={`${title}, ${value}`} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
        <T size={15} ink="text2" lines={1} style={{ width: 104 }}>{title}</T>
        <T size={15.5} face="medium" lines={1} style={{ flex: 1, textAlign: "right" }}>{value}</T>
        <Icon name="chevron.down" size={11} ink="text3" />
      </Pressable>
      <Rule />
    </>
  );
}

const Pick = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, paddingHorizontal: 16 }}>
      <T size={15} ink="text2" lines={1} style={{ width: 104 }}>{title}</T>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
    <Rule />
  </>
);

/** The first rounds with nobody on them: a tap on any cell takes the seat over it. */
function EmptyWall({ size, rounds, mine, width, onSeat }: { size: number; rounds: number; mine: number | null; width: number; onSeat: (seat: number) => void }) {
  const { you, page } = useGrounds();
  const { c } = useTheme();
  const rows = useMemo(() => Array.from({ length: rounds }, (_, r) => {
    const row: number[] = [];
    for (let n = r * size + 1; n <= (r + 1) * size; n++) row[snakeSeat(n, size).seat - 1] = n;
    return row;
  }), [rounds, size]);
  return (
    <View>
      <Seats size={size} mine={mine} width={width} onSeat={onSeat} />
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", height: ROUND }}>
            {row.map((n, i) => {
              const own = i + 1 === mine;
              return (
                <Pressable key={n} onPress={() => onSeat(i + 1)} style={({ pressed }) => ({ width: width / size, height: ROUND, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderColor: own ? you.line : page.line, backgroundColor: own ? you.bg : pressed ? c.surface2 : page.bg })}>
                  <T size={size > 12 ? 11 : 12} face={own ? "monoSemi" : "mono"} lines={1} grows={1} style={{ color: own ? you.ink : page.ink2, letterSpacing: -0.4, opacity: own ? 1 : 0.75 }}>{String(n)}</T>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ height: 3, backgroundColor: you.bg }} />
    </View>
  );
}
