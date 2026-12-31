import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { pts } from "@cv/core/desks/week/format";
import { sideSay, spotSay, type Spot } from "@cv/core/desks/week/spots";
import type { DuelDay, DuelSideDay, StatLine } from "@cv/core/types/week-desk";
import { Bust, T } from "~/ui/bits";
import { useGrounds, useTheme, type Ground } from "~/ui/theme";

/** Its measures are for a phone this wide; on another they go with the width. */
const DRAWN = 390;
export const [HEADS, ROW, SUM] = [20, 41, 38];
/** The first row the starters don't have: the total stands before it. */
export const starters = (spots: readonly Spot[]) => spots.filter((s) => s.group === "active").length;
const [EDGE, POINTS] = [6, 53];

const played = (s: Spot) => s.line != null && (s.state === "live" || s.state === "final");

/** The stats' names over the table, and the day it is of. */
export function Heads({ width, word, ground, left = 0, right = 0 }: { width: number; word: string; ground: Ground; left?: number; right?: number }) {
  const { box } = useSport();
  const k = width / DRAWN;
  const head = (say: string, w: number) => <T key={say} size={9.5} face="semi" lines={1} grows={1} style={{ width: w * k, textAlign: "right", color: ground.ink2 }}>{say}</T>;
  return (
    <View style={{ height: HEADS, flexDirection: "row", alignItems: "center", backgroundColor: ground.bg, borderBottomWidth: 1, borderColor: ground.line, paddingRight: EDGE * k + right }}>
      <T size={11.5} face="semi" lines={1} grows={1} style={{ flex: 1, paddingLeft: 7 + left, color: ground.ink2 }}>{word}</T>
      <View accessibilityElementsHidden style={{ flexDirection: "row" }}>
        {box.phone.map((col) => head(col.label, col.width))}
        {head("FPTS", POINTS)}
      </View>
    </View>
  );
}

/** A line's numbers, each under its name. */
function Cells({ line, k, ground, total }: { line: StatLine; k: number; ground: Ground; total?: boolean }) {
  const { box } = useSport();
  return box.phone.map((col, i) => {
    // The minutes of a whole side say nothing
    const says = total && i === 0 ? "" : col.get(line);
    const one = (say: string, size: number, quiet: boolean) => (
      <T size={size} face={total || col.key === "pts" ? "monoSemi" : "monoMed"} lines={1} grows={1} style={{ width: col.width * k, textAlign: "right", letterSpacing: size * -0.06, color: quiet ? ground.ink2 : ground.ink, opacity: says === "0" ? 0.55 : 1 }}>{say}</T>
    );
    return <View key={col.key}>{one(says, col.under ? 12 : 13, i === 0)}{col.under ? one(col.under.get(line), 12, true) : null}</View>;
  });
}

const Points = ({ k, color, soon, children }: { k: number; color: string; soon?: boolean; children: ReactNode }) => (
  <T size={17} face={soon ? "monoMed" : "monoSemi"} lines={1} grows={1} style={{ width: POINTS * k, textAlign: "right", letterSpacing: -1, color }}>{children}</T>
);

/** A spot's name. `on`: whoever is in it was put there by a change that isn't sent. */
export function Slot({ children, soft, on, ground, width = 26 }: { children: string; soft?: boolean; on?: boolean; ground?: Ground; width?: number }) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  const quiet = (ground ?? page).ink2;
  return (
    <View style={{ width, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, borderWidth: 1, borderStyle: soft ? "dashed" : "solid", borderColor: on ? you.bg : soft ? quiet : c.slotLine, backgroundColor: on ? you.bg : soft ? "transparent" : c.slotBg }}>
      <T size={children.length > 2 ? 9 : 11.5} face="monoSemi" lines={1} grows={1} style={{ letterSpacing: -0.4, color: on ? you.ink : soft ? quiet : c.slotInk }}>{children}</T>
    </View>
  );
}

/** Whom he plays and how it stands, under his name. */
export function Game({ spot, ground, size = 11 }: { spot: Spot; ground: Ground; size?: number }) {
  const say = spotSay(spot, useGameTime());
  const loud = spot.state === "live" ? ground.live : spot.state === "out" ? ground.out : null;
  return (
    <T size={size} lines={1} grows={1.05} fits={0.82} style={{ color: ground.ink2 }}>
      {spot.doubt && spot.state === "upcoming" ? <T size={size} face="semi" grows={1.05} ink="warn">{spot.doubt} </T> : null}
      {say.opp ? `${say.opp} ` : ""}
      <T size={size} face={loud ? "semi" : "sans"} grows={1.05} style={{ color: loud ?? ground.ink2 }}>{say.at}</T>
    </T>
  );
}

