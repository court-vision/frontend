import { FACE, useTheme } from "./theme";

/** How the system's own bar looks over a page that was opened from another: its title and the way back. */
export function useStackLook() {
  const { c, dark } = useTheme();
  return {
    contentStyle: { backgroundColor: c.bg },
    statusBarStyle: dark ? "light" : "dark",
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: FACE.semi, color: c.text },
    headerStyle: { backgroundColor: c.bg },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: "minimal",
  } as const;
}
