import { useState } from "react";
import { Image, View } from "react-native";
import { T } from "./bits";
import { useTheme } from "./theme";

/** Where ESPN's own letters for a team aren't the league's. */
const ESPN: Record<string, string> = { GSW: "gs", NOP: "no", NYK: "ny", SAS: "sa", UTA: "utah", WAS: "wsh" };

/** An NBA team's logo, for a dark or a light ground; its letters where there is none. It says nothing to a screen reader: what it stands in does. */
export function Logo({ team, size }: { team: string; size: number }) {
  const { dark } = useTheme();
  const [failed, setFailed] = useState<string | null>(null);
  // The league's own are SVG, which an Image can't draw
  const src = `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/${dark ? "500-dark" : "500"}/${ESPN[team] ?? team.toLowerCase()}.png&w=200&h=200`;
  return (
    <View accessibilityElementsHidden pointerEvents="none" style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {failed === src ? <T size={size * 0.32} face="semi" ink="text2" grows={1}>{team}</T> : <Image alt="" source={{ uri: src }} onError={() => setFailed(src)} style={{ width: size, height: size }} resizeMode="contain" />}
    </View>
  );
}
