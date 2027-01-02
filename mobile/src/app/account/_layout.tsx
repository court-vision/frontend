import { Stack } from "expo-router";
import { useStackLook } from "~/ui/stack";

/** A page of it that is opened from a desk has Account under it, to go back to. */
export const unstable_settings = { anchor: "index" };

/** Account and the pages under it, on the sheet that comes up over the desk it was opened from. */
export default function AccountStack() {
  return (
    <Stack screenOptions={useStackLook()}>
      <Stack.Screen name="index" options={{ headerShown: false, title: "Account" }} />
      <Stack.Screen name="early" options={{ title: "How early" }} />
      <Stack.Screen name="dime" options={{ title: "Dime" }} />
      <Stack.Screen name="appearance" options={{ title: "Appearance" }} />
      <Stack.Screen name="devices" options={{ title: "Signed-in devices" }} />
      <Stack.Screen name="version" options={{ title: "Version" }} />
      <Stack.Screen name="add" options={{ title: "Add a team" }} />
      <Stack.Screen name="espn" options={{ title: "espn.com" }} />
      <Stack.Screen name="found" options={{ title: "Add a team" }} />
      <Stack.Screen name="league" options={{ title: "A public league" }} />
    </Stack>
  );
}
