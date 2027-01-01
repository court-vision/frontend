import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver, type QueryKey } from "@tanstack/react-query";
import { irLater, refusalOf, sendLineupDays, settleLineups, slotsOf } from "@cv/core/desks/week/lineup-send";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import { ApiError, ROSTER_STALE, ROSTER_WRITE_REJECTED } from "@cv/core/lib/api-error";
import type { DaySent, LineupDay, LineupState, SendLineupsData, SendLineupsRequest } from "@cv/core/types/lineup-editor";
import type { Staged } from "@cv/core/types/week-desk";
import { MOCK_LINEUP_STATE } from "@cv/core/__fixtures__/lineupState";

// The week: day 0 is ESPN's today (scoring period 20), days 1-6 are the later days the desk reads.
const TEAM = 7;
const TODAY = 20;
const DAYS = 7;
const periodOf = (day: number) => TODAY + day;

// Two bench players with games and the UT starters they swap with.
const BENCH_A = 4432639, UT_A = 6450;
const BENCH_B = 4066261, UT_B = 4869342;
const UT = 11, BE = 12;
const SWAP_A: Staged = { [BENCH_A]: UT, [UT_A]: BE };
const SWAP_B: Staged = { [BENCH_B]: UT, [UT_B]: BE };

type Slots = Map<number, number>;

const tick = () => new Promise((r) => setTimeout(r, 0));

/**
 * ESPN behind the backend, as far as a send sees it: one lineup per day, an edit carrying forward to
 * later days until the next day with its own edit, and a request's days made one after another, each
 * from the lineup of the day by then (backend `send_days`). Every request the desk makes is logged.
 */
function fakeEspn() {
  const base: Slots = new Map(MOCK_LINEUP_STATE.players.map((p) => [p.player_id, p.lineup_slot_id]));
  const edits = new Map<number, Slots>();
  const held = new Map<number, Promise<void>>();
  const log: string[] = [];

  const slotsOn = (period: number): Slots => {
    let at = -1;
    for (const p of edits.keys()) if (p <= period && p > at) at = p;
    return new Map(at >= 0 ? edits.get(at)! : base);
  };
  const boardOn = (period: number): LineupState => {
    const slots = slotsOn(period);
    const pairs = [...slots].sort(([a], [b]) => a - b).map(([id, s]) => `${id}:${s}`);
    return {
      ...MOCK_LINEUP_STATE,
      scoring_period_id: period,
      current_scoring_period_id: TODAY,
      nba_date: `2026-10-${period}`,
      players: MOCK_LINEUP_STATE.players.map((p) => ({ ...p, lineup_slot_id: slots.get(p.player_id)! })),
      roster_version: `${period}|${pairs.join(",")}`,
    };
  };

  return {
    log,
    boardOn,
    /** Forget the requests so far (the desk's first load). */
    reset() {
      log.length = 0;
    },
    /** Days ESPN refuses a write for. */
    refuse: new Set<number>(),
    /** Days whose re-read after the write fails: the board from before the write comes back, unverified. */
    unverified: new Set<number>(),
    /** Edit a day on ESPN directly (the app, another tab): the desk's board for it goes stale. */
    editElsewhere(period: number, staged: Staged) {
      const slots = slotsOn(period);
      for (const [id, slot] of Object.entries(staged)) slots.set(Number(id), slot);
      edits.set(period, slots);
    },
    /** Hold reads of a day until the returned release is called; they answer with the lineup as it was asked for. */
    hold(period: number) {
      let release = () => {};
      held.set(period, new Promise<void>((r) => (release = r)));
      return () => {
        held.delete(period);
        release();
      };
    },
    /** GET /teams/{id}/lineup[?scoring_period_id=]. */
    async read(period?: number): Promise<LineupState> {
      log.push(period == null ? "GET lineup" : `GET lineup ${period}`);
      const board = boardOn(period ?? TODAY);
      await (held.get(period ?? TODAY) ?? tick());
      return board;
    },
    /** One day of a request. Throws why it isn't made. */
    make(day: LineupDay, asShown: boolean): DaySent {
      const period = day.scoring_period_id;
      const before = boardOn(period);
      const answer = { scoring_period_id: period, lineup: null, verified: false, refusal: null, ir_counts_from: null };
      const slots = slotsOn(period);
      if (day.slots.every((s) => slots.get(s.player_id) === s.to_slot_id)) return { ...answer, outcome: "had_it" };
      if (asShown && day.roster_version != null && day.roster_version !== before.roster_version)
        throw new ApiError({ status: 409, code: ROSTER_STALE, message: "Your lineup changed", data: { lineup: before } });
      if (this.refuse.has(period)) throw new ApiError({ status: 409, code: ROSTER_WRITE_REJECTED, message: "ESPN rejected the lineup change" });
      for (const s of day.slots) slots.set(s.player_id, s.to_slot_id);
      edits.set(period, slots);
      const seen = !this.unverified.has(period);
      return { ...answer, outcome: "sent", lineup: seen ? boardOn(period) : before, verified: seen };
    },
    /** POST /teams/{id}/lineups. */
    async post(body: SendLineupsRequest): Promise<SendLineupsData> {
      log.push(`POST lineups ${body.days.map((d) => d.scoring_period_id).join(" ")}`);
      await tick();
      const days: DaySent[] = [];
      for (const day of body.days) {
        const rest = { scoring_period_id: day.scoring_period_id, lineup: null, verified: false, ir_counts_from: null };
        if (days.some((d) => d.outcome === "refused")) {
          days.push({ ...rest, outcome: "not_sent", refusal: null });
          continue;
        }
        try {
          days.push(this.make(day, !days.some((d) => d.outcome === "sent")));
        } catch (err) {
          if (days.length === 0) throw err;
          const e = err as ApiError;
          days.push({ ...rest, outcome: "refused", refusal: { status_code: e.status, code: e.code!, message: e.message, data: e.data as Record<string, unknown> } });
        }
      }
      return { days };
    },
    /** Any other read the desk shows the roster through. */
    async other(name: string) {
      log.push(`GET ${name}`);
      await tick();
      return { name };
    },
  };
}

