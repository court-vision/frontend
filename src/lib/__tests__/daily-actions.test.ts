import { describe, expect, test } from "bun:test";
import { boardMismatch, isLineupAction, isTransactionAction, moveLine, rowButton, sortActions, streamersHint, emptyMovesCopy, surname } from "../daily-actions";
import { slotName, type Staged } from "../lineup-editor";
import type { DailyAction, DailyActionKind } from "../../types/daily-actions";
import type { LineupPlayer, LineupState } from "../../types/lineup-editor";

const UT = 11, BE = 12, IR = 13, C = 4;

function move(pid: number, from: number, to: number) {
  const role = from === BE && to < BE ? "start" : to === BE ? "bench" : "shift";
  return { player_id: pid, name: `P${pid}`, from_slot_id: from, from_slot: String(from), to_slot_id: to, to_slot: String(to), role } as const;
}

const who = (pid: number, name: string = `P${pid}`) => ({
  player_id: pid,
  nba_player_id: null,
  name,
  team: "DEN",
  injury_status: null,
  lineup_slot_id: null,
  lineup_slot: null,
  avg_points: null,
});

function action(kind: DailyActionKind, pid: number, moves: Array<[number, number, number]> = [], extra: Partial<DailyAction> = {}): DailyAction {
  return {
    id: `${kind}:${pid}`,
    kind,
    title: `${kind} ${pid}`,
    player: who(pid),
    moves: moves.map(([p, f, t]) => move(p, f, t)),
    ...extra,
  } as DailyAction;
}

type Pickup = NonNullable<DailyAction["transaction"]>["pickup"];
const pickup = { player_id: 99, name: "Kawhi Leonard", team: "LAC", valid_positions: ["SF"], avg_points_season: 30, games_remaining: 2, has_b2b: false, b2b_game_count: 0, game_days: [0], streamer_score: 40, injured: false } as unknown as Pickup;

const START = action("start", 11, [[11, BE, UT], [8, UT, BE]], { game_time_et: "22:00", counterpart: who(8) });
const START_EARLY = action("start", 12, [[12, BE, C]], { game_time_et: "19:30" });
const IR_IN = action("ir_in", 8, [[8, UT, IR]]);
const IR_OUT = action("ir_out", 14, [[14, IR, BE]]);
const IR_BLOCKED = action("ir_out", 15, [], { blocked_reason: "roster_full" });
const ADD_DROP = action("add_drop", 99, [], { transaction: { pickup, drop_player_id: 12 }, counterpart: who(12, "Keegan Murray") });
const ADD = action("add", 98, [], { transaction: { pickup: { ...pickup, player_id: 98 }, drop_player_id: null } });
// Our verdict ruled 8 out: 11 takes his UT spot.
const SCRATCH = action("scratch", 11, [[11, BE, UT], [8, UT, BE]], { game_time_et: "22:00", counterpart: who(8, "Jalen Brunson") });

function player(pid: number, slot: number, eligible: number[], extra: Partial<LineupPlayer> = {}): LineupPlayer {
  return {
    player_id: pid, nba_player_id: null, name: `P${pid}`, team: "DEN",
    lineup_slot_id: slot, lineup_slot: slotName(slot),
    eligible_slot_ids: eligible, eligible_slots: eligible.map(slotName),
    injured: false, injury_status: null, default_position_id: null, lineup_locked: false,
    has_game_today: true, opponent: "vs LAL", game_time_et: "19:30", game_started: false,
    locked: false, playable: true, avg_points: 30, value_kind: "fpts", value_source: null, live_season: null, live_night: null,
    ...extra,
  };
}

function board(players: LineupPlayer[]): LineupState {
  return {
    provider: "espn", team_name: "Test", espn_team_id: 1, nba_date: "2026-10-20",
    scoring_period_id: 1, scoring_period_source: "provider", current_scoring_period_id: 1,
    final_scoring_period_id: 167, first_game_time_et: "19:00", position_limits: {},
    slot_counts: { "4": 1, "11": 2, "12": 2, "13": 1 },
    slots: [
      { slot_id: C, slot: "C", count: 1 },
      { slot_id: UT, slot: "UT", count: 2 },
      { slot_id: BE, slot: "BE", count: 2 },
      { slot_id: IR, slot: "IR", count: 1 },
    ],
    lock_type: "INDIVIDUAL_GAME", players, can_write: true, write_blocked_reason: null,
    roster_version: "v1", fetched_at: "2026-10-20T20:00:00Z", acquisitions: null,
  };
}

describe("sortActions", () => {
  test("kind order, then tip-off, then name; idempotent", () => {
    const sorted = sortActions([ADD, START, IR_IN, START_EARLY, IR_OUT, ADD_DROP]);
    expect(sorted.map((a) => a.id)).toEqual(["ir_out:14", "ir_in:8", "start:12", "start:11", "add:98", "add_drop:99"]);
    expect(sortActions(sorted)).toEqual(sorted);
  });

  test("a starter ruled out comes first, and stages as a lineup row", () => {
    const sorted = sortActions([START_EARLY, IR_OUT, SCRATCH]);
    expect(sorted.map((a) => a.id)).toEqual(["scratch:11", "ir_out:14", "start:12"]);
    expect(isLineupAction(SCRATCH)).toBe(true);
  });
});

