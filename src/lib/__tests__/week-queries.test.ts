import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { lastUpdatedAt } from "@cv/core/hooks/useDataUpdatedAt";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { shareActions, shareLineup } from "@cv/core/lib/lineup-sharing";
import type { DailyActionsData } from "@cv/core/types/daily-actions";
import type { LineupState } from "@cv/core/types/lineup-editor";
import * as F from "./week-api-fixtures";

let client: QueryClient;
let unsubscribe = () => {};

afterEach(() => {
  unsubscribe();
  client.clear();
});

// Every read is stamped with the moment the server made it (`fetched_at`), as the backend does.
let reads = 0;
const stamped = <T extends LineupState>(board: T): T => ({
  ...structuredClone(board),
  fetched_at: `2026-10-28T19:${String(reads++ % 60).padStart(2, "0")}:00-04:00`,
});

const settle = () => new Promise((r) => setTimeout(r, 0));

/** One polled query as the desk subscribes to it: re-rendered only when what it reads (`data`, `isLoading`) changes. */
async function polled<T>(queryKey: readonly unknown[], read: () => T, structuralSharing: (prev: unknown, next: unknown) => unknown) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const observer = new QueryObserver<T>(client, { queryKey, queryFn: () => Promise.resolve(read()), structuralSharing, notifyOnChangeProps: ["data", "isLoading"] });
  let renders = 0;
  unsubscribe = observer.subscribe(() => renders++);
  await settle();
  return { observer, renders: () => renders, poll: () => observer.refetch() };
}

describe("a poll that reads the same answer, stamped anew", () => {
  test("today's lineup keeps the cached board, and its watcher doesn't re-render", async () => {
    const q = await polled(lineupKeys.state(3), () => stamped(F.espnBoard()), shareLineup);
    const first = q.observer.getCurrentResult().data;
    const before = q.renders();
    await q.poll();
    await settle();
    expect(client.getQueryState(lineupKeys.state(3))?.dataUpdateCount).toBe(2);
    expect(q.observer.getCurrentResult().data).toBe(first);
    expect(q.renders()).toBe(before);
  });

  test("today's lineup that changed is a new board", async () => {
    let version = "v-1";
    const q = await polled(lineupKeys.state(3), () => stamped({ ...F.espnBoard(), roster_version: version }), shareLineup);
    const first = q.observer.getCurrentResult().data;
    version = "v-2";
    await q.poll();
    expect(q.observer.getCurrentResult().data).not.toBe(first);
    expect(q.observer.getCurrentResult().data?.roster_version).toBe("v-2");
  });

  test("today's moves keep the cached answer though their board was read again", async () => {
    const answer = () => {
      const lineup = stamped(F.espnBoard());
      return { lineup, actions: [], roster_version: lineup.roster_version, nba_date: lineup.nba_date } as unknown as DailyActionsData;
    };
    const q = await polled(lineupKeys.actions(3), answer, shareActions);
    const first = q.observer.getCurrentResult().data;
    const before = q.renders();
    await q.poll();
    await settle();
    expect(q.observer.getCurrentResult().data).toBe(first);
    expect(q.renders()).toBe(before);
  });
});

describe("lastUpdatedAt", () => {
  test("the newest answer among the watched queries; null before any", () => {
    client = new QueryClient();
    const keys = [matchupKeys.week(3), matchupKeys.live(3)];
    expect(lastUpdatedAt(client, keys)).toBeNull();
    client.setQueryData(matchupKeys.week(3), F.weekOf(), { updatedAt: 1_000 });
    client.setQueryData(matchupKeys.live(3), F.live(F.current()), { updatedAt: 5_000 });
    client.setQueryData(matchupKeys.live(4), F.live(F.current()), { updatedAt: 9_000 });
    expect(lastUpdatedAt(client, keys)).toBe(5_000);
  });
});
