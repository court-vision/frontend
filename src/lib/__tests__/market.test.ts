import { describe, expect, test } from "bun:test";
import { buildWeekGrid } from "../week-grid";
import { etInstant } from "../local-time";
import { sourceFromStreamer } from "../week-source";
import { DEMO_BREAKOUTS, DEMO_STREAMERS, DEMO_TODAY, demoBoard, demoDailyStreamers, demoSource } from "../week-demo";
import {
  DEFAULT_FILTERS,
  NO_DROP,
  addsCountFrom,
  better,
  dropCandidates,
  firstTipAt,
  gainOf,
  joinBreakouts,
  matchesFilters,
  oneDayTarget,
  openSpots,
  rankingDrops,
  rosterRoom,
  stripFor,
} from "../market";
import { dropPrice, faValue, nightly } from "../live-prices";

const source = demoSource();
const board = demoBoard();
const base = buildWeekGrid({ source, board, staged: {}, incoming: null, viewDay: DEMO_TODAY, mode: "best" });
const fa = (name: string) => DEMO_STREAMERS.find((f) => f.name === name)!;
const withFa = (name: string, replaces: number, firstDay: number | null = null) =>
  buildWeekGrid({
    source,
    board,
    staged: {},
    incoming: { player: sourceFromStreamer(fa(name), source.days, null, firstDay), replaces },
    viewDay: DEMO_TODAY,
    mode: "best",
  });

describe("gains", () => {
  test("the week's change is the sum of each day's", () => {
    const hart = source.mine.find((p) => p.name === "Josh Hart")!.id;
    const g = gainOf(base, withFa("Toumani Camara", hart), hart);
    expect(g.byDay).toHaveLength(7);
    expect(g.byDay[0]).toBe(0); // Monday is played
    expect(Math.abs(g.byDay.reduce((a, b) => a + b, 0) - g.week)).toBeLessThan(0.2);
    expect(g.week).toBeGreaterThan(0);
  });

  test("an add after today's first tip counts from tomorrow", () => {
    expect(addsCountFrom(source, board)).toBe(DEMO_TODAY + 1);
    const hart = source.mine.find((p) => p.name === "Josh Hart")!.id;
    const now = gainOf(base, withFa("Toumani Camara", hart, DEMO_TODAY + 1), hart);
    const before = gainOf(base, withFa("Toumani Camara", hart), hart);
    // Camara plays tonight: counting it is worth his average; after the first tip it isn't counted.
    expect(before.byDay[DEMO_TODAY]).toBeGreaterThan(0);
    expect(now.byDay[DEMO_TODAY]).toBeLessThanOrEqual(0);
  });

  test("before any game tips, today still counts", () => {
    const quiet = {
      ...source,
      mine: source.mine.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
      opponents: source.opponents.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
    };
    const calm = { ...board, players: board.players.map((p) => ({ ...p, game_started: false })) };
    const beforeTip = etInstant(board.nba_date, "18:59")!;
    expect(addsCountFrom(quiet, calm, beforeTip)).toBeNull();
  });

  test("the slate's first tip turns it, even when neither roster has a game under way", () => {
    const quiet = {
      ...source,
      mine: source.mine.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
      opponents: source.opponents.map((p) => ({ ...p, games: p.games.map((g, i) => (i === DEMO_TODAY && g ? { ...g, status: "scheduled" as const, fpts: null } : g)) })),
    };
    // The slate tips at 4 PM ET (a matinee nobody here plays in); both rosters' games come later.
    const calm = { ...board, first_game_time_et: "16:00", players: board.players.map((p) => ({ ...p, game_started: false })) };
    expect(firstTipAt(quiet, calm)).toBe(etInstant(board.nba_date, "16:00"));
    expect(addsCountFrom(quiet, calm, etInstant(board.nba_date, "15:59")!)).toBeNull();
    expect(addsCountFrom(quiet, calm, etInstant(board.nba_date, "16:00")!)).toBe(DEMO_TODAY + 1);
    // Only today's board says when today tips: another day's, or a day without games, says nothing.
    const tomorrow = { ...calm, nba_date: source.days[DEMO_TODAY + 1].date };
    expect(firstTipAt(quiet, tomorrow)).toBeNull();
    expect(addsCountFrom(quiet, tomorrow, etInstant(board.nba_date, "23:00")!)).toBeNull();
    expect(addsCountFrom(quiet, { ...calm, first_game_time_et: null }, etInstant(board.nba_date, "23:00")!)).toBeNull();
  });

  test("the one-day search never asks for a played day, or one past the week", () => {
    const days = source.days;
    const last = days.length - 1;
    // Before today's first tip: the asked-for day, or today when a played day is asked.
    expect(oneDayTarget(days, DEMO_TODAY, null)).toBe(DEMO_TODAY);
    expect(oneDayTarget(days, 0, null)).toBe(DEMO_TODAY);
    expect(oneDayTarget(days, last, null)).toBe(last);
    // After it: tomorrow at the earliest.
    expect(oneDayTarget(days, DEMO_TODAY, DEMO_TODAY + 1)).toBe(DEMO_TODAY + 1);
    // The last day after its first tip: an add counts next week, so there is no day to search.
    expect(oneDayTarget(days, last, last + 1)).toBeNull();
    expect(oneDayTarget([], 0, null)).toBeNull();
  });

  test("ranking prefers the asked-for day, then the week", () => {
    const a = { dropId: 1, week: 10, byDay: [0, 5, 0, 0, 0, 0, 0] };
    const b = { dropId: 2, week: 12, byDay: [0, 2, 0, 0, 0, 0, 0] };
    expect(better(a, b, null).dropId).toBe(2);
    expect(better(a, b, 1).dropId).toBe(1);
    expect(better(null, a, 1).dropId).toBe(1);
  });
});

