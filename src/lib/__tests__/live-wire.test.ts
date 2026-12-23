import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import type { LiveSheet, LiveSheetGame, LiveSheetLine } from "typestry/data-platform";
import { gamesKeys } from "@/hooks/useGames";
import { matchupKeys } from "@/hooks/useMatchup";
import {
  LEADERS_KEY,
  LIVE_MATCHUPS_KEY,
  LiveWire,
  changedLines,
  leadersFrom,
  matchupTouched,
  mergeSheet,
  patchSlate,
  slateKey,
  type LeadersData,
  type WireDeps,
} from "../live-wire";
import { WIRE_GRACE, WIRE_RETRY, type WireSource } from "../wire-stream";
import type { GamesOnDateData } from "@/types/games";
import type { LiveMatchupData } from "@/types/matchup";

const DATE = "2026-12-11";
const SPURS = "0022600400";
const LATE = "0022600401";
const WEMBY = 1641705;
const WEMBY_ESPN = 5104157;

function line(over: Partial<LiveSheetLine> = {}): LiveSheetLine {
  return {
    player_id: WEMBY, espn_id: WEMBY_ESPN, player_name: "Victor Wembanyama", game_id: SPURS, game_date: DATE,
    game_status: 2, period: 3, game_clock: "PT08M12.00S", fpts: 41, pts: 22, reb: 9, ast: 3, stl: 1, blk: 4, tov: 2,
    min: 27, fgm: 8, fga: 15, fg3m: 2, fg3a: 5, ftm: 4, fta: 5, last_updated: "2026-12-12T01:30:00.250000",
    ...over,
  };
}

const fox = (over: Partial<LiveSheetLine> = {}) =>
  line({ player_id: 1628368, espn_id: 4066259, player_name: "De'Aaron Fox", fpts: 25, ...over });

function game(over: Partial<LiveSheetGame> = {}): LiveSheetGame {
  return {
    game_id: SPURS, home_team: "SAS", away_team: "DAL", home_score: 61, away_score: 58, period: 3,
    game_clock: "PT08M12.00S", game_status: 2, captured_at: "2026-12-12T01:30:00.100000", ...over,
  };
}

function sheet(over: Partial<LiveSheet> = {}): LiveSheet {
  return { game_date: DATE, written_at: "2026-12-12T01:30:00.250000", games: [game()], lines: [line(), fox()], ...over };
}

function slate(): GamesOnDateData {
  const g = (id: string, home: string, away: string, status: string) => ({
    game_id: id, game_date: DATE, home_team: home, away_team: away, home_score: null, away_score: null,
    period: null, game_clock: null, status, start_time_et: "19:30", arena: null,
  });
  return { date: DATE, count: 2, live_age_ms: 4_000, games: [g(SPURS, "SAS", "DAL", "in_progress"), g(LATE, "LAL", "GSW", "scheduled")] };
}

function matchup(ids: { nba: number | null; espn: number }[]): LiveMatchupData {
  const roster = ids.map((id) => ({ player_id: id.espn, nba_player_id: id.nba, name: "x" }));
  return {
    game_date: DATE,
    live_age_ms: 3_000,
    provider_read_ms: 1,
    your_team: { roster },
    opponent_team: { roster: [] },
  } as unknown as LiveMatchupData;
}

describe("the wire's keys are the hooks' own", () => {
  test("leaders, slate and live matchups", () => {
    expect([...slateKey(DATE)]).toEqual([...gamesKeys.onDate(DATE)]);
    expect([...matchupKeys.live(23)].slice(0, 2)).toEqual([...LIVE_MATCHUPS_KEY]);
    expect([...LEADERS_KEY]).toEqual(["live", "players", "today", "scout"]);
  });
});

