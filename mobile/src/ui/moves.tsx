import { Pressable, View } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { SAID, SIGN } from "@cv/core/desks/home/say";
import { rowEnd, rowFacts, type MoveRow } from "@cv/core/lib/home-moves";
import { openPlayer } from "~/player";
import { Face, T } from "./bits";
import { useTheme } from "./theme";

const INK = { in: "up", out: "down", slot: "text3" } as const;

interface MoveRowsProps {
  rows: MoveRow[];
  /** The team's lineup day: the tips are ET wall times on it, printed in the phone's zone. */
  date: string | null | undefined;
  tz: string;
}

/** A move as a diff of its players: who comes in (+), who goes out (−), and who only changes slot (~). Each opens in Scout. */
export function MoveRows({ rows, date, tz }: MoveRowsProps) {
  const { c } = useTheme();
  const { words, does } = useSport();
  const mixed = rows.some((r) => r.tone !== "slot");
  return rows.map((row) => {
    const facts = rowFacts(row, words, date, tz);
    const end = rowEnd(row);
    const quiet = row.tone === "slot" && mixed;
    const opens = row.nbaId != null && does.scout;
    return (
      <Pressable
        key={row.key}
        disabled={!opens}
        accessible
        accessibilityRole={opens ? "link" : undefined}
        accessibilityLabel={[`${SAID[row.tone]}: ${row.name}`, ...facts, row.from && row.to ? `${row.from} to ${row.to}` : row.value].filter(Boolean).join(", ")}
        onPress={() => openPlayer(row.nbaId!)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44, opacity: pressed ? 0.6 : quiet ? 0.65 : 1, backgroundColor: "transparent" })}
      >
        <T size={15} face="monoMed" ink={INK[row.tone]} style={{ width: 11, textAlign: "center" }}>{SIGN[row.tone]}</T>
        <Face id={row.nbaId} name={row.name} size={34} />
        <View style={{ flex: 1, gap: 1 }}>
          <T size={14.5} face="medium" lines={1} style={{ color: quiet ? c.text2 : c.text }}>{row.name}</T>
          {facts.length ? <T size={12} ink="text2" lines={1} style={{ flexShrink: 1 }}>{facts.join(" · ")}</T> : null}
        </View>
        {end ? <T size={12.5} face="mono" ink="text2">{end}</T> : null}
      </Pressable>
    );
  });
}