describe("roster", () => {
  test("drop candidates are the cheapest to lose the rest of the season, never IR", () => {
    const ids = dropCandidates(source, board, 3);
    const costs = ids.map((id) => dropPrice(source.mine.find((p) => p.id === id)!));
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    expect(Math.max(...costs)).toBeLessThanOrEqual(Math.min(...source.mine.filter((p) => !ids.includes(p.id)).map(dropPrice)));
  });

  test("a slow fortnight does not make a player the drop: his rest of the season does", () => {
    const byName = (id: number) => source.mine.find((p) => p.id === id)!.name;
    const murray = source.mine.find((p) => p.name === "Keegan Murray")!;
    // His recent average is the roster's lowest; over the rest of the season Kessler is worth less.
    expect(murray.avg).toBe(Math.min(...source.mine.map((p) => p.avg)));
    expect(dropCandidates(source, board, 2).map(byName)).toEqual(["Walker Kessler", "Keegan Murray"]);
  });

  test("with no rest-of-season price the lowest projected go first, as before", () => {
    const unpriced = { ...source, mine: source.mine.map((p) => ({ ...p, season: null })) };
    const ids = dropCandidates(unpriced, board, 3);
    const avgs = ids.map((id) => source.mine.find((p) => p.id === id)!.avg);
    expect(avgs).toEqual([...avgs].sort((a, b) => a - b));
    expect(source.mine.find((p) => p.id === ids[0])!.name).toBe("Keegan Murray");
    // A roster priced in part: the unpriced player is weighed at his average beside the others' prices.
    const mixed = { ...source, mine: source.mine.map((p) => (p.name === "Walker Kessler" ? { ...p, season: null } : p)) };
    expect(dropPrice(mixed.mine.find((p) => p.name === "Walker Kessler")!)).toBe(28);
  });

  test("a row assumes one drop when the roster is priced, and tries them all when it is not", () => {
    expect(rankingDrops([7, 8, 9], 0, false)).toEqual([7, 8, 9]);
    expect(rankingDrops([7, 8, 9], 1, false)).toEqual([7, 8, 9, NO_DROP]);
    // Priced: the cheapest to lose, whatever the week says; with room, nobody is given up.
    expect(rankingDrops([7, 8, 9], 0, true)).toEqual([7]);
    expect(rankingDrops([7, 8, 9], 2, true)).toEqual([NO_DROP]);
    expect(rankingDrops([], 0, true)).toEqual([]);
  });

  test("a priced row never assumes a drop that would be refused while another is free", () => {
    // A stream lane's holder, or a player already leaving for a scheduled pickup, is often the cheapest to lose.
    const held = new Set([7]);
    expect(rankingDrops([7, 8, 9], 0, true, held)).toEqual([8]);
    expect(rankingDrops([7, 8, 9], 0, true, new Set([7, 8]))).toEqual([9]);
    // Every candidate held: the cheapest stands, and the tray says why he cannot go.
    expect(rankingDrops([7, 8], 0, true, new Set([7, 8]))).toEqual([7]);
    // Room needs no drop, and without prices every candidate is tried as before.
    expect(rankingDrops([7, 8, 9], 1, true, held)).toEqual([NO_DROP]);
    expect(rankingDrops([7, 8, 9], 0, false, held)).toEqual([7, 8, 9]);
  });

  test("a protected player is never offered as a drop", () => {
    const lowest = dropCandidates(source, board, 3);
    const without = dropCandidates(source, board, 3, new Set([lowest[0]]));
    expect(without).not.toContain(lowest[0]);
    expect(without).toHaveLength(3);
    expect(without.slice(0, 2)).toEqual(lowest.slice(1));
  });

  test("a full roster has no room; an empty spot does", () => {
    expect(rosterRoom(board)).toBe(0);
    expect(rosterRoom({ ...board, players: board.players.slice(1) })).toBe(1);
    expect(rosterRoom(null)).toBe(0);
  });

  test("open spots: active spots no counted game fills", () => {
    const open = openSpots(base);
    expect(open[0]).toBe(0);
    expect(open[DEMO_TODAY]).toBeGreaterThan(0);
    expect(open.every((n) => n >= 0 && n <= 10)).toBe(true);
  });
});

