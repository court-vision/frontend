import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { windowGames } from "@/lib/statWindow";
import type { StatWindow } from "@/types/terminal";

interface StatWindowStore {
  window: StatWindow;
  setWindow: (window: StatWindow) => void;
}

const DEFAULT_WINDOW: StatWindow = "l10";

/**
 * The games the Week desk's stats cover: the season, or each player's last N. One choice for the
 * market's list and the stats pane beside it, remembered per browser.
 */
export const useStatWindow = create<StatWindowStore>()(
  persist(
    (set) => ({
      window: DEFAULT_WINDOW,
      setWindow: (window) => set({ window }),
    }),
    {
      name: "cv.week.stats",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ window: s.window }),
      merge: (saved, now) => {
        const window = (saved as Partial<StatWindowStore> | undefined)?.window;
        return { ...now, window: window === "season" || (typeof window === "string" && windowGames(window) != null) ? window : now.window };
      },
      // Rehydrated by the desk after mount: the server renders the default, and so must the first client render.
      skipHydration: true,
    }
  )
);
