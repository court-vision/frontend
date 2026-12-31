import { useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { currentKey } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { isEmptyResult, toApiError, userMessage } from "@cv/core/lib/api-error";
import { startLiveWire } from "@cv/core/lib/live-wire";
import { QUERY_DEFAULTS } from "@cv/core/lib/query-defaults";
import { sessionEnded } from "./session";

/** The backend's word for a key that was ended, on the Account desk or by signing out (its core/app_keys.py). */
const KEY_ENDED = "APP_KEY_INVALID";

// "The window has the focus" is the app being in front: a read marked for it is asked again on the way back
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

function newClient(): QueryClient {
  /** The session's own end, whichever read found it. True when that was it. */
  const ended = (error: unknown): boolean => {
    const err = toApiError(error);
    if (err.code !== KEY_ENDED) return false;
    // Reads that were out together all come back so: the first one ends it
    if (currentKey()) void sessionEnded(client);
    return true;
  };
  const say = (error: unknown) => {
    if (!isEmptyResult(toApiError(error))) toast.error(userMessage(error));
  };
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (ended(error) || query.meta?.toast === false || query.state.data !== undefined) return;
        say(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (ended(error) || mutation.meta?.toast === false) return;
        say(error);
      },
    }),
    // A tab behind another reads nothing, and keeps what it has: the default lets go of that after five minutes
    defaultOptions: { ...QUERY_DEFAULTS, queries: { ...QUERY_DEFAULTS.queries, gcTime: 60 * 60_000 } },
  });
  return client;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(newClient);
  // Tonight's box scores as they are pushed, written into this cache
  useEffect(() => startLiveWire(client), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
