import { memo, useMemo, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { signed } from "@cv/core/desks/draft/format";
import { catSay, startersTotal, valueSay, type CatColumn, type RosterMan, type RosterSpot } from "@cv/core/desks/draft/tables";
import { listNames, type PrintedName } from "@cv/core/lib/names";
import { T } from "~/ui/bits";
import { useGrounds } from "~/ui/theme";
import { Gain, Heads, Line, Nobody, ROW, SUM, Value, Who, catNums, layOut, type Lay, type Num } from "./cells";
import type { Seam } from "../week/seam";
import type { Slide } from "./seam";

const POINTS: Num[] = [
  { key: "pick", label: "PICK", width: 42 },
  { key: "gp", label: "GP", width: 36 },
];
const FPTS: Num = { key: "fpts", label: "FPTS", width: 54, size: 17, strong: true };
/** Once the draft is over: what each pick was worth over the one that was due there. */
const OVER: Num[] = [
  { key: "pick", label: "PICK", width: 42 },
  { key: "fpts", label: "FPTS", width: 46 },
];
const GAIN: Num = { key: "gain", label: "±", width: 54, size: 17, strong: true };
const CAT_GAIN: Num = { key: "gain", label: "±", width: 38, size: 12.5, strong: true };

interface RosterProps {
  spots: readonly RosterSpot[];
  cats: readonly CatColumn[];
  /** In a category league: your place in each among the seats, by its key. */
  ranks: ReadonlyMap<string, number | null> | null;
  /** The draft is over: its total is what your picks gained. */
  gained: string | null;
  over: boolean;
  seam: Seam;
  slide: Slide;
  onMan: (man: RosterMan) => void;
  bottom: number;
}

/** Your roster, every slot of it: who is in it, and what they come to. */
export function Roster({ spots, cats, ranks, gained, over, seam, slide, onMan, bottom }: RosterProps) {
  const { page, you } = useGrounds();
  const { width } = seam;
  const lay = useMemo(() => {
    if (cats.length) return layOut(width, catNums(cats, spots.map((s) => s.man?.categories ?? null)), over ? CAT_GAIN : null, true);
    return over ? layOut(width, OVER, GAIN, false) : layOut(width, POINTS, FPTS, false);
  }, [cats, spots, over, width]);
  const starters = spots.filter((s) => !s.bench);
  const bench = spots.filter((s) => s.bench);
  const total = over ? gained : cats.length ? null : valueSay(startersTotal(spots));
  const some = spots.some((s) => s.man);
  const names = useMemo(() => new Map(listNames(spots.map((s) => s.man?.name ?? "")).map((print, i) => [spots[i]!.key, print])), [spots]);
  const list = (of: readonly RosterSpot[]) => of.map((spot) => <Spot key={spot.key} spot={spot} print={names.get(spot.key)!} lay={lay} cats={cats} over={over} slide={slide} onMan={onMan} />);
  const sum = cats.length && !over ? "Your rank" : "Total";
  // Your place in a category stands under its name; what the draft gained you, at the end
  const said = cats.length && ranks ? cats.map((col) => `${col.label} ${ranks.get(col.key) ?? "none yet"}`).join(", ") : total;
  // What the draft gained you counts your bench too, so there it stands under all of them
  const bar = (
    <View accessible accessibilityLabel={`${sum}, ${some ? said : "nobody yet"}`} style={{ height: SUM, backgroundColor: you.bg, overflow: "hidden" }}>
      <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, right: lay.edge, flexDirection: "row", alignItems: "center" }, slide.trail]}>
        {cats.length
          ? cats.map((col, i) => {
              const n = lay.nums[i]!;
              const rank = ranks?.get(col.key);
              return <View key={col.key} style={{ width: n.width, alignItems: "flex-end" }}><Value n={{ ...n, size: 13, strong: true }} ground={you} ink={you.ink}>{some && rank != null ? String(rank) : "-"}</Value></View>;
            })
          : null}
        {total != null ? <View style={{ width: cats.length ? lay.last?.width : undefined, alignItems: "flex-end" }}><Value n={{ key: "", label: "", width: 0, size: cats.length ? 12.5 : 17, strong: true }} ground={you} ink={you.ink}>{some ? total : "-"}</Value></View> : null}
      </Animated.View>
      <View style={{ position: "absolute", left: 10, top: 0, bottom: 0, justifyContent: "center" }}>
        <T size={14} face="semi" lines={1} grows={1.05} style={{ color: you.ink }}>{sum}</T>
      </View>
    </View>
  );
  return (
    <>
      <Heads lay={lay} trail={slide.trail}><T size={11.5} face="semi" lines={1} grows={1} style={{ color: page.ink2 }}>Slot</T></Heads>
      <ScrollView testID="roster" contentContainerStyle={{ paddingBottom: bottom }}>
        {list(starters)}
        {over ? null : bar}
        {list(bench)}
        {over ? bar : null}
      </ScrollView>
    </>
  );
}

const Spot = memo(function Spot({ spot, print, lay, cats, over, slide, onMan }: { spot: RosterSpot; print: PrintedName; lay: Lay; cats: readonly CatColumn[]; over: boolean; slide: Slide; onMan: (man: RosterMan) => void }) {
  const { page, you } = useGrounds();
  const { man, slot, bench, trying } = spot;
  const pick = man?.pick != null ? `#${man.pick}` : null;
  const box = (row: ReactNode) => <View style={{ height: ROW, borderBottomWidth: 1, borderColor: page.line }}>{row}</View>;
  if (!man) {
    return box(
      <View accessible accessibilityLabel={`${slot}, open`}>
        <Line lay={lay} high={ROW - 1} bg={page.bg} trail={slide.trail} who={<Nobody lay={lay} slot={slot} soft={bench} ground={page} />} num={(n) => (n === lay.last ? <Value n={n} ground={page} faint>-</Value> : null)} />
      </View>
    );
  }
  const value = (n: Num) => {
    if (n.key === "pick") return pick ?? "-";
    if (n.key === "gp") return man.games != null ? String(man.games) : "-";
    if (n.key === "fpts") return valueSay(man.value);
    if (n.key === "gain") return man.gain != null ? signed(man.gain) : "-";
    return catSay(man.categories, cats.find((col) => col.key === n.key)!);
  };
  const ink = (n: Num) => (n.key !== "gain" || man.gain == null || Math.abs(man.gain) < 0.05 ? undefined : man.gain > 0 ? "up" : "down");
  const sub = trying ? "Not drafted" : [cats.length > 0 && pick, man.team, man.keeper && "keeper"].filter(Boolean).join(" · ");
  const label = [slot, man.name, man.team, trying ? "not drafted, only tried here" : pick && `pick ${man.pick}`, ...lay.nums.filter((n) => n.key !== "pick").map((n) => `${n.label} ${value(n)}`), lay.last && `${lay.last.key === "gain" ? "gained" : "fantasy points"} ${value(lay.last)}`].filter(Boolean).join(", ");
  return box(
    <Pressable accessible accessibilityRole="button" accessibilityLabel={label} disabled={trying} onPress={() => onMan(man)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Line
        lay={lay}
        high={ROW - 1}
        bg={page.bg}
        trail={slide.trail}
        who={<Who lay={lay} slot={slot} soft={bench} on={trying} id={man.id} name={man.name} print={print} sub={sub} ground={page} />}
        num={(n) => <Gain n={n} tone={ink(n)}>{value(n)}</Gain>}
      />
      {trying ? <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: you.bg }} /> : null}
    </Pressable>
  );
});
