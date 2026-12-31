"use client";

import { useMemo } from "react";
import { useAuth } from "@cv/core/platform/auth";
import type { DeskAuth } from "@cv/core/lib/demo-auth";
import { guestViewer, useGuest } from "@cv/core/lib/guest";

export interface Viewer extends DeskAuth {
  /** Looking at their own league without an account: everything reads, and every write is refused by the API. */
  guest: boolean;
}

/**
 * Who Home, Week and Team are read for: the signed-in user, or, once Clerk has said there is none, the
 * guest this browser is. To the hooks a guest is signed in, with the guest's key for a token.
 */
export function useViewer(): Viewer {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const guest = useGuest((s) => s.guest);
  return useMemo(
    () =>
      isLoaded && !isSignedIn && guest
        ? { isLoaded, isSignedIn: true, userId: guestViewer(guest), getToken: async () => guest.token, guest: true }
        : { isLoaded, isSignedIn, userId, getToken, guest: false },
    [isLoaded, isSignedIn, userId, getToken, guest]
  );
}
