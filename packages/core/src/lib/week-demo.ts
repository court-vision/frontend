/**
 * A made-up mid-season week for `/week?demo`: Tuesday of week 4, an evening
 * with games final, live and still to tip. It exists so the page can be seen
 * (and its edge cases exercised) before the season starts and without a
 * backend: an OUT starter holding a slot, a bench player with a late game, a
 * future day with more games than slots, and a free-agent pool to preview.
 *
 * Every player, score and schedule here is sample data.
 */
import type { LineupPlayer, LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";
import type { WeekDay } from "@cv/core/types/week-desk";
import { NBA } from "@cv/core/lib/sports/nba";

const PG = 0, SG = 1, SF = 2, PF = 3, C = 4, G = 5, F = 6, UT = 11, BE = 12, IR = 13;

const DATES = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TODAY = 1;

export const DEMO_DAYS: WeekDay[] = DATES.map((date, index) => ({
  index,
  date,
  dow: DOW[index],
  kind: index < TODAY ? "past" : index === TODAY ? "today" : "future",
}));

/** [away, home, tip ET] per day. */
const SLATE: Array<Array<[string, string, string]>> = [
  [["SAS", "HOU", "20:00"], ["ATL", "CHI", "20:00"], ["LAC", "OKC", "19:30"], ["MEM", "PHX", "21:00"],
    ["CLE", "DET", "19:00"], ["LAL", "NOP", "20:00"], ["BKN", "NYK", "19:30"], ["ORL", "PHI", "19:00"]],
  [["HOU", "DEN", "19:00"], ["TOR", "MIA", "19:30"], ["OKC", "SAS", "20:30"], ["BOS", "LAL", "22:30"],
    ["PHI", "POR", "22:00"], ["DAL", "MIN", "20:00"], ["WAS", "ORL", "19:00"], ["DET", "GSW", "22:00"]],
  [["CHI", "TOR", "19:30"], ["IND", "CLE", "19:00"], ["NYK", "WAS", "19:00"], ["ORL", "ATL", "19:30"],
    ["MEM", "GSW", "22:00"], ["NOP", "MIL", "20:00"], ["UTA", "LAC", "22:30"], ["POR", "PHX", "21:00"]],
  [["DEN", "LAL", "22:00"], ["GSW", "OKC", "20:00"], ["MIA", "NYK", "19:30"], ["MIL", "MEM", "20:00"],
    ["BOS", "SAC", "22:00"]],
  [["DAL", "HOU", "20:00"], ["CLE", "ATL", "19:30"], ["TOR", "IND", "19:00"], ["SAS", "NOP", "20:00"],
    ["CHA", "PHI", "19:00"], ["ORL", "UTA", "21:00"]],
  [["MIN", "DEN", "21:00"], ["OKC", "POR", "22:00"], ["CHA", "CLE", "19:30"], ["MEM", "DAL", "20:30"],
    ["BOS", "GSW", "20:30"], ["SAC", "UTA", "21:00"]],
  [["DEN", "POR", "21:00"], ["HOU", "PHX", "21:00"], ["ATL", "BKN", "18:00"], ["WAS", "TOR", "18:00"],
    ["NOP", "MIN", "19:00"], ["PHI", "NYK", "19:30"], ["BOS", "LAC", "21:30"], ["DET", "SAC", "21:00"]],
];

function gameOn(team: string, day: number): { opp: string; time: string } | null {
  for (const [away, home, time] of SLATE[day]) {
    if (away === team) return { opp: `@ ${home}`, time };
    if (home === team) return { opp: `vs ${away}`, time };
  }
  return null;
}

/** When the day's first game starts. */
function firstTip(day: number): string {
  const time = SLATE[day].map(([, , tip]) => tip).sort()[0];
  return new Date(`${DATES[day]}T${time}:00-05:00`).toISOString();
}

/** Points a player scored on a played day, and today's live state. */
interface Line {
  mon?: number;
  tue?: { fpts: number; status: "live" | "final"; clock?: string; remaining?: number };
}

interface MineSpec {
  id: number; nbaId: number; name: string; team: string; slot: number; eligible: number[];
  avg: number; injury?: string; line?: Line;
  /** His rest-of-season price (the live projection's), where it differs from his recent average. */
  ros?: number;
}

const MINE: MineSpec[] = [
  { id: 4431678, nbaId: 1630178, name: "Tyrese Maxey", team: "PHI", slot: PG, eligible: [PG, G, UT], avg: 40.0, ros: 37.5, injury: "OUT", line: { mon: 38.5 } },
  { id: 4593803, nbaId: 1631114, name: "Jalen Williams", team: "OKC", slot: SG, eligible: [SG, SF, G, F, UT], avg: 42.0, line: { mon: 41.0, tue: { fpts: 21.5, status: "live", clock: "Q2 7:48", remaining: 0.66 } } },
  { id: 4433134, nbaId: 1630567, name: "Scottie Barnes", team: "TOR", slot: SF, eligible: [SF, PF, F, UT], avg: 41.0, line: { tue: { fpts: 44.0, status: "final" } } },
  { id: 4277961, nbaId: 1628991, name: "Jaren Jackson Jr.", team: "MEM", slot: PF, eligible: [PF, C, F, UT], avg: 38.5, line: { mon: 40.5 } },
  { id: 3112335, nbaId: 203999, name: "Nikola Jokić", team: "DEN", slot: C, eligible: [C, UT], avg: 57.5, line: { tue: { fpts: 41.5, status: "live", clock: "Q3 4:12", remaining: 0.34 } } },
  { id: 3908809, nbaId: 1629636, name: "Darius Garland", team: "CLE", slot: G, eligible: [PG, G, UT], avg: 35.5, line: { mon: 36.0 } },
  { id: 4701230, nbaId: 1630552, name: "Jalen Johnson", team: "ATL", slot: F, eligible: [SF, PF, F, UT], avg: 45.0, line: { mon: 47.0 } },
  { id: 4871144, nbaId: 1630578, name: "Alperen Şengün", team: "HOU", slot: UT, eligible: [C, UT], avg: 45.0, line: { mon: 44.5, tue: { fpts: 33.0, status: "live", clock: "Q3 4:12", remaining: 0.34 } } },
  { id: 4397002, nbaId: 1630530, name: "Trey Murphy III", team: "NOP", slot: UT, eligible: [SF, PF, F, UT], avg: 34.0, line: { mon: 37.5 } },
  { id: 4278073, nbaId: 1628404, name: "Josh Hart", team: "NYK", slot: UT, eligible: [PG, SG, SF, G, F, UT], avg: 32.5, line: { mon: 33.5 } },
  { id: 3078576, nbaId: 1628401, name: "Derrick White", team: "BOS", slot: BE, eligible: [PG, SG, G, UT], avg: 33.5 },
  { id: 4433136, nbaId: 1631117, name: "Walker Kessler", team: "UTA", slot: BE, eligible: [C, UT], avg: 28.0, ros: 27.5 },
  { id: 4594327, nbaId: 1631099, name: "Keegan Murray", team: "SAC", slot: BE, eligible: [SF, PF, F, UT], avg: 26.0, ros: 30.5 },
];

function lineupPlayer(s: MineSpec, slot: number = s.slot, day: number = TODAY): LineupPlayer {
  const g = gameOn(s.team, day);
  const started = day === TODAY && !!s.line?.tue;
  const out = s.injury === "OUT";
  const eligible = [...s.eligible, BE, ...(out ? [IR] : [])];
  return {
    player_id: s.id,
    nba_player_id: s.nbaId,
    name: s.name,
    team: s.team,
    lineup_slot_id: slot,
    lineup_slot: NBA.slotName(slot),
    eligible_slot_ids: eligible,
    eligible_slots: eligible.map(NBA.slotName),
    injured: out,
    injury_status: s.injury ?? null,
    default_position_id: null,
    lineup_locked: false,
    has_game_today: !!g,
    opponent: g?.opp ?? null,
    game_time_et: g?.time ?? null,
    game_date: null,
    game_started: started,
    locked: started,
    playable: !!g && !out,
    avg_points: s.avg,
    value_kind: "fpts",
    value_source: "engine",
    live_season: s.ros ?? s.avg,
    // that night's price off the pricing engine: his per-game figure where he plays
    live_night: g && !out ? s.avg : null,
    starts: false,
  };
}

/** ESPN day number of a demo day (Tuesday, today, is day 23 of the season). */
export const demoPeriod = (day: number) => 22 + day;

/**
 * The demo team's ESPN lineup for `day` (today or later). `slots` overrides
 * where players sit (an edit); otherwise everyone is where the roster spec says.
 */
export function demoBoard(
  roster: MineSpec[] = MINE,
  version = "demo-1",
  day: number = TODAY,
  slots?: Readonly<Record<number, number>>,
  /** Adds the demo team has made (a player added and dropped again still used one). */
  adds = 0
): LineupState {
  return {
    sport: "nba",
    provider: "espn",
    team_name: "Paint Beasts",
    espn_team_id: 1,
    nba_date: DATES[day],
    scoring_period_id: demoPeriod(day),
    current_scoring_period_id: demoPeriod(TODAY),
    final_scoring_period_id: 167,
    scoring_period_source: "provider",
    first_game_time_et: "19:00",
    first_game_date: null,
    slot_counts: { "0": 1, "1": 1, "2": 1, "3": 1, "4": 1, "5": 1, "6": 1, "7": 0, "8": 0, "9": 0, "10": 0, "11": 3, "12": 3, "13": 1 },
    position_limits: {},
    slots: [
      { slot_id: PG, slot: "PG", count: 1 }, { slot_id: SG, slot: "SG", count: 1 },
      { slot_id: SF, slot: "SF", count: 1 }, { slot_id: PF, slot: "PF", count: 1 },
      { slot_id: C, slot: "C", count: 1 }, { slot_id: G, slot: "G", count: 1 },
      { slot_id: F, slot: "F", count: 1 }, { slot_id: UT, slot: "UT", count: 3 },
      { slot_id: BE, slot: "BE", count: 3 }, { slot_id: IR, slot: "IR", count: 1 },
    ],
    lock_type: "INDIVIDUAL_GAME",
    players: roster.map((s) => lineupPlayer(s, slots?.[s.id] ?? s.slot, day)),
    can_write: true,
    write_blocked_reason: null,
    roster_version: version,
    fetched_at: `${DATES[TODAY]}T02:55:00Z`,
    // A matchup's adds as most ESPN leagues set them: one for each of its seven days with games,
    // usable on any day. Two were made before today; each add made in the demo counts too.
    acquisitions: {
      per: "game_day",
      limit: 7,
      per_game_day: 1,
      game_days: 7,
      matchup_period_id: 4,
      matchup_start: DATES[0],
      matchup_end: DATES[DATES.length - 1],
      matchup_used: 2 + adds,
      season_limit: null,
      season_used: 9,
      waiver_hours: 24,
      bids: false,
    },
    limit: null,
  };
}

/**
 * Where everyone sits on `day`, ESPN's way: the latest day at or before it
 * that has its own edit wins; with none, the roster spec's slots.
 */
export function demoAssignment(
  roster: MineSpec[],
  edits: Readonly<Record<number, Readonly<Record<number, number>>>>,
  day: number
): Record<number, number> {
  const out: Record<number, number> = Object.fromEntries(roster.map((s) => [s.id, s.slot]));
  for (let d = TODAY; d <= day; d++) {
    const edit = edits[d];
    if (edit) for (const s of roster) if (edit[s.id] !== undefined) out[s.id] = edit[s.id];
  }
  return out;
}

export { TODAY as DEMO_TODAY };

// ---- free agents ----

interface FaSpec {
  id: number; nbaId: number; name: string; team: string; positions: string[]; avg: number; season: number; score: number;
  injury?: string; waiversUntil?: string;
}

const FREE_AGENTS: FaSpec[] = [
  { id: 4683749, nbaId: 1641739, name: "Toumani Camara", team: "POR", positions: ["SF", "PF", "F", "UT"], avg: 30.2, season: 28.9, score: 88 },
  { id: 4869342, nbaId: 1630700, name: "Dyson Daniels", team: "ATL", positions: ["PG", "SG", "G", "UT"], avg: 33.0, season: 31.4, score: 84 },
  { id: 4683678, nbaId: 1641709, name: "Ausar Thompson", team: "DET", positions: ["SG", "SF", "G", "F", "UT"], avg: 31.0, season: 29.6, score: 71 },
  { id: 4066372, nbaId: 1630230, name: "Naji Marshall", team: "DAL", positions: ["SF", "F", "UT"], avg: 28.0, season: 26.8, score: 66 },
  { id: 4278052, nbaId: 1630643, name: "Jay Huff", team: "IND", positions: ["C", "UT"], avg: 27.5, season: 25.2, score: 61 },
  { id: 3448, nbaId: 201572, name: "Brook Lopez", team: "LAC", positions: ["C", "UT"], avg: 27.0, season: 26.1, score: 58 },
  { id: 3934721, nbaId: 1629048, name: "Goga Bitadze", team: "ORL", positions: ["C", "UT"], avg: 24.0, season: 23.0, score: 49 },
  { id: 4592410, nbaId: 1631165, name: "Keon Ellis", team: "SAC", positions: ["SG", "G", "UT"], avg: 22.0, season: 21.3, score: 44 },
  { id: 4431785, nbaId: 1641718, name: "Keyonte George", team: "UTA", positions: ["PG", "SG", "G", "UT"], avg: 31.5, season: 29.8, score: 74 },
  { id: 4397077, nbaId: 1630590, name: "Scotty Pippen Jr.", team: "MEM", positions: ["PG", "SG", "G", "UT"], avg: 27.5, season: 24.0, score: 63 },
  { id: 4433139, nbaId: 1631106, name: "Tari Eason", team: "HOU", positions: ["SF", "PF", "F", "UT"], avg: 27.0, season: 26.2, score: 60, injury: "DAY_TO_DAY" },
  { id: 4431685, nbaId: 1631212, name: "Peyton Watson", team: "DEN", positions: ["SF", "PF", "F", "UT"], avg: 23.5, season: 22.1, score: 57 },
  { id: 4683686, nbaId: 1641711, name: "Gradey Dick", team: "TOR", positions: ["SG", "SF", "G", "F", "UT"], avg: 24.5, season: 23.2, score: 56 },
  { id: 4683745, nbaId: 1641731, name: "Bilal Coulibaly", team: "WAS", positions: ["SG", "SF", "G", "F", "UT"], avg: 25.0, season: 24.4, score: 53 },
  { id: 4432907, nbaId: 1631157, name: "Ryan Rollins", team: "MIL", positions: ["PG", "SG", "G", "UT"], avg: 26.5, season: 22.9, score: 52 },
  { id: 4432816, nbaId: 1631217, name: "Moussa Diabaté", team: "CHA", positions: ["PF", "C", "F", "UT"], avg: 24.0, season: 21.7, score: 50 },
  { id: 4278104, nbaId: 1630541, name: "Moses Moody", team: "GSW", positions: ["SG", "SF", "G", "F", "UT"], avg: 21.0, season: 20.5, score: 48 },
  { id: 4873138, nbaId: 1642267, name: "Bub Carrington", team: "WAS", positions: ["PG", "SG", "G", "UT"], avg: 22.0, season: 19.8, score: 46, waiversUntil: "2026-11-11" },
  { id: 3907498, nbaId: 1627739, name: "Kris Dunn", team: "LAC", positions: ["PG", "SG", "G", "UT"], avg: 22.5, season: 21.6, score: 41, injury: "DAY_TO_DAY" },
  { id: 4278591, nbaId: 1630208, name: "Nick Richards", team: "PHX", positions: ["C", "UT"], avg: 22.0, season: 20.9, score: 40 },
  { id: 4397013, nbaId: 1630534, name: "Ochai Agbaji", team: "TOR", positions: ["SG", "SF", "G", "F", "UT"], avg: 19.0, season: 18.2, score: 39 },
  { id: 4065731, nbaId: 1630241, name: "Sam Merrill", team: "CLE", positions: ["SG", "G", "UT"], avg: 18.0, season: 17.4, score: 35 },
  { id: 4278080, nbaId: 1630174, name: "Aaron Nesmith", team: "IND", positions: ["SF", "F", "UT"], avg: 20.0, season: 19.6, score: 33 },
  { id: 4432810, nbaId: 1631101, name: "Day'Ron Sharpe", team: "BKN", positions: ["C", "UT"], avg: 22.0, season: 20.1, score: 30 },
];

/** Remaining game days from today, as the streamer search reports them (today's included). */
function remainingDays(team: string): number[] {
  return DEMO_DAYS.filter((d) => d.index >= TODAY && gameOn(team, d.index)).map((d) => d.index);
}

/** Back-to-backs among a team's remaining games. */
function backToBacks(days: number[]): number {
  return days.filter((d, i) => i > 0 && days[i - 1] === d - 1).length;
}

/**
 * The demo's nightly prices, as the live projection would send them: his season line each
 * game, and a player listed day to day is less likely to play the first one.
 */
function demoLive(f: FaSpec, days: number[]): number[] {
  return days.map((_, i) => Math.round(f.season * (f.injury && i === 0 ? 0.55 : 1) * 10) / 10);
}

export const DEMO_STREAMERS: StreamerPlayer[] = FREE_AGENTS.map((f) => {
  const days = remainingDays(f.team);
  const b2b = backToBacks(days);
  const live = demoLive(f, days);
  return {
    player_id: f.id,
    nba_player_id: f.nbaId,
    name: f.name,
    team: f.team,
    valid_positions: f.positions,
    avg_points_last_n: f.avg,
    avg_points_season: f.season,
    avg_source: "rolling",
    streamer_score: f.score,
    game_days: days,
    games_remaining: days.length,
    b2b_game_count: b2b,
    has_b2b: b2b > 0,
    injured: !!f.injury,
    injury_status: f.injury ?? null,
    acquisition_status: f.waiversUntil ? "waivers" : "free_agent",
    waivers_until: f.waiversUntil ?? null,
    default_position_id: null,
    live_day: days[0] === TODAY ? live[0] : null,
    live_week: Math.round(live.reduce((a, v) => a + v, 0) * 100) / 100,
    live_values: live,
  };
});

/**
 * Who is on the team on `day`, after the adds and drops made in the demo. Tonight's first game has
 * tipped, so each counts from tomorrow: tonight's roster is the one the demo opens with.
 */
export function demoRosterOn(roster: MineSpec[], day: number): MineSpec[] {
  return day <= TODAY ? MINE : roster;
}

/** The roster after a demo add/drop: the added player lands on the bench. */
export function demoTransact(roster: MineSpec[], addId: number | null, dropId: number | null): MineSpec[] {
  let next = dropId != null ? roster.filter((s) => s.id !== dropId) : roster;
  const fa = FREE_AGENTS.find((f) => f.id === addId);
  if (fa) {
    next = [...next, {
      id: fa.id, nbaId: fa.nbaId, name: fa.name, team: fa.team, slot: BE, injury: fa.injury,
      eligible: fa.positions.map((p) => ({ PG, SG, SF, PF, C, G, F, UT } as Record<string, number>)[p]).filter((x) => x !== undefined),
      avg: fa.avg,
    }];
  }
  return next;
}

/**
 * A pickup the demo team schedules for `day`: first tried at the day before's
 * first tip, as the server would have it.
 */
export function demoScheduledPickup(
  id: number,
  fa: StreamerPlayer,
  drop: MineSpec | null,
  day: number,
  now: Date = new Date(`${DATES[TODAY]}T23:30:00Z`)
): ScheduledPickup {
  return {
    id,
    team_id: 1,
    scoring_period_id: demoPeriod(day),
    nba_date: DATES[day],
    status: "pending",
    reason: null,
    detail: null,
    add: { player_id: fa.player_id, name: fa.name, team: fa.team, nba_player_id: fa.nba_player_id ?? null },
    drop: drop ? { player_id: drop.id, name: drop.name, team: drop.team, nba_player_id: drop.nbaId } : null,
    not_before_at: firstTip(day - 1),
    deadline_at: firstTip(day),
    next_attempt_at: null,
    attempts: 0,
    audit_id: null,
    lineup_audit_id: null,
    seated_slot_id: null,
    seated_slot: null,
    created_at: now.toISOString(),
    executed_at: null,
    lane_id: null,
    start_over_idle: false,
    claim_on_waivers: false,
  };
}

export { MINE as DEMO_ROSTER };
