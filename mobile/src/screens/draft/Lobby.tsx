import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from "react-native";
import { router, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { draftKeys, useDraftRecapQuery } from "@cv/core/hooks/useDrafts";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { roomTitle, roomsInOrder } from "@cv/core/desks/draft/format";
import type { LobbyModel, TeamChoice } from "@cv/core/desks/draft/model";
import { gainTone, gainsOf } from "@cv/core/desks/draft/tables";
import { useDemoRecap } from "@cv/core/desks/draft/useRooms";
import { sessionAt, wallOf } from "@cv/core/desks/draft/wall";
import { importFailure } from "@cv/core/lib/draft-import";
import { mockBlocker } from "@cv/core/lib/draft-mock";
import { settled } from "@cv/core/lib/draft-dime";
import { leagueTag, sportOf } from "@cv/core/lib/sports";
import { toast } from "@cv/core/platform/toast";
import type { DraftRecapResult, DraftSession } from "@cv/core/types/draft";
import { setDemo } from "~/demo";
import { useMayMove } from "~/session";
import { Btn, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { MainButton } from "~/ui/main-button";
import { Note, Say } from "~/ui/page";
import { SignInAgain } from "~/ui/sign-in-again";
import { useGrounds, useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { Small } from "./cells";
import { Page, Title, TitleWords } from "./Frame";
import { dayOf, finishOf } from "./Recap";
import { MiniWall, Round, Seats, type MiniTone } from "./Wall";

/** So many older drafts are shown before the rest is asked for. */
const FIRST = 6;
const GAP = 12;

/** Every draft of yours: the one under way as its wall, the others as small ones. */
export function LobbyScreen({ model }: { model: LobbyModel }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const mayMove = useMayMove() || model.demo;
  const queryClient = useQueryClient();
  const rooms = useMemo(() => roomsInOrder(model.rooms), [model.rooms]);
  const open = rooms.find((r) => r.status === "active" && r.kind !== "import") ?? null;
  // The list doesn't carry the picks: the one on the wall is read by itself
  const { select } = model;
  const openId = open?.id ?? null;
  useEffect(() => select(openId), [select, openId]);
  const others = rooms.filter((r) => r !== open);
  const [all, setAll] = useState(false);
  const shown = all ? others : others.slice(0, FIRST);

  const [asking, setAsking] = useState(false);
  const [picking, setPicking] = useState(false);
  const [bringing, setBringing] = useState(false);
  const [pulled, setPulled] = useState(false);
  const espn = model.teams.filter((t) => t.espn);
  const go = (href: string) => router.push(href as Href);
  const bring = async (team: TeamChoice["id"]) => {
    setBringing(true);
    try {
      const session = await model.importDraft!(team, null);
      go(model.hrefFor(session.id, "recap"));
    } catch (error) {
      toast.error(importFailure(error).message);
    }
    setBringing(false);
  };
  const pull = async () => {
    setPulled(true);
    await queryClient.invalidateQueries({ queryKey: draftKeys.all });
    setPulled(false);
  };
  const card = (width - 32 - GAP) / 2;
  const Card = model.demo ? SampleCard : LiveCard;
  return (
    <Page>
      <Title><TitleWords first="Draft" /></Title>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} refreshControl={model.demo ? undefined : <RefreshControl refreshing={pulled} onRefresh={() => void pull()} tintColor={c.text3} />}>
        {model.demo ? <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}><Note say="These are sample drafts." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
        {model.status === "loading" ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading your drafts" style={{ paddingVertical: 120 }} />
        ) : model.status === "error" ? (
          <Say title="Your drafts could not be read" say={model.message} door="Try again" onPress={model.refetch} />
        ) : (
          <>
            {open ? (
              <SportProvider sport={open.sport}>
                <UnderWay room={model.selected?.id === open.id ? model.selected : open} team={model.teams.find((t) => t.id === open.team_id)?.name ?? null} width={width} onOpen={() => go(model.hrefFor(open.id))} />
              </SportProvider>
            ) : null}
            {!rooms.length ? (
              <View style={{ padding: 24, paddingTop: 60, gap: 8 }}>
                <T size={19} face="semi" style={{ textAlign: "center" }}>No drafts yet</T>
                <T size={14.5} ink="text2" style={{ textAlign: "center", lineHeight: 21 }}>Try a mock against Court Vision. It takes a few minutes, and you see how your team would do.</T>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: 16, paddingTop: 16 }}>
              {shown.map((r) => <Card key={r.id} room={r} width={card} onOpen={() => go(model.hrefFor(r.id, r.status === "active" && r.kind !== "import" ? "room" : "recap"))} />)}
            </View>
            {others.length > shown.length ? <View style={{ paddingHorizontal: 16, paddingTop: 14 }}><Btn onPress={() => setAll(true)}>{`Show all ${others.length}`}</Btn></View> : null}
            <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 10 }}>
              <MainButton wide onPress={() => (mayMove ? go("/draft/new") : setAsking(true))}>New draft</MainButton>
              {model.importDraft && espn.length ? <Btn large busy={bringing} onPress={() => (mayMove ? setPicking(true) : setAsking(true))}>{bringing ? "Bringing it in…" : "Bring one from ESPN"}</Btn> : null}
            </View>
          </>
        )}
      </ScrollView>
      <Choose title="Whose draft?" open={picking} onClose={() => setPicking(false)} of={espn.map((t) => ({ key: t.id, title: t.name, say: "Its finished ESPN draft" }))} value={null} onPick={(id) => void bring(id)} />
      <Tray open={asking} onClose={() => setAsking(false)} label="Sign in again" head={<T size={18} face="semi">Draft from this phone</T>}>
        <View style={{ padding: 16 }}><SignInAgain open={asking} then={() => setAsking(false)} /></View>
      </Tray>
    </Page>
  );
}

