import { useState } from "react";
import { ActivityIndicator, Pressable, View, useWindowDimensions } from "react-native";
import type { Basket } from "@cv/core/desks/scout/game";
import { useBaskets, type OpenGame } from "@cv/core/desks/scout/model";
import { nickOf } from "@cv/core/desks/scout/slate";
import { Btn, Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { toPlayer } from "./go";
import { MOST, POINT, ROW, useScale, useStrong } from "./parts";
import type { Between } from "./Sides";

/** This many baskets are drawn before the rest is asked for. */
const FIRST = 20;
/** The score after a basket, between the two sides. */
const SCORE = 66;

/** The baskets, newest first: each on the side of who made it, with the score it left on the line between the two and the lead as a bar out of it. */
export function usePlays(open: OpenGame, today: string): Between {
  const [all, setAll] = useState(false);
  const { c } = useTheme();
  const k = useScale();
  const { baskets, failed } = useBaskets(open, today);
  const { game } = open;
  const rows = all ? baskets : baskets?.slice(0, FIRST);
  const say = failed ? "The plays could not be read." : baskets && !baskets.length ? "No plays of this game yet." : null;
  const half = (side: 0 | 1) => rows && <Made baskets={rows} side={side} live={game.state === "live"} />;
  return {
    halves: [half(0), half(1)],
    line: (
      <View>
        {rows?.map(({ key, score, clock }) => (
          <View key={key} style={{ height: 34, marginTop: 3, marginBottom: ROW - 37, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, borderWidth: 1, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
            <T size={12.5} face="monoSemi" lines={1} grows={1} ink="slotInk" style={{ letterSpacing: -0.7 }}>{`${score[0]}–${score[1]}`}</T>
            <T size={10.5} face="monoMed" lines={1} grows={1} ink="slotInk" style={{ letterSpacing: -0.4, opacity: 0.75 }}>{clock}</T>
          </View>
        ))}
      </View>
    ),
    wide: SCORE * k,
    over: say ? (
      <View style={{ height: 88, alignItems: "center", justifyContent: "center" }}><T size={14} ink="text2">{say}</T></View>
    ) : !rows ? (
      <ActivityIndicator accessibilityLabel="Reading the plays" style={{ paddingVertical: 50 }} />
    ) : (
      <View>
        {rows.map((b) => <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={`${b.name.short}, ${b.say}, ${b.clock}, ${nickOf(game.away)} ${b.score[0]}, ${nickOf(game.home)} ${b.score[1]}`} onPress={() => toPlayer(b.id)} style={({ pressed }) => ({ height: ROW, backgroundColor: pressed ? alpha(c.text, 0.08) : undefined })} />)}
        {baskets && rows.length < baskets.length ? <View style={{ alignItems: "center", paddingVertical: 10 }}><Btn onPress={() => setAll(true)}>{`Show all ${baskets.length}`}</Btn></View> : null}
      </View>
    ),
  };
}

/** One side's half: who of it made each basket, and behind him the lead while it is his team's. */
function Made({ baskets, side, live }: { baskets: readonly Basket[]; side: 0 | 1; live: boolean }) {
  const { page } = useGrounds();
  const strong = useStrong();
  const { width } = useWindowDimensions();
  const k = useScale();
  return (
    <View>
      {baskets.map((b, i) => {
        const lead = (b.score[0] - b.score[1]) * (side ? -1 : 1);
        return (
          <View key={b.key} style={{ height: ROW, borderBottomWidth: 1, borderColor: page.line }}>
            {lead > 0 ? <View style={{ position: "absolute", top: 0, bottom: 0, [side ? "left" : "right"]: 0, width: ((SCORE - 6) / 2 + Math.min(MOST, lead * POINT)) * k, backgroundColor: live && i === 0 ? strong.live : strong.done }} /> : null}
            {b.side === side ? (
              <View style={{ width: (width - SCORE * k) / 2, height: ROW - 1, alignSelf: side ? "flex-end" : "flex-start", flexDirection: side ? "row-reverse" : "row", alignItems: "center", paddingHorizontal: 4 }}>
                <View style={{ height: ROW - 1, justifyContent: "flex-end" }}><Bust id={b.id} name={b.name.short} width={33 * k} height={ROW - 4} /></View>
                <View style={{ flex: 1, paddingHorizontal: 5, gap: 1, alignItems: side ? "flex-end" : "flex-start" }}>
                  <Name of={b.name} right={side === 1} size={13.5} face="semi" grows={1.05} fits={0.76} style={{ letterSpacing: -0.3, color: page.ink }} />
                  <T size={11} lines={1} grows={1.05} fits={0.7} style={{ color: page.ink2 }}>{b.say}</T>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
