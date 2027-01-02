import { Pressable, ScrollView, View } from "react-native";
import { nickOf } from "@cv/core/desks/scout/slate";
import { printedName } from "@cv/core/lib/names";
import { forgetRecent, openedKey, type Opened } from "~/recent";
import { Bar } from "~/screens/scout/parts";
import { Face, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { useGrounds, useTheme } from "~/ui/theme";

const SIZE = 54;

/** Who was opened from here last, side by side. */
export function Recent({ of, onOpen }: { of: readonly Opened[]; onOpen: (o: Opened) => void }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  return (
    <View>
      <Bar
        title="Recent"
        aside={
          <Pressable accessibilityRole="button" accessibilityLabel="Clear recent" hitSlop={{ top: 12, bottom: 12, left: 16, right: 12 }} onPress={forgetRecent} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
            <T size={11.5} face="medium" lines={1} grows={1.1} style={{ color: page.ink2 }}>Clear</T>
          </Pressable>
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ borderBottomWidth: 1, borderColor: page.line }} contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 10 }}>
        {of.map((o) => (
          <Pressable key={openedKey(o)} accessibilityRole="button" accessibilityLabel={`${o.kind === "player" ? o.name : nickOf(o.team)}, recent`} onPress={() => onOpen(o)} style={({ pressed }) => ({ width: 74, alignItems: "center", gap: 6, opacity: pressed ? 0.55 : 1 })}>
            {o.kind === "player" ? (
              <Face id={o.id} name={o.name} size={SIZE} />
            ) : (
              <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center", backgroundColor: c.surface2 }}><Logo team={o.team} size={36} /></View>
            )}
            <T size={11.5} face="medium" lines={1} grows={1.1} fits={0.8} style={{ maxWidth: 70 }}>{o.kind === "player" ? printedName(o.name).last : nickOf(o.team)}</T>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
