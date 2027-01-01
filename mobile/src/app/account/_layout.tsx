import { Stack } from "expo-router";
import { useStackLook } from "~/ui/stack";

/** Account and the pages under it, on the sheet that comes up over the desk it was opened from. */
export default function AccountStack() {
  return (
    <Stack screenOptions={useStackLook()}>
      <Stack.Screen name="index" options={{ headerShown: false, title: "Account" }} />
      <Stack.Screen name="early" options={{ title: "How early" }} />
      <Stack.Screen name="dime" options={{ title: "Dime" }} />
      <Stack.Screen name="appearance" options={{ title: "Appearance" }} />
      <Stack.Screen name="devices" options={{ title: "Signed-in devices" }} />
    </Stack>
  );
}