describe("sheets", () => {
  test("a lines event goes over the held sheet, whole items by key", () => {
    const merged = mergeSheet(sheet(), sheet({ games: [game({ home_score: 63 })], lines: [line({ fpts: 44 })] }))!;
    expect(merged.games).toHaveLength(1);
    expect(merged.games[0].home_score).toBe(63);
    expect(merged.lines.map((l) => [l.player_name, l.fpts])).toEqual([["Victor Wembanyama", 44], ["De'Aaron Fox", 25]]);
    expect(mergeSheet(null, sheet())).toBeNull();
    expect(mergeSheet(sheet(), sheet({ game_date: "2026-12-12" }))).toBeNull();
  });

  test("a snapshot after a gap names the lines that moved, stamps aside", () => {
    const prev = sheet();
    const next = sheet({ lines: [line({ last_updated: "later" }), fox({ fpts: 30 })] });
    expect(changedLines(prev, next).map((l) => l.player_name)).toEqual(["De'Aaron Fox"]);
    expect(changedLines(null, next)).toEqual([]);
  });

  test("leaders are every line, most points first", () => {
    const leaders = leadersFrom(sheet({ lines: [fox({ fpts: 50 }), line()] }));
    expect(leaders.players.map((p) => p.fpts)).toEqual([50, 41]);
    expect(leaders.liveAgeMs).toBe(0);
  });
});

describe("patchSlate", () => {
  test("a pushed game's score, status, period and clock, the rest kept", () => {
    const s = slate();
    const out = patchSlate(s, [game()]);
    expect(out.games[0]).toMatchObject({ home_score: 61, away_score: 58, status: "in_progress", period: 3, game_clock: "PT08M12.00S", start_time_et: "19:30" });
    expect(out.games[1]).toBe(s.games[1]);
    expect(out.live_age_ms).toBe(0);
  });

  test("before the tip a period of 0 and an empty clock are null; a status never goes back", () => {
    const s = slate();
    const pre = patchSlate(s, [game({ game_id: LATE, home_score: 0, away_score: 0, period: 0, game_clock: "", game_status: 1 })]);
    expect(pre.games[1]).toMatchObject({ period: null, game_clock: null, status: "scheduled" });
    const final = { ...s, games: [{ ...s.games[0], status: "final" }, s.games[1]] };
    expect(patchSlate(final, [game()]).games[0].status).toBe("final");
  });

  test("nothing changed: the same object", () => {
    const once = patchSlate(slate(), [game()]);
    expect(patchSlate(once, [game()])).toBe(once);
  });

  test("a listed game without an NBA id is found by its teams and takes the id", () => {
    const s = slate();
    const noId = { ...s, games: [{ ...s.games[0], game_id: null }, s.games[1]] };
    const out = patchSlate(noId, [game()]);
    expect(out.games[0]).toMatchObject({ game_id: SPURS, home_score: 61, away_score: 58, period: 3 });
    expect(out.games[1]).toBe(s.games[1]);
    expect(patchSlate(noId, [game({ home_team: "LAL" })])).toBe(noId); // other teams: not this game
  });
});

describe("matchupTouched", () => {
  test("by NBA id or ESPN id, either side", () => {
    expect(matchupTouched(matchup([{ nba: WEMBY, espn: 1 }]), [line()])).toBe(true);
    expect(matchupTouched(matchup([{ nba: null, espn: WEMBY_ESPN }]), [line()])).toBe(true);
    expect(matchupTouched(matchup([{ nba: 1, espn: 2 }]), [line()])).toBe(false);
    expect(matchupTouched(undefined, [line()])).toBe(false);
  });
});

class FakeSource implements WireSource {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  closed = false;
  private listeners = new Map<string, (ev: MessageEvent) => void>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  emit(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) } as MessageEvent);
  }
  drop(fatal = false) {
    this.readyState = fatal ? 2 : 0;
    this.onerror?.(new Event("error"));
  }
}

