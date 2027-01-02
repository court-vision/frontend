import { useCallback, useEffect, useMemo, useState } from "react";
import { Keyboard, TextInput, View, useWindowDimensions } from "react-native";
import { router, type Href } from "expo-router";
import { ImpactFeedbackStyle, NotificationFeedbackType, impactAsync, notificationAsync } from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SportProvider, useSport } from "@cv/core/desks/desk/useSport";
import { roomTitle, seatToCome } from "@cv/core/desks/draft/format";
import { printedName } from "@cv/core/lib/names";
import type { RoomModel } from "@cv/core/desks/draft/model";
import { catColumns, isMyTurn, lastMade, rosterSpots, type RosterMan } from "@cv/core/desks/draft/tables";
import { useRoomPlay, type RoomPlay } from "@cv/core/desks/draft/useRoomPlay";
import { roundsOpen, roundsSay, sessionAt, wallOf, type Wall, type WallCell } from "@cv/core/desks/draft/wall";
import { snakeSeat } from "@cv/core/lib/draft-tape";
import type { DraftBoardRow, DraftSession } from "@cv/core/types/draft";
import { useMayMove } from "~/session";
import { openOnSite } from "~/site";
import { FACE, useTheme } from "~/ui/theme";
import { SignInAgain } from "~/ui/sign-in-again";
import { T } from "~/ui/bits";
import { Tray } from "~/ui/tray";
import { useSeam, useSide } from "../week/seam";
import { Board } from "./Board";
import { Small } from "./cells";
import { clockSay, useClocks, useSeen } from "./clock";
import { IconBtn, Instead, Page, Strip, Title, TitleWords } from "./Frame";
import { PlayerTray, ofPick, ofRow, type Seen } from "./Player";
import { Roster } from "./Roster";
import { BOARD, HandleWord, Handles, ROSTER, Sheets, useSlide } from "./seam";
import { Seats, WallBoard, useWallScroll } from "./Wall";

/** A draft: the wall over all of it, and under it your roster and the board. */
export function RoomScreen({ model }: { model: RoomModel }) {
  const { status, session, message } = model;
  const title = session ? roomTitle(session) : "Draft";
  if (status === "loading" || (status === "ready" && !session)) return <Instead title={title} reading />;
  if (!session) return <Instead title={title} say={{ title: "This draft could not be opened", text: message }} door={model.demo ? "Back" : "Try again"} onPress={model.demo ? undefined : model.refetch} />;
  if (session.draft_type === "auction") {
    return <Instead title={title} say={{ title: "An auction runs on the website", text: "The app's wall goes by rounds, which an auction doesn't have." }} door="Open the website" onPress={() => openOnSite(model.hrefs.room)} />;
  }
  const wall = wallOf(session);
  if (!wall) return <Instead title={title} say={{ title: "Waiting for ESPN's draft room", text: "Open the draft on ESPN on your computer. Its teams and rounds come in from there." }} door="Look again" onPress={model.refetch} />;
  return (
    <SportProvider sport={session.sport}>
      <Play key={session.id} model={model} session={session} />
    </SportProvider>
  );
}

/** The line over the wall while you are at the newest rounds. */
function standing(session: DraftSession, wall: Wall): { first: string; then: string | null; loud?: boolean } {
  if (session.status !== "active") return { first: "Draft done", then: null };
  const wait = session.picks_until_my_turn;
  if (wait === 0) return { first: "Your pick", then: `#${session.my_next_pick}` };
  return { first: `Round ${wall.now}`, then: wait == null ? (session.my_slot == null ? null : "your roster is full") : wait === 1 ? "you're next" : `you're up in ${wait}` };
}

