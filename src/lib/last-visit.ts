import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { TeamsOverviewData } from "@cv/core/types/team-overview";

/**
 * What Home last showed, kept in this browser. The next visit opens on it, with its time, while the
 * teams are read again (`useTeamsOverview.ts`): that read takes about two seconds, and Home has nothing
 * else to draw until it is back. It goes when its viewer does: at sign-out, for another account, and when
 * a guest forgets their league.
 */
export interface LastVisit {
  /** Whose numbers these are, as `useViewer` names them: Clerk's user id, or `guest:<team id>`. */
  viewer: string;
  data: TeamsOverviewData;
}

interface LastVisitStore {
  last: LastVisit | null;
  keep: (viewer: string, data: TeamsOverviewData) => void;
  forget: () => void;
}

/** A convenience only: with storage blocked or full nothing is kept, and Home opens as it did before. */
const storage = createJSONStorage(() => {
  const local = window.localStorage;
  return {
    getItem: (name) => local.getItem(name),
    setItem: (name, value) => {
      try {
        local.setItem(name, value);
      } catch {
        // Full: an older copy left behind would only be older still
        local.removeItem(name);
      }
    },
    removeItem: (name) => local.removeItem(name),
  };
});

export const useLastVisit = create<LastVisitStore>()(
  persist(
    (set) => ({
      last: null,
      keep: (viewer, data) => set({ last: { viewer, data } }),
      forget: () => set({ last: null }),
    }),
    { name: "last-visit", version: 0, storage, partialize: ({ last }) => ({ last }) }
  )
);

/** Older than this, too much of it is about games long over and maybe another opponent: Home waits for the read instead. */
const KEPT_FOR = 48 * 3_600_000;

/** Who is looking, as far as the page knows yet. */
export interface Looking {
  /** Clerk has answered: `viewer` is who it is, or null for nobody. */
  isLoaded: boolean;
  viewer: string | null | undefined;
  /** Until it has, the guest this browser is, if it is one... */
  guest: string | null;
  /** ...and whether Clerk's cookie says that somebody is signed in (`hasSessionHint`). */
  sessionHint: boolean;
}

/**
 * The last visit's numbers for whoever is looking now, or null. Clerk takes about half a second to say who
 * that is. Until then its cookie answers for it: sign-out sets it to 0 in every tab, so once somebody has
 * signed out, nothing of theirs is drawn while Clerk loads.
 */
export function lastVisitFor(last: LastVisit | null, looking: Looking, now: number): LastVisit | null {
  // An account with no teams has nothing worth opening on, and may have its first by now
  if (!last?.data.teams?.length) return null;
  // Not `age >= KEPT_FOR`: a time that can't be read is no time to show
  if (!(now - Date.parse(last.data.as_of) < KEPT_FOR)) return null;
  if (looking.isLoaded) return last.viewer === looking.viewer ? last : null;
  if (looking.sessionHint) return isGuest(last) ? null : last;
  return last.viewer === looking.guest ? last : null;
}

export const isGuest = (last: LastVisit): boolean => last.viewer.startsWith("guest:");

/** In a tab left alone, numbers older than this are worth saying so while they are read again. Home reads them every five minutes at the slowest. */
const OLD = 10 * 60_000;

export const isOld = (data: TeamsOverviewData, now: number): boolean => now - Date.parse(data.as_of) > OLD;
