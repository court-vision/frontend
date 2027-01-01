import { Stack } from "expo-router";
import { useStackLook } from "~/ui/stack";

export default function HomeStack() {
  return (
    <Stack screenOptions={useStackLook()}>
      <Stack.Screen name="index" options={{ headerShown: false, title: "Home" }} />
      <Stack.Screen name="[team]" options={{ title: "" }} />
      <Stack.Screen name="draft" options={{ headerShown: false }} />
    </Stack>
  );
}
