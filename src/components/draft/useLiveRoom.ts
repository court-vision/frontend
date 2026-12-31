"use client";

import { useRoom } from "@cv/core/desks/draft/useRooms";
import type { RoomModel } from "@cv/core/desks/draft/model";
import { useEspnDraftSync } from "@cv/core/hooks/useEspnDraftSync";

/** The account's own room, with the Draft Tap for the one that follows an ESPN draft. */
export function useLiveRoom(sessionId: number): RoomModel {
  const room = useRoom(sessionId);
  // A room follows exactly one ESPN draft: a live room is linked at creation,
  // a mock room links to the first ESPN room the user accepts, a league-pending
  // live room links to the first one it sees (RoomView links it unasked), a
  // manual room follows none.
  const s = room.session;
  const sync = useEspnDraftSync({
    sessionId,
    session: s ?? undefined,
    board: room.board ?? undefined,
    expectedLeagueId: s?.espn_league_id ?? null,
    bindable: s != null && s.espn_league_id == null && (s.kind === "mock" || s.league_pending),
    enabled: Boolean(s && s.status === "active" && s.kind !== "manual"),
  });
  return { ...room, sync };
}
