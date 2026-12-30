"use client";

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { ApiError, GUEST_EXPIRED, isEmptyResult, needsAccount, toApiError, userMessage } from "@cv/core/lib/api-error";
import { endGuest } from "@cv/core/lib/guest";
import { startLiveWire } from "@cv/core/lib/live-wire";
import { captureError, recordBreadcrumb } from "@/lib/report-error";

const SIGN_IN_URL = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ?? "/sign-in";
const SIGN_UP_URL = process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL ?? "/sign-up";

/**
 * One toast per failure kind (sonner dedupes on `id`). Opt out per query or
 * mutation with `meta: { toast: false }` when the UI reports the error itself.
 */
function notifyError(error: unknown) {
  const err = toApiError(error);
  if (isEmptyResult(err)) return; // an empty state, not a failure
  const id = err.code ?? err.kind;
  if (err.kind === "auth") {
    toast.error(userMessage(err), {
      id,
      action: {
        label: "Sign in",
        onClick: () => {
          const redirect = encodeURIComponent(window.location.pathname);
          window.location.assign(`${SIGN_IN_URL}?redirect_url=${redirect}`);
        },
      },
    });
    return;
  }
  toast.error(userMessage(err), { id });
}

/**
 * What only a guest is refused (packages/core/src/lib/guest.ts), said here for every desk, whatever the read or write
 * says of its own failures. True when that was it.
 */
function guestRefused(error: unknown, queryClient: QueryClient): boolean {
  const err = toApiError(error);
  if (err.code === GUEST_EXPIRED) {
    // Reads still out when the guest was forgotten here fail this way too: nothing to say then.
    if (endGuest(queryClient, err.endedKey)) toast.info(userMessage(err), { id: err.code });
    return true;
  }
  if (needsAccount(err)) {
    toast.info(userMessage(err), {
      id: err.code ?? undefined,
      action: { label: "Make an account", onClick: () => window.location.assign(SIGN_UP_URL) },
    });
    return true;
  }
  return false;
}

function recordFailure(error: unknown, category: "query" | "mutation", key: unknown) {
  const err = toApiError(error);
  recordBreadcrumb({
    category,
    level: "error",
    message: `${err.kind} ${err.status}${err.code ? ` ${err.code}` : ""}`,
    data: { key: JSON.stringify(key ?? null), correlationId: err.correlationId },
  });
  // API failures belong to the backend's Sentry; anything else is a client bug.
  if (!(error instanceof ApiError) && err.kind === "unknown") {
    captureError(error);
  }
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState<QueryClient>(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            recordFailure(error, "query", query.queryKey);
            if (guestRefused(error, queryClient)) return;
            if (query.meta?.toast === false) return;
            // Stale data is still on screen: the panel shows its own badge.
            if (query.state.data !== undefined) return;
            notifyError(error);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            recordFailure(error, "mutation", mutation.options.mutationKey);
            if (guestRefused(error, queryClient)) return;
            if (mutation.meta?.toast === false) return;
            notifyError(error);
          },
        }),
        defaultOptions: {
          queries: {
            // Data is considered fresh for 5 minutes
            staleTime: 1000 * 60 * 5,
            // Data is cached for 10 minutes
            gcTime: 1000 * 60 * 10,
            // Only transient failures are worth retrying (network, timeout, provider, 429, 503)
            retry: (failureCount, error) => toApiError(error).retryable && failureCount < 2,
            retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
            // Don't refetch on window focus by default
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
          },
          mutations: {
            // Mutations are not idempotent; the user re-submits
            retry: false,
          },
        },
      })
  );

  // The tab's live wire, which writes pushed box scores into this cache (packages/core/src/lib/live-wire.ts).
  useEffect(() => startLiveWire(queryClient), [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === "development" && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  );
}
