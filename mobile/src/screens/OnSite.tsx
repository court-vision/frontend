import { View } from "react-native";
import { deskHref } from "@cv/core/desks/desk/routes";
import { SPORTS } from "@cv/core/lib/sports";
import { useDemo } from "~/demo";
import { openOnSite } from "~/site";
import { Btn, T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

/** A desk the app doesn't have yet: what it is, and the way to it in the browser. */
export function OnSite({ desk, name, say }: { desk: string; name: string; say: string }) {
  const { c } = useTheme();
  const demo = useDemo((s) => s.on);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32, backgroundColor: c.bg }}>
      <T size={28} face="display">{name}</T>
      <T size={15} ink="text2" style={{ textAlign: "center", lineHeight: 22 }}>{say}</T>
      <View style={{ height: 6 }} />
      <Btn primary onPress={() => openOnSite(deskHref(desk, demo && SPORTS.nba.key))}>Open in the browser</Btn>
    </View>
  );
}
