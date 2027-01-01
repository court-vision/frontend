import { Stack } from "expo-router";
import { useTheme } from "~/ui/theme";

/** A page opened from another tab has Scout's own first page under it. */
export const unstable_settings = { anchor: "index" };

/** Its pages draw their own tops, with the way back in them. */
export default function ScoutStack() {
  const { c, dark } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, statusBarStyle: dark ? "light" : "dark" }} />;
}
