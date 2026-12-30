import { Redirect } from "expo-router";
import { useAuth } from "@cv/core/platform/auth";
import { HOME_DESK } from "@cv/core/desks/desk/routes";
import { useDemo } from "~/demo";

/** The app's way in: Home, or the sign-in. */
export default function Index() {
  const { isSignedIn } = useAuth();
  const demo = useDemo((s) => s.on);
  return <Redirect href={isSignedIn || demo ? HOME_DESK : "/sign-in"} />;
}
