import type { QueryClient } from "@tanstack/react-query";
import { KEPT_AS, TEAM_LISTS, useGuest } from "@cv/core/lib/guest";
import { useUIStore } from "@cv/core/stores/useUIStore";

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

