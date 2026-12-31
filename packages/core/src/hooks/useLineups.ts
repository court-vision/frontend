import { useQuery } from "@tanstack/react-query";
import { getScheduleWeeks } from "@cv/core/lib/generated/calls";

export const scheduleKeys = {
  all: ["schedule"] as const,
  weeks: () => [...scheduleKeys.all, "weeks"] as const,
};

// Hooks
export function useScheduleWeeksQuery() {
  return useQuery({
    queryKey: scheduleKeys.weeks(),
    queryFn: () => getScheduleWeeks.orNull({}),
    staleTime: 1000 * 60 * 60, // 1 hour - schedule doesn't change
  });
}

