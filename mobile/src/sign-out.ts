import { Alert } from "react-native";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { signOut } from "./session";

/** Asks first, then signs this phone out. `onLeave`: it was said yes to. */
export function askToSignOut(client: QueryClient, onLeave?: () => void) {
  const leave = async () => {
    onLeave?.();
    if (!(await signOut(client))) toast.warning("Signed out here", { description: "The server couldn't be told. Sign this phone out on the website's Account page too." });
  };
  Alert.alert("Sign out of this iPhone?", undefined, [
    { text: "Cancel", style: "cancel" },
    { text: "Sign out", style: "destructive", onPress: () => void leave() },
  ]);
}
