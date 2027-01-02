import { describe, expect, test } from "bun:test";
import { catValue, scoringSay, signedWorth, worthSay } from "@cv/core/desks/draft/format";
import { catColumns, catSay, positionsOf, rosterSpots, valueSay } from "@cv/core/desks/draft/tables";
import { columnsFor, gamesOf, matchesView, playoffDetail, positionsAt, sortInUse, worthOf, type BoardView } from "@cv/core/lib/draft-board";
import { formatGradedTotal, pickColumnsFor, signedGain } from "@cv/core/lib/draft-recap";
import { rosterEntryOf } from "@cv/core/lib/draft-roster";
import { SPORT_TABLES } from "@cv/core/lib/generated/sports";
import { SPORTS } from "@cv/core/lib/sports";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import type { DraftBoardMeta, DraftBoardResult, DraftBoardRow, DraftRecapResult, DraftSession } from "@cv/core/types/draft";

// What a draft room shows when it drafts another sport than basketball: a player is worth his season, counts at
// every position he may play, and a category is written the way its sport writes it.

const { nba, mlb } = SPORTS;

const row = (over: Partial<DraftBoardRow>) =>
  ({ player_id: 1, name: "A Player", primary_position: null, positions: null, value: null, season_value: null, season_games: 65, projected_gp: null, last_season_gp: null, categories: null, ...over }) as DraftBoardRow;
const ACE = row({ primary_position: "SP", positions: ["SP", "P"], value: 15, season_value: 424.3, season_games: 28.4 });
const TWO_WAY = row({ primary_position: "DH", positions: ["DH", "UTIL", "SP", "P"], value: 4.1, season_value: 662.8, season_games: 140.5 });
const CENTER = row({ primary_position: "C", positions: ["C", "PF/C", "UT"], value: 58.2, projected_gp: 70 });

const SCORED = [
  { key: "hr", label: "HR", higher_is_better: true, is_rate: false },
  { key: "avg", label: "AVG", higher_is_better: true, is_rate: true },
  { key: "k", label: "K", higher_is_better: true, is_rate: false },
  { key: "era", label: "ERA", higher_is_better: false, is_rate: true },
];
const meta = (over: Partial<DraftBoardMeta>) => ({ value_kind: "fpts", rank_basis: "espn", categories: [], punts: [], playoffs: null, live_ranks: null, ...over }) as DraftBoardMeta;
const keys = (...of: Parameters<typeof columnsFor>) => columnsFor(...of).map((c) => c.key as string);

describe("a baseball board", () => {
  test("says what a season is worth, and how much of that is over the last starter at his position", () => {
    expect([worthOf(ACE), gamesOf(ACE), worthOf(CENTER), gamesOf(CENTER)]).toEqual([424.3, 28, 58.2, 70]);
    expect([worthSay(1443.2, mlb), worthSay(58.24, nba)]).toEqual(["1,443", "58.2"]);
    expect([172.6, -1443.2, 0.2].map((v) => signedWorth(v, mlb))).toEqual(["+173", "-1,443", "0"]);
    expect(signedWorth(1.64, nba)).toBe("+1.6");
    const points = keys(meta({}), mlb);
    expect(points).toContain("season_value");
    expect(points).toContain("over");
    expect(points).not.toContain("value");
    expect(points).not.toContain("projected_gp");
    expect(keys(meta({}))).not.toContain("season_value");
  });

  test("has a player at every position he may play, where basketball has the one he is listed at", () => {
    expect(positionsAt(TWO_WAY, mlb)).toEqual(["DH", "SP"]);
    expect(positionsAt(CENTER)).toEqual(["C"]);
    // Nobody has said where he may play yet
    expect(positionsAt(row({ primary_position: "RP" }), mlb)).toEqual(["RP"]);
    expect(positionsOf([ACE, TWO_WAY], mlb)).toEqual(["DH", "SP"]);
    const view: BoardView = { sortKey: "board_rank", sortDirection: "asc", positionFilter: "SP", hideCapped: false, onlyLikelyGone: false, search: "" };
    expect([ACE, TWO_WAY, CENTER].map((r) => matchesView(r, view, mlb))).toEqual([true, true, false]);
  });

  test("cut to pitchers, leaves out the hitters' categories", () => {
    const cats = meta({ value_kind: "cat_value", categories: SCORED });
    const scored = (position?: string) => columnsFor(cats, mlb, position).flatMap((c) => c.category?.key ?? []);
    expect([scored(), scored("SP"), scored("C")]).toEqual([["hr", "avg", "k", "era"], ["k", "era"], ["hr", "avg"]]);
    expect(columnsFor(cats, nba, "C").flatMap((c) => c.category?.key ?? [])).toHaveLength(4);
  });

  test("sorted by a column that isn't there any more, it opens at the top of the big board, not at its bottom", () => {
    const cats = meta({ value_kind: "cat_value", categories: SCORED });
    const byHomers = { sortKey: "cat:hr", sortDirection: "desc" } as const;
    expect(sortInUse(byHomers, columnsFor(cats, mlb))).toEqual(byHomers);
    const top = { sortKey: "board_rank", sortDirection: "asc" } as const;
    expect(sortInUse(byHomers, columnsFor(cats, mlb, "SP"))).toEqual(top);
    expect(sortInUse(byHomers, columnsFor(meta({})))).toEqual(top);
    // And the first press on its header turns it round, whatever column is remembered
    useDraftRoomStore.setState(byHomers);
    useDraftRoomStore.getState().toggleSort("board_rank", top);
    expect(useDraftRoomStore.getState()).toMatchObject({ sortKey: "board_rank", sortDirection: "desc" });
    // Turned round by hand, the big board stays that way
    expect(sortInUse({ sortKey: "board_rank", sortDirection: "desc" }, columnsFor(cats, mlb))).toEqual({ sortKey: "board_rank", sortDirection: "desc" });
  });

  test("writes a season's counts whole and an ERA to two places", () => {
    const [hr, avg, , era] = SCORED;
    expect([catValue(41.2, hr!, mlb), catValue(0.2915, avg!, mlb), catValue(3.184, era!, mlb)]).toEqual(["41", ".291", "3.18"]);
    expect([catValue(7.25, { key: "ast", is_rate: false }, nba), catValue(0.512, { key: "fg_pct", is_rate: true }, nba)]).toEqual(["7.3", ".512"]);
    const cols = catColumns(meta({ value_kind: "cat_value", categories: SCORED }), mlb);
    // A pitcher has nothing under home runs
    expect(cols.map((c) => catSay({ k: 221, era: 3.44 }, c))).toEqual(["", "", "221", "3.44"]);
  });

  test("says nothing of light nights, which baseball hardly has", () => {
    const playoffs = { label: "W22-25", weeks: [] } as unknown as Parameters<typeof playoffDetail>[1];
    const r = row({ playoff_games: 25, playoff_games_by_week: [6, 6, 7, 6], playoff_light_games: 2 });
    expect(playoffDetail(r, playoffs)).toContain("light nights");
    expect(playoffDetail(r, playoffs, mlb)).not.toContain("light");
  });
});

