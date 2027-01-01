import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useIsFocused } from "expo-router";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** A clock for your picks in a mock, in seconds; 0 is none. */
export const CLOCKS = [0, 30, 60, 90] as const;
export const USUAL = 60;

/**
 * The clock of each mock that was started on this phone, by its number. It is the phone's own: a mock that was started
 * on the website has none here, so that looking into it never drafts anybody.
 */
export const useClocks = create<{ of: Record<string, number> }>()(
  persist((): { of: Record<string, number> } => ({ of: {} }), { name: "cv.app.draft-clocks", storage: createJSONStorage(() => localStorage) })
);
export const setClock = (session: number, seconds: number) => useClocks.setState(({ of }) => ({ of: { ...of, [session]: seconds } }));

/** The screen is the one looked at: on top, with the app open. */
export function useSeen(): boolean {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const on = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => on.remove();
  }, []);
  return focused && active;
}

export const clockSay = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
