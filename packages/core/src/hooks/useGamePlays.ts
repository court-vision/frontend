import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { gamesKeys } from "@cv/core/hooks/useGames";
import { getGamePlays } from "@cv/core/lib/generated/calls";
import { newerPlays } from "@cv/core/lib/game-plays";
import { LIVE_TICK } from "@cv/core/lib/live-beat";
import { PlaysWire } from "@cv/core/lib/plays-wire";
import { LIVE_WIRE_URL, browserStream, canStream, followVisibility } from "@cv/core/lib/wire-stream";
import type { GamePlaysData } from "@cv/core/types/games";

/** While plays are pushed, how long without one before the game is read all the same (each push re-arms it). */
const PUSHED_POLL = 60 * 1000;

/**
 * Every play of one game. A game of tonight's that has tipped (`tonight`) is
 * followed until its plays are read to the end: pushed by the live wire
 * (packages/core/src/lib/plays-wire.ts), and read every 15 s whenever no push comes. Any
 * other game is read once. Null when there is no such game, and `rev` 0 when
 * none of its plays has been read yet.
 */
export function useGamePlaysQuery(date: string, gameId: string, { enabled, tonight }: { enabled: boolean; tonight: boolean }) {
  const client = useQueryClient();
  const on = enabled && !!date && /^\d{10}$/.test(gameId);
  const [pushed, setPushed] = useState(false);
  const query = useQuery({
    queryKey: gamesKeys.plays(date, gameId),
    queryFn: async ({ signal }) => {
      const read = await getGamePlays.orNull({ signal, path: { game_date: date, game_id: gameId } });
      return newerPlays(client.getQueryData<GamePlaysData | null>(gamesKeys.plays(date, gameId)), read);
    },
    enabled: on,
    staleTime: tonight ? 0 : 1000 * 60 * 30,
    refetchInterval: ({ state }) => (tonight && !state.data?.final ? (pushed ? PUSHED_POLL : LIVE_TICK) : false),
    meta: { toast: false },
    // Followed: the next read is the retry
    ...(tonight ? { retry: false } : {}),
  });

  const follow = on && tonight && !query.data?.final;
  useEffect(() => {
    if (!follow || !canStream()) return;
    const wire = new PlaysWire({
      ...browserStream(),
      url: LIVE_WIRE_URL,
      client,
      queryKey: gamesKeys.plays(date, gameId),
      gameId,
      onPushed: setPushed,
    });
    wire.start();
    const unfollow = followVisibility(wire);
    return () => {
      unfollow();
      wire.stop();
    };
  }, [follow, client, date, gameId]);

  return query;
}
