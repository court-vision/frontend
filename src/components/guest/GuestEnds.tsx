"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { forgetGuest, useGuest } from "@/lib/guest";

/** A guest who signs in is one no more: their account is what every desk reads from here on. Draws nothing. */
export function GuestEnds() {
  const queryClient = useQueryClient();
  const { isSignedIn } = useAuth();
  const guest = useGuest((g) => g.guest);
  useEffect(() => {
    if (isSignedIn && guest) void forgetGuest(queryClient);
  }, [isSignedIn, guest, queryClient]);
  return null;
}
