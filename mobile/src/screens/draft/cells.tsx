import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import { catSay, type CatColumn } from "@cv/core/desks/draft/tables";
import { shortName } from "@cv/core/desks/draft/format";
import type { DraftRosterEntry } from "@cv/core/types/draft";
import { Bust, T } from "~/ui/bits";
import { useGrounds, useTheme, type Ground } from "~/ui/theme";
import { Slot } from "../week/Table";
import type { Slide } from "./seam";

export const [HEADS, ROW, TOP, LINE, MORE, SUM] = [20, 41, 50, 26, 32, 38];
/** Its measures are for a phone this wide; on another they go with the width. */
const DRAWN = 390;
/** A name is never given less than this: the face goes first. */
const NAMED = 66;

export interface Num {
  key: string;
  label: string;
  width: number;
  size?: number;
  strong?: boolean;
  /** It says less than the others do: a category you concede. */
  soft?: boolean;
}

/** How the room of a row is shared out: who it is on the left, the numbers on the right, the `last` of them over his name when it gets narrow. */
export interface Lay {
  nums: Num[];
  last: Num | null;
  edge: number;
  chip: number;
  face: number;
  gap: number;
  name: number;
  /** All of what says who it is, from the left edge. */
  who: number;
  size: number;
}

export function layOut(width: number, nums: readonly Num[], last: Num | null, tight: boolean): Lay {
  const k = width / DRAWN;
  const wide = (n: Num): Num => ({ ...n, width: n.width * k });
  const [columns, end] = [nums.map(wide), last && wide(last)];
  const edge = tight ? 6 : 8;
  const [chip, gap] = tight ? [22, 4] : [26, 6];
  const who = width - edge - columns.reduce((sum, n) => sum + n.width, 0) - (end?.width ?? 0);
  const left = who - edge - chip - gap - 3;
  const face = tight ? 25 : 33;
  const fits = left - face - gap >= NAMED;
  return { nums: columns, last: end, edge, chip, gap, face: fits ? face : 0, name: fits ? left - face - gap : left, who, size: tight ? 12.5 : 13.5 };
}

/** A category league's columns, as wide as what stands in them. */
export function catNums(cols: readonly CatColumn[], lines: ReadonlyArray<DraftRosterEntry["categories"]>): Num[] {
  const small = cols.length > 9;
  const each = small ? 6 : 6.4;
  return cols.map((col) => {
    const most = lines.reduce((n, line) => Math.max(n, catSay(line, col).length), 3);
    return { key: col.key, label: col.label, width: most * each + (small ? 2.8 : 4.5), size: small ? 10 : 11, soft: col.punted };
  });
}

type Place = Slide["lead"] | Slide["fades"];
const LAID = { position: "absolute", top: 0, bottom: 0 } as const;

interface LineProps {
  lay: Lay;
  high: number;
  bg: string;
  /** Moves who it is; and what moves the numbers. One of the two does, by which sheet it is. */
  lead?: Place;
  trail?: Place;
  /** What gives way first as the sheet gets narrow. */
  fades?: Place;
  who: ReactNode;
  num: (n: Num) => ReactNode;
  /** After the last number. */
  end?: ReactNode;
  children?: ReactNode;
}

/** A row of either sheet: the numbers, over them who it is, and over him the last number. Only these three are moved. */
export function Line({ lay, high, bg, lead, trail, fades, who, num, end, children }: LineProps) {
  const cell = (n: Num) => <View key={n.key} style={{ width: n.width, alignItems: "flex-end", justifyContent: "center" }}>{num(n)}</View>;
  return (
    <View style={{ height: high, overflow: "hidden", backgroundColor: bg }}>
      <Animated.View style={[LAID, { right: lay.edge + (lay.last?.width ?? 0), flexDirection: "row" }, trail, fades]}>{lay.nums.map(cell)}</Animated.View>
      <Animated.View style={[LAID, { left: 0, width: lay.who, paddingLeft: lay.edge, flexDirection: "row", alignItems: "center", backgroundColor: bg }, lead]}>{who}</Animated.View>
      {lay.last || end ? (
        <Animated.View style={[LAID, { right: 0, paddingRight: lay.edge, flexDirection: "row", alignItems: "center", backgroundColor: bg }, trail]}>
          {lay.last ? cell(lay.last) : null}
          {end}
        </Animated.View>
      ) : null}
      {children}
    </View>
  );
}

export const Head = ({ n, ground }: { n: Num; ground: Ground }) => (
  <T size={n.size && n.size < 11 ? 8.5 : 9.5} face="semi" lines={1} grows={1} style={{ color: ground.ink2, opacity: n.soft ? 0.45 : 1 }}>{n.label}</T>
);