test("the positions a board is cut to are slots of the sport's own table", () => {
  for (const sport of Object.values(SPORTS)) {
    const slots = SPORT_TABLES[sport.key].slots.map((slot) => slot.name);
    expect(sport.draft.positions.filter((p) => !slots.includes(p))).toEqual([]);
  }
  expect(nba.draft.positions).toEqual(SPORT_TABLES.nba.positions);
});

describe("the rest of a baseball room", () => {
  test("a player just drafted carries his season onto the roster", () => {
    expect(rosterEntryOf(ACE)).toMatchObject({ season_value: 424.3, season_games: 28.4 });
    expect(rosterEntryOf(CENTER)).toMatchObject({ season_value: null, season_games: null, projected_gp: 70 });
    expect([valueSay(424.3, mlb), valueSay(58.2), valueSay(null, mlb)]).toEqual(["424", "58.2", "-"]);
  });

  test("the recap's roster has whole seasons, never what one is over the last starter", () => {
    const players = [{ ...ACE, player_id: 1, name: "An Ace" }, row({ player_id: 2, name: "Nobody projects him", positions: ["SP", "P"] })];
    const picks = players.map((p, i) => ({ overall_pick: i + 1, player_id: p.player_id, player_name: p.name, by_me: true }));
    const board = { roster: players.map((p, i) => ({ ...rosterEntryOf(p), overall_pick: i + 1 })), meta: null } as unknown as DraftBoardResult;
    const recap = { picks: picks.map((p) => ({ ...p, value: 173 })), meta: null } as unknown as DraftRecapResult;
    const worth = (sport: string) => rosterSpots({ sport, picks } as unknown as DraftSession, board, recap).flatMap((s) => (s.man ? [s.man.value] : []));
    expect(worth("mlb")).toEqual([424.3, null]);
    expect(worth("nba")).toEqual([173, 173]);
  });

  test("the recap's worth is over the last starter, and ESPN's dollars stay dollars", () => {
    const label = (sport: typeof nba) => pickColumnsFor(null, sport).find((c) => c.key === "value")?.label;
    expect([label(nba), label(mlb)]).toEqual(["Value", "VOR"]);
    expect([signedGain(208.6, "value_over_slot", mlb), signedGain(-16, "market_value_over_slot", mlb)]).toEqual(["+209", "-16.0"]);
    expect(formatGradedTotal(-1345.5, "value_over_slot", mlb)).toBe("-1,345");
  });

  test("how it is scored is said in the sport's own words", () => {
    expect([scoringSay({ scoring_format: "categories", sport: "nba" }), scoringSay({ scoring_format: "categories", sport: "mlb" }), scoringSay({ scoring_format: "points", sport: "mlb" })]).toEqual(["9-cat", "categories", "points"]);
  });
});
