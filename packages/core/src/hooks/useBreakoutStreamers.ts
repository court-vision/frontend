import { useQuery } from "@tanstack/react-query";
import { getBreakoutStreamers } from "@cv/core/lib/generated/calls";
import { useViewer } from "@cv/core/lib/viewer";
import type { BreakoutData } from "@cv/core/types/breakout";

export const breakoutKeys = {
  all: ["breakout-streamers"] as const,
  list: (limit: number) => [...breakoutKeys.all, limit] as const,
};

export function useBreakoutStreamersQuery(limit: number = 30, wanted = true) {
  const { getToken, isSignedIn } = useViewer();
  return useQuery({
    queryKey: breakoutKeys.list(limit),
    queryFn: (): Promise<BreakoutData | null> => getBreakoutStreamers.orNull({ getToken, query: { limit } }),
    staleTime: 1000 * 60 * 30, // 30 minutes — pipeline runs once daily
    refetchOnWindowFocus: false,
    // Pages render before Clerk resolves, so stay idle until there is a token:
    // `fetchJson` throws on a null one rather than sending an anonymous request.
    enabled: isSignedIn === true && wanted,
  });
}
