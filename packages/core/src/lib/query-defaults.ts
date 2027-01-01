import type { DefaultOptions } from "@tanstack/react-query";
import { toApiError } from "@cv/core/lib/api-error";

/** Only what may pass is worth asking again at once, twice (network, timeout, provider, 429, 503). */
export const retryPassing = (failureCount: number, error: unknown): boolean => toApiError(error).retryable && failureCount < 2;

/** How the website and the app both read: how long an answer is fresh, and what is worth asking again. */
export const QUERY_DEFAULTS: DefaultOptions = {
  queries: {
    // Data is considered fresh for 5 minutes
    staleTime: 1000 * 60 * 5,
    // Data is cached for 10 minutes
    gcTime: 1000 * 60 * 10,
    retry: retryPassing,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    // Don't refetch on window focus by default
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  },
  mutations: {
    // Mutations are not idempotent; the user re-submits
    retry: false,
  },
};
