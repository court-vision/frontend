import { ScrollView, View } from "react-native";
import { DESK_THEMES, themePair } from "@cv/core/desks/desk/themes";
import { useLook, type LookMode } from "~/look";
import { Label } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { THEMES } from "~/ui/themes.generated";
import { Choice } from "./parts";

export const MODES: readonly (readonly [LookMode, string])[] = [["system", "Automatic"], ["light", "Light"], ["dark", "Dark"]];
/** The website's colors, a light theme and its dark one, by the name of the two. */
export const PAIRS = DESK_THEMES.filter((t) => t.scheme === "light").map((t) => ({ id: t.id, title: t.id === "neutral-light" ? "Neutral" : `${t.label} and ${DESK_THEMES.find((d) => d.id === t.pair)!.label}` }));

/** Light or dark, and in which of the website's colors. */
export function AppearanceScreen() {
  const { c } = useTheme();
  const { mode, light } = useLook();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
      <Heading>Light or dark</Heading>
      {MODES.map(([to, word]) => <Choice key={to} title={word} on={mode === to} onPress={() => useLook.setState({ mode: to })} />)}
      <Heading>Colors</Heading>
      {PAIRS.map((t) => (
        <Choice
          key={t.id}
          title={t.title}
          on={t.id === light}
          lead={() => (
            <View style={{ flexDirection: "row" }}>
              <Swatch id={t.id} />
              <Swatch id={themePair(t.id)} over />
            </View>
          )}
          onPress={() => useLook.setState({ light: t.id })}
        />
      ))}
    </ScrollView>
  );
}

/** Over a list that is part of a page. */
export function Heading({ children }: { children: string }) {
  const { page } = useGrounds();
  return <View accessible accessibilityRole="header" style={{ paddingHorizontal: 16, paddingTop: 22, paddingBottom: 9, borderBottomWidth: 1, borderColor: page.line }}><Label>{children}</Label></View>;
}

/** A theme as a drop of its own colours: its ground, ringed, with its accent inside. */
function Swatch({ id, over }: { id: keyof typeof THEMES; over?: boolean }) {
  const { c } = useTheme();
  const of = THEMES[id];
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, marginLeft: over ? -8 : 0, alignItems: "center", justifyContent: "center", backgroundColor: of.bg, borderWidth: 1, borderColor: c.line2 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: of.accent }} />
    </View>
  );
}
