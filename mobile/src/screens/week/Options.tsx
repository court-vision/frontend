import { useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import type { SymbolViewProps } from "expo-symbols";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { gainText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName, signed } from "@cv/core/desks/week/format";
import { LANE_SAY, laneDow, useLanePlan, type LanePlanRead } from "@cv/core/desks/week/lane-plan";
import { gainSign } from "@cv/core/desks/week/market";
import { OPTION_SAY, placesOf, playerOptions, type Place } from "@cv/core/desks/week/options";
import { headingSay, spotSay, worthSay, yourSpots, type Spot } from "@cv/core/desks/week/spots";
import { useSeasonLine } from "@cv/core/desks/week/usePlayerLines";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { marketCols } from "@cv/core/lib/market";
import { fmtStat } from "@cv/core/lib/scout";
import type { LaneNotify } from "@cv/core/types/stream-lane";
import type { DeskView, SourcePlayer, WeekGrid } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Face, Icon, SlotChip, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { Name } from "~/ui/name";
import { SignInAgain } from "~/ui/sign-in-again";
import { useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import type { WeekModel } from "./model";

/** So many of the places he can go are shown before the rest is asked for. */
const FIRST = 4;
const GAIN_INK = { none: "text2", flat: "text2", up: "up", down: "down" } as const;

/** What something adds to the week, or takes from it. `byStats`: a category league's is value over all its categories, which it says. */
export const Gain = ({ of, size, byStats }: { of: number; size: number; byStats?: boolean }) => <T size={size} face="monoSemi" ink={GAIN_INK[gainSign(of)]} grows={1.15} style={{ letterSpacing: size * -0.04 }}>{signed(of)}{byStats ? <T size={Math.min(14, size)} ink="text2" grows={1.15} style={{ letterSpacing: 0 }}> value</T> : null}</T>;

interface OptionsProps {
  model: WeekModel;
  desk: DeskView;
  grid: WeekGrid;
  /** The day his places are of. */
  day: number;
  /** Whose options these are, by ESPN id; null keeps the tray shut. */
  player: number | null;
  onClose: () => void;
  /** The free agents, for his spot (`drop`): made now, or for the later day (`from`). It is called with this tray out of the way. */
  onMarket: (drop: number | null, from: number | null) => void;
}

/** Everything that can be done with one of your players on a day: the same as the website's menu of him. */
export function Options({ model, desk, grid, day, player, onClose, onMarket }: OptionsProps) {
  const sport = useSport();
  const { source } = desk;
  const { tray, deals, kind } = model;
  const byStats = source.format === "categories";
  // He stays in it while it goes down
  const [last, setLast] = useState(player);
  if (player != null && player !== last) setLast(player);
  const id = player ?? last;
  const [all, setAll] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [notify, setNotify] = useState<LaneNotify>("email");
  const lane = useLanePlan(streaming ? id : null, deals.planLane);
  // What waits for a key that may change the team, and what for the tray to be gone
  const [waits, setWaits] = useState<(() => void) | null>(null);
  const next = useRef<(() => void) | null>(null);

  const p = id != null ? (grid.rows.find((r) => r.player?.id === id)?.player ?? null) : null;
  const data = model.desk.data;
  if (id == null || !p || !data) return null;

  const { protectedIds, holds } = model.beside;
  const can = playerOptions({ data, kind, mode: model.desk.mode, sport, demo: model.demo, schedules: true, protectedIds, holds }, day, id);
  const places = can.blocked ? [] : placesOf(desk, day, id);
  const spots = yourSpots(grid, day);
  const spot = spots.find((s) => s.player?.id === id) ?? null;
  const staged = !!can.drop?.staged;

  const leave = (then: () => void) => {
    next.current = then;
    onClose();
  };
  /** Made at once, so only with a key that may. */
  const change = (go: () => void) => {
    if (model.mayMove) return go();
    setWaits(() => () => {
      setWaits(null);
      go();
    });
  };
  const start = () => {
    const { plan } = lane;
    if (plan) change(() => void deals.startLane(id, notify, plan).then((made) => made === "ok" && onClose()));
  };

  const title = streaming ? LANE_SAY.title(p.name, lane.plan?.projection ?? null) : shortName(p.name);
  return (
    <Tray
      open={player != null}
      onClose={onClose}
      onClosed={() => {
        setAll(false);
        setStreaming(false);
        setWaits(null);
        deals.clearLaneError();
        next.current?.();
        next.current = null;
      }}
      label={title}
      head={
        streaming ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${p.name}`} onPress={() => { setStreaming(false); setWaits(null); deals.clearLaneError(); }} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="chevron.left" size={18} />
            </Pressable>
            <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={18} face="semi" lines={2}>{title}</T></View>
          </View>
        ) : (
          <Who player={p} spot={spot} day={source.days[day]!.dow} today={day === source.todayIndex} />
        )
      }
      foot={waits ? <SignInAgain open={player != null} then={waits} /> : streaming ? <MainButton wide busy={!lane.plan || deals.startingLane} onPress={start}>{deals.startingLane ? "Starting…" : "Start streaming"}</MainButton> : undefined}
    >
      {streaming ? (
        <LanePlan name={p.name} read={lane} error={deals.laneError} notify={notify} onNotify={setNotify} byStats={byStats} />
      ) : (
        <>
          <Numbers model={model} player={p} spot={spot} byStats={byStats} />
          {kind === "past" ? null : (
            <>
              {staged ? <Said>{OPTION_SAY.staged}.</Said> : null}
              {staged ? <Act icon="arrow.uturn.backward" label={`Keep ${shortName(p.name)}`} onPress={() => { tray.toggleDrop(id); onClose(); }} /> : null}
              {can.blocked ? <Said>{can.blocked}</Said> : staged && !places.length ? null : (
                <Places
                  places={all ? places : places.slice(0, FIRST)}
                  more={all ? 0 : places.length - FIRST}
                  onMore={() => setAll(true)}
                  spots={spots}
                  byStats={byStats}
                  onPick={({ target }) => { void tray.press({ do: "move", day, moves: target.moves }); onClose(); }}
                />
              )}
              {can.shielded ? (
                <Said>{OPTION_SAY.shielded}</Said>
              ) : (
                <>
                  {can.replace ? <Act icon="arrow.left.arrow.right" label={OPTION_SAY.replace(can.replace, source.days)} onPress={() => leave(() => onMarket(id, can.replace!.from))} /> : null}
                  {can.stream && !staged ? <Act icon="dot.radiowaves.left.and.right" label={OPTION_SAY.stream(source.days)} say="A new pickup on the days one adds more" refused={can.stream.note} onPress={() => change(() => setStreaming(true))} /> : null}
                </>
              )}
              {can.protect ? <Act icon={can.protect.on ? "shield.slash" : "shield"} label={OPTION_SAY.protect(can.protect)[0]} say={OPTION_SAY.protect(can.protect)[1]} busy={deals.protecting != null} onPress={() => change(() => void tray.protect(id, !can.protect!.on))} /> : null}
              {can.pin ? <Act icon="pin.slash" label={OPTION_SAY.unpin[0]} say={OPTION_SAY.unpin[1]} busy={deals.clearingHold != null} onPress={() => change(() => deals.clearHold(can.pin!.hold_id))} /> : null}
            </>
          )}
          {p.nbaId != null && sport.does.scout ? <Act icon="chart.bar" label="Everything about him in Scout" onPress={() => leave(() => openPlayer(p.nbaId!))} /> : null}
          {can.drop && !staged && !can.shielded ? <Act icon="person.badge.minus" label={`Drop ${shortName(p.name)}`} down refused={can.drop.note} gain={can.drop.gain} byStats={byStats} onPress={() => { void tray.press({ do: "drop", player: id }); onClose(); }} /> : null}
        </>
      )}
    </Tray>
  );
}

function Who({ player: p, spot, day, today }: { player: SourcePlayer; spot: Spot | null; day: string; today: boolean }) {
  const { words } = useSport();
  const gameTime = useGameTime();
  const { opp, at } = spot ? spotSay(spot, gameTime) : { opp: "", at: "" };
  const ink = spot?.state === "live" ? "live" : spot?.state === "out" ? "down" : "text2";
  return (
    <View accessible accessibilityRole="header" style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
      <View style={{ height: 62, justifyContent: "flex-end" }}><Bust id={p.nbaId} name={p.name} width={62} height={56} faded={spot?.state === "out"} /></View>
      <View style={{ flex: 1, gap: 2, paddingBottom: 9 }}>
        <Name of={p.name} size={21} face="display" grows={1.15} />
        <T size={13.5} ink="text2" lines={2} grows={1.2}>
          {[spot?.slot, p.team, today ? words.now : day].filter(Boolean).join(" · ")} {opp} <T size={13.5} face={ink === "text2" ? "sans" : "semi"} ink={ink} grows={1.2}>{at}</T>
          {spot?.doubt ? <T size={13.5} face="semi" ink="warn" grows={1.2}> {spot.doubt}</T> : null}
        </T>
      </View>
    </View>
  );
}

/** What he is worth, that day and from here on, and his season so far. */
function Numbers({ model, player: p, spot, byStats }: { model: WeekModel; player: SourcePlayer; spot: Spot | null; byStats: boolean }) {
  const { does, box } = useSport();
  const season = useSeasonLine(model.lines, does.stats ? p.nbaId : null);
  const { c } = useTheme();
  const today = spot && (spot.state === "upcoming" || spot.state === "live" || spot.state === "final") ? worthSay(spot, box, byStats) : null;
  // In a category league: "P/R/A projected", and "value a game"
  const [line, value] = byStats ? [`${box.short?.label ?? ""} `, "value "] : ["", ""];
  const tiles: Array<readonly [string, string]> = [
    ...(today != null ? [[today, line + (spot!.state === "upcoming" ? "projected" : spot!.state === "live" ? "so far" : "final")] as const] : []),
    p.season != null ? [pts(p.season), `${value}a game, rest of season`] : [pts(p.avg), `${value}a game`],
  ];
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 13, paddingBottom: 14, gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 22 }}>
        {tiles.map(([n, word]) => (
          <View key={word} accessible style={{ gap: 3 }}>
            <T size={22} face="monoSemi" lines={1} grows={1.15} style={{ letterSpacing: -1 }}>{n}</T>
            <T size={13} ink="text2" lines={1} grows={1.15}>{word}</T>
          </View>
        ))}
      </View>
      {season?.line ? (
        <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
          <T size={13.5} face="medium" ink="text2">This season, a game</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
            {marketCols(byStats).map((s) => (
              <View key={s.key} accessible accessibilityLabel={`${fmtStat(season.line![s.key], s.digits)} ${s.name}`} style={{ width: "16.66%", gap: 1 }}>
                <T size={15} face="monoMed" lines={1} grows={1.15}>{fmtStat(season.line![s.key], s.digits)}</T>
                <T size={11} face="medium" ink="text2" lines={1} grows={1.15}>{s.label}</T>
              </View>
            ))}
          </View>
        </View>
      ) : season?.season ? (
        <T size={13.5} ink="text2">No games in {season.season}.</T>
      ) : null}
    </View>
  );
}

/** Who can trade places with him, and the spots with room, what adds the most first. */
function Places({ places, more, onMore, spots, byStats, onPick }: { places: Place[]; more: number; onMore: () => void; spots: readonly Spot[]; byStats: boolean; onPick: (place: Place) => void }) {
  const { c } = useTheme();
  const { slotName, box } = useSport();
  const gameTime = useGameTime();
  return (
    <View style={{ borderTopWidth: 1, borderColor: c.line }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: 16, paddingTop: 13, paddingBottom: 6 }}>
        <View accessible accessibilityRole="header"><T size={14.5} face="medium" ink="text2">Swap with</T></View>
        {places.length ? <T size={13} ink="text2">{byStats ? "value to your week" : "change to your week"}</T> : null}
      </View>
      {places.length ? null : <T size={15} ink="text2" style={{ paddingHorizontal: 16, paddingBottom: 14 }}>{OPTION_SAY.nowhere}</T>}
      {places.map((place) => {
        const { slot, with: other, target } = place;
        const at = other != null ? spots.find((s) => s.player?.id === other) : null;
        const game = at ? spotSay(at, gameTime) : null;
        const plays = game && [game.opp, game.at, at!.state === "upcoming" && headingSay(at!, box, byStats)].filter(Boolean).join(" ");
        const name = at?.player?.name ?? "Open spot";
        return (
          <Pressable
            key={`${slot}-${other}`}
            accessibilityRole="button"
            accessibilityLabel={[at ? `Swap with ${name}` : "Move to an open spot", slotName(slot), plays, `${gainText(target.gain, byStats)} to your week`].filter(Boolean).join(", ")}
            onPress={() => onPick(place)}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, paddingLeft: 16, paddingRight: 16, backgroundColor: pressed ? c.surface2 : "transparent" })}
          >
            <SlotChip>{slotName(slot)}</SlotChip>
            {at ? <Face id={at.player!.nbaId} name={name} size={38} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              {at ? <Name of={at.player!} size={16} face="semi" grows={1.2} /> : <T size={16} face="semi" lines={1} grows={1.2}>{name}</T>}
              {plays ? <T size={13} ink="text2" lines={1} grows={1.2}>{plays}</T> : null}
            </View>
            <Gain of={target.gain} size={17} />
          </Pressable>
        );
      })}
      {more > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${more} more`} onPress={onMore} style={({ pressed }) => ({ minHeight: 46, paddingHorizontal: 16, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <T size={15} face="medium" ink="text2">More</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function Said({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderColor: c.line }}><T size={15} ink="text2" style={{ lineHeight: 21 }}>{children}</T></View>;
}

interface ActProps {
  icon: SymbolViewProps["name"];
  label: string;
  /** What it means, under it. */
  say?: string;
  /** Why it can't be done, in place of that. */
  refused?: string | null;
  gain?: number;
  byStats?: boolean;
  /** It takes something away. */
  down?: boolean;
  busy?: boolean;
  onPress: () => void;
}

/** One thing to do with him. */
function Act({ icon, label, say, refused, gain, byStats, down, busy, onPress }: ActProps) {
  const { c } = useTheme();
  const off = !!refused || busy;
  const under = refused ?? (say && say[0]!.toUpperCase() + say.slice(1));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 16, paddingVertical: 9, borderTopWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : "transparent" })}
    >
      <View style={{ width: 24, alignItems: "center", opacity: off ? 0.5 : 1 }}><Icon name={icon} size={20} ink={down ? "down" : "text2"} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={16.5} face="semi" ink={off ? "text2" : down ? "down" : "text"} grows={1.25}>{label}</T>
        {under ? <T size={13.5} ink="text2" grows={1.25}>{under}</T> : null}
      </View>
      {busy ? <ActivityIndicator color={c.text3} /> : null}
      {gain != null && !refused ? <T size={14} ink="text2" grows={1.15}><Gain of={gain} size={15} byStats={byStats} /> this week</T> : null}
    </Pressable>
  );
}

/** What a lane would do with his spot, day by day, before it is started. */
function LanePlan({ name, read: { plan, error: unread }, error, notify, onNotify, byStats }: { name: string; read: LanePlanRead; error: string | null; notify: LaneNotify; onNotify: (to: LaneNotify) => void; byStats: boolean }) {
  const { c } = useTheme();
  const tz = useViewerZone();
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 14 }}>
      <T size={15} ink="text2" style={{ lineHeight: 21 }}>{LANE_SAY.brief}</T>
      {unread ? <T size={15} ink="down">{unread}</T> : null}
      {!plan && !unread ? (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 26 }}>
          <ActivityIndicator color={c.text3} />
          <T size={14} ink="text2">{LANE_SAY.planning}</T>
        </View>
      ) : null}
      {plan ? (
        <>
          <View style={{ marginHorizontal: -16 }}>
            {plan.projection.days.map((d) => {
              const tag = LANE_SAY.tag(plan, d);
              return (
                <View key={d.nba_date} accessible style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 16, borderTopWidth: 1, borderColor: c.line }}>
                  <View style={{ width: 46 }}>
                    <T size={14} face="semi" lines={1} grows={1.1}>{laneDow(d.nba_date)}</T>
                    <T size={12} ink="text2" lines={1} grows={1.1}>{monthDay(d.nba_date)}</T>
                  </View>
                  <Face id={d.player.nba_player_id} name={d.player.name} size={34} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Name of={d.player.name} size={15} face="semi" grows={1.2} />
                    <T size={13} ink={d.switch ? "up" : "text2"} lines={1} grows={1.2}>{[tag === "PICK UP" ? "Pick up" : tag === "KEEP" ? "Keep" : null, d.player.team].filter(Boolean).join(" · ")}</T>
                  </View>
                  <T size={16} face="monoMed" ink={d.value > 0 ? "text" : "text3"} grows={1.15}>{d.value > 0 ? pts(d.value) : "–"}</T>
                </View>
              );
            })}
          </View>
          <T size={14} ink="text2" style={{ lineHeight: 21 }}><Gain of={plan.projection.gain} size={16} byStats={byStats} /> {LANE_SAY.sum(plan, name, tz)}</T>
          {plan.others?.length ? (
            <View style={{ gap: 6 }}>
              <T size={14} ink="text2" style={{ lineHeight: 20 }}>{LANE_SAY.others(plan.others.length)}</T>
              {plan.others.map((o) => (
                <View key={o.lane_id} accessible style={{ flexDirection: "row", gap: 10, minHeight: 30, alignItems: "center" }}>
                  <T size={14.5} face="medium" lines={1} style={{ flex: 1 }}>{shortName(o.holder.name)}&apos;s spot</T>
                  <T size={13.5} ink="text2">{LANE_SAY.adds(o.projection.adds)}</T>
                  <Gain of={o.projection.gain} size={15} byStats={byStats} />
                </View>
              ))}
            </View>
          ) : null}
          <View accessibilityRole="radiogroup" style={{ borderTopWidth: 1, borderColor: c.line, marginHorizontal: -16, paddingTop: 6 }}>
            {LANE_SAY.notify.map(([to, , say]) => (
              <Pressable key={to} accessibilityRole="radio" accessibilityState={{ checked: to === notify }} onPress={() => onNotify(to)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
                <Icon name={to === notify ? "largecircle.fill.circle" : "circle"} size={20} ink={to === notify ? "text" : "text3"} />
                <T size={15.5} face="medium">{say}</T>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {error ? <T size={14.5} ink="down">{error}</T> : null}
    </View>
  );
}