function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sources: FakeSource[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  let visible = true;
  const deps: WireDeps = {
    url: "https://wire.test",
    client,
    open: (url) => {
      const s = new FakeSource(url);
      sources.push(s);
      return s;
    },
    visible: () => visible,
    today: () => DATE,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { cleared: boolean }).cleared = true;
    },
  };
  const wire = new LiveWire(deps);
  // Counts each key's reads, through observers so the queries count as active.
  const reads: Record<string, number> = {};
  const watch = (queryKey: readonly unknown[], data: unknown) => {
    const name = JSON.stringify(queryKey);
    reads[name] = 0;
    client.setQueryData(queryKey, data);
    const observer = new QueryObserver(client, {
      queryKey,
      queryFn: async () => {
        reads[name]++;
        return client.getQueryData(queryKey) ?? data;
      },
      staleTime: Infinity,
    });
    observer.subscribe(() => {});
    return () => reads[name];
  };
  return {
    client, wire, sources, timers, watch,
    hide: () => { visible = false; wire.visibilityChanged(); },
    show: () => { visible = true; wire.visibilityChanged(); },
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("LiveWire", () => {
  test("one stream while any screen wants it and the tab is shown", () => {
    const h = harness();
    h.wire.want(true);
    h.wire.want(true);
    expect(h.sources).toHaveLength(1);
    expect(h.sources[0].url).toBe("https://wire.test/v1/live/stream");
    h.hide();
    expect(h.sources[0].closed).toBe(true);
    h.show();
    expect(h.sources).toHaveLength(2);
    h.wire.want(false);
    expect(h.sources[1].closed).toBe(false);
    h.wire.want(false);
    expect(h.sources[1].closed).toBe(true);
  });

  test("live once open with tonight's sheet", () => {
    const h = harness();
    h.wire.want(true);
    expect(h.wire.live()).toBe(false);
    h.sources[0].open();
    expect(h.wire.live()).toBe(false);
    h.sources[0].emit("snapshot", sheet({ game_date: "2026-12-10" })); // last night's, held since
    expect(h.wire.live()).toBe(false);
    h.sources[0].emit("snapshot", sheet());
    expect(h.wire.live()).toBe(true);
  });

  test("pushes write the leaders and the slate, and read only the matchups they touch", async () => {
    const h = harness();
    const leaders: LeadersData = { gameDate: DATE, players: [], liveAgeMs: 4_000 };
    h.client.setQueryData(LEADERS_KEY, leaders);
    const slateReads = h.watch(slateKey(DATE), slate());
    const mine = h.watch(matchupKeys.live(23), matchup([{ nba: WEMBY, espn: WEMBY_ESPN }]));
    const theirs = h.watch(matchupKeys.live(24), matchup([{ nba: 1, espn: 2 }]));

    h.wire.want(true);
    const src = h.sources[0];
    src.open();
    src.emit("snapshot", sheet());
    await settle();
    expect(h.client.getQueryData<LeadersData>(LEADERS_KEY)!.players.map((p) => p.player_name)).toEqual([
      "Victor Wembanyama",
      "De'Aaron Fox",
    ]);
    expect(h.client.getQueryData<GamesOnDateData>(slateKey(DATE))!.games[0].home_score).toBe(61);
    expect([mine(), theirs(), slateReads()]).toEqual([0, 0, 0]); // the first snapshot moves nothing a read just got

    src.emit("lines", sheet({ games: [], lines: [line({ fpts: 44 })] }));
    await settle();
    expect(h.client.getQueryData<LeadersData>(LEADERS_KEY)!.players[0].fpts).toBe(44);
    expect([mine(), theirs(), slateReads()]).toEqual([1, 0, 0]);

    src.emit("lines", sheet({ games: [game({ home_score: 63 })], lines: [fox({ fpts: 27 })] }));
    await settle();
    expect(h.client.getQueryData<GamesOnDateData>(slateKey(DATE))!.games[0].home_score).toBe(63);
    expect([mine(), theirs()]).toEqual([1, 0]); // Fox is on neither

    src.emit("final", sheet({ games: [game({ game_status: 3 })], lines: [] }));
    await settle();
    expect(slateReads()).toBe(1); // the server's own final word on the game
  });

  test("a push doesn't start a desk's read over: it reads once more after it", async () => {
    const h = harness();
    const queryKey = matchupKeys.desk(23);
    const desk = { desk: { source: { todayIndex: 0, days: [{ date: DATE }], mine: [{ id: WEMBY_ESPN, nbaId: WEMBY }], opponents: [] } } };
    const reads: Array<{ signal: AbortSignal; done: () => void }> = [];
    h.client.setQueryData(queryKey, desk);
    new QueryObserver(h.client, {
      queryKey,
      queryFn: ({ signal }) => new Promise((done) => reads.push({ signal, done: () => done(desk) })),
      staleTime: Infinity,
    }).subscribe(() => {});
    h.wire.want(true);
    h.sources[0].open();
    h.sources[0].emit("snapshot", sheet());
    for (const fpts of [44, 45, 46]) {
      h.sources[0].emit("lines", sheet({ games: [], lines: [line({ fpts })] }));
      await settle();
    }
    expect(reads.map((r) => r.signal.aborted)).toEqual([false]);
    reads[0].done();
    await settle();
    await settle();
    expect(reads).toHaveLength(2);
    reads[1].done();
    await settle();
    await settle();
    expect(reads).toHaveLength(2);
  });

  test("a push that changes nothing on a query leaves its polling timer alone", () => {
    const h = harness();
    h.client.setQueryData(slateKey(DATE), null); // the slate read came back empty
    h.client.setQueryData(LEADERS_KEY, { gameDate: "2026-12-10", players: [], liveAgeMs: 4_000 });
    const nullAt = h.client.getQueryState(slateKey(DATE))!.dataUpdatedAt;
    const leadersAt = h.client.getQueryState(LEADERS_KEY)!.dataUpdatedAt;
    h.wire.want(true);
    h.sources[0].open();
    h.sources[0].emit("snapshot", sheet());
    expect(h.client.getQueryState(slateKey(DATE))!.dataUpdatedAt).toBe(nullAt);
    expect(h.client.getQueryState(LEADERS_KEY)!.dataUpdatedAt).toBe(leadersAt); // another night's leaders

    // A slate the pushes already hold: the same games again write nothing.
    h.client.setQueryData(slateKey(DATE), patchSlate(slate(), [game()]));
    const heldAt = h.client.getQueryState(slateKey(DATE))!.dataUpdatedAt;
    const updates: string[] = [];
    const unsub = h.client.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && JSON.stringify(e.query.queryKey) === JSON.stringify(slateKey(DATE))) updates.push(e.action.type);
    });
    h.sources[0].emit("lines", sheet({ games: [game()], lines: [line({ fpts: 44 })] }));
    unsub();
    expect(updates).toEqual([]);
    expect(h.client.getQueryState(slateKey(DATE))!.dataUpdatedAt).toBe(heldAt);
  });

  test("a stream back after the tab was hidden still refreshes the matchups whose lines moved", async () => {
    const h = harness();
    const mine = h.watch(matchupKeys.live(23), matchup([{ nba: WEMBY, espn: WEMBY_ESPN }]));
    const theirs = h.watch(matchupKeys.live(24), matchup([{ nba: 1, espn: 2 }]));
    h.wire.want(true);
    h.sources[0].open();
    h.sources[0].emit("snapshot", sheet());
    h.hide();
    expect(h.wire.live()).toBe(false);
    h.show();
    const back = h.sources[1];
    back.open();
    expect(h.wire.live()).toBe(false); // the old sheet is a baseline, not a sheet to be live on
    back.emit("snapshot", sheet({ lines: [line({ fpts: 47 }), fox()] }));
    await settle();
    expect([mine(), theirs()]).toEqual([1, 0]);
    expect(h.wire.live()).toBe(true);
  });

  test("a lines event with no sheet to go on is left for the next snapshot", () => {
    const h = harness();
    h.client.setQueryData(LEADERS_KEY, { gameDate: DATE, players: [], liveAgeMs: 4_000 });
    h.wire.want(true);
    h.sources[0].open();
    h.sources[0].emit("lines", sheet({ lines: [line()] }));
    expect(h.client.getQueryData<LeadersData>(LEADERS_KEY)!.players).toEqual([]);
  });

  test("a drop that doesn't come back puts the screens back on the beat", async () => {
    const h = harness();
    const slateReads = h.watch(slateKey(DATE), slate());
    h.wire.want(true);
    const src = h.sources[0];
    src.open();
    src.emit("snapshot", sheet());

    // Railway ends a stream at ~10 min; the browser is back with a snapshot in 2 s.
    src.drop();
    expect(h.timers.at(-1)!.ms).toBe(WIRE_GRACE);
    src.open();
    src.emit("snapshot", sheet());
    expect(h.timers.at(-1)!.cleared).toBe(true);

    src.drop();
    h.timers.at(-1)!.fn(); // still down after the grace
    await settle();
    expect(slateReads()).toBe(1);
  });

  test("a stream the wire refused is asked for again later", () => {
    const h = harness();
    h.wire.want(true);
    h.sources[0].drop(true);
    const retry = h.timers.find((t) => t.ms === WIRE_RETRY)!;
    expect(retry).toBeDefined();
    retry.fn();
    expect(h.sources).toHaveLength(2);
  });
});