describe("a free agent's price", () => {
  const camara = fa("Toumani Camara");

  test("each game is worth that night's own price, and his per-game figure is their average", () => {
    const priced = { ...camara, live_values: camara.game_days.map((_, i) => (i === 0 ? 8 : 30)) };
    const p = sourceFromStreamer(priced, source.days);
    expect(camara.game_days.map((d) => p.dayAvg?.[d])).toEqual(priced.live_values);
    expect(p.dayAvg?.[0]).toBeNull(); // Monday is played: no price, no game
    expect(p.avg).toBeCloseTo((8 + 30 * (camara.game_days.length - 1)) / camara.game_days.length, 6);

    const hart = source.mine.find((x) => x.name === "Josh Hart")!.id;
    const grid = buildWeekGrid({ source, board, staged: {}, incoming: { player: p, replaces: hart }, viewDay: DEMO_TODAY, mode: "best" });
    const row = grid.rows.find((r) => r.kind === "incoming")!;
    expect(camara.game_days.map((d) => row.cells[d].value)).toEqual(priced.live_values);
  });

  test("a doubtful first night lowers that day's gain and leaves the later ones alone", () => {
    const hart = source.mine.find((x) => x.name === "Josh Hart")!.id;
    const gain = (values: number[]) =>
      gainOf(
        base,
        buildWeekGrid({
          source, board, staged: {}, viewDay: DEMO_TODAY, mode: "best",
          incoming: { player: sourceFromStreamer({ ...camara, live_values: values }, source.days), replaces: hart },
        }),
        hart
      );
    const [first, ...rest] = camara.game_days;
    const sure = gain(camara.game_days.map(() => 30));
    const doubtful = gain(camara.game_days.map((_, i) => (i === 0 ? 8 : 30)));
    expect(doubtful.byDay[first]).toBeLessThan(sure.byDay[first]);
    expect(rest.map((d) => doubtful.byDay[d])).toEqual(rest.map((d) => sure.byDay[d]));
    expect(doubtful.week).toBeLessThan(sure.week);
  });

  test("unpriced, or priced for other days than he plays, he reads as his recent average", () => {
    const none = { ...camara, live_values: null };
    expect(nightly(none)).toBeNull();
    expect(faValue(none)).toEqual({ value: camara.avg_points_last_n!, live: false });
    expect(sourceFromStreamer(none, source.days).dayAvg).toBeUndefined();
    expect(sourceFromStreamer(none, source.days).avg).toBe(camara.avg_points_last_n!);
    expect(nightly({ ...camara, live_values: [30] })).toBeNull();
    expect(nightly({ ...camara, live_values: [] })).toBeNull();
  });

  test("the figure a row shows is the asked-for day's price, else his games left averaged", () => {
    const priced = { ...camara, game_days: [2, 4], live_values: [12, 30] };
    expect(faValue(priced, 2)).toEqual({ value: 12, live: true });
    expect(faValue(priced, 3)).toEqual({ value: 21, live: true }); // no game that day: the week's figure
    expect(faValue(priced)).toEqual({ value: 21, live: true });
  });

  test("his figure counts only the games a pickup reaches", () => {
    const priced = { ...camara, game_days: [2, 4], live_values: [8, 30] };
    // After day 2's first tip an add made now counts from day 3: only the later game is his to play for you.
    expect(faValue(priced, null, 3)).toEqual({ value: 30, live: true });
    expect(faValue(priced, null, 2)).toEqual({ value: 19, live: true });
    // The one-day market keeps the asked-for day's own price.
    expect(faValue(priced, 4, 3)).toEqual({ value: 30, live: true });
    // No game left that it reaches: nothing to price, so his recent average.
    expect(faValue(priced, null, 5)).toEqual({ value: camara.avg_points_last_n!, live: false });
  });

  test("the demo's day-to-day free agent is priced lower on his first night", () => {
    const eason = fa("Tari Eason");
    expect(eason.injury_status).toBe("DAY_TO_DAY");
    const [first, ...later] = eason.live_values!;
    expect(first).toBeLessThan(later[0]);
    expect(eason.live_week).toBeCloseTo(eason.live_values!.reduce((a, v) => a + v, 0), 2);
  });
});

