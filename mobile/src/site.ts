import { Linking } from "react-native";
import { toast } from "@cv/core/platform/toast";

/** The website, where signing in happens and where the desks the app doesn't have yet are. */
export const SITE = (process.env.EXPO_PUBLIC_SITE ?? "").replace(/\/+$/, "") || "https://www.courtvision.dev";

/** Opens a page of the website in the browser, which is signed in there since the app's own sign-in. */
export const openOnSite = (path: string) => void Linking.openURL(`${SITE}${path}`).catch(() => toast.error("The browser didn't open."));
