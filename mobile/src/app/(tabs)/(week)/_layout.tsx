import { Stack } from "expo-router";
import { useTheme } from "~/ui/theme";

/** The season opened from another tab has the week under it. */
export const unstable_settings = { anchor: "week" };

/** A team's week, and over it the rest of its season. */
export default function WeekStack() {
  const { c, dark } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, statusBarStyle: dark ? "light" : "dark" }}>
      <Stack.Screen name="week" />
      {/* Its table is pulled sideways, so the way back starts at the screen's edge only */}
      <Stack.Screen name="team" options={{ fullScreenGestureEnabled: false }} />
    </Stack>
  );
}
