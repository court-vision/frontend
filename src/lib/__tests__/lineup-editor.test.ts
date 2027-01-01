import { describe, expect, test } from "bun:test";
import { diff, formatNbaDate, moveRole } from "@cv/core/lib/lineup-editor";
import { NBA } from "@cv/core/lib/sports/nba";
import type { LineupPlayer, LineupState } from "@cv/core/types/lineup-editor";
import type { Staged } from "@cv/core/types/week-desk";
import { lineupPlayer as player } from "@cv/core/__fixtures__/lineupState";

const PG = 0, SG = 1, G = 5, UT = 11, BE = 12, IR = 13;

/** A small league: PG, SG, G, 2 UT, 2 BE, 1 IR. */
function board(players: LineupPlayer[], overrides: Partial<LineupState> = {}): LineupState {
  return {
    sport: "nba",
    provider: "espn",
    team_name: "Test",
    espn_team_id: 1,
    nba_date: "2026-10-20",
    scoring_period_id: 1,
    scoring_period_source: "provider",
    current_scoring_period_id: 1,
    final_scoring_period_id: 167,
    first_game_time_et: "19:00",
    first_game_date: null,
    position_limits: {},
    slot_counts: { "0": 1, "1": 1, "5": 1, "11": 2, "12": 2, "13": 1 },
    slots: [
      { slot_id: PG, slot: "PG", count: 1 },
      { slot_id: SG, slot: "SG", count: 1 },
      { slot_id: G, slot: "G", count: 1 },
      { slot_id: UT, slot: "UT", count: 2 },
      { slot_id: BE, slot: "BE", count: 2 },
      { slot_id: IR, slot: "IR", count: 1 },
    ],
    lock_type: "INDIVIDUAL_GAME",
    players,
    can_write: true,
    write_blocked_reason: null,
    roster_version: "v1",
    fetched_at: "2026-10-20T20:00:00Z",
    acquisitions: null,
    limit: null,
    ...overrides,
  };
}

// PG 1, SG 2 (locked), G 3, UT 4 + 5, BE 6 (game) + empty, IR 7.
const pg = player({ player_id: 1, lineup_slot_id: PG, eligible_slot_ids: [PG, G, UT, BE] });
const sgLocked = player({
  player_id: 2, lineup_slot_id: SG, eligible_slot_ids: [SG, G, UT, BE],
  game_started: true, locked: true,
});
const g = player({ player_id: 3, lineup_slot_id: G, eligible_slot_ids: [PG, SG, G, UT, BE] });
const ut1 = player({
  player_id: 4, lineup_slot_id: UT, eligible_slot_ids: [SG, UT, BE],
  has_game_today: false, opponent: null, game_time_et: null, playable: false,
});
const ut2 = player({ player_id: 5, lineup_slot_id: UT, eligible_slot_ids: [PG, G, UT, BE] });
// Every ESPN roster lists IR for everyone; only an injured player may actually use it.
const bench = player({ player_id: 6, lineup_slot_id: BE, eligible_slot_ids: [SG, G, UT, BE, IR], injured: true, injury_status: "OUT" });
const ir = player({
  player_id: 7, lineup_slot_id: IR, eligible_slot_ids: [PG, G, UT, BE, IR],
  injured: true, injury_status: "OUT", playable: false,
});
const STATE = board([pg, sgLocked, g, ut1, ut2, bench, ir]);

describe("diff ordering", () => {
  test("starts before benchings, with a swap's two moves adjacent", () => {
    const staged: Staged = { 4: BE, 6: UT, 5: BE };
    const moves = diff(STATE, staged);
    expect(moves.map((m) => m.player_id)).toEqual([6, 4, 5]);
    expect(moveRole(moves[0], NBA)).toBe("start");
    expect(moveRole(moves[1], NBA)).toBe("bench");
  });

  test("moveRole classifies IR moves as shifts", () => {
    expect(moveRole({ from_slot_id: IR, to_slot_id: BE }, NBA)).toBe("bench");
    expect(moveRole({ from_slot_id: BE, to_slot_id: IR }, NBA)).toBe("shift");
    expect(moveRole({ from_slot_id: PG, to_slot_id: G }, NBA)).toBe("shift");
  });
});

describe("labels", () => {
  test("NBA dates", () => {
    expect(formatNbaDate("2026-10-20")).toBe("Tue, Oct 20");
    expect(formatNbaDate(null)).toBe("");
  });
});
