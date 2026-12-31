import { useEffect } from "react";
import { Appearance, useColorScheme } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_LIGHT, isDeskTheme, themePair, type DeskThemeId } from "@cv/core/desks/desk/themes";

export type LookMode = "system" | "light" | "dark";
interface Look {
  /** Which side of the pair: the phone's own, or always one of them. */
  mode: LookMode;
  /** The pair, by its light theme. */
  light: DeskThemeId;
}

/** How the app looks, kept on the phone: one of the website's theme pairs, and which side of it. */
export const useLook = create<Look>()(
  persist((): Look => ({ mode: "system", light: DEFAULT_LIGHT }), {
    name: "cv.app.look",
    storage: createJSONStorage(() => localStorage),
    // A theme that no longer exists falls back to the default
    merge: (kept, now) => {
      const { mode, light } = (kept ?? {}) as Partial<Look>;
      return { mode: mode === "light" || mode === "dark" ? mode : now.mode, light: isDeskTheme(light) ? light : now.light };
    },
  })
);

/** The theme on screen. What iOS draws (the tab bar, the keyboard) is put on the same side. */
export function useLookTheme(): DeskThemeId {
  const { mode, light } = useLook();
  const system = useColorScheme();
  useEffect(() => Appearance.setColorScheme(mode === "system" ? "unspecified" : mode), [mode]);
  return (mode === "system" ? system : mode) === "light" ? light : themePair(light);
}