type Espn = ReturnType<typeof fakeEspn>;

let client: QueryClient;
let unsubscribe: Array<() => void> = [];

afterEach(() => {
  unsubscribe.forEach((u) => u());
  unsubscribe = [];
  client.clear();
});

/** Until no read is in flight. */
async function idle() {
  for (let i = 0; i < 50 && (i < 2 || client.isFetching() > 0); i++) await tick();
  expect(client.isFetching()).toBe(0);
}

/**
 * The Week desk's reads that a send touches, mounted as the desk mounts them:
 * today's lineup, the later days', today's moves, the live matchup and the week.
 */
async function desk(espn: Espn) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const watch = (queryKey: QueryKey, queryFn: () => Promise<unknown>, staleTime: number) => {
    const observer = new QueryObserver(client, { queryKey, queryFn, staleTime });
    unsubscribe.push(observer.subscribe(() => {}));
  };
  watch(lineupKeys.state(TEAM), () => espn.read(), 30_000);
  for (let day = 1; day < DAYS; day++) watch(lineupKeys.day(TEAM, periodOf(day)), () => espn.read(periodOf(day)), 60_000);
  watch(lineupKeys.actions(TEAM), () => espn.other("actions"), 120_000);
  watch(matchupKeys.live(TEAM), () => espn.other("live"), 30_000);
  watch(matchupKeys.week(TEAM), () => espn.other("week"), 60_000);
  await idle();
  espn.reset();
}

const cached = (day: number) =>
  client.getQueryData<LineupState>(day === 0 ? lineupKeys.state(TEAM) : lineupKeys.day(TEAM, periodOf(day)));

/** A send as useTeamWrites makes it: every day in one request, each with the board on screen when it began. */
async function send(espn: Espn, staged: Record<number, Staged>) {
  const days = Object.keys(staged)
    .map(Number)
    .sort((a, b) => a - b)
    .map((day) => ({ scoring_period_id: periodOf(day), slots: slotsOf(staged[day]), roster_version: cached(day)!.roster_version }));
  let sent: DaySent[] = [];
  let failed: unknown;
  try {
    sent = await sendLineupDays(client, TEAM, (body) => espn.post(body), { days });
  } catch (err) {
    failed = err;
  }
  const beforeSettle = [...espn.log];
  settleLineups(client, TEAM, sent, failed);
  return { sent, outcomes: sent.map((d) => d.outcome), failed: failed as ApiError | undefined, beforeSettle };
}

/** How many of the log's requests start with `prefix`. */
const count = (espn: Espn, prefix: string) => espn.log.filter((r) => r.startsWith(prefix)).length;

/** Every day's cached board is the lineup ESPN holds for it. */
function expectDeskMatchesEspn(espn: Espn) {
  for (let day = 0; day < DAYS; day++) {
    expect({ day, version: cached(day)?.roster_version }).toEqual({ day, version: espn.boardOn(periodOf(day)).roster_version });
  }
}

