import { useCallback, useMemo, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SportProvider, useSport } from "@cv/core/desks/desk/useSport";
import { apiTime, big, roomTitle } from "@cv/core/desks/draft/format";
import type { RecapModel, RoomModel } from "@cv/core/desks/draft/model";
import { catColumns, gainTone, gainsOf, rosterSpots, type RosterMan } from "@cv/core/desks/draft/tables";
import { roundsSay, wallOf, type WallCell } from "@cv/core/desks/draft/wall";
import { formatGradedTotal, gradedTotal, ordinal, positionLabel, recapCaveats, signedGain, sortSeats, sortStandings, standingsMode } from "@cv/core/lib/draft-recap";
import type { DraftRecapResult, DraftSession, RecapStanding } from "@cv/core/types/draft";
import { openOnSite } from "~/site";
import { T } from "~/ui/bits";
import { useGrounds } from "~/ui/theme";
import { Heads, Line, ROW, Value, layOut, type Num } from "./cells";
import { Instead, Page, Title, TitleWords } from "./Frame";
import { PlayerTray, ofPick, type Seen } from "./Player";
import { Roster } from "./Roster";
import { BOARD, HandleWord, Handles, ROSTER, Sheets, useSlide, type Slide } from "./seam";
import { useSeam, type Seam } from "../week/seam";
import { Seats, WallBoard, useWallScroll } from "./Wall";

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
/** The day a draft was held, or last touched. */
export const dayOf = (s: Pick<DraftSession, "completed_at" | "updated_at" | "created_at">): string | null => {
  const at = apiTime(s.completed_at ?? s.updated_at ?? s.created_at);
  return at ? DAY.format(at) : null;
};

/** How a draft went: the same wall with every pick marked, your roster with what each was worth, and the room as it should finish. */
export function RecapScreen({ model, room }: { model: RecapModel; room: Pick<RoomModel, "board"> }) {
  const { status, session, recap, message } = model;
  const title = session ? roomTitle(session) : "Draft";
  if (status === "error" || status === "signed-out") return <Instead title={title} say={{ title: "This draft could not be read", text: message }} door={model.demo ? "Back" : "Try again"} onPress={model.demo ? undefined : model.refetch} />;
  if (!session || !recap) return <Instead title={title} reading />;
  if (!recap.picks.length) return <Instead title={title} say={{ title: "Nothing to look back on yet", text: recap.message || "Nobody has been drafted here." }} />;
  if (!wallOf(session)) return <Instead title={title} say={{ title: "This one is on the website", text: "The app's wall goes by rounds, which this draft doesn't have." }} door="Open the website" onPress={() => openOnSite(model.hrefs.recap)} />;
  return (
    <SportProvider sport={session.sport}>
      <Look key={session.id} session={session} recap={recap} board={room.board} />
    </SportProvider>
  );
}

/** "2nd" of the room, as its rosters are projected to finish. */
export function finishOf(recap: DraftRecapResult, seat: number | null): string | null {
  const mode = standingsMode(recap.meta, recap.standings);
  const standing = recap.standings.find((s) => s.slot === seat);
  const rank = mode === "categories" ? standing?.roto_rank : standing?.value_rank;
  return rank != null ? ordinal(rank) : null;
}

function Look({ session, recap, board }: { session: DraftSession; recap: DraftRecapResult; board: RoomModel["board"] }) {
  const { width } = useWindowDimensions();
  const bottom = useSafeAreaInsets().bottom + 16;
  const wall = useMemo(() => wallOf(session)!, [session]);
  const scroll = useWallScroll(wall.rounds, false);
  const seam = useSeam(width, recap.seats.some((s) => s.is_me) ? ROSTER : BOARD);
  const slide = useSlide(seam);
  const sport = useSport();
  const cats = useMemo(() => catColumns(board?.meta ?? null, sport), [board, sport]);
  const by = recap.meta?.graded_by ?? null;
  const gainSay = useCallback((gain: number) => signedGain(gain, by, sport), [by, sport]);
  const [gains, tone] = useMemo(() => {
    const all = gainsOf(recap);
    return [all, gainTone(all)] as const;
  }, [recap]);
  const grades = useMemo(() => new Map(recap.seats.map((s) => [s.slot, s.grade])), [recap]);
  const spots = useMemo(() => rosterSpots(session, board, recap), [session, board, recap]);
  const me = recap.seats.find((s) => s.is_me) ?? null;
  const total = me ? formatGradedTotal(gradedTotal(me, by), by, sport) : null;
  const finish = finishOf(recap, me?.slot ?? null);
  const place = me ? (finish ? `projected ${finish}` : `${positionLabel(me.position, recap.seats.map((s) => s.position))} of ${recap.seats.length}`) : `${recap.seats.length} seats`;

  const chipOf = useCallback((cell: WallCell) => {
    const gain = cell.mine ? gains.get(cell.overall) : null;
    return gain != null ? gainSay(gain) : null;
  }, [gains, gainSay]);
  const [tray, setTray] = useState<{ seen: Seen; open: boolean } | null>(null);
  const onCell = (cell: WallCell) => {
    const man = cell.mine ? (spots.find((s) => s.man?.pick === cell.overall)?.man ?? null) : null;
    const read = recap.picks.find((p) => p.overall_pick === cell.overall) ?? null;
    const gain = gains.get(cell.overall);
    setTray({ seen: ofPick(cell, man, read, gain != null ? gainSay(gain) : null, cats.length > 0, sport), open: true });
  };
  const onMan = (man: RosterMan) => {
    const cell = man.pick != null ? wall.rows.flat().find((c) => c.overall === man.pick) : null;
    if (cell) onCell(cell);
  };
  return (
    <Page>
      <Title aside={<View style={{ paddingRight: 8 }}><T size={13} face="medium" ink="text2" lines={1} grows={1.1}>{roundsSay(scroll.first, wall.rounds)}</T></View>}>
        <TitleWords first={roomTitle(session)} then={dayOf(session)} />
      </Title>
      <WallBoard
        wall={wall}
        rounds={wall.rounds}
        scroll={scroll}
        width={width}
        heads={<Seats size={wall.size} mine={wall.mySeat} width={width} grades={grades} />}
        toneOf={tone}
        chipOf={chipOf}
        onCell={onCell}
      />
      <Handles
        seam={seam}
        roster={{ title: "Your roster", say: me ? `grade ${me.grade ?? "none"}, ${total}` : "you had no seat", children: me ? <><HandleWord mine letter>{me.grade ?? "-"}</HandleWord><HandleWord mine number>{total ?? ""}</HandleWord></> : <HandleWord mine>no seat</HandleWord> }}
        board={{ title: "The room", say: place, children: <HandleWord>{place}</HandleWord> }}
      />
      <Sheets
        seam={seam}
        slide={slide}
        roster={<Roster spots={spots} cats={cats} ranks={null} gained={total} over gainSay={gainSay} seam={seam} slide={slide} onMan={onMan} bottom={bottom} />}
        board={<TheRoom recap={recap} seam={seam} slide={slide} bottom={bottom} />}
      />
      <PlayerTray seen={tray?.seen ?? null} open={tray?.open ?? false} onClose={() => setTray((t) => t && { ...t, open: false })} cats={cats} act={null} onTry={null} />
    </Page>
  );
}

