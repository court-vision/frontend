import type { ReactNode } from "react";
import { Pressable, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { selectionAsync } from "expo-haptics";
import { CELLS, type Change, type Row } from "@cv/core/desks/scout/rows";
import { spotOf } from "@cv/core/desks/scout/people";
import type { PrintedName } from "@cv/core/lib/names";
import { Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, mix, useGrounds, useTheme, type Ground } from "~/ui/theme";
import { Slot } from "~/screens/week/Table";

/** Its measures are for a phone this wide, as Week's are; on another they go with the width. */
export const useScale = () => useWindowDimensions().width / 390;

/** Numbers get smaller with the width too, where it is less: they have columns to stay in. */
const useType = () => Math.min(1, useScale());

/** How high the names over a table are, a row, a total, and a row with a single line in it. */
export const [HEADS, ROW, SUM, THIN] = [22, 41, 38, 27];

/** The columns of a table: beside a face there is less room than beside a date. */
export const WIDE = { cells: [22, 31, 31, 27, 27, 27, 27, 27], shots: 39, value: 42, heads: ["MIN", "PTS", "REB", "AST", "STL", "BLK", "3P", "TO"] };
export const NARROW = { cells: [21, 22, 21, 20, 15, 15, 16, 16], shots: 38, value: 41, heads: ["MIN", "PTS", "REB", "AST", "ST", "BK", "3P", "TO"] };
export type Columns = typeof WIDE;
const EDGE = 10;
/** Turned around, a value is read from the left: the numbers after it stand this much nearer, and that much from the names. */
const NEAR = 6;
/** A bar's length for each point of the lead, and the most there is room for. */
export const [POINT, MOST] = [5, 150];

/** Green while a game is on, gray once it is over: what is drawn behind the numbers. */
export function useStrong() {
  const { c, dark } = useTheme();
  return { live: mix(c.live, c.bg, dark ? 0.42 : 0.34), done: mix(c.text, c.bg, dark ? 0.2 : 0.14) };
}

/** What a row leaves free at its two ends: before who it is of, and after his numbers. */
const ends = (before: number, k: number, right?: boolean) => (right ? { paddingLeft: EDGE * k, paddingRight: before } : { paddingLeft: before, paddingRight: EDGE * k });

const SAID = ["minutes", "points", "rebounds", "assists", "steals", "blocks", "threes", "turnovers"];
/** A row's numbers as a screen reader says them. */
export const rowSay = (r: Row, unit = "fantasy points"): string => [r.value && `${r.value} ${unit}`, ...r.cells.map((v, i) => v && `${v} ${SAID[i]}`), r.fg && `field goals ${r.fg}`, r.ft && `free throws ${r.ft}`].filter(Boolean).join(", ");

/**
 * The names of a table's columns, with what the table is of before them. `part` where they open a part of the page, and
 * `right` in a table of who stands on the right, as Week has the other side: all of it turned around, and on its ground.
 */
export function Heads({ children, of = NARROW, value = "FPTS", part, right }: { children: string; of?: Columns; value?: string; part?: boolean; right?: boolean }) {
  const [k, t] = [useScale(), useType()];
  const { c } = useTheme();
  const { page, theirs } = useGrounds();
  const ground = right ? theirs : page;
  const head = (say: string, width: number, left?: boolean) => <T key={say} size={9.5 * t} face="semi" lines={1} grows={1} style={{ width: width * k, textAlign: left ? "left" : "right", color: ground.ink2 }}>{say}</T>;
  const title = <View key="title" accessible accessibilityRole="header" style={{ flex: 1, paddingLeft: right ? NEAR * k : 0 }}><T size={11.5} face={part ? "semi" : "medium"} lines={1} grows={1.1} fits={0.8} style={{ textAlign: right ? "right" : "left", color: part ? ground.ink : ground.ink2 }}>{children}</T></View>;
  const heads = [...of.heads.map((h, i) => head(h, of.cells[i]!)), head("FG/FT", of.shots)];
  return (
    <View style={{ height: HEADS, flexDirection: "row", alignItems: "center", ...ends(12, k, right), borderBottomWidth: 1, borderColor: ground.line, backgroundColor: part ? c.surface2 : ground.bg }}>
      {right ? [head(value, of.value - NEAR, true), ...heads, title] : [title, ...heads, head(value, of.value)]}
    </View>
  );
}

/** A row's numbers, each under its name. */
export function Cells({ row, of = NARROW, ground, total, quiet, small, right }: { row: Row; of?: Columns; ground: Ground; total?: boolean; quiet?: boolean; small?: boolean; right?: boolean }) {
  const [k, t] = [useScale(), useType()];
  const size = (small ? 11.5 : 13) * t;
  const cell = (say: string, width: number, i: number) => (
    <T key={CELLS[i]} size={size} face={i === 1 || total ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: width * k, textAlign: "right", letterSpacing: size * -0.06, color: i === 0 || quiet ? ground.ink2 : ground.ink, opacity: say === "0" || say === "0.0" ? 0.55 : 1 }}>{say}</T>
  );
  const shot = (say: string, dim: boolean) => <T size={12 * t} face="monoMed" lines={1} grows={1} style={{ width: of.shots * k, textAlign: "right", letterSpacing: -0.8, color: dim || quiet ? ground.ink2 : ground.ink }}>{say}</T>;
  const most = row.value.length > 4 ? 14 : row.value.length > 3 ? 15.5 : 17;
  const value = <T size={most * t} face="monoSemi" lines={1} grows={1} fits={0.8} style={{ width: (right ? of.value - NEAR : of.value) * k, textAlign: right ? "left" : "right", letterSpacing: -1, color: quiet ? ground.ink2 : ground.ink }}>{row.value}</T>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: right ? NEAR * k : 0 }}>
      {right ? value : null}
      {row.cells.map((v, i) => cell(v, of.cells[i]!, i))}
      <View>{shot(row.fg, false)}{row.ft ? shot(row.ft, true) : null}</View>
      {right ? null : value}
    </View>
  );
}

