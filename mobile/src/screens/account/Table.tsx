import { useEffect, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { AccountTable, AlertTarget, AutoTarget, Column } from "@cv/core/desks/account/useTable";
import { alertBand, alertOf, allOf, autoBand, autoRows, hearRows, levelOf } from "@cv/core/desks/account/table";
import { CHANNEL_LABEL } from "@cv/core/lib/alert-channels";
import { LEVEL_LABEL, type RunLevel } from "@cv/core/lib/ai-autonomy";
import type { AlertChannel } from "@cv/core/types/notifications";
import { Icon, T } from "~/ui/bits";
import { SpectrumLine, SpectrumText } from "~/ui/spectrum";
import { alpha, useGrounds, useTheme } from "~/ui/theme";

const [BAND, ROW] = [48, 60];
/** How high a value stands: the more is done without you, or the louder you hear of it. */
const HIGHEST = 39;
const RUN_HIGH: Record<RunLevel, number> = { off: 0, act: 26, ai: HIGHEST };
const HEAR_HIGH: Record<AlertChannel, number> = { off: 0, email: 13, push: 26, both: HIGHEST };

/** A cell somebody touched: a team's value of one row, or of a whole half. */
export type Cell = { teamId: number } & ({ half: "auto"; row: AutoTarget } | { half: "alert"; row: AlertTarget });

/** The rows' names, and a column for each team: whole points, so nothing shows between two bars. */
function layout(width: number, teams: number) {
  const small = (width - 111) / teams < 70;
  const left = small ? 95 : 111;
  const each = Math.floor((width - left) / teams);
  // More than fit are slid to, the last one in sight cut so that it says so
  const slides = each < 54;
  const wide = slides ? 58 : each;
  return { small, left, slides, width: (i: number) => (i === teams - 1 && !slides ? width - left - each * (teams - 1) : wide), pad: small ? 10 : 14, inset: small ? 4 : 6, head: small ? 72 : 64 };
}
type Layout = ReturnType<typeof layout>;

interface TableProps {
  table: AccountTable;
  width: number;
  onPick: (cell: Cell) => void;
  onAdd: () => void;
  onSignIn: (column: Column) => void;
}

/** Every team at once: what runs by itself on each, and how you hear of it. A bar stands higher the more goes on without you. */
export function Table({ table, width, onPick, onAdd, onSignIn }: TableProps) {
  const { you, page } = useGrounds();
  const { columns, dime } = table;
  const at = layout(width, columns.length);
  const [auto, hear] = [autoRows(dime), hearRows(dime)];
  const one = columns.length === 1;
  const cells = (draw: (col: Column, wide: number) => ReactNode, high: number, ground?: string) => (
    <View style={{ flexDirection: "row", height: high, backgroundColor: ground }}>{columns.map((col, i) => draw(col, at.width(i)))}</View>
  );
  const names = (rows: ReadonlyArray<{ row: string; label: string; sub: string }>) => rows.map((r) => <RowName key={r.row} at={at} label={r.label} sub={r.sub} />);
  const grid = (
    <View>
      {cells((col, wide) => <Name key={col.teamId} column={col} at={at} width={wide} />, at.head)}
      {cells((col, wide) => {
        if (col.out) return <SignIn key={col.teamId} column={col} at={at} width={wide} onPress={() => onSignIn(col)} />;
        const value = col.quiet ? null : autoBand(col.settings);
        return <BandValue key={col.teamId} at={at} width={wide} column={col} what="All automations" word={value ? LEVEL_LABEL[value] : "Mixed"} onPress={() => onPick({ teamId: col.teamId, half: "auto", row: "all" })} />;
      }, BAND, you.bg)}
      {auto.map((info) => (
        <View key={info.row}>
          {cells((col, wide) => {
            const level = levelOf(info.row, col.settings);
            return (
              <Value key={col.teamId} at={at} width={wide} column={col} what={info.label} quiet={col.quiet?.automation} high={col.quiet ? 0 : RUN_HIGH[level]} word={LEVEL_LABEL[level]} more={info.says[level]} full={one} onPress={() => onPick({ teamId: col.teamId, half: "auto", row: info.row })} />
            );
          }, ROW)}
        </View>
      ))}
      {cells((col, wide) => {
        const value = col.quiet ? null : alertBand(col.settings);
        return <BandValue key={col.teamId} at={at} width={wide} column={col} what="All alerts" word={value ? CHANNEL_LABEL[value] : "Mixed"} onPress={() => onPick({ teamId: col.teamId, half: "alert", row: "all" })} />;
      }, BAND, you.bg)}
      {hear.map((info) => (
        <View key={info.row}>
          {cells((col, wide) => {
            const { way, heard, of } = alertOf(info.row, col.settings);
            return (
              <Value key={col.teamId} at={at} width={wide} column={col} what={`${info.label} alert`} quiet={col.quiet?.alerts} high={heard && !col.quiet ? HEAR_HIGH[way] : 0} word={heard ? CHANNEL_LABEL[way] : null} more={of} full={one} onPress={() => onPick({ teamId: col.teamId, half: "alert", row: info.row })} />
            );
          }, ROW)}
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={{ width: at.left }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a team"
          onPress={onAdd}
          style={({ pressed }) => ({ height: at.head, flexDirection: "row", alignItems: "flex-end", gap: 6, paddingLeft: at.pad, paddingBottom: 11, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="plus" size={at.small ? 12 : 14} ink="text" />
          <T size={at.small ? 13 : 14.5} face="semi" lines={1} grows={1.1}>Add</T>
        </Pressable>
        <Band at={at} label="Automations" sub={allOf(auto.length)} />
        {names(auto)}
        <Band at={at} label="Alerts" sub={allOf(hear.length)} />
        {names(hear)}
      </View>
      {at.slides ? (
        <ScrollView horizontal bounces={false} showsHorizontalScrollIndicator={false} style={{ flex: 1, borderLeftWidth: 1, borderColor: page.line }}>{grid}</ScrollView>
      ) : (
        grid
      )}
    </View>
  );
}

/** One half's own row, on your ground: what it is, and how much its values set. */
function Band({ at, label, sub }: { at: Layout; label: string; sub: string }) {
  const { you } = useGrounds();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={label} style={{ height: BAND, justifyContent: "center", gap: 1, paddingLeft: at.pad, backgroundColor: you.bg }}>
      <T size={at.small ? 13.5 : 15} face="semi" lines={1} grows={1.1} style={{ color: you.ink, letterSpacing: -0.2 }}>{label}</T>
      <T size={at.small ? 10.5 : 11.5} lines={1} grows={1.1} style={{ color: you.ink2 }}>{sub}</T>
    </View>
  );
}

/** What a row is about. Each of its values says so itself to a screen reader. */
function RowName({ at, label, sub }: { at: Layout; label: string; sub: string }) {
  const { page } = useGrounds();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: ROW, justifyContent: "center", gap: 2, paddingLeft: at.pad, borderBottomWidth: 1, borderColor: page.line }}>
      <T size={at.small ? 12 : 13.5} face="semi" lines={1} grows={1.1} fits={0.8} style={{ letterSpacing: -0.1 }}>{label}</T>
      <T size={at.small ? 10.5 : 11.5} ink="text2" lines={1} grows={1.1} fits={0.8}>{sub}</T>
    </View>
  );
}

function Name({ column, at, width }: { column: Column; at: Layout; width: number }) {
  const { sub, name } = column;
  const size = at.small ? 10.5 : 12;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${name}, ${sub.say}`} style={{ width, height: at.head, justifyContent: "flex-end", gap: 4, paddingLeft: at.inset, paddingRight: 2, paddingBottom: 9 }}>
      <T size={at.small ? 11 : 13.5} face="display" lines={at.small ? 3 : 2} grows={1} fits={0.75}>{name}</T>
      {sub.tone === "dime" ? <SpectrumText size={size}>{sub.say}</SpectrumText> : <T size={size} face={sub.tone === "plain" ? "sans" : "semi"} ink={sub.tone === "plain" ? "text2" : sub.tone === "warn" ? "warn" : "down"} lines={1} grows={1.1} fits={0.8}>{sub.say}</T>}
      {sub.tone === "dime" ? <View style={{ position: "absolute", left: 0, bottom: 0 }}><SpectrumLine width={width} height={3} /></View> : null}
    </View>
  );
}

/** ESPN ended the sign-in the team goes by: nothing runs on it before this. */
function SignIn({ column, at, width, onPress }: { column: Column; at: Layout; width: number; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sign in to ESPN for ${column.name}`} onPress={onPress} style={{ width, height: BAND, alignItems: "center", justifyContent: "center" }}>
      {({ pressed }) => (
        <View style={{ height: 30, justifyContent: "center", paddingHorizontal: at.small ? 5 : 12, borderRadius: 6 * c.round, backgroundColor: you.ink, opacity: pressed ? 0.7 : 1 }}>
          <T size={at.small ? 11.5 : 13} face="semi" lines={1} grows={1} fits={0.8} style={{ color: you.bg }}>Sign in</T>
        </View>
      )}
    </Pressable>
  );
}

/** What a whole half of a team is at, and the way to set it at once. */
function BandValue({ column, at, width, what, word, onPress }: { column: Column; at: Layout; width: number; what: string; word: string; onPress: () => void }) {
  const { you } = useGrounds();
  if (column.quiet) return <View style={{ width, height: BAND }} />;
  const ink = column.out ? you.ink2 : you.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${column.name}, ${what}: ${word}`}
      onPress={onPress}
      style={({ pressed }) => ({ width, height: BAND, flexDirection: "row", alignItems: "center", gap: at.small ? 3 : 6, paddingLeft: at.inset, opacity: pressed ? 0.55 : 1 })}
    >
      <T size={at.small ? 12 : 14} face="semi" lines={1} grows={1.1} style={{ color: ink }}>{word}</T>
      <Icon name="chevron.down" size={at.small ? 8 : 10} color={ink} />
    </Pressable>
  );
}

interface ValueProps {
  column: Column;
  at: Layout;
  width: number;
  /** The row, for a screen reader. */
  what: string;
  /** The team has no such settings, and why. */
  quiet?: string;
  high: number;
  /** Null: there is nothing to hear of. */
  word: string | null;
  /** What it means, said beside it where there is room (`full`: the only team). */
  more?: string;
  full: boolean;
  onPress: () => void;
}

const MOVE = { duration: 220, easing: Easing.out(Easing.cubic) };

/** A team's value of one row: its word, on a solid bar that touches its neighbors'. */
function Value({ column, at, width, what, quiet, high, word, more, full, onPress }: ValueProps) {
  const { c } = useTheme();
  const { you, theirs, page } = useGrounds();
  const up = useSharedValue<number>(high);
  useEffect(() => {
    up.value = withTiming(high, MOVE);
  }, [high, up]);
  const risen = useAnimatedStyle(() => ({ transform: [{ translateY: -up.value }] }));
  const dim = column.out != null || !high;
  const said = quiet ? "–" : (word ?? "–");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={quiet ? `${column.name}, ${what}: ${quiet}` : [`${column.name}, ${what}: ${word ?? "nothing to hear of"}`, more].filter(Boolean).join(", ")}
      accessibilityState={{ disabled: quiet != null }}
      disabled={quiet != null}
      onPress={onPress}
      style={({ pressed }) => ({ width, height: ROW, overflow: "hidden", borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? alpha(c.text, 0.07) : "transparent" })}
    >
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: ROW - 1, height: HIGHEST + 1, backgroundColor: column.out ? theirs.bg : you.bg }, risen]}>
        <View style={{ position: "absolute", left: at.inset, right: 2, bottom: HIGHEST + 1 + 3, flexDirection: "row", alignItems: "baseline", gap: 7 }}>
          <T size={12} face={dim ? "sans" : "semi"} ink={dim ? "text3" : "text"} lines={1} grows={1.1} fits={0.8}>{said}</T>
          {full && more ? <T size={12} ink="text2" lines={1} grows={1.1} style={{ flex: 1 }}>{more}</T> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}
