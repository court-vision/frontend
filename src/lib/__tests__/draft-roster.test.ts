import { describe, expect, test } from "bun:test";
import {
  DEFAULT_ROUNDS,
  canonicalSlot,
  draftableSpots,
  congestionSummary,
  keeperStatuses,
  lastPick,
  myRoster,
  seatedRoster,
  type RosterPlayer,
  weekSpan,
} from "@cv/core/lib/draft-roster";
import type { DraftCongestion, DraftKeeperOut, DraftLineup, DraftPick, DraftRosterEntry } from "@cv/core/types/draft";

const ESPN_SLOTS = { PG: 1, SG: 1, SF: 1, PF: 1, C: 1, G: 1, F: 1, UT: 3, BE: 3, IR: 1 };

function player(overrides: Partial<RosterPlayer> & { player_id: number }): RosterPlayer {
  return {
    name: `P${overrides.player_id}`,
    overall_pick: null,
    keeper: false,
    ...overrides,
  };
}

function pick(overrides: Partial<DraftPick> & { overall_pick: number }): DraftPick {
  return {
    round: null,
    slot: null,
    player_id: null,
    espn_player_id: null,
    espn_team_id: null,
    player_name: null,
    position: null,
    by_me: false,
    source: "manual",
    bid: null,
    created_at: null,
    ...overrides,
  };
}

function keeper(overrides: Partial<DraftKeeperOut>): DraftKeeperOut {
  return { player_id: null, espn_player_id: null, name: null, round: null, overall_pick: null, ...overrides };
}

/** The board's congestion summary, every field present so a schema change trips here. */
function congestion(overrides: Partial<DraftCongestion> = {}): DraftCongestion {
  return {
    benched_per_week: 0,
    benched_season: 0,
    sample_weeks: Array.from({ length: 23 }, (_, i) => i + 1),
    season_weeks: 23,
    slots: 10,
    stacks: [],
    no_team: [],
    evaluated: 380,
    ...overrides,
  };
}

describe("draftableSpots", () => {
  test("counts every seat but IR, so the bench drafts too", () => {
    expect(draftableSpots(ESPN_SLOTS)).toBe(13);
    expect(draftableSpots({ ...ESPN_SLOTS, BE: 5 })).toBe(15);
  });

  test("reads provider spellings and ignores what is not a seat", () => {
    expect(draftableSpots({ PG: 1, UTIL: 2, BN: 3, IL: 2, "IL+": 1, "": 4 })).toBe(6);
  });

  test("is null, not zero, when the league has no roster yet", () => {
    expect(draftableSpots({})).toBeNull();
    expect(draftableSpots(null)).toBeNull();
    expect(draftableSpots(undefined)).toBeNull();
    expect(DEFAULT_ROUNDS).toBe(13);
  });
});

describe("seatedRoster", () => {
  const seat = (slot: string, player_id: number | null, atPick: number | null = null): DraftLineup["seats"][number] => ({
    slot,
    holder: player_id == null && atPick == null ? null : { player_id, pick: atPick },
  });
  const lineup = (seats: DraftLineup["seats"], overflow: number[] = []): DraftLineup => ({
    seats,
    overflow: overflow.map((player_id) => ({ player_id, pick: null })),
    open: [],
    caps: [],
  });
  const ids = (list: RosterPlayer[]) => list.map((p) => p.player_id);

  test("each player in the slot the board seated him in", () => {
    const got = seatedRoster(lineup([seat("C", 2), seat("UT", null), seat("BE", 1)], [3]), [player({ player_id: 1 }), player({ player_id: 2 }), player({ player_id: 3 })]);
    expect(got.slots.map((x) => [x.slot, x.player?.player_id ?? null])).toEqual([["C", 2], ["UT", null], ["BE", 1]]);
    expect(ids(got.overflow)).toEqual([3]);
    expect(got.waiting).toEqual([]);
  });

  test("a pick with no player behind it is seated by its number", () => {
    const [unknown] = myRoster([], [pick({ overall_pick: 23, player_name: "Not Synced Yet", by_me: true })]);
    expect(seatedRoster(lineup([seat("UT", null, 23)]), [unknown]).slots[0].player?.name).toBe("Not Synced Yet");
  });

  test("a pick made since the board answered waits, and one undone leaves its slot open", () => {
    const got = seatedRoster(lineup([seat("C", 2), seat("UT", 4)]), [player({ player_id: 2 }), player({ player_id: 9 })]);
    expect(got.slots.map((x) => x.player?.player_id ?? null)).toEqual([2, null]);
    expect(ids(got.waiting)).toEqual([9]);
  });

  test("with no lineup from the board every player waits", () => {
    expect(seatedRoster(null, [player({ player_id: 2 })])).toEqual({ slots: [], overflow: [], waiting: [player({ player_id: 2 })] });
  });
});

