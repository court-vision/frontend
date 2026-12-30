"use client";

import { useLeagueWire } from "@/hooks/useLeagueWire";

/** Hears of a change in any of the account's leagues, on every desk. Draws nothing. */
export function LeagueWatch() {
  useLeagueWire();
  return null;
}