/** The later days read again, by their ESPN day. */
const laterReads = (espn: Espn) => espn.log.filter((r) => r.startsWith("GET lineup ")).map((r) => Number(r.slice(11))).sort();
const THE_REST = ["GET actions", "GET live", "GET week"];
const others = (espn: Espn) => espn.log.filter((r) => !r.startsWith("GET lineup") && !r.startsWith("POST")).sort();

describe("a send", () => {
  test("of today: one request, then each later day, today's moves, live and the week once", async () => {
    const espn = fakeEspn();
    await desk(espn);
    const { outcomes, beforeSettle } = await send(espn, { 0: SWAP_A });
    await idle();

    expect(outcomes).toEqual(["sent"]);
    expect(beforeSettle).toEqual(["POST lineups 20"]);
    // Today's board came back with the write; the later days inherited the edit and are read again.
    expect(laterReads(espn)).toEqual([21, 22, 23, 24, 25, 26]);
    expect(espn.log).not.toContain("GET lineup");
    expect(others(espn)).toEqual(THE_REST);
    expectDeskMatchesEspn(espn);
  });

  test("of a later day: the days before it stay, the day itself comes back with the write", async () => {
    const espn = fakeEspn();
    await desk(espn);
    await send(espn, { 3: SWAP_A });
    await idle();

    // Days 4-6 may have inherited the edit; days 1-2 can't have.
    expect(laterReads(espn)).toEqual([24, 25, 26]);
    expect(count(espn, "GET lineup")).toBe(4);        // and today's board
    expect(others(espn)).toEqual(THE_REST);
    expectDeskMatchesEspn(espn);
  });

  test("of three days: one request, and one wave of reads after it", async () => {
    const espn = fakeEspn();
    await desk(espn);
    const invalidated: QueryKey[] = [];
    const invalidate = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((filters, options) => {
      if (filters?.queryKey) invalidated.push(filters.queryKey);
      return invalidate(filters, options);
    }) as typeof client.invalidateQueries;

    const { outcomes, beforeSettle } = await send(espn, { 0: SWAP_A, 2: SWAP_B, 4: { [BENCH_A]: BE, [UT_A]: UT } });
    await idle();

    expect(outcomes).toEqual(["sent", "sent", "sent"]);
    expect(beforeSettle).toEqual(["POST lineups 20 22 24"]);
    // The later days that didn't come back with it, today's board, and what else shows the roster.
    expect(laterReads(espn)).toEqual([21, 23, 25, 26]);
    expect(count(espn, "GET lineup")).toBe(5);
    expect(others(espn)).toEqual(THE_REST);
    expect(invalidated.filter((k) => k[1] === "day")).toHaveLength(1);
    expect(invalidated.filter((k) => k[1] === "actions")).toHaveLength(1);
    expectDeskMatchesEspn(espn);
  });

  test("a day the one before it has lined up already is read again: the page didn't show it so", async () => {
    const espn = fakeEspn();
    await desk(espn);
    const { outcomes } = await send(espn, { 0: SWAP_A, 2: SWAP_A });
    await idle();

    expect(outcomes).toEqual(["sent", "had_it"]);
    expect(laterReads(espn)).toEqual([21, 22, 23, 24, 25, 26]);
    expectDeskMatchesEspn(espn);
  });

  test("puts its boards on screen without waiting for the reads after it", async () => {
    const espn = fakeEspn();
    await desk(espn);
    const releases = [21, 22, 23, 24, 25, 26].map((p) => espn.hold(p));
    const { sent } = await send(espn, { 0: SWAP_A });
    expect(cached(0)).toEqual(sent[0].lineup!);
    expect(client.isFetching()).toBeGreaterThan(0);

    releases.forEach((r) => r());
    await idle();
    expectDeskMatchesEspn(espn);
  });

  // Today's board lives under its own key, outside the later days' call-off.
  test.each([[3, lineupKeys.day(TEAM, 23)], [0, lineupKeys.state(TEAM)]])(
    "calls off a read of day %d that went out before it, so the old lineup doesn't land over the new one",
    async (day, queryKey) => {
      const espn = fakeEspn();
      await desk(espn);
      const release = espn.hold(periodOf(day));
      const inFlight = client.refetchQueries({ queryKey, exact: true });
      await tick();

      const { sent } = await send(espn, { [day]: SWAP_A });
      release();
      await inFlight;
      await idle();
      expect(cached(day)!.roster_version).toBe(sent[0].lineup!.roster_version);
      expectDeskMatchesEspn(espn);
    }
  );

  test("a board ESPN doesn't show the moves on yet is read again with the rest", async () => {
    const espn = fakeEspn();
    espn.unverified.add(23);
    await desk(espn);
    await send(espn, { 3: SWAP_A });
    await idle();
    expect(laterReads(espn)).toEqual([23, 24, 25, 26]);
    expectDeskMatchesEspn(espn);
  });

  test("today's own board too, once: the live wire says when the league has changed", async () => {
    const espn = fakeEspn();
    espn.unverified.add(TODAY);
    await desk(espn);
    await send(espn, { 0: SWAP_A });
    await idle();
    expect(espn.log.filter((r) => r === "GET lineup")).toHaveLength(1);
    expectDeskMatchesEspn(espn);
  });
});

