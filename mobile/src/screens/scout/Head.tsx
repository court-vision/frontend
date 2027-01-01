import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCOUT_DESK } from "@cv/core/desks/desk/routes";
import { Icon } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

/** The top of a page over the slate: the way back, a picture, and who or what it is. */
export function Head({ picture, children }: { picture: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  return (
    <View style={{ paddingTop: top, backgroundColor: c.bg }}>
      <View style={{ height: 70, flexDirection: "row", alignItems: "center" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={6} onPress={() => (router.canGoBack() ? router.back() : router.replace(SCOUT_DESK as Href))} style={({ pressed }) => ({ width: 44, height: 56, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
          <Icon name="chevron.left" size={21} ink="text" />
        </Pressable>
        {picture}
        <View style={{ flex: 1, paddingLeft: 9, paddingRight: 12, gap: 2 }}>{children}</View>
      </View>
    </View>
  );
}