/** A thin row of one number a column, each in its own color: what changed, or what each was worth. */
export function Thin({ title, cells, shots, value, of = WIDE, last }: { title: string; cells: readonly Change[]; shots: Change | readonly [Change, Change]; value: Change; of?: Columns; last?: boolean }) {
  const [k, t] = [useScale(), useType()];
  const { page } = useGrounds();
  const one = (c: Change, width: number, key: string, size = 11) => <T key={key} size={size * t} face="monoMed" lines={1} grows={1} fits={0.75} ink={c.tone ?? "text2"} style={{ width: width * k, textAlign: "right", letterSpacing: size * -0.07 }}>{c.say}</T>;
  const pair = Array.isArray(shots) ? (shots as readonly [Change, Change]) : null;
  return (
    <View accessible accessibilityLabel={[title, value.say && `${value.say} fantasy points`, ...cells.map((c, i) => c.say && c.say !== "–" && `${SAID[i]} ${c.say}`)].filter(Boolean).join(", ")} style={{ height: THIN, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: EDGE * k, borderBottomWidth: last ? 1 : 0, borderColor: page.line }}>
      <T size={11.5} lines={1} grows={1.05} fits={0.8} style={{ flex: 1, color: page.ink2 }}>{title}</T>
      {cells.map((c, i) => one(c, of.cells[i]!, CELLS[i]!))}
      {pair ? <View>{one(pair[0], of.shots, "fg", 10.5)}{one(pair[1], of.shots, "ft", 10.5)}</View> : one(shots as Change, of.shots, "shots")}
      {one(value, of.value, "value", 13)}
    </View>
  );
}

export const You = () => {
  const { you } = useGrounds();
  return (
    <View style={{ backgroundColor: you.bg, borderRadius: 4, paddingHorizontal: 4, height: 13, justifyContent: "center" }}>
      <T size={9} face="monoSemi" grows={1} style={{ color: you.ink }}>YOU</T>
    </View>
  );
};