describe("keeperStatuses", () => {
  test("recorded when a pick holds the player, by the strongest shared identity", () => {
    const picks = [
      pick({ overall_pick: 18, player_id: 9, source: "keeper", by_me: true }),
      pick({ overall_pick: 3, espn_player_id: 555, player_name: "Lagging Guy" }),
    ];
    const statuses = keeperStatuses(
      [
        keeper({ player_id: 9, name: "Kept", round: 2, overall_pick: 18 }),
        keeper({ name: " lagging guy ", round: 3, overall_pick: 23 }),
        keeper({ player_id: 11, name: "Pending", round: 4, overall_pick: 38 }),
      ],
      picks
    );
    expect(statuses.map((s) => [s.recorded, s.blocker])).toEqual([
      [true, null], [true, null], [false, null],
    ]);
  });

  test("a keeper with no round, or no slot to price it, is blocked and says why", () => {
    const statuses = keeperStatuses(
      [keeper({ player_id: 1, name: "A" }), keeper({ player_id: 2, name: "B", round: 2 }), keeper({})],
      []
    );
    expect(statuses.map((s) => s.blocker)).toEqual(["no round", "set your slot", "no player"]);
  });
});

describe("myRoster and lastPick", () => {
  const entry = (player_id: number, extra: Partial<DraftRosterEntry> = {}): DraftRosterEntry => ({
    player_id, name: `P${player_id}`, team: "DEN", primary_position: "C", positions: ["C", "UT"],
    value: 40, value_source: "baseline", injury_status: null, projected_gp: null, categories: null, ...extra,
  });

  test("my picks in order, joined to the board's roster entries; a pick with no entry still shows", () => {
    const picks = [
      pick({ overall_pick: 18, player_id: 2, by_me: true, source: "keeper" }),
      pick({ overall_pick: 3, player_id: 1, by_me: true }),
      pick({ overall_pick: 4, player_id: 7 }),                                  // someone else's
      pick({ overall_pick: 23, player_name: "Not Synced Yet", by_me: true }),   // player_id null
    ];
    const roster = myRoster([entry(1), entry(2)], picks);
    expect(roster.map((p) => [p.player_id, p.overall_pick, p.keeper])).toEqual([[1, 3, false], [2, 18, true], [-23, 23, false]]);
    expect(roster[2].name).toBe("Not Synced Yet");
  });

  test("roster entries with no pick behind them still count (the stateless board's `mine`)", () => {
    expect(myRoster([entry(5)], []).map((p) => [p.player_id, p.overall_pick])).toEqual([[5, null]]);
  });

  test("undo last targets the latest pick made on the clock, never a keeper unless nothing else", () => {
    const keeperAt18 = pick({ overall_pick: 18, source: "keeper" });
    expect(lastPick([keeperAt18, pick({ overall_pick: 4 }), pick({ overall_pick: 2 })])?.overall_pick).toBe(4);
    expect(lastPick([keeperAt18])?.overall_pick).toBe(18);
    expect(lastPick([])).toBeNull();
  });
});

describe("provider slot labels", () => {
  test("UTIL, BN and IL normalize onto the names the league's slots go by", () => {
    expect(canonicalSlot("UTIL")).toBe("UT");
    expect(canonicalSlot("util")).toBe("UT");
    expect(canonicalSlot("BN")).toBe("BE");
    expect(canonicalSlot("IL")).toBe("IR");
    expect(canonicalSlot("PG")).toBe("PG");
    expect(canonicalSlot(" C ")).toBe("C");
  });
});

describe("congestionSummary", () => {
  test("a board with no congestion draws nothing", () => {
    expect(congestionSummary(null)).toBeNull();
    expect(congestionSummary(undefined)).toBeNull();
  });

  test("the two empty states say why nothing could be benched", () => {
    const noSlots = congestionSummary(congestion({ slots: 0, benched_per_week: 0 }));
    expect(noSlots?.label).toBe("no lineup slots known");
    expect(noSlots?.tone).toBe("muted");
    expect(noSlots?.title).toContain("sync its settings");
    const noWeeks = congestionSummary(congestion({ sample_weeks: [] }));
    expect(noWeeks?.label).toBe("no season calendar");
    expect(noWeeks?.tone).toBe("muted");
  });

  test("a measured roster reads per week, with the season and the weeks measured in the title", () => {
    const line = congestionSummary(congestion({ benched_per_week: 9.6, benched_season: 220.8 }));
    expect(line?.label).toBe("~10/week benched");
    expect(line?.tone).toBe("normal");
    expect(line?.title).toBe(
      "~221 of starter value would ride the bench over 23 weeks, from your lineup on the game " +
        "nights of weeks 1–23; every one of the 380 players you can still draft is charged for what he would add"
    );
  });

  test("the weeks measured read as a range when they are one, and as a list when they are not", () => {
    expect(weekSpan([1, 2, 3, 4, 5])).toBe("weeks 1–5");
    expect(weekSpan([3, 9, 16])).toBe("weeks 3, 9, 16");
    expect(weekSpan([20, 21])).toBe("weeks 20, 21");
    expect(weekSpan([7])).toBe("week 7");
    expect(weekSpan([])).toBe("no weeks");
  });

  test("a roster that benches nothing is muted, not hidden", () => {
    const line = congestionSummary(congestion({ benched_per_week: 0.3, benched_season: 7.2 }));
    expect(line?.label).toBe("~0/week benched");
    expect(line?.tone).toBe("muted");
  });
});