function Play({ model, session: whole }: { model: RoomModel; session: DraftSession }) {
  const { width } = useWindowDimensions();
  const bottom = useSafeAreaInsets().bottom + 16;
  const mayMove = useMayMove() || model.demo;
  const seconds = useClocks((s) => s.of[whole.id]) ?? 0;
  const seen = useSeen();
  // A tray over the room is still the room, so its clock goes on under it
  const play = useRoomPlay(model, whole, { seen, seconds, mayMove });
  const { session, board, rows, left } = play;
  const wall = useMemo(() => wallOf(session)!, [session]);
  const meta = board?.meta ?? null;
  const sport = useSport();
  const cats = useMemo(() => catColumns(meta, sport), [meta, sport]);
  const mine = isMyTurn(session);
  const over = session.status !== "active";

  const seam = useSeam(width);
  const slide = useSlide(seam);
  const side = useSide(seam);
  const rounds = roundsOpen(wall, over);
  const scroll = useWallScroll(rounds, true);

  // ---- your roster, with somebody who isn't on it yet when that was asked for ----
  const [trying, setTrying] = useState<DraftBoardRow | null>(null);
  const [lay, setLay] = useState(side);
  if (lay !== side) {
    setLay(side);
    if (side === BOARD) setTrying(null);
  }
  const tried = trying && rows.includes(trying) ? trying : null;
  const spots = useMemo(() => rosterSpots(session, board, null, tried), [session, board, tried]);
  const ranks = useMemo(() => new Map((meta?.category_need ?? []).map((n) => [n.key, n.my_rank])), [meta]);
  const have = session.picks.filter((p) => p.by_me).length;

  // ---- a player ----
  const [tray, setTray] = useState<{ seen: Seen; open: boolean } | null>(null);
  const shut = useCallback(() => setTray((t) => t && { ...t, open: false }), []);
  const show = (it: Seen) => {
    Keyboard.dismiss();
    void impactAsync(ImpactFeedbackStyle.Light);
    setTray({ seen: it, open: true });
  };
  const next = !mine ? session.my_next_pick : lastMade(session.picks) < session.next_overall_pick ? sessionAt(session, session.next_overall_pick).my_next_pick : null;
  const about = (row: DraftBoardRow): string | null => {
    if (next == null || over) return null;
    if (mine) return row.availability === "gone" ? `likely gone by #${next}` : row.availability === "likely" ? `should be there at #${next} too` : row.availability ? `may be gone by #${next}` : null;
    return rows.indexOf(row) < (session.picks_until_my_turn ?? 0) ? `likely gone by #${next}` : `should be there at #${next}`;
  };
  const onCell = (cell: WallCell) => {
    const man = cell.mine ? (spots.find((s) => s.man?.pick === cell.overall)?.man ?? null) : null;
    show(ofPick(cell, man, null, null, cats.length > 0, sport));
  };
  const onMan = (man: RosterMan) => {
    const cell = man.pick != null ? wall.rows.flat().find((c) => c.overall === man.pick) : null;
    if (cell) onCell(cell);
  };

  // ---- drafting ----
  /** This phone has to sign in again before it may: asked in the player's tray, or in one of its own. */
  const [asking, setAsking] = useState<"player" | "room" | null>(null);
  const signedIn = () => setAsking(null);
  const take = async (row: DraftBoardRow) => {
    if (!mayMove) return setAsking(tray?.open ? "player" : "room");
    const done = await play.draft(row);
    shut();
    if (!done) return;
    setSearch(null);
    void notificationAsync(NotificationFeedbackType.Success);
  };
  const byHand = !play.follows && session.kind !== "mock";
  const drafts = !over && !play.follows && !play.dime.holds && !play.running;
  const seat = snakeSeat(Math.min(session.next_overall_pick, wall.size * wall.rounds), wall.size).seat;
  const row = tray?.seen.row ?? null;
  const act = ((): React.ComponentProps<typeof PlayerTray>["act"] => {
    if (!row || over) return null;
    if (play.dime.holds) return { say: "Dime has your seat", press: null };
    if (play.follows) return { say: mine ? "Draft him in ESPN's room on your computer" : `Your pick is in ${session.picks_until_my_turn ?? "a while"}`, press: null };
    if (mine) return row.cap_blocked ? { say: `You have no room for another ${row.primary_position}`, press: null } : { say: `Draft ${printedName(row.name).short}`, press: () => void take(row), busy: play.drafting };
    if (byHand) return { say: `Seat ${seat} took him`, press: () => void take(row), busy: play.drafting };
    const wait = session.picks_until_my_turn;
    return wait == null ? null : { say: wait === 1 ? "You're next" : `Your pick is in ${wait}`, press: null };
  })();

  // ---- finding somebody ----
  const [search, setSearch] = useState<string | null>(null);
  const find = () => {
    seam.go(BOARD);
    setSearch("");
  };

  const { first, then } = standing(session, wall);
  const away = scroll.away && !over;
  return (
    <Page>
      {search != null ? (
        <Find value={search} onChange={setSearch} onClose={() => setSearch(null)} />
      ) : (
        <Title
          aside={
            over ? (
              <View style={{ paddingRight: 8 }}><Small high={32} onPress={() => router.replace(model.hrefs.recap as Href)}>See how it went</Small></View>
            ) : (
              <>
                {play.follows ? null : <IconBtn name="arrow.uturn.backward" label={session.kind === "mock" ? "Take back your last pick" : "Take back the last pick"} off={!play.undo} onPress={() => play.undo?.()} />}
                <IconBtn name="magnifyingglass" label="Find a player" onPress={find} />
              </>
            )
          }
        >
          <TitleWords first={away ? roundsSay(scroll.first, wall.rounds) : first} then={away ? null : then} />
          {away ? <Small high={30} onPress={scroll.toEnd}>{`Back to round ${wall.now}`}</Small> : null}
        </Title>
      )}
      <WallBoard
        wall={wall}
        rounds={rounds}
        scroll={scroll}
        width={width}
        now={mine && left != null ? clockSay(left) : null}
        heads={<Seats size={wall.size} mine={wall.mySeat} width={width} onSeat={wall.mySeat == null && mayMove ? (my_slot) => void model.update({ my_slot }).catch(() => undefined) : undefined} />}
        onCell={onCell}
      />
      <About play={play} session={session} mayMove={mayMove} onAsk={() => setAsking("room")} />
      <Handles
        seam={seam}
        roster={{ title: "Your roster", say: `${have} of ${wall.rounds} drafted`, children: <><HandleWord mine number>{String(have)}</HandleWord><HandleWord mine>{`of ${wall.rounds}`}</HandleWord></> }}
        board={{
          title: "Board",
          say: over ? "the draft is done" : mine ? `your pick${left != null ? `, ${left} seconds left` : ""}` : `seat ${seat} is picking`,
          children: over ? <HandleWord>Draft done</HandleWord> : mine ? <><HandleWord>Your pick</HandleWord><HandleWord number>{left != null ? clockSay(left) : `#${session.my_next_pick}`}</HandleWord></> : <HandleWord>{`Seat ${seat} is picking`}</HandleWord>,
        }}
      />
      <Sheets
        seam={seam}
        slide={slide}
        roster={<Roster spots={spots} cats={cats} ranks={ranks} gained={null} over={false} seam={seam} slide={slide} onMan={onMan} bottom={bottom} />}
        board={
          <Board
            session={session}
            rows={rows}
            meta={meta}
            error={model.boardError}
            loading={model.boardLoading}
            onAgain={model.refetch}
            seam={seam}
            slide={slide}
            search={search ?? ""}
            onPlayer={(r) => show(ofRow(r, about(r), cats.length > 0, sport))}
            onDraft={drafts && mine ? (r) => void take(r) : null}
            busy={play.drafting}
            bottom={bottom}
          />
        }
      />
      <PlayerTray
        seen={tray?.seen ?? null}
        open={tray?.open ?? false}
        onClose={shut}
        onClosed={signedIn}
        foot={asking === "player" ? <SignInAgain open={tray?.open ?? false} then={signedIn} /> : undefined}
        cats={cats}
        act={act}
        onTry={
          row && !over
            ? () => {
                setTrying(row);
                shut();
                seam.go(ROSTER);
              }
            : null
        }
      />
      <Tray open={asking === "room"} onClose={signedIn} label="Sign in again" head={<T size={18} face="semi">Draft from this phone</T>} foot={null}>
        <View style={{ padding: 16 }}><SignInAgain open={asking === "room"} then={signedIn} /></View>
      </Tray>
    </Page>
  );
}

