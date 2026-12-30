import { useQuery } from "@tanstack/react-query";
import { getPlayerStatus } from "@cv/core/lib/generated/calls";
import type { PlayerStatusData } from "@cv/core/types/player";

export const playerStatusKeys = {
  all: ["players", "status"] as const,
  byId: (playerId: number) => [...playerStatusKeys.all, playerId] as const,
};

export function usePlayerStatusQuery(playerId: number | null) {
  return useQuery<PlayerStatusData | null>({
    queryKey: playerStatusKeys.byId(playerId!),
    queryFn: () => getPlayerStatus.orNull({ path: { player_id: playerId! } }),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}
