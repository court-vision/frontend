import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { scoutPlayerHref } from "@cv/core/desks/desk/routes";
import { useSport } from "@cv/core/desks/desk/useSport";
import { SAID, SIGN } from "@cv/core/desks/home/say";
import { rowEnd, rowFacts, type MoveRow } from "@cv/core/lib/home-moves";
import { Face, T } from "./bits";
import { useTheme } from "./theme";

const INK = { in: "up", out: "down", slot: "text3" } as const;

interface MoveRowsProps {
  rows: MoveRow[];
  /** The team's lineup day: the tips are ET wall times on it, printed in the phone's zone. */
  date: string | null | undefined;
  tz: string;
  /** Rows beyond this many are counted on the last one shown. */
  max?: number;
  /** A player's row opens him on Scout. Off inside a card, which is one control. */
  linked?: boolean;
}

/** A move as a diff of its players: who comes in (+), who goes out (−), and who only changes slot (~). */
export function MoveRows({ rows, date, tz, max = rows.length, linked = true }: MoveRowsProps) {
  const { c } = useTheme();
  const { words, does } = useSport();
  const shown = rows.slice(0, max);
  const hidden = rows.length - shown.length;
  const mixed = rows.some((r) => r.tone !== "slot");
  return shown.map((row, i) => {
    const facts = rowFacts(row, words, date, tz);
    const end = rowEnd(row);
    const quiet = row.tone === "slot" && mixed;
    const opens = linked && row.nbaId != null && does.scout;
    return (
      <Pressable
        key={row.key}
        disabled={!opens}
        accessible={linked}
        accessibilityRole={opens ? "link" : undefined}
        accessibilityLabel={[`${SAID[row.tone]}: ${row.name}`, ...facts, row.from && row.to ? `${row.from} to ${row.to}` : row.value].filter(Boolean).join(", ")}
        onPress={() => router.navigate(scoutPlayerHref(row.nbaId!) as Href)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 9, minHeight: linked ? 44 : 32, opacity: pressed ? 0.6 : quiet ? 0.65 : 1, backgroundColor: "transparent" })}
      >
        <T size={15} face="monoMed" ink={INK[row.tone]} style={{ width: 11, textAlign: "center" }}>{SIGN[row.tone]}</T>
        <Face id={row.nbaId} name={row.name} size={linked ? 34 : 26} />
        <View style={linked ? { flex: 1, gap: 1 } : { flex: 1, flexDirection: "row", alignItems: "baseline", gap: 6 }}>
          <T size={14.5} face="medium" lines={1} style={{ flexShrink: linked ? 1 : 0, maxWidth: linked ? undefined : "75%", color: quiet ? c.text2 : c.text }}>{row.name}</T>
          {facts.length ? <T size={12} ink="text2" lines={1} style={{ flexShrink: 1 }}>{facts.join(" · ")}</T> : null}
        </View>
        {hidden > 0 && i === shown.length - 1 ? <T size={12} ink="text3">{hidden} more</T> : null}
        {end ? <T size={12.5} face="mono" ink="text2">{end}</T> : null}
      </Pressable>
    );
  });
}
