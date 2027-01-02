import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ofDemo, stillAway, type Dismissed } from "@cv/core/desks/home/dismissed";

/** The suggested moves put away from Home, kept on the phone until its person signs out. Those of the sample teams are back with the next start. */
export const useDismissed = create<{ of: Dismissed }>()(
  persist((): { of: Dismissed } => ({ of: {} }), {
    name: "cv.app.dismissed",
    storage: createJSONStorage(() => localStorage),
    partialize: ({ of }) => ({ of: Object.fromEntries(Object.entries(of).filter(([key]) => !ofDemo(key))) }),
  })
);

export const dismiss = (key: string, now: number) => useDismissed.setState(({ of }) => ({ of: { ...stillAway(of, now), [key]: now } }));
export const bringBack = (key: string) => useDismissed.setState(({ of }) => ({ of: Object.fromEntries(Object.entries(of).filter(([k]) => k !== key)) }));
export const forgetDismissed = () => useDismissed.setState({ of: {} });
