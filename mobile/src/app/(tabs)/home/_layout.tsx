import { Stack } from "expo-router";
import { FACE, useTheme } from "~/ui/theme";

export default function HomeStack() {
  const { c, dark } = useTheme();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: c.bg },
        statusBarStyle: dark ? "light" : "dark",
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: FACE.semi, color: c.text },
        headerStyle: { backgroundColor: c.bg },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: "Home" }} />
      <Stack.Screen name="[team]" options={{ title: "" }} />
      <Stack.Screen name="draft" options={{ headerShown: false }} />
    </Stack>
  );
}