/** The last two rounds of a draft under way, and the way into it. */
function UnderWay({ room, team, width, onOpen }: { room: DraftSession; team: string | null; width: number; onOpen: () => void }) {
  const { you } = useGrounds();
  // The other seats of a mock go on once it is opened, so it stands at its next pick until then
  const session = !room.picks.length || settled(room) || mockBlocker(room) ? room : sessionAt(room, room.next_overall_pick - 1);
  const wall = room.picks.length || !room.pick_count ? wallOf(session) : null;
  const from = wall ? Math.max(0, wall.now - 2) : 0;
  const wait = session.picks_until_my_turn;
  const at = `${session.next_overall_pick}${session.total_picks ? ` of ${session.total_picks}` : ""}`;
  const say = wait === 0 ? `Your pick, #${at}` : wait != null ? `${wait === 1 ? "You're next" : `You're up in ${wait}`}, at pick ${at}` : `At pick ${at}`;
  return (
    <View>
      {wall ? (
        <>
          <Seats size={wall.size} mine={wall.mySeat} width={width} />
          {wall.rows.slice(from, from + 2).map((cells) => <Round key={cells[0]!.round} cells={cells} each={width / wall.size} onCell={null} />)}
        </>
      ) : null}
      <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 10, backgroundColor: you.bg }}>
        <View accessible style={{ flex: 1, gap: 3 }}>
          <T size={14.5} face="display" lines={1} grows={1.1} style={{ color: you.ink }}>{room.name ?? team ?? roomTitle(room)}</T>
          <T size={12.5} face="medium" lines={1} grows={1.1} style={{ color: you.ink2 }}>{say}</T>
        </View>
        <Small on="you" high={38} onPress={onOpen}>Open</Small>
      </View>
    </View>
  );
}

interface CardProps {
  room: DraftSession;
  width: number;
  onOpen: () => void;
}

const LiveCard = (props: CardProps) => <DraftCard {...props} recap={useDraftRecapQuery(props.room.status !== "active" ? props.room.id : null).data ?? null} />;
const SampleCard = (props: CardProps) => <DraftCard {...props} recap={useDemoRecap(props.room.id).recap} />;

/** One draft, as small as it still says how it went. */
function DraftCard({ room, width, onOpen, recap }: CardProps & { recap: DraftRecapResult | null }) {
  const { c, dark } = useTheme();
  const over = room.status !== "active" || room.kind === "import";
  const [size, rounds] = [room.league_size ?? 10, room.rounds ?? sportOf(room.sport).draft.rounds];
  const tone = useMemo(() => (over && recap ? gainTone(gainsOf(recap)) : null), [over, recap]);
  const me = recap?.seats.find((s) => s.is_me) ?? null;
  const cell = (round: number, seat: number): MiniTone => {
    const overall = (round - 1) * size + (round % 2 ? seat : size - seat + 1);
    if (overall > room.pick_count) return "open";
    return tone?.(overall) ?? "made";
  };
  const place = over && recap ? finishOf(recap, me?.slot ?? null) : null;
  const say = [leagueTag(room.sport), dayOf(room), over ? place : `pick ${room.next_overall_pick} of ${room.total_picks ?? "?"}`].filter(Boolean).join(" · ");
  const title = roomTitle(room);
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={[title, dayOf(room), over ? place && `projected ${place}` : "under way", over && me?.grade && `grade ${me.grade}`].filter(Boolean).join(", ")}
      onPress={onOpen}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ borderRadius: 11 * c.round, borderWidth: 1, borderColor: c.line2, backgroundColor: c.raised, padding: 10, gap: 9, boxShadow: `3px 3px 0px ${dark ? "#0b0c0e" : c.line2}` }}>
        <MiniWall size={size} rounds={rounds} mine={room.my_slot} width={width - 22} height={92} toneOf={cell} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13.5} face="semi" lines={1} grows={1.1} fits={0.85}>{title}</T>
            <T size={11.5} ink="text2" lines={1} grows={1.1} fits={0.85}>{say}</T>
          </View>
          {over && me?.grade ? <T size={22} face="display" lines={1} grows={1.1}>{me.grade}</T> : null}
        </View>
      </View>
    </Pressable>
  );
}
