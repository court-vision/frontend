/**
 * Test fixture: today's ESPN lineup for a 13-player roster (PG SG SF PF C
 * G F, 3 UT, 3 BE, 1 IR — one bench spot open), used by the lineup-editor and
 * roster-transaction tests to exercise the editor without a backend. It has the situations the editor must handle:
 * a locked starter (game started), a starter with no game, an OUT starter
 * with a game, a DTD starter, two bench players with games, and an IR player.
 */
import type { LineupPlayer, LineupState } from "@cv/core/types/lineup-editor";
import { NBA } from "@cv/core/lib/sports/nba";

const PG = 0, SG = 1, SF = 2, PF = 3, C = 4, G = 5, F = 6, UT = 11, BE = 12, IR = 13;

function player(
  id: number,
  nbaId: number,
  name: string,
  team: string,
  slot: number,
  eligible: number[],
  avg: number,
  extra: Partial<LineupPlayer> = {}
): LineupPlayer {
  const hasGame = extra.has_game_today ?? extra.opponent != null;
  const injury = extra.injury_status ?? null;
  const upper = injury?.toUpperCase() ?? null;
  // Two different questions, as on the server: availability (OUT_STATUSES) decides
  // `playable`, while injury (IR_STATUSES — no SUSPENSION) decides whether ESPN will
  // accept an IR move. A status alone never means injured; ESPN sends its own flag.
  const isOut = upper != null && ["OUT", "O", "IL", "IL+", "SUSPENSION", "INJURY_RESERVE"].includes(upper);
  const isInjured = upper != null && ["OUT", "O", "IL", "IL+", "INJURY_RESERVE"].includes(upper);
  const gameStarted = extra.game_started ?? false;
  const lineupLocked = extra.lineup_locked ?? false;
  return {
    player_id: id,
    nba_player_id: nbaId,
    name,
    team,
    lineup_slot_id: slot,
    lineup_slot: NBA.slotName(slot),
    eligible_slot_ids: eligible,
    eligible_slots: eligible.map(NBA.slotName),
    injured: extra.injured ?? isInjured,
    injury_status: injury,
    default_position_id: extra.default_position_id ?? null,
    lineup_locked: lineupLocked,
    has_game_today: hasGame,
    opponent: extra.opponent ?? null,
    game_time_et: extra.game_time_et ?? null,
    game_date: null,
    game_started: gameStarted,
    locked: lineupLocked || gameStarted,
    playable: hasGame && !isOut,
    avg_points: avg,
    value_kind: "fpts",
    value_source: "rolling",
    live_season: null,
    live_night: null,
    starts: false,
  };
}

