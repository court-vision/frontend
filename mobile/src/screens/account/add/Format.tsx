import { View } from "react-native";
import { T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

/** A league's format in a chip: PTS, CAT. Its place stays when ESPN doesn't say. */
export function Format({ children, soft }: { children: string | null; soft?: boolean }) {
  const { c } = useTheme();
  if (!children) return <View style={{ width: 42 }} />;
  return (
    <View style={{ width: 42, height: 24, alignItems: "center", justifyContent: "center", borderRadius: 5 * c.round, borderWidth: 1, borderStyle: soft ? "dashed" : "solid", borderColor: soft ? c.text3 : c.slotLine, backgroundColor: soft ? "transparent" : c.slotBg }}>
      <T size={11} face="monoMed" ink={soft ? "text2" : "slotInk"} grows={1}>{children}</T>
    </View>
  );
}
