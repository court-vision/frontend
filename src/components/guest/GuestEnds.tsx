"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { forgetGuest, useGuest } from "@cv/core/lib/guest";
import { followGuest } from "@/lib/guest-tabs";

/**
 * A guest who signs in is one no more: their account is what every desk reads from here on. Keeps the tabs
 * of one browser on one guest too. Draws nothing.
 */
export function GuestEnds() {
  const queryClient = useQueryClient();
  const { isSignedIn } = useAuth();
  const guest = useGuest((g) => g.guest);
  useEffect(() => followGuest(queryClient), [queryClient]);
  useEffect(() => {
    if (isSignedIn && guest) void forgetGuest(queryClient, { signedIn: true });
  }, [isSignedIn, guest, queryClient]);
  return null;
}
