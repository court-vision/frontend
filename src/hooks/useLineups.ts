import { useQuery } from "@tanstack/react-query";
import { find } from "@/lib/api";

export const scheduleKeys = {
  all: ["schedule"] as const,
  weeks: () => [...scheduleKeys.all, "weeks"] as const,
};

// Hooks
export function useScheduleWeeksQuery() {
  return useQuery({
    queryKey: scheduleKeys.weeks(),
    queryFn: () => find("GET /v1/schedule/weeks", {}),
    staleTime: 1000 * 60 * 60, // 1 hour - schedule doesn't change
  });
}