const GRADE: Num = { key: "grade", label: "GRADE", width: 50, size: 15, strong: true };

/** Every seat in the order it should finish, with its grade: by its points, or by its place in each category. */
function TheRoom({ recap, seam, slide, bottom }: { recap: DraftRecapResult; seam: Seam; slide: Slide; bottom: number }) {
  const { page, you } = useGrounds();
  const { width } = seam;
  const sport = useSport();
  const { meta, seats, standings } = recap;
  const mode = standingsMode(meta, standings);
  const by = meta?.graded_by ?? null;
  const cats = useMemo(() => (mode === "categories" ? (standings[0]?.categories ?? []) : []), [mode, standings]);
  const lay = useMemo(() => {
    if (cats.length) return layOut(width, cats.map((c) => ({ key: c.key, label: c.label, width: Math.max(21, c.label.length * 7), size: 12.5 })), { ...GRADE, width: 46 }, false);
    return layOut(width, [GRADE], { key: "season", label: mode === "none" ? "GAINED" : "SEASON", width: 64, size: 15, strong: true }, false);
  }, [cats, mode, width]);
  const rows = mode === "none" ? sortSeats(seats).map((s) => ({ slot: s.slot, standing: null as RecapStanding | null })) : sortStandings(standings, mode).map((s) => ({ slot: s.slot, standing: s }));
  const notes = recapCaveats(meta, seats.length).map((n) => n.text).join(". ");
  return (
    <>
      <Heads lay={lay} lead={slide.lead} fades={slide.fades}><T size={11.5} face="semi" lines={1} grows={1} style={{ color: page.ink2 }}>{mode === "none" ? "By grade" : "Projected finish"}</T></Heads>
      <ScrollView testID="the-room" contentContainerStyle={{ paddingBottom: bottom }}>
        {rows.map(({ slot, standing }, i) => {
          const seat = seats.find((s) => s.slot === slot);
          const ground = seat?.is_me ? you : page;
          const name = seat?.is_me ? "You" : `Seat ${slot}`;
          const roto = standing?.roto_points;
          const value = (n: Num): string => {
            if (n.key === "grade") return seat?.grade ?? "-";
            if (n.key === "season") return standing ? big(standing.season_value) : seat ? formatGradedTotal(gradedTotal(seat, by), by, sport) : "-";
            const rank = standing?.categories.find((c) => c.key === n.key)?.rank;
            return rank != null ? String(Math.round(rank)) : "-";
          };
          return (
            <View key={slot} accessible accessibilityLabel={[`${i + 1}, ${name}`, `grade ${seat?.grade ?? "none"}`, roto != null && `${Math.round(roto)} roto points`, ...(cats.length ? cats.map((c) => `${c.label} ${value({ key: c.key, label: "", width: 0 })}`) : [value({ key: "season", label: "", width: 0 })])].filter(Boolean).join(", ")} style={{ height: ROW, borderBottomWidth: 1, borderColor: ground.line }}>
              <Line
                lay={lay}
                high={ROW - 1}
                bg={ground.bg}
                lead={slide.lead}
                fades={slide.fades}
                who={
                  <>
                    <T size={13} face="monoSemi" lines={1} grows={1} style={{ width: 26, textAlign: "center", color: ground.ink }}>{String(i + 1)}</T>
                    <View style={{ marginLeft: 6 }}>
                      <T size={13.5} face="semi" lines={1} grows={1.05} style={{ color: ground.ink }}>{name}</T>
                      {roto != null ? <T size={11} lines={1} grows={1.05} style={{ color: ground.ink2 }}>{`${Math.round(roto)} points`}</T> : null}
                    </View>
                  </>
                }
                num={(n) => (n.key === "grade" ? <T size={16} face="display" lines={1} grows={1} style={{ color: ground.ink }}>{value(n)}</T> : <Value n={n} ground={ground} ink={ground.ink}>{value(n)}</Value>)}
              />
            </View>
          );
        })}
        {notes ? <T size={12} style={{ padding: 14, lineHeight: 17, color: page.ink2 }}>{`${notes}.`}</T> : null}
      </ScrollView>
    </>
  );
}
