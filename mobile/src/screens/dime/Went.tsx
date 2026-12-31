import { useEffect, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { wentOf, WENT_NOTE, type Span, type Went, type WentRow, type WentSide } from "@cv/core/desks/dime/went";
import { aiMessage, useMoveOutcomesQuery } from "@cv/core/hooks/useAi";
import { toApiError } from "@cv/core/lib/api-error";
import { signed } from "@cv/core/lib/dime";
import { openPlayer } from "~/player";
import { Bust, SlotChip, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { Quiet, Say } from "~/ui/page";
import { alpha, mix, useGrounds, useTheme } from "~/ui/theme";
import type { DimeModel } from "./model";

/** The bars: their names, the room a number takes, how far one goes up or down from the line. */
const [NAMES, TEXT, UP, DOWN] = [26, 16, 48, 34];
const ZERO = NAMES + TEXT + UP;
const HIGH = ZERO + DOWN + TEXT + 6;
const MOVE = { duration: 260, easing: Easing.bezier(0.3, 0, 0.12, 1) };

/** What the moves Dime made were worth: a bar for each day, then who came in against who went out. */
export function WentPage({ model, span }: { model: DimeModel; span: Span }) {
  const { team, today, seen } = model;
  const read = useMoveOutcomesQuery(team?.id ?? null, "team", seen && !model.refusal);
  const went = useMemo(() => (read.data ? wentOf(read.data, span, today) : null), [read.data, span, today]);
  if (read.isError) {
    const other = toApiError(read.error).code === "MOVE_LEDGER_NOT_FOUND";
    return <Say title={other ? "Only for ESPN teams" : "Its moves couldn't be read"} say={other ? "Dime follows how moves went on ESPN teams for now." : aiMessage(read.error, "Try again in a moment.")} door={other ? "Back to the chat" : "Try again"} onPress={() => (other ? model.open("chat") : void read.refetch())} />;
  }
  if (!went) return <View style={{ padding: 16 }}><Quiet>Reading its moves…</Quiet></View>;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
      <Bars went={went} />
      {went.rows.length ? (
        <>
          <Heads />
          {went.rows.map((r) => <Duo key={r.key} row={r} most={mostOf(went)} digits={went.points ? 1 : 0} />)}
          <Total went={went} />
        </>
      ) : null}
      <T size={14} ink="text2" style={{ lineHeight: 20, paddingHorizontal: 16, paddingTop: 14 }}>{went.rows.length ? [went.say, WENT_NOTE].filter(Boolean).join(" ") : `Dime made no moves here in the last 7 ${span}.`}</T>
    </ScrollView>
  );
}

const mostOf = (w: Went) => Math.max(1, ...w.rows.flatMap((r) => [r.came?.value ?? 0, r.left?.value ?? 0]));

function Bars({ went: { bars } }: { went: Went }) {
  const { c } = useTheme();
  const most = Math.max(...bars.map((b) => Math.max(0, b.net ?? 0)), 0);
  const least = Math.max(...bars.map((b) => Math.max(0, -(b.net ?? 0))), 0);
  // One scale up and down
  const by = Math.min(most ? UP / most : Infinity, least ? DOWN / least : Infinity);
  return (
    <View style={{ flexDirection: "row", height: HIGH, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
      {bars.map((b, i) => {
        const tall = b.net == null || !Number.isFinite(by) ? 0 : b.net * by;
        return (
          <View key={i} accessible accessibilityLabel={`${b.label}, ${b.net == null ? "no moves" : b.text}`} style={{ flex: 1, alignItems: "center", backgroundColor: b.now ? alpha(c.text, 0.07) : "transparent" }}>
            <T size={12.5} face={b.now ? "semi" : "medium"} ink={b.now ? "text" : "text2"} lines={1} grows={1.1} fits={0.8} style={{ marginTop: 7 }}>{b.label}</T>
            <Bar tall={tall} text={b.text} />
          </View>
        );
      })}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: ZERO, height: 1, backgroundColor: c.text3 }} />
    </View>
  );
}

/** One bar from the line, up or down. It goes from what it was to what it is. */
function Bar({ tall, text }: { tall: number; text: string }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const at = useSharedValue(tall);
  useEffect(() => {
    at.value = withTiming(tall, MOVE);
  }, [tall, at]);
  const [up, down] = [you.bg, mix(c.text3, c.bg, 0.75)];
  const bar = useAnimatedStyle(() => ({ top: ZERO - Math.max(0, at.value), height: Math.abs(at.value), backgroundColor: at.value < 0 ? down : up }));
  const said = useAnimatedStyle(() => ({ top: at.value < 0 ? ZERO - at.value + 3 : ZERO - at.value - TEXT }));
  return (
    <>
      <Animated.View style={[{ position: "absolute", left: 0, right: -StyleSheet.hairlineWidth }, bar]} />
      <Animated.View style={[{ position: "absolute", left: -6, right: -6 }, said]}>
        <T size={11} face="monoMed" ink="text2" lines={1} grows={1} style={{ textAlign: "center", letterSpacing: -0.5 }}>{text}</T>
      </Animated.View>
    </>
  );
}

function Heads() {
  const { c } = useTheme();
  const { theirs } = useGrounds();
  const half = { flex: 1, height: 23, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 } as const;
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={half}><T size={11.5} face="medium" ink="text2" grows={1.1}>Came in</T></View>
      <View style={[half, { backgroundColor: theirs.bg }]}><T size={11.5} face="medium" ink="text2" grows={1.1} style={{ textAlign: "right" }}>Went out</T></View>
    </View>
  );
}

