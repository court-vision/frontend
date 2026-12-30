import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { forgetGuest as deleteGuest } from "@/lib/generated/calls";
import { useUIStore } from "@/stores/useUIStore";

/**
 * A guest: somebody looking at their own public ESPN league without an account. The API keeps their
 * team like anybody's and hands this browser a key to read it with (backend services/guests.py).
 * `useViewer` (src/lib/viewer.ts) sends the key where a signed-in user's token would go.
 */
export interface Guest {
  token: string;
  /** Their team as Court Vision keeps it. */
  teamId: number;
}

/** Who a guest is to whatever tells viewers apart: the caches here, and what Home keeps between visits. */
export const guestViewer = (guest: Guest): string => `guest:${guest.teamId}`;

interface GuestStore {
  guest: Guest | null;
  setGuest: (guest: Guest | null) => void;
}

const KEPT_AS = "guest";

/** The guest this browser is, kept between visits. */
export const useGuest = create<GuestStore>()(
  persist((set) => ({ guest: null, setGuest: (guest) => set({ guest }) }), {
    name: KEPT_AS,
    version: 0,
    partialize: ({ guest }) => ({ guest }),
  })
);

/** The team list and the overview under it: asked under one key whoever asks, so a new viewer starts without the last one's. */
const TEAM_LISTS = ["teams", "list"];

/** From now on this browser reads as `guest`. */
export function beGuest(queryClient: QueryClient, guest: Guest): void {
  queryClient.removeQueries({ queryKey: TEAM_LISTS });
  useUIStore.getState().setSelectedTeam(guest.teamId);
  useGuest.getState().setGuest(guest);
}

/**
 * This browser is no guest any more. Returns the guest it was, or null when it was none. With `key`, only
 * the guest who holds it: a read the last guest left behind says nothing about the one here now.
 */
export function endGuest(queryClient: QueryClient, key?: string | null): Guest | null {
  const { guest, setGuest } = useGuest.getState();
  if (!guest || (key && guest.token !== key)) return null;
  setGuest(null);
  if (useUIStore.getState().selectedTeam === guest.teamId) useUIStore.getState().setSelectedTeam(null);
  // Removed, not read again: whoever still shows them would ask with the key that just ended.
  queryClient.removeQueries({ queryKey: TEAM_LISTS });
  return guest;
}

/**
 * Every tab of a browser is one guest: a league opened or forgotten in another tab is opened or forgotten
 * here too, or this tab would go on with a key that ended and save it over the new one. Returns how to stop.
 */
export function followGuest(queryClient: QueryClient): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== KEPT_AS) return;
    const before = useGuest.getState().guest;
    void useGuest.persist.rehydrate();
    const { guest } = useGuest.getState();
    if (guest?.token === before?.token) return;
    queryClient.removeQueries({ queryKey: TEAM_LISTS });
    const { selectedTeam, setSelectedTeam } = useUIStore.getState();
    if (guest) setSelectedTeam(guest.teamId);
    else if (selectedTeam === before?.teamId) setSelectedTeam(null);
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

/**
 * End the guest here and delete what the API keeps for them. If that call fails, the key is gone from
 * this browser all the same, and the API deletes a guest nobody has used for 14 days by itself.
 * `signedIn` says that they end because they signed in, which the API counts.
 */
export async function forgetGuest(queryClient: QueryClient, { signedIn = false } = {}): Promise<void> {
  const guest = endGuest(queryClient);
  if (!guest) return;
  await deleteGuest({ getToken: async () => guest.token, query: { signed_in: signedIn } }, null).catch(() => {});
}
