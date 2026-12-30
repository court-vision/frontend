import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver, type QueryKey } from "@tanstack/react-query";
import { drawnFromLeague, leaguesOf, readAgain } from "@cv/core/hooks/useLeagueWire";
import { activityKeys } from "@cv/core/hooks/useTeamActivity";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import type { TeamResponseData } from "@cv/core/types/team";
import { LeagueWire } from "@cv/core/lib/league-wire";
import { WIRE_RETRY } from "@cv/core/lib/wire-stream";
import { FakeSource } from "@cv/core/__fixtures__/fakeSource";

const at = (league_id: number, version: number) => ({ league_id, version });

/** A tab on leagues 4 and 5, and which of them it was told had changed. */
function tab(shown = true) {
  const sources: FakeSource[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const h = { sources, timers, told: [] as number[], visible: shown, last: () => sources[sources.length - 1] };
  const wire = new LeagueWire({
    url: "https://wire.test",
    leagues: [4, 5],
    changed: (id) => h.told.push(id),
    open: (url) => {
      const s = new FakeSource(url);
      sources.push(s);
      return s;
    },
    visible: () => h.visible,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: () => {},
  });
  wire.start();
  if (shown) h.last().open();
  const show = (visible: boolean) => {
    h.visible = visible;
    wire.visibilityChanged();
    if (visible) h.last().open();
  };
  return Object.assign(h, { wire, show });
}

describe("LeagueWire", () => {
  test("one stream asks for every league", () => {
    const t = tab();
    expect(t.sources.map((s) => s.url)).toEqual(["https://wire.test/v1/live/stream?topics=league:4,league:5"]);
    t.wire.stop();
    expect(t.last().closed).toBe(true);
  });

  test("where a league stands as the stream opens is no news, and each version after it is", () => {
    const t = tab();
    t.last().emit("league_held", at(4, 12));
    expect(t.told).toEqual([]);
    t.last().emit("league", at(4, 13));
    t.last().emit("league", at(4, 13)); // said again, by a wire that started over
    t.last().emit("league", at(5, 1)); // one the wire had yet to hear of
    expect(t.told).toEqual([4, 5]);
  });

  test("a tab that was hidden, or cut off, hears what it missed as it comes back", () => {
    const t = tab();
    t.last().emit("league_held", at(4, 12));
    t.last().emit("league_held", at(5, 3));
    t.show(false);
    expect(t.last().closed).toBe(true);
    t.show(true);
    expect(t.sources).toHaveLength(2);
    t.last().emit("league_held", at(4, 14));
    t.last().emit("league_held", at(5, 3)); // as it was
    expect(t.told).toEqual([4]);

    t.last().drop(true); // refused: asked for again later
    const retry = t.timers.find((timer) => timer.ms === WIRE_RETRY)!;
    retry.fn();
    t.last().open();
    t.last().emit("league_held", at(4, 15));
    expect(t.told).toEqual([4, 4]);
  });

  test("a tab opened in the background reads again once it is shown: its pages may be old by then", () => {
    const t = tab(false);
    expect(t.sources).toEqual([]);
    t.show(true);
    t.last().emit("league_held", at(4, 9));
    expect(t.told).toEqual([4]);
    t.show(false);
    t.show(true);
    t.last().emit("league_held", at(4, 9)); // as it was
    expect(t.told).toEqual([4]);
  });

  test("what can't be read is let go", () => {
    const t = tab();
    for (const said of ["{", "null", { league_id: 4 }, { version: 2 }]) t.last().emit("league", said);
    expect(t.told).toEqual([]);
  });
});

test("the leagues to hear of are ESPN's, each once", () => {
  const team = (id: number | null, provider = "espn") => ({ league: id === null ? null : { id, provider } }) as unknown as TeamResponseData;
  expect(leaguesOf([team(7), team(4), team(null), team(9, "yahoo"), team(7)])).toEqual([4, 7]);
  expect(leaguesOf(undefined)).toEqual([]);
});

describe("what is read again", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  afterEach(() => client.clear());
  const settle = () => new Promise((r) => setTimeout(r, 0));

  /** A page on `queryKey` whose reads land when the test says. */
  function page(queryKey: QueryKey) {
    const p = { reads: 0, aborted: 0, land: [] as (() => void)[], stop: () => {} };
    const observer = new QueryObserver(client, {
      queryKey,
      queryFn: ({ signal }) => {
        const n = ++p.reads;
        signal.addEventListener("abort", () => p.aborted++);
        return new Promise<number>((done) => p.land.push(() => done(n)));
      },
    });
    p.stop = observer.subscribe(() => {});
    return p;
  }
  const land = async (p: { land: (() => void)[] }) => {
    p.land.splice(0).forEach((done) => done());
    await settle();
    await settle();
  };

  test("a team's desks and Home, and neither the list of teams nor another team", async () => {
    client.setQueryData(teamsKeys.lists(), []);
    client.setQueryData(overviewKeys.mine("u"), {});
    client.setQueryData(activityKeys.team("u", 23), {});
    client.setQueryData(matchupKeys.desk(23), {});
    client.setQueryData(matchupKeys.aheadDesk(23, 12), {});
    client.setQueryData(matchupKeys.live(23), {});
    client.setQueryData(matchupKeys.desk(24), {});
    client.setQueryData(matchupKeys.pastDesk(23, 9), {}); // a finished week stands

    for (const key of drawnFromLeague([23])) readAgain(client, key);

    const stale = (key: QueryKey) => client.getQueryState(key)?.isInvalidated;
    expect([overviewKeys.mine("u"), activityKeys.team("u", 23), matchupKeys.desk(23), matchupKeys.aheadDesk(23, 12), matchupKeys.live(23)].map(stale))
      .toEqual([true, true, true, true, true]);
    expect([teamsKeys.lists(), matchupKeys.desk(24), matchupKeys.pastDesk(23, 9)].map(stale)).toEqual([false, false, false]);
  });

  test("what is on screen is read at once", async () => {
    const p = page(["home"]);
    await land(p);
    readAgain(client, ["home"]);
    expect(p.reads).toBe(2);
    await land(p);
    expect([p.reads, client.getQueryData<number>(["home"]), client.getQueryState(["home"])?.isInvalidated]).toEqual([2, 2, false]);
    p.stop();
  });

  test("a read that is out is let finish, and followed by one that left after the change", async () => {
    const p = page(["home"]); // the page's first read
    readAgain(client, ["home"]);
    readAgain(client, ["home"]); // and another change at once
    expect([p.reads, p.aborted]).toEqual([1, 0]);
    await land(p);
    expect([p.reads, p.aborted, client.getQueryData<number>(["home"])]).toEqual([2, 0, 1]);
    await land(p);
    expect([p.reads, client.getQueryData<number>(["home"]), client.getQueryState(["home"])?.isInvalidated]).toEqual([2, 2, false]);
    p.stop();
  });
});