/** What there is to know about this draft beside its picks: who has your seat, where the picks are made, what went wrong. */
function About({ play, session, mayMove, onAsk }: { play: RoomPlay; session: DraftSession; mayMove: boolean; onAsk: () => void }) {
  const { dime, follows, stuck } = play;
  if (session.status !== "active") return null;
  const change = (on: boolean) => () => (mayMove ? dime.set(on) : onAsk());
  if (dime.holds) {
    return <Strip title={`Dime has your seat${dime.next ? `, ${printedName(dime.next).short} next` : ""}`} say={follows ? "Keep the ESPN room open on your computer" : "It drafts for you to the end"} door="Take it back" onPress={change(false)} busy={dime.setting} />;
  }
  if (follows) {
    return <Strip title="Follows your ESPN draft" say={seatToCome(session) ? "Your seat comes from there too" : "You pick in ESPN's own room"} door={dime.can ? "Give Dime the seat" : null} onPress={change(true)} busy={dime.setting} />;
  }
  if (stuck) return <Strip title="The draft stopped" say={stuck} door="Try again" onPress={play.goOn} />;
  if (!mayMove) return <Strip title="This phone can only look" say="Sign in again to draft from it" door="Sign in" onPress={onAsk} />;
  if (session.my_slot == null) return <Strip title="Which seat is yours?" say="Tap its number over the wall" />;
  return null;
}

/** The title's line while a name is looked for. */
function Find({ value, onChange, onClose }: { value: string; onChange: (to: string) => void; onClose: () => void }) {
  const { c, dark } = useTheme();
  // It is gone with the keyboard when nothing was looked for
  useEffect(() => {
    const off = Keyboard.addListener("keyboardDidHide", () => {
      if (!value.trim()) onClose();
    });
    return () => off.remove();
  }, [value, onClose]);
  return (
    <View style={{ height: 40, flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 6, gap: 4 }}>
      <TextInput
        autoFocus
        testID="find"
        accessibilityLabel="Find a player"
        value={value}
        onChangeText={onChange}
        placeholder="Find a player"
        placeholderTextColor={c.text3}
        autoCorrect={false}
        autoCapitalize="words"
        returnKeyType="search"
        keyboardAppearance={dark ? "dark" : "light"}
        maxFontSizeMultiplier={1.1}
        style={{ flex: 1, height: 34, paddingHorizontal: 12, borderRadius: 8 * c.round, borderWidth: 1, borderColor: c.line2, backgroundColor: c.surface2, color: c.text, fontFamily: FACE.medium, fontSize: 15 }}
      />
      <IconBtn name="xmark" label="Stop looking" onPress={onClose} />
    </View>
  );
}
