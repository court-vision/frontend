import { useQuery } from "@tanstack/react-query";
import { getOwnershipTrending } from "@cv/core/lib/generated/calls";
import type { OwnershipTrendingParams } from "@cv/core/types/ownership";

// Query keys
export const ownershipKeys = {
  all: ["ownership"] as const,
  trending: (params?: OwnershipTrendingParams) =>
    [...ownershipKeys.all, "trending", params] as const,
};

// Hooks
export function useOwnershipTrendingQuery(params: OwnershipTrendingParams = {}) {
  return useQuery({
    queryKey: ownershipKeys.trending(params),
    queryFn: () => getOwnershipTrending.orNull({ query: params }),
    staleTime: 1000 * 60 * 5, // 5 minutes - ownership changes throughout the day
  });
}