describe("the pane's rows", () => {
  test("a strip lights the games that land in an open spot", () => {
    const camara = fa("Toumani Camara");
    const open = [0, 2, 0, 1, 1, 1, 1];
    const strip = stripFor(camara, source.days, open);
    camara.game_days.forEach((d) => expect(strip[d]).toBe(open[d] > 0 ? "open" : "busy"));
    expect(strip.filter((x, i) => !camara.game_days.includes(i)).every((x) => x === "none")).toBe(true);
    // After today's first tip, tonight's game is too soon to count.
    expect(stripFor(camara, source.days, open, DEMO_TODAY + 1)[DEMO_TODAY]).toBe("past");
  });

  test("filters: position, back-to-backs, injuries, waivers, name or team", () => {
    const pool = DEMO_STREAMERS;
    const only = (patch: Partial<typeof DEFAULT_FILTERS>) => pool.filter((f) => matchesFilters(f, { ...DEFAULT_FILTERS, ...patch }));
    expect(only({ position: "C" }).every((f) => f.valid_positions.includes("C"))).toBe(true);
    expect(only({ b2bOnly: true }).every((f) => f.has_b2b)).toBe(true);
    expect(only({ hideInjured: true }).some((f) => f.injured)).toBe(false);
    expect(only({ hideWaivers: true }).some((f) => f.acquisition_status === "waivers")).toBe(false);
    expect(only({ query: "tor" }).map((f) => f.team)).toEqual(["TOR", "TOR"]);
    expect(only({ query: "camara" })).toHaveLength(1);
  });

  test("breakouts join the pool; a beneficiary not on the market comes back alone", () => {
    const rows = joinBreakouts(DEMO_BREAKOUTS, DEMO_STREAMERS);
    expect(rows.filter((r) => r.fa).map((r) => r.fa!.name)).toEqual(["Dyson Daniels", "Scotty Pippen Jr.", "Moussa Diabaté"]);
    expect(rows.find((r) => !r.fa)?.candidate.beneficiary.name).toBe("Kelly Oubre Jr.");
  });

  test("the one-day search has only players with a game that day", () => {
    const wed = demoDailyStreamers(2);
    expect(wed.length).toBeGreaterThan(0);
    expect(wed.every((f) => f.game_days.includes(2))).toBe(true);
    expect(NO_DROP).toBeLessThan(0);
  });
});
