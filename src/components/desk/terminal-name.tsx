"use client";

import { useRouter } from "next/navigation";
import { PlayerLink } from "./PlayerLink";
import { currentContext, useTerminal } from "./useTerminal";
import t from "./terminal.module.css";

/**
 * A player's name in printed output, which outlives the desk it was printed on: a click opens him in
 * the stats pane of the desk on screen then, if it knows him, and on the Scout desk otherwise.
 */
export function PlayerName({ name, nbaId, espnId }: { name: string; nbaId: number | null; espnId: number | null }) {
  const router = useRouter();
  const shown = useTerminal((s) => currentContext(s.contexts));
  // A name with no NBA id opens only through the desk on screen; with no door there it stays text.
  const doorNow = espnId != null && Boolean(shown?.door?.(espnId));
  if (nbaId == null && !doorNow) return <>{name}</>;
  const open = () => {
    const ctx = currentContext(useTerminal.getState().contexts);
    const door = espnId != null ? ctx?.door?.(espnId) ?? null : null;
    if (door) door();
    else if (nbaId != null) router.push(`/scout?p=${nbaId}`);
  };
  return (
    <PlayerLink nbaId={nbaId} onOpen={open} className={t.who} name={name}>
      {name}
    </PlayerLink>
  );
}