export interface Under {
  /** Said first, and in its color. */
  word?: string | null;
  tone?: "live" | "down" | "warn";
  say?: string | null;
}

interface PersonProps {
  id: number;
  /** His whole name, which is what is read out. */
  name: string;
  /** As it is printed in this list. */
  as?: PrintedName;
  /** Before him: his position, or his place in the table. */
  spot: string | null | undefined;
  under: Under;
  row: Row | null;
  yours?: boolean;
  onCourt?: boolean;
  /** He isn't playing: his face and his numbers are faint. */
  away?: boolean;
  /** In place of numbers. */
  aside?: string;
  /** In a table that is turned around (`Heads`). */
  right?: boolean;
  onPress: () => void;
}

/** A player in a table: his face and name, how he stands under it, and his numbers. All of it opens him. */
export function Person({ id, name, as, spot, under, row, yours, onCourt, away, aside, right, onPress }: PersonProps) {
  const { c } = useTheme();
  const { page, theirs } = useGrounds();
  const ground = right ? theirs : page;
  const way = right ? "row-reverse" : "row";
  const k = useScale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, spot, yours && "yours", onCourt ? "on the court" : [under.word, under.say].filter(Boolean).join(" "), row && rowSay(row), aside].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({ height: ROW, flexDirection: way, alignItems: "center", ...ends(7, k, right), borderBottomWidth: 1, borderColor: ground.line, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })}
    >
      <Slot soft={away}>{spot || "–"}</Slot>
      <View style={{ width: 33 * k, height: ROW - 1, justifyContent: "flex-end", [right ? "marginRight" : "marginLeft"]: 3 }}>
        <Bust id={id} name={name} width={33 * k} height={ROW - 4} faded={away} />
        {onCourt ? <View style={{ position: "absolute", bottom: 1, [right ? "left" : "right"]: -1, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: ground.bg, backgroundColor: ground.live }} /> : null}
      </View>
      <View style={{ flex: 1, [right ? "paddingRight" : "paddingLeft"]: 4, gap: 1 }}>
        <Name of={as ?? name} size={13.5} face="semi" grows={1.05} fits={0.76} right={right} style={{ letterSpacing: -0.3, color: away ? ground.ink2 : ground.ink }} />
        <View style={{ flexDirection: way, alignItems: "center", gap: 5, height: 14 }}>
          {yours ? <You /> : null}
          <T size={11} lines={1} grows={1.05} fits={0.76} style={{ flexShrink: 1, color: ground.ink2 }}>
            {under.word ? <T size={11} face="semi" grows={1.05} ink={under.tone ?? "text2"}>{under.word}{under.say ? " " : ""}</T> : null}
            {under.say ?? ""}
          </T>
        </View>
      </View>
      {row ? <Cells row={row} ground={ground} quiet={away} right={right} /> : aside ? <T size={12} ink="text2" lines={1}>{aside}</T> : null}
    </Pressable>
  );
}

/** The spot of a player as a slot's chip has it. */
export const spot = (position: string | null | undefined) => spotOf(position);

/** What a table comes to, in the color of its handle where it has one: white, as a total is in Week. */
export function Total({ title, say, row, right }: { title: string; say: string; row: Row; right?: boolean }) {
  const { you, them } = useGrounds();
  const ground = right ? them : you;
  const k = useScale();
  return (
    <View accessible accessibilityLabel={`${title}, ${say}, ${rowSay(row)}`} style={{ height: SUM, flexDirection: right ? "row-reverse" : "row", alignItems: "center", ...ends(12, k, right), backgroundColor: ground.bg }}>
      <View style={{ flex: 1, alignItems: right ? "flex-end" : "flex-start" }}>
        <T size={14} face="semi" lines={1} grows={1.05} style={{ color: ground.ink }}>{title}</T>
        <T size={11} lines={1} grows={1.05} style={{ color: ground.ink2 }}>{say}</T>
      </View>
      <Cells row={row} ground={ground} total small right={right} />
    </View>
  );
}