const ROW = 47;

/** Who came in and who went out, back to back, each with a bar from the middle for what he scored since. */
function Duo({ row, most, digits }: { row: WentRow; most: number; digits: number }) {
  const { c } = useTheme();
  const { theirs } = useGrounds();
  return (
    <View style={{ flexDirection: "row", height: ROW, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
      <Half side={row.came} most={most} digits={digits} ground="transparent" bar={alpha(c.text, 0.17)} />
      <Half side={row.left} most={most} digits={digits} ground={theirs.bg} bar={alpha(c.text, 0.08)} out />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><SlotChip width={40}>{row.day}</SlotChip></View>
    </View>
  );
}

function Half({ side, most, digits, ground, bar, out = false }: { side: WentSide | null; most: number; digits: number; ground: string; bar: string; out?: boolean }) {
  const ink = out ? "text2" : "text";
  const end = out ? "flex-end" : "flex-start";
  if (!side) return <View style={{ flex: 1, justifyContent: "center", alignItems: end, paddingHorizontal: 12, backgroundColor: ground }}><T size={13} ink="text2">{out ? "An open spot" : "Nobody"}</T></View>;
  return (
    <Pressable disabled={side.nbaId == null} accessibilityRole={side.nbaId != null ? "button" : undefined} accessibilityLabel={`${out ? "Went out" : "Came in"}: ${side.name}, ${side.value == null ? "nothing yet" : side.value.toFixed(digits)}, ${side.sub}`} onPress={() => openPlayer(side.nbaId!)} style={({ pressed }) => ({ flex: 1, flexDirection: out ? "row-reverse" : "row", alignItems: "center", gap: 4, backgroundColor: ground, opacity: pressed ? 0.6 : 1, [out ? "paddingLeft" : "paddingRight"]: 28 })}>
      <View style={{ position: "absolute", top: 0, bottom: 0, [out ? "left" : "right"]: 0, width: `${((side.value ?? 0) / most) * 62}%`, backgroundColor: bar }} />
      <View style={{ alignSelf: "flex-end" }}><Bust id={side.nbaId} name={side.name} width={35} height={38} faded={out} /></View>
      <View style={{ flex: 1, alignItems: end, gap: 1 }}>
        <Name of={side.name} size={13} face="semi" ink={ink} grows={1.1} right={out} />
        <T size={11} ink="text2" lines={1} grows={1.1}>{side.sub}</T>
      </View>
      <T size={15.5} face="monoSemi" ink={ink} lines={1} grows={1.05} style={{ letterSpacing: -0.8 }}>{side.value == null ? "–" : side.value.toFixed(digits)}</T>
    </Pressable>
  );
}

function Total({ went }: { went: Went }) {
  const { c } = useTheme();
  const { you, them } = useGrounds();
  const digits = went.points ? 1 : 0;
  const num = { letterSpacing: -0.9 } as const;
  return (
    <View accessible accessibilityLabel={`Total ${signed(went.net, digits)}: ${went.came.toFixed(digits)} came in, ${went.left.toFixed(digits)} went out`} style={{ flexDirection: "row", height: 39 }}>
      <View style={{ flex: 1, justifyContent: "center", paddingLeft: 12, backgroundColor: you.bg }}><T size={18} face="monoSemi" grows={1.05} style={{ color: you.ink, ...num }}>{went.came.toFixed(digits)}</T></View>
      <View style={{ flex: 1, justifyContent: "center", alignItems: "flex-end", paddingRight: 12, backgroundColor: them.bg }}><T size={18} face="monoSemi" grows={1.05} style={{ color: them.ink, ...num }}>{went.left.toFixed(digits)}</T></View>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", height: 28, paddingHorizontal: 12, borderRadius: 6 * c.round, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line2, backgroundColor: c.raised }}>
          <T size={14} face="semi" grows={1.05}>Total</T>
          <T size={14.5} face="monoSemi" ink={went.tone === "flat" ? "text2" : went.tone} grows={1.05} style={num}>{signed(went.net, digits)}</T>
        </View>
      </View>
    </View>
  );
}