/** What a row says to a screen reader: the spot, who, his game, and what he did. */
export function useSpotLabel() {
  const { box } = useSport();
  const gameTime = useGameTime();
  return (spot: Spot, more: ReadonlyArray<string | null | false | undefined> = []): string => {
    const { player: p, points, line } = spot;
    if (!p) return `${spot.slot}, empty`;
    const { opp, at } = spotSay(spot, gameTime);
    const did = !played(spot) || !line ? null : box.phone.length ? box.phone.map((col) => `${col.label} ${col.get(line)}${col.under ? `, ${col.under.label} ${col.under.get(line)}` : ""}`).join(", ") : box.grid.find((col) => col.words)?.get(line);
    return [spot.slot, p.name, spot.doubt, [opp, at].filter(Boolean).join(" "), points != null && `${pts(points)} ${spot.state === "upcoming" ? "projected" : "points"}`, did, spot.leaving && "drop not sent yet", ...more].filter(Boolean).join(", ");
  };
}

interface RowProps {
  spot: Spot;
  width: number;
  ground: Ground;
  onPress?: () => void;
  /** Beside his name: a shield, a pin. */
  mark?: ReactNode;
  /** Read out with the row. */
  says?: ReadonlyArray<string | null | false | undefined>;
  /** In place of his stats. */
  end?: ReactNode;
  /** Room kept at either edge for the sheet beside it. */
  left?: number;
  right?: number;
}

/** One spot of a lineup: who is in it, his game, and his line under the stats' names. */
export function Row({ spot, width, ground, onPress, mark, says, end, left = 0, right = 0 }: RowProps) {
  const { box, does } = useSport();
  const label = useSpotLabel();
  const k = width / DRAWN;
  const { player: p, state } = spot;
  const words = box.grid.find((col) => col.words);
  const idle = state === "none" || state === "out" || state === "dnp";
  const soft = spot.group !== "active";
  return (
    <View style={{ height: ROW, borderBottomWidth: 1, borderColor: ground.line }}>
      <Pressable
        disabled={!onPress || (!p && !does.market)}
        accessible
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={label(spot, [spot.staged && "not sent yet", ...(says ?? [])])}
        onPress={onPress}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 5 + left, paddingRight: EDGE * k + right, opacity: pressed ? 0.6 : 1 })}
      >
        <Slot soft={soft} on={spot.staged} ground={ground}>{spot.slot}</Slot>
        {p ? <Bust id={p.nbaId} name={p.name} width={33 * k} height={ROW - 4} faded={idle} /> : <View style={{ width: 33 * k }} />}
        <View style={{ flex: 1, gap: 1, paddingLeft: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <T size={13.5} face="semi" lines={1} grows={1.05} fits={0.8} style={{ flexShrink: 1, letterSpacing: -0.3, color: idle ? ground.ink2 : ground.ink }}>{p ? p.short : soft ? "Empty" : "Open spot"}</T>
            {mark}
          </View>
          {p && spot.leaving ? <T size={11} face="semi" lines={1} grows={1.05} style={{ color: ground.out }}>Dropping</T> : p ? words && spot.line ? <T size={11} lines={1} grows={1.05} style={{ color: ground.ink2 }}>{words.get(spot.line)}</T> : <Game spot={spot} ground={ground} /> : null}
        </View>
        {end !== undefined || !p ? null : (
          <>
            {played(spot) ? <Cells line={spot.line!} k={k} ground={ground} /> : state === "upcoming" && spot.points != null ? <T size={12} lines={1} grows={1} style={{ color: ground.ink2 }}>projected</T> : null}
            {idle && !spot.points ? null : <Points k={k} color={state === "upcoming" ? ground.ink2 : ground.ink} soon={state === "upcoming"}>{pts(spot.points)}</Points>}
          </>
        )}
      </Pressable>
      {end ? <View pointerEvents="box-none" style={{ position: "absolute", right: 8 + right, top: 0, bottom: 0, justifyContent: "center" }}>{end}</View> : null}
    </View>
  );
}

/** What the starters come to: what counts stands over this line. */
export function Total({ day, side, points, width, ground, left = 0, right = 0 }: { day: DuelDay | null; side: DuelSideDay | null; points: number | null; width: number; ground: Ground; left?: number; right?: number }) {
  const k = width / DRAWN;
  const ahead = day?.kind === "future";
  const under = day && side ? sideSay(side, day.kind, pts) : "";
  return (
    <View accessible accessibilityLabel={`Total, ${pts(points)} ${ahead ? "projected" : "points"}${under ? `, ${under}` : ""}`} style={{ height: SUM, flexDirection: "row", alignItems: "center", backgroundColor: ground.bg, paddingLeft: 10 + left, paddingRight: EDGE * k + right }}>
      <View style={{ flex: 1 }}>
        <T size={15} face="semi" lines={1} grows={1.05} style={{ color: ground.ink }}>Total</T>
        {/* Its words run under the columns a whole side leaves empty */}
        {under ? <T size={11} lines={1} grows={1.05} style={{ color: ground.ink2, marginRight: -60 }}>{under}</T> : null}
      </View>
      {side?.hasLine && !ahead ? <Cells line={side.line} k={k} ground={ground} total /> : ahead ? <T size={12} lines={1} grows={1} style={{ color: ground.ink2 }}>projected</T> : null}
      <Points k={k} color={ground.ink}>{pts(points)}</Points>
    </View>
  );
}