export function Value({ n, children, ground, ink, faint }: { n: Num; children: string; ground: Ground; ink?: string; faint?: boolean }) {
  const size = n.size ?? 13;
  return (
    <T size={size} face={n.strong ? "monoSemi" : "mono"} lines={1} grows={1} style={{ textAlign: "right", letterSpacing: size * (size > 14 ? -0.05 : -0.04), color: ink ?? (n.strong || size < 13 ? ground.ink : ground.ink2), opacity: faint || n.soft ? 0.45 : 1 }}>{children}</T>
  );
}

/** A number of yours that may be a gain or a loss. */
export function Gain({ n, tone, children }: { n: Num; tone?: "up" | "down"; children: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  return <Value n={n} ground={page} ink={tone && c[tone]}>{children}</Value>;
}

interface WhoProps {
  lay: Lay;
  slot: string;
  id: number | null;
  name: string;
  sub: string;
  ground: Ground;
  faint?: boolean;
  /** He is only tried out there. */
  on?: boolean;
  soft?: boolean;
}

/** About how wide a letter is, for its font size: a little more than it is, so that what is said to fit does. */
const letter = (ch: string) => (/[ijl.,' ]/.test(ch) ? 0.27 : /[frtI-]/.test(ch) ? 0.38 : /[mwMW]/.test(ch) ? 0.87 : /[A-Z]/.test(ch) ? 0.68 : 0.58);

/** "C. Cunningham", and "Cunningham" where even a slightly smaller one has no room. */
function nameIn(name: string, width: number, size: number): string {
  const short = shortName(name);
  const wide = [...short].reduce((sum, ch) => sum + letter(ch) * size - 0.3, 0);
  return wide * 0.92 <= width ? short : short.replace(/^\S\. /, "");
}

/** A slot, a face, a name with a first initial, and a line under it. */
export function Who({ lay, slot, id, name, sub, ground, faint, on, soft }: WhoProps) {
  return (
    <>
      <Slot width={lay.chip} soft={soft} on={on} ground={ground}>{slot}</Slot>
      <View style={{ width: lay.gap }} />
      {lay.face ? <View style={{ alignSelf: "flex-end", marginRight: lay.gap }}><Bust id={id} name={name} width={lay.face} height={ROW - 4} faded={faint} /></View> : null}
      <View style={{ width: lay.name, gap: 1, opacity: faint ? 0.5 : 1 }}>
        <T size={lay.size} face="semi" lines={1} grows={1.05} fits={0.8} style={{ letterSpacing: -0.3, color: ground.ink }}>{nameIn(name, lay.name, lay.size)}</T>
        <T size={11} lines={1} grows={1.05} fits={0.85} style={{ color: ground.ink2 }}>{sub}</T>
      </View>
    </>
  );
}

/** A slot with nobody in it yet. */
export function Nobody({ lay, slot, ground, soft }: { lay: Lay; slot: string; ground: Ground; soft?: boolean }) {
  return (
    <>
      <Slot width={lay.chip} soft={soft} ground={ground}>{slot}</Slot>
      <T size={lay.size} face="medium" lines={1} grows={1.05} style={{ marginLeft: lay.gap + 2, color: ground.ink2, opacity: 0.7 }}>Open</T>
    </>
  );
}

/** The line over a sheet: what stands beside its columns' names. */
export function Heads({ lay, lead, trail, fades, children }: Pick<LineProps, "lay" | "lead" | "trail" | "fades"> & { children: ReactNode }) {
  const { page } = useGrounds();
  return (
    <View style={{ borderBottomWidth: 1, borderColor: page.line }}>
      <Line lay={lay} high={HEADS - 1} bg={page.bg} lead={lead} trail={trail} fades={fades} who={children} num={(n) => <Head n={n} ground={page} />} />
    </View>
  );
}

/** A small button on the page or on a white line. */
export function Small({ children, onPress, busy, on = "page", high = 34 }: { children: string; onPress: () => void; busy?: boolean; on?: "page" | "you"; high?: number }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const [bg, ink] = on === "you" ? [you.ink, you.bg] : [you.bg, you.ink];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} hitSlop={6} onPress={onPress} style={({ pressed }) => ({ height: high, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: bg, opacity: pressed || busy ? 0.6 : 1 })}>
      <T size={13.5} face="semi" lines={1} grows={1.05} style={{ color: ink, letterSpacing: -0.1 }}>{children}</T>
    </Pressable>
  );
}
