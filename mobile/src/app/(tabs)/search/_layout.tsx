import { Stack } from "expo-router";
import { useStackLook } from "~/ui/stack";

/** What is found opens over the list, which Back returns to. */
export const unstable_settings = { anchor: "index" };

export default function SearchStack() {
  return (
    <Stack screenOptions={useStackLook()}>
      <Stack.Screen name="index" options={{ title: "Search" }} />
      <Stack.Screen name="player/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="team/[team]" options={{ headerShown: false }} />
    </Stack>
  );
}
