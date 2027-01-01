import { ActivityIndicator, Pressable, View } from "react-native";
import { change, foundGains } from "@cv/core/desks/team/season";
import { printedName } from "@cv/core/lib/names";
import type { FoundTrade, MovePlayer } from "@cv/core/types/team-desk";
import { Bust, Icon, T } from "~/ui/bits";
import { useGrounds, useTheme, type Ground } from "~/ui/theme";

const TRADE = 48;
/** What is beside a trade's faces has less room with two of them. */
const FACE = 32;

interface TradesProps {
  trades: readonly FoundTrade[];
  /** What their gains are spread over, and what that makes of them. */
  over: number;
  unit: string;
  /** Whose they are, where only one team's are asked for. */
  partner: string | null;
  width: number;
  /** In place of the list: why there is none. */
  none: string | null;
  loading: boolean;
  onTry: (t: FoundTrade) => void;
}

/** The trades both teams gain from: what you give on your half of a row, what you get on theirs. A touch tries one on. */
export function Trades({ trades, over, unit, partner, width, none, loading, onTry }: TradesProps) {
  const { page } = useGrounds();
  return (
    <View style={{ width, backgroundColor: page.bg }}>
      <View style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: page.line }}>
        <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={14} face="semi" lines={1} grows={1.15} fits={0.8} style={{ color: page.ink }}>{partner ? `Trades you and ${partner} gain from` : "Trades you both gain from"}</T></View>
        <T size={12} lines={1} grows={1.1} style={{ color: page.ink2 }}>points {unit}</T>
      </View>
      {trades.map((t, i) => <Trade key={`${t.partner_league_team_id}-${[...t.give, ...t.get].map((p) => p.espn_id ?? p.name).join("-")}-${i}`} trade={t} over={over} unit={unit} width={width} onPress={() => onTry(t)} />)}
      {trades.length ? null : loading ? (
        <ActivityIndicator color={page.ink2} accessibilityLabel="Looking for trades" style={{ paddingVertical: 28 }} />
      ) : none ? (
        <T size={14} style={{ color: page.ink2, paddingHorizontal: 12, paddingVertical: 14, lineHeight: 20 }}>{none}</T>
      ) : null}
    </View>
  );
}

const named = (players: readonly MovePlayer[]) => players.map((p) => printedName(p.name)[players.length > 1 ? "last" : "short"]).join(" + ");

function Trade({ trade: t, over, unit, width, onPress }: Pick<TradesProps, "over" | "unit" | "width"> & { trade: FoundTrade; onPress: () => void }) {
  const { page, theirs } = useGrounds();
  const { c } = useTheme();
  const { you, them } = foundGains(t, over);
  const full = (players: readonly MovePlayer[]) => players.map((p) => p.name).join(" and ");
  const side = (players: readonly MovePlayer[], who: string, gain: number, g: Ground, right: boolean) => (
    <View style={{ width: width / 2, height: TRADE, flexDirection: right ? "row-reverse" : "row", alignItems: "flex-end", backgroundColor: right ? g.bg : undefined, borderBottomWidth: 1, borderColor: g.line, paddingHorizontal: 2 }}>
      <View style={{ width: FACE + (players.length > 1 ? 22 : 0), height: TRADE - 5, flexDirection: right ? "row-reverse" : "row" }}>
        {players.slice(0, 2).map((p, i) => <View key={p.espn_id ?? p.name} style={{ position: "absolute", bottom: 0, [right ? "right" : "left"]: i * 22 }}><Bust id={p.player_id} name={p.name} width={FACE} height={TRADE - 12} /></View>)}
      </View>
      <View style={{ flex: 1, height: TRADE - 1, justifyContent: "center", gap: 2, [right ? "marginRight" : "marginLeft"]: 5, [right ? "marginLeft" : "marginRight"]: 17 }}>
        <T size={13.5} face="semi" lines={1} grows={1.05} fits={0.75} style={{ letterSpacing: -0.3, color: g.ink, textAlign: right ? "right" : "left" }}>{named(players)}</T>
        <T size={11.5} lines={1} grows={1.05} fits={0.8} style={{ color: g.ink2, textAlign: right ? "right" : "left" }}>{who} <T size={11.5} face="semi" grows={1.05} ink="up">{change(gain)}</T></T>
      </View>
    </View>
  );
  return (
    <Pressable accessible accessibilityRole="button" accessibilityLabel={`${full(t.give)} for ${full(t.get)} of ${t.partner_name}: you ${change(you)}, they ${change(them)} ${unit}`} accessibilityHint="Tries the trade" onPress={onPress} style={({ pressed }) => ({ width, height: TRADE, flexDirection: "row", opacity: pressed ? 0.6 : 1 })}>
      {side(t.give, "you", you, page, false)}
      {side(t.get, t.partner_name, them, theirs, true)}
      <View pointerEvents="none" style={{ position: "absolute", left: width / 2 - 13, top: (TRADE - 22) / 2, width: 26, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, borderWidth: 1, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
        <Icon name="arrow.left.arrow.right" size={12} color={c.slotInk} />
      </View>
    </Pressable>
  );
}