describe("a send that fails", () => {
  test("part way: the days before it stay made, and the later days are read again", async () => {
    const espn = fakeEspn();
    espn.refuse.add(22);
    await desk(espn);
    const { sent, outcomes } = await send(espn, { 0: SWAP_A, 2: SWAP_B, 4: { [BENCH_A]: BE, [UT_A]: UT } });
    await idle();

    expect(outcomes).toEqual(["sent", "refused", "not_sent"]);
    expect(refusalOf(sent[1])).toMatchObject({ status: 409, code: ROSTER_WRITE_REJECTED, message: "ESPN rejected the lineup change" });
    expect([refusalOf(sent[0]), refusalOf(sent[2])]).toEqual([null, null]);
    expect(laterReads(espn)).toEqual([21, 22, 23, 24, 25, 26]);
    expect(others(espn)).toEqual(THE_REST);
    expectDeskMatchesEspn(espn);
  });

  test("on a board that had moved on ESPN: it is put on screen, and every later day is read again", async () => {
    const espn = fakeEspn();
    await desk(espn);
    espn.editElsewhere(21, SWAP_B);
    const { failed } = await send(espn, { 1: SWAP_A });
    await idle();

    expect(failed?.code).toBe(ROSTER_STALE);
    expect(laterReads(espn)).toEqual([21, 22, 23, 24, 25, 26]);
    // Nothing was made: the roster's other reads are left alone.
    expect(others(espn)).toEqual([]);
    expectDeskMatchesEspn(espn);
  });

  test("on today's: the board that came back is on screen, so the retry goes with ESPN's version", async () => {
    const espn = fakeEspn();
    await desk(espn);
    espn.editElsewhere(TODAY, SWAP_B);
    const { failed } = await send(espn, { 0: SWAP_A });
    await idle();
    expect(failed?.code).toBe(ROSTER_STALE);
    expect(espn.log).not.toContain("GET lineup");
    expectDeskMatchesEspn(espn);

    espn.reset();
    expect((await send(espn, { 0: SWAP_A })).outcomes).toEqual(["sent"]);
    await idle();
    expectDeskMatchesEspn(espn);
  });

  test("with a refusal and nothing made: nothing is read again", async () => {
    const espn = fakeEspn();
    espn.refuse.add(20);
    await desk(espn);
    const { failed } = await send(espn, { 0: SWAP_A });
    await idle();
    expect(failed?.code).toBe(ROSTER_WRITE_REJECTED);
    expect(espn.log).toEqual(["POST lineups 20"]);
  });

  test("without an answer: nobody knows what was made, so all of it is read again", async () => {
    const espn = fakeEspn();
    await desk(espn);
    const post = espn.post.bind(espn);
    espn.post = async (body) => {
      await post(body);
      throw new ApiError({ status: 0, kind: "timeout", message: "Request timed out" });
    };
    await send(espn, { 0: SWAP_A, 2: SWAP_B });
    await idle();
    expect(laterReads(espn)).toEqual([21, 22, 23, 24, 25, 26]);
    expect(espn.log).toContain("GET lineup");
    expect(others(espn)).toEqual(THE_REST);
    expectDeskMatchesEspn(espn);
  });
});

test("a move to IR that counts from tomorrow is told once, with the day", () => {
  expect(irLater([{ ir_counts_from: null }])).toBeNull();
  expect(irLater([{ ir_counts_from: "2027-01-01" }, { ir_counts_from: null }])).toBe(
    "Today's games have started, so the move to or from IR counts from Fri, Jan 1"
  );
});