/** A choice across the page: the one that is on is white. */
export function Switch<K extends string | number>({ of, value, onPick, high = 36 }: { of: readonly { key: K; label: string; wide?: number }[]; value: K | null; onPick: (key: K) => void; high?: number }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <View accessibilityRole="tablist" style={{ height: high, flexDirection: "row", backgroundColor: c.surface2 }}>
      {of.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.key === value }}
          accessibilityLabel={o.label}
          onPress={() => {
            if (o.key !== value) void selectionAsync();
            onPick(o.key);
          }}
          style={{ flex: o.wide ?? 1, height: high, alignItems: "center", justifyContent: "center", backgroundColor: o.key === value ? you.bg : undefined }}
        >
          <T size={13.5} face="semi" lines={1} grows={1.1} fits={0.8} style={{ color: o.key === value ? you.ink : c.text2 }}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export interface Fact {
  label: string;
  /** Read out in its place, where it is only clear beside the number before it. */
  says?: string;
  say: string;
  /** Beside it, smaller. */
  aside?: string | null;
  tone?: "up" | "down" | null;
  /** What it changed by, beside it and in its color; `says` is read out. */
  moved?: Change & { says: string };
}

/** A few numbers side by side, each under its name. */
export function Facts({ of, open }: { of: readonly Fact[]; open?: boolean }) {
  const { page } = useGrounds();
  return (
    <View style={{ height: 46, flexDirection: "row", borderBottomWidth: open ? 0 : 1, borderColor: page.line }}>
      {of.map((f, i) => (
        <View key={i} accessible accessibilityLabel={`${f.says ?? f.label}, ${f.say}${f.aside ? `, ${f.aside}` : ""}${f.moved ? `, ${f.moved.says}` : ""}`} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}>
          <T size={11} lines={1} grows={1.05} fits={0.8} style={{ color: page.ink2 }}>{f.label}</T>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
            <T size={15.5} face="monoSemi" lines={1} grows={1.05} ink={f.tone ?? "text"} style={{ letterSpacing: -0.7 }}>{f.say}</T>
            {f.aside ? <T size={11} face="medium" lines={1} grows={1.05} style={{ color: page.ink2 }}>{f.aside}</T> : null}
            {f.moved ? <T size={12} face="monoMed" lines={1} grows={1.05} ink={f.moved.tone ?? "text2"} style={{ letterSpacing: -0.6 }}>{f.moved.say}</T> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** A dashed line between two rows of numbers. Drawn dash by dash: iOS has no dashed border on one side only. */
export function Dashes() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={{ height: 1, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12 }}>
      {Array.from({ length: Math.floor((width - 24) / 9) }, (_, i) => <View key={i} style={{ width: 5, height: 1, backgroundColor: c.text3 }} />)}
    </View>
  );
}

/** The name of a part of the page, on a line of its own, with what is said at its other end. */
export function Bar({ title, aside, part, style }: { title: string; aside?: ReactNode; part?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  return (
    <View style={[{ height: HEADS, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, borderBottomWidth: 1, borderColor: page.line, backgroundColor: part ? c.surface2 : page.bg }, style]}>
      <View accessible accessibilityRole="header"><T size={11.5} face={part ? "semi" : "medium"} lines={1} grows={1.1} style={{ color: part ? page.ink : page.ink2 }}>{title}</T></View>
      {typeof aside === "string" ? <T size={11.5} face="medium" lines={1} grows={1.1} style={{ color: page.ink2 }}>{aside}</T> : aside}
    </View>
  );
}

/** Why there is nothing here. */
export const None = ({ children }: { children: string }) => (
  <View style={{ minHeight: 60, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 14 }}>
    <T size={14} ink="text2" style={{ lineHeight: 20 }}>{children}</T>
  </View>
);