describe("rows and staging", () => {
  test("lineup rows have moves and no block; add rows carry a pickup", () => {
    expect([START, IR_IN, IR_OUT].every(isLineupAction)).toBe(true);
    expect(isLineupAction(IR_BLOCKED)).toBe(false);
    expect(isLineupAction(ADD_DROP)).toBe(false);
    expect(isTransactionAction(ADD_DROP) && isTransactionAction(ADD)).toBe(true);
    expect(isTransactionAction(START)).toBe(false);
  });

  test("the button: Stage, Staged (unstages), or Blocked with the reason", () => {
    expect(rowButton(START, { staged: false, cannot: null })).toEqual({ label: "Stage", intent: "stage", disabled: false, reason: null });
    expect(rowButton(START, { staged: true, cannot: null })).toEqual({ label: "Staged", intent: "unstage", disabled: false, reason: null });
    expect(rowButton(ADD, { staged: false, cannot: "Refreshing" })).toEqual({ label: "Stage", intent: "stage", disabled: true, reason: "Refreshing" });
    // Staged rows can always be unstaged, whatever else is going on.
    expect(rowButton(ADD, { staged: true, cannot: "Refreshing" }).disabled).toBe(false);
    expect(rowButton(IR_BLOCKED, { staged: false, cannot: null })).toEqual({ label: "Blocked", intent: "none", disabled: true, reason: "Roster full: drop a player first" });
  });

  test("the board moved on: another roster, or another day", () => {
    const data = { roster_version: "v1", scoring_period_id: 5 };
    expect(boardMismatch(data, { roster_version: "v1", scoring_period_id: 5 })).toBe(false);
    expect(boardMismatch(data, { roster_version: "v2", scoring_period_id: 5 })).toBe(true);
    expect(boardMismatch(data, { roster_version: "v1", scoring_period_id: 6 })).toBe(true);
    expect(boardMismatch(data, null)).toBe(false);
    expect(boardMismatch({ roster_version: null, scoring_period_id: null }, { roster_version: "v2", scoring_period_id: 6 })).toBe(false);
  });

  test("only a real free-agent failure is worth a hint", () => {
    expect(streamersHint({ streamers_error: null, adds_blocked: null })).toBeNull();
    expect(streamersHint({ streamers_error: "day_mismatch", adds_blocked: null })).toBeNull();
    expect(streamersHint({ streamers_error: "provider_error", adds_blocked: null })).toContain("Free agents unavailable");
  });

  test("adds used up say why there is no pickup, ahead of a failed search", () => {
    const spent = "Every add this matchup allows is used (7 of 7)";
    expect(streamersHint({ streamers_error: null, adds_blocked: spent })).toBe("No pickup today: every add this matchup allows is used (7 of 7)");
    expect(streamersHint({ streamers_error: "provider_error", adds_blocked: spent })).toContain("every add this matchup");
    expect(emptyMovesCopy(true)).not.toContain("free agent");
    expect(emptyMovesCopy(false)).toContain("no free agent beats your idle players");
  });
});

describe("the strip's line", () => {
  test("surnames, suffixes dropped", () => {
    expect(surname("Jaren Jackson Jr.")).toBe("Jackson");
    expect(surname("Alperen Şengün")).toBe("Şengün");
    expect(surname("Nenê")).toBe("Nenê");
    expect(surname("Karl-Anthony Towns")).toBe("Towns");
  });

  test("each kind reads as a verb and names", () => {
    expect(moveLine({ ...START, player: who(11, "Derrick White") })).toBe("Start White");
    expect(moveLine({ ...IR_IN, player: who(8, "Tyrese Maxey") })).toBe("Maxey to IR");
    expect(moveLine({ ...IR_OUT, player: who(14, "Joel Embiid") })).toBe("Embiid off IR");
    expect(moveLine({ ...ADD, player: who(98, "Day'Ron Sharpe") })).toBe("Add Sharpe");
    expect(moveLine({ ...ADD_DROP, player: who(99, "Kawhi Leonard") })).toBe("Leonard for Murray");
    expect(moveLine({ ...SCRATCH, player: who(11, "Josh Hart") })).toBe("Hart for Brunson");
    expect(moveLine({ ...SCRATCH, player: who(11, "Josh Hart"), counterpart: who(8, "Kentavious Caldwell-Pope") })).toBe("Start Hart");
    // Too long for the strip: the pickup alone.
    expect(moveLine({ ...ADD_DROP, player: who(99, "Nickeil Alexander-Walker"), counterpart: who(12, "Kentavious Caldwell-Pope") })).toBe("Add Alexander-Walker");
  });
});