const PLAYERS: LineupPlayer[] = [
  player(4066648, 1630169, "Tyrese Haliburton", "IND", PG, [PG, G, UT, BE, IR], 44.1, {
    opponent: "vs MIL", game_time_et: "19:30",
  }),
  // The one started game: locked, cannot be moved or displaced.
  player(4432173, 1630217, "Desmond Bane", "ORL", SG, [SG, G, UT, BE], 34.4, {
    opponent: "@ ATL", game_time_et: "19:00", game_started: true,
  }),
  // Healthy starter with no game today — the obvious seat to give up.
  player(4395628, 1631114, "Jalen Williams", "OKC", SF, [SG, SF, G, F, UT, BE], 38.2),
  player(4432816, 1630596, "Evan Mobley", "CLE", PF, [PF, C, F, UT, BE], 37.9, {
    opponent: "vs BOS", game_time_et: "19:30",
  }),
  player(3112335, 203999, "Nikola Jokić", "DEN", C, [C, UT, BE], 66.3, {
    opponent: "@ LAL", game_time_et: "22:00",
  }),
  // DTD counts as healthy: ESPN still scores him if he plays.
  player(4278073, 1628404, "Josh Hart", "NYK", G, [PG, SG, G, UT, BE], 31.0, {
    opponent: "vs PHI", game_time_et: "19:30", injury_status: "DTD",
  }),
  player(4277961, 1628991, "Jaren Jackson Jr.", "MEM", F, [PF, C, F, UT, BE], 38.5, {
    opponent: "vs SAS", game_time_et: "20:00",
  }),
  player(4278104, 1630578, "Alperen Şengün", "HOU", UT, [C, UT, BE], 44.6, {
    opponent: "vs DAL", game_time_et: "20:30",
  }),
  // OUT with a game: kept unless a healthy bench player needs the seat.
  player(6450, 202695, "Kawhi Leonard", "LAC", UT, [SF, PF, F, UT, BE, IR], 40.2, {
    opponent: "vs UTA", game_time_et: "21:00", injury_status: "OUT",
  }),
  player(4869342, 1641705, "Scoot Henderson", "POR", UT, [PG, G, UT, BE], 26.8, {
    opponent: "vs SAC", game_time_et: "22:00",
  }),
  // Bench players with games — the fillers.
  player(4432639, 1630224, "Jalen Green", "PHX", BE, [SG, SF, G, F, UT, BE], 27.5, {
    opponent: "vs UTA", game_time_et: "21:00",
  }),
  player(4066261, 1628370, "Malik Monk", "SAC", BE, [SG, G, UT, BE], 24.9, {
    opponent: "@ POR", game_time_et: "22:00",
  }),
  // IR is never touched by the planner; his game is irrelevant.
  player(4279888, 1629630, "Ja Morant", "MEM", IR, [PG, G, UT, BE, IR], 41.0, {
    opponent: "vs SAS", game_time_et: "20:00", injury_status: "OUT",
  }),
];

export const MOCK_LINEUP_STATE: LineupState = {
  sport: "nba",
  provider: "espn",
  team_name: "Nuggets of Wisdom",
  espn_team_id: 3,
  nba_date: "2026-10-20",
  scoring_period_id: 1,
  scoring_period_source: "provider",
  current_scoring_period_id: 1,
  final_scoring_period_id: 167,
  first_game_time_et: "19:00",
  first_game_date: null,
  slot_counts: {
    "0": 1, "1": 1, "2": 1, "3": 1, "4": 1, "5": 1, "6": 1,
    "7": 0, "8": 0, "9": 0, "10": 0, "11": 3, "12": 3, "13": 1,
  },
  position_limits: {},
  slots: [
    { slot_id: PG, slot: "PG", count: 1 },
    { slot_id: SG, slot: "SG", count: 1 },
    { slot_id: SF, slot: "SF", count: 1 },
    { slot_id: PF, slot: "PF", count: 1 },
    { slot_id: C, slot: "C", count: 1 },
    { slot_id: G, slot: "G", count: 1 },
    { slot_id: F, slot: "F", count: 1 },
    { slot_id: UT, slot: "UT", count: 3 },
    { slot_id: BE, slot: "BE", count: 3 },
    { slot_id: IR, slot: "IR", count: 1 },
  ],
  lock_type: "INDIVIDUAL_GAME",
  players: PLAYERS,
  can_write: true,
  write_blocked_reason: null,
  roster_version: "mock-1",
  fetched_at: "2026-10-20T22:30:00Z",
  acquisitions: null,
  limit: null,
};

/** One healthy player with a game tonight, for a board a test builds itself. */
export function lineupPlayer(
  overrides: Partial<LineupPlayer> & {
    player_id: number;
    lineup_slot_id: number;
    eligible_slot_ids: number[];
  }
): LineupPlayer {
  return {
    nba_player_id: null,
    name: `P${overrides.player_id}`,
    team: "DEN",
    lineup_slot: NBA.slotName(overrides.lineup_slot_id),
    eligible_slots: overrides.eligible_slot_ids.map(NBA.slotName),
    injured: false,
    injury_status: null,
    default_position_id: null,
    lineup_locked: false,
    has_game_today: true,
    opponent: "vs LAL",
    game_time_et: "19:30",
    game_date: null,
    game_started: false,
    locked: false,
    playable: true,
    avg_points: 30,
    value_kind: "fpts",
    value_source: null,
    live_season: null,
    live_night: null,
    starts: false,
    ...overrides,
  };
}
