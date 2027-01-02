import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import type { SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { gainText } from "@cv/core/desks/week/categories";
import { pts, shortName, signed } from "@cv/core/desks/week/format";
import { LANE_SAY, laneDow, useLanePlan } from "@cv/core/desks/week/lane-plan";
import { gainSign } from "@cv/core/desks/week/market";
import { OPTION_SAY, playerOptions } from "@cv/core/desks/week/options";
import { useSeasonLine } from "@cv/core/desks/week/usePlayerLines";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { marketCols } from "@cv/core/lib/market";
import { fmtStat } from "@cv/core/lib/scout";
import { writeBlockedCopy } from "@cv/core/types/lineup-editor";
import type { LaneNotify, StreamLanePlan } from "@cv/core/types/stream-lane";
import type { DeskView, SourcePlayer, WeekGrid } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { Bust, Icon, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { SignInAgain } from "~/ui/sign-in-again";
import { useGrounds, useTheme } from "~/ui/theme";
import type { WeekModel } from "./model";

const GAIN_INK = { none: "text2", flat: "text2", up: "up", down: "down" } as const;

/** What something adds to the week, or takes from it. `byStats`: a category league's is value over all its categories, which it says. */
export const Gain = ({ of, size, byStats }: { of: number; size: number; byStats?: boolean }) => <T size={size} face="monoSemi" ink={GAIN_INK[gainSign(of)]} grows={1.15} style={{ letterSpacing: size * -0.04 }}>{signed(of)}{byStats ? <T size={Math.min(14, size)} ink="text2" grows={1.15} style={{ letterSpacing: 0 }}> value</T> : null}</T>;

interface OptionsProps {
  model: WeekModel;
  desk: DeskView;
  grid: WeekGrid;
  /** The day his row is of. */
  day: number;
  /** Whose options these are, by ESPN id. */
  player: number;
  /** They are on their way in or open, and not on their way out. */
  open: boolean;
  width: number;
  /** The spots with room that he can go to, where the table's rows don't say it well: IR is at its end, and a bench with room may have no row. */
  spare: ReadonlyArray<{ ir: boolean; gain: number; go: () => void }>;
  onClose: () => void;
  /** The free agents, for his spot (`drop`): made now, or for the later day (`from`). */
  onMarket: (drop: number, from: number | null) => void;
}

/**
 * Everything that can be done with one of your players on a day, under his row: the same as the website's menu of him.
 * Whom he can trade places with isn't here: the rows of the table say it themselves.
 */
export function Options({ model, desk, grid, day, player: id, open, width, spare, onClose, onMarket }: OptionsProps) {
  const sport = useSport();
  const { c, dark } = useTheme();
  const { page } = useGrounds();
  const { tray, deals, kind } = model;
  const byStats = desk.source.format === "categories";
  const [streaming, setStreaming] = useState(false);
  const [notify, setNotify] = useState<LaneNotify>("email");
  // Why something can't be done, once it was asked for
  const [no, setNo] = useState<string | null>(null);
  // What waits for a key that may change the team
  const [waits, setWaits] = useState<(() => void) | null>(null);
  const lane = useLanePlan(streaming ? id : null, deals.planLane);
  const { clearLaneError } = deals;
  useEffect(() => {
    if (!open) clearLaneError();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it shuts
  }, [open]);

  const p = grid.rows.find((r) => r.player?.id === id)?.player ?? null;
  const data = model.desk.data;
  if (!p || !data) return null;

  const { protectedIds, holds } = model.beside;
  const can = playerOptions({ data, kind, mode: model.desk.mode, sport, demo: model.demo, schedules: true, protectedIds, holds }, day, id);
  const staged = !!can.drop?.staged;
  /** Made at once, so only with a key that may. */
  const change = (go: () => void) => {
    if (model.mayMove) return go();
    setWaits(() => () => {
      setWaits(null);
      go();
    });
  };
  const back = () => {
    setStreaming(false);
    setWaits(null);
    clearLaneError();
  };
  const start = (plan: StreamLanePlan) => change(() => void deals.startLane(id, notify, plan).then((made) => made === "ok" && onClose()));

  const box = { backgroundColor: dark ? c.surface2 : c.surface, width, borderBottomWidth: 1, borderColor: page.line } as const;
  if (waits || streaming)
    return (
      <View style={box}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 38, paddingRight: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${p.name}`} onPress={back} style={({ pressed }) => ({ width: 40, height: 38, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Icon name="chevron.left" size={15} />
          </Pressable>
          <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={14.5} face="semi" lines={1} grows={1.15} fits={0.8}>{waits ? "Sign in again" : OPTION_SAY.stream(desk.source.days)}</T></View>
        </View>
        {waits ? (
          <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><SignInAgain open={open} then={waits} /></View>
        ) : (
          <LanePlan width={width} name={p.name} plan={lane.plan} error={lane.error ?? deals.laneError} notify={notify} onNotify={setNotify} byStats={byStats} busy={deals.startingLane} shut={sport.does.moves ? null : (model.readOnly?.why ?? writeBlockedCopy("sport_not_supported"))} onStart={start} />
        )}
      </View>
    );

  const shielded = can.shielded ? OPTION_SAY.shielded : null;
  const plays = kind !== "past";
  const verbs: VerbProps[] = [
    ...(can.blocked ? [] : spare.map(({ ir, gain, go }) => ({ icon: ir ? "cross.case" : "arrow.down.to.line", word: ir ? "To IR" : "To bench", label: `Move to ${ir ? "IR" : "the bench"}, ${gainText(gain, byStats)} to your week`, onPress: go }) as const)),
    ...(plays && can.replace ? [{ icon: "person.badge.plus", word: "Replace", label: OPTION_SAY.replace(can.replace, desk.source.days), no: shielded, onPress: () => { onClose(); onMarket(id, can.replace!.from); } } as const] : []),
    ...(plays && can.stream && !staged ? [{ icon: "dot.radiowaves.left.and.right", word: "Stream", label: OPTION_SAY.stream(desk.source.days), no: shielded ?? can.stream.note, onPress: () => change(() => setStreaming(true)) } as const] : []),
    ...(plays && can.protect ? [{ icon: can.protect.on ? "shield.fill" : "shield", word: can.protect.on ? "Protected" : "Protect", label: OPTION_SAY.protect(can.protect).join(", "), busy: deals.protecting != null, onPress: () => { setNo(null); change(() => void tray.protect(id, !can.protect!.on)); } } as const] : []),
    ...(plays && can.pin ? [{ icon: "pin.slash", word: "Unpin", label: OPTION_SAY.unpin.join(", "), busy: deals.clearingHold != null, onPress: () => change(() => deals.clearHold(can.pin!.hold_id)) } as const] : []),
    ...(p.nbaId != null && sport.does.scout ? [{ icon: "chart.bar", word: "Scout", label: "Everything about him in Scout", onPress: () => openPlayer(p.nbaId!) } as const] : []),
    ...(plays && can.drop
      ? [
          staged
            ? ({ icon: "arrow.uturn.backward", word: "Keep", label: `Keep ${shortName(p.name)}`, onPress: () => { tray.toggleDrop(id); onClose(); } } as const)
            : ({ icon: "person.badge.minus", word: "Drop", down: true, label: `Drop ${shortName(p.name)}, ${gainText(can.drop.gain, byStats)} this week`, no: shielded ?? can.drop.note, onPress: () => { void tray.press({ do: "drop", player: id }); onClose(); } } as const),
        ]
      : []),
  ];
  return (
    <View style={box}>
      <Season model={model} player={p} byStats={byStats} blocked={plays ? can.blocked : null} says={no ?? (plays && staged ? OPTION_SAY.staged : null)} />
      {verbs.length ? (
        <View style={{ flexDirection: "row", marginTop: 5, borderTopWidth: 1, borderColor: page.line }}>
          {verbs.map((v) => <Verb key={v.word === "Protected" ? "Protect" : v.word} {...v} onPress={v.no ? () => setNo(v.no!) : v.onPress} />)}
        </View>
      ) : null}
    </View>
  );
}

/** What he is worth from here on and his season so far, in two lines. Why he can't move (`blocked`) stands in place of how many games that is, and what there is to say of him (`says`) in place of both. */
function Season({ model, player: p, byStats, blocked, says }: { model: WeekModel; player: SourcePlayer; byStats: boolean; blocked: string | null; says: string | null }) {
  const sport = useSport();
  const { does } = sport;
  const season = useSeasonLine(model.lines, does.stats ? p.nbaId : null);
  const line = season?.line ?? null;
  const games = line ? `Season, ${line.gp} ${line.gp === 1 ? "game" : "games"}` : season?.season ? `No games in ${season.season}` : "";
  const value = byStats ? "value " : "";
  const [worth, when] = p.season != null ? [pts(p.season), `${value}a ${sport.takesTurns ? "day" : "game"} from here on`] : [pts(p.avg), `${value}a game`];
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, paddingLeft: 12, paddingRight: 13, paddingTop: 9 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1 }}><T size={12} ink={says || blocked ? "text" : "text2"} lines={says || blocked ? 3 : 1} grows={1.1} style={says || blocked ? { lineHeight: 17 } : undefined}>{says ?? blocked ?? games}</T></View>
        {says ? null : <View accessible><T size={12} ink="text2" lines={1} grows={1.1}><T size={13} face="monoSemi" grows={1.1} style={{ letterSpacing: -0.6 }}>{worth}</T> {when}</T></View>}
      </View>
      {does.stats ? (
        <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingTop: 9 }}>
          {marketCols(byStats, sport).filter((s) => s.key !== "gp").map((s, i) => {
            const n = line ? fmtStat(line[s.key], s.digits) : "–";
            return (
              <View key={s.key} accessible accessibilityLabel={`${n} ${s.name}`} style={{ flex: 1, alignItems: "center", gap: 2 }}>
                <T size={13} face={i === 0 && !byStats ? "monoSemi" : "monoMed"} lines={1} grows={1.05} fits={0.8} style={{ letterSpacing: -0.65 }}>{n}</T>
                <T size={9.5} face="medium" ink="text2" lines={1} grows={1.05}>{s.label}</T>
              </View>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

interface VerbProps {
  icon: SymbolViewProps["name"];
  word: string;
  /** All of it, for a screen reader. */
  label: string;
  /** Why it can't be done: a press says so. */
  no?: string | null;
  /** It takes something away. */
  down?: boolean;
  busy?: boolean;
  onPress: () => void;
}

/** One thing to do with him. */
function Verb({ icon, word, label, no, down, busy, onPress }: VerbProps) {
  const { c } = useTheme();
  const ink = down ? "down" : "text";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={no ?? undefined}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 50, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: pressed ? "rgba(128,128,128,0.22)" : "transparent", opacity: no ? 0.42 : 1 })}
    >
      <View style={{ height: 21, justifyContent: "center" }}>{busy ? <ActivityIndicator size="small" color={c.text3} /> : <Icon name={icon} size={18} ink={ink} />}</View>
      <T size={12} face="medium" ink={ink} lines={1} grows={1.1} fits={0.8}>{word}</T>
    </Pressable>
  );
}

/** So many days stand side by side; more of them go sideways. */
const DAYS = 7;

/** What a lane would do with his spot, day by day, before it is started. */
function LanePlan({ width, name, plan, error, notify, onNotify, byStats, busy, shut, onStart }: { width: number; name: string; plan: StreamLanePlan | null; error: string | null; notify: LaneNotify; onNotify: (to: LaneNotify) => void; byStats: boolean; busy: boolean; /** Why none can be started, where one can only be looked at. */ shut: string | null; onStart: (plan: StreamLanePlan) => void }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const tz = useViewerZone();
  const wrong: ReactNode = error ? <T size={13.5} ink="down" grows={1.15} style={{ paddingHorizontal: 14, paddingBottom: 12, lineHeight: 19 }}>{error}</T> : null;
  if (!plan)
    return wrong ?? (
      <View style={{ height: 148, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
        <ActivityIndicator color={c.text3} />
        <T size={13.5} ink="text2" grows={1.15}>{LANE_SAY.planning}</T>
      </View>
    );
  const { days } = plan.projection;
  const tells = notify === LANE_SAY.notify[0][0];
  const cell = (width - 16) / Math.min(DAYS, days.length);
  return (
    <>
      <ScrollView horizontal scrollEnabled={days.length > DAYS} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8 }}>
        {days.map((d, i) => {
          const tag = LANE_SAY.tag(plan, d);
          return (
            <View key={d.nba_date} accessible accessibilityLabel={[laneDow(d.nba_date), d.player.name, tag === "PICK UP" ? "pick up" : tag === "KEEP" ? "keep" : null, d.value > 0 && pts(d.value)].filter(Boolean).join(", ")} style={{ width: cell, alignItems: "center", paddingHorizontal: 2, borderLeftWidth: i ? 1 : 0, borderColor: page.line }}>
              <T size={11.5} face="medium" ink="text2" lines={1} grows={1.1}>{laneDow(d.nba_date)}</T>
              <Bust id={d.player.nba_player_id} name={d.player.name} width={38} height={38} faded={d.value <= 0} />
              <View style={{ alignSelf: "stretch", alignItems: "center", marginTop: 3 }}><Name of={d.player.name} size={11.5} face="semi" grows={1.1} /></View>
              <T size={11.5} face="monoMed" ink={d.switch ? "up" : "text2"} lines={1} grows={1.1} style={{ letterSpacing: -0.4 }}>{d.switch ? "+ " : ""}{d.value > 0 ? pts(d.value) : "–"}</T>
            </View>
          );
        })}
      </ScrollView>
      <T size={13} ink="text2" grows={1.15} style={{ paddingHorizontal: 14, paddingTop: 11, lineHeight: 18 }}><Gain of={plan.projection.gain} size={15} byStats={byStats} /> {LANE_SAY.sum(plan, name, tz)}</T>
      {plan.others?.length ? (
        <View style={{ gap: 2, paddingHorizontal: 14, paddingTop: 10 }}>
          <T size={13} ink="text2" grows={1.15} style={{ lineHeight: 18 }}>{LANE_SAY.others(plan.others.length)}</T>
          {plan.others.map((o) => (
            <View key={o.lane_id} accessible style={{ flexDirection: "row", gap: 10, minHeight: 26, alignItems: "center" }}>
              <T size={13.5} face="medium" lines={1} grows={1.15} style={{ flex: 1 }}>{shortName(o.holder.name)}&apos;s spot</T>
              <T size={12.5} ink="text2" grows={1.15}>{LANE_SAY.adds(o.projection.adds)}</T>
              <Gain of={o.projection.gain} size={14} byStats={byStats} />
            </View>
          ))}
        </View>
      ) : null}
      {wrong ? <View style={{ paddingTop: 10 }}>{wrong}</View> : null}
      {shut ? <T size={13} ink="text2" grows={1.15} style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14, lineHeight: 18 }}>{shut}</T> : <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 4, paddingRight: 12, paddingTop: 6, paddingBottom: 12 }}>
        <Pressable accessibilityRole="switch" accessibilityLabel={LANE_SAY.notify[0][2]} accessibilityState={{ checked: tells }} onPress={() => onNotify(LANE_SAY.notify[tells ? 1 : 0][0])} style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 10, opacity: pressed ? 0.6 : 1 })}>
          <Icon name={tells ? "bell.fill" : "bell.slash"} size={16} ink={tells ? "text" : "text2"} />
          <T size={13} face="medium" ink={tells ? "text" : "text2"} lines={2} grows={1.15} style={{ flex: 1 }}>{LANE_SAY.notify[tells ? 0 : 1][2]}</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => onStart(plan)} style={({ pressed }) => ({ height: 42, paddingHorizontal: 16, justifyContent: "center", borderRadius: 8 * c.round, backgroundColor: c.primaryBg, opacity: pressed || busy ? 0.6 : 1 })}>
          <T size={14.5} face="semi" ink="primaryInk" lines={1} grows={1.15}>{busy ? "Starting…" : "Start streaming"}</T>
        </Pressable>
      </View>}
    </>
  );
}
