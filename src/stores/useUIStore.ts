import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UIStore {
  selectedTeam: number | null;
  setSelectedTeam: (teamId: number | null) => void;
}

/** The team the desks are on, kept between visits. */
export const useUIStore = create<UIStore>()(
  persist(
    (set) => ({
      selectedTeam: null,
      setSelectedTeam: (teamId) => set({ selectedTeam: teamId }),
    }),
    {
      name: "ui-store",
      // Browsers hold versions 0 to 2 of this store, each with the team in the same place.
      version: 2,
      migrate: (persisted) => (persisted ?? {}) as Pick<UIStore, "selectedTeam">,
      partialize: (state) => ({ selectedTeam: state.selectedTeam }),
    }
  )
);
