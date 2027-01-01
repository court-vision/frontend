/**
 * The Home desk's demo: a made-up account with five teams on one Thursday night, two games
 * under way. One team needs a swap before a tip and has a pickup to weigh, one has an IR move to
 * take or leave, two are set, and Dime drives the last, with a start it is set to make itself. They
 * stand as the server orders them, most pressing first: what
 * can be done on a team weighed by how close its week is, the weeks all but settled last.
 * Nothing here is real and nothing is sent anywhere: the page
 * opens signed out, so team, league and opponent names are invented too (the first team carries
 * the Week demo's names).
 *
 * `/home?demo=nfl` puts a football team among them, on the same Thursday: its week has begun and
 * nobody of its has kicked off.
 */
import type { DailyAction, DailyActionPlayer } from "@cv/core/types/daily-actions";
import type { GamesOnDateData } from "@cv/core/types/games";
import type { LineupMoveResult } from "@cv/core/types/lineup-editor";
import type { LiveMatchupData, LiveMatchupPlayer } from "@cv/core/types/matchup";
import type { OverviewDay, OverviewItem, OverviewSeat, SeatMark, TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { etInstant } from "@cv/core/lib/local-time";
import { SPORT_TABLES } from "@cv/core/lib/generated/sports";
import { SPORTS, sportOf, type SportKey } from "@cv/core/lib/sports";

export const HOME_DEMO_DATE = "2026-11-19";
/** Thursday 7:42 PM ET. */
export const HOME_DEMO_NOW = etInstant(HOME_DEMO_DATE, "19:42")!;

const at = (hhmm: string, date: string = HOME_DEMO_DATE) => new Date(etInstant(date, hhmm)!).toISOString();

// ---- the night's games: [away, home, tip ET, on?]

const GAMES: Array<[string, string, string, boolean]> = [
  ["BOS", "ORL", "19:00", true],
  ["DET", "ATL", "19:00", true],
  ["HOU", "MIL", "19:30", true],
  ["DAL", "CHI", "20:00", false],
  ["CLE", "MIA", "20:00", false],
  ["PHX", "DEN", "21:00", false],
  ["MIN", "UTA", "21:00", false],
  ["PHI", "POR", "22:00", false],
  ["OKC", "LAL", "22:00", false],
];

/** The football week's, which nobody has kicked off yet: [away, home, date, kickoff ET]. */
const KICKOFFS: Array<[string, string, string, string]> = [
  ["IND", "HOU", "2026-11-19", "20:15"],
  ["MIA", "BUF", "2026-11-22", "13:00"],
  ["NO", "CHI", "2026-11-22", "13:00"],
  ["TEN", "DAL", "2026-11-22", "13:00"],
  ["TB", "DET", "2026-11-22", "13:00"],
  ["ARI", "KC", "2026-11-22", "13:00"],
  ["PIT", "PHI", "2026-11-22", "13:00"],
  ["BAL", "CAR", "2026-11-22", "13:00"],
  ["NYJ", "LAC", "2026-11-22", "16:05"],
  ["LV", "DEN", "2026-11-22", "16:25"],
  ["JAX", "NYG", "2026-11-22", "16:25"],
  ["MIN", "SF", "2026-11-22", "20:20"],
  ["CIN", "WSH", "2026-11-23", "20:15"],
];

/** The baseball night's: [away, home, first pitch ET, on?]. */
const BALLGAMES: Array<[string, string, string, boolean]> = [
  ["PIT", "NYY", "19:05", true],
  ["BAL", "BOS", "19:10", true],
  ["SD", "ATL", "19:15", true],
  ["NYM", "MIL", "19:40", true],
  ["SF", "KC", "20:10", false],
  ["WSH", "COL", "20:40", false],
  ["ATH", "ARI", "21:40", false],
  ["CIN", "SEA", "21:40", false],
  ["STL", "LAD", "22:10", false],
];

interface DemoGame {
  tip: string;
  on: boolean;
  opp: string;
  /** Its date, where the lineup covers more than the one. */
  date: string | null;
}

/** Both teams of each game → the game as each sees it. */
function byTeam(games: Array<{ away: string; home: string; tip: string; on: boolean; date: string | null }>): Map<string, DemoGame> {
  return new Map(
    games.flatMap(({ away, home, ...g }) => [
      [away, { ...g, opp: `@ ${home}` }],
      [home, { ...g, opp: `vs ${away}` }],
    ])
  );
}

export const HOME_DEMO_SLATE: GamesOnDateData = {
  date: HOME_DEMO_DATE,
  count: GAMES.length,
  live_age_ms: null,
  games: GAMES.map(([away, home, tip, on], i) => ({
    game_id: `demo-${i}`,
    game_date: HOME_DEMO_DATE,
    away_team: away,
    home_team: home,
    start_time_et: tip,
    status: on ? "in_progress" : "scheduled",
    away_score: on ? 38 + i * 3 : null,
    home_score: on ? 41 + i * 2 : null,
    period: on ? 2 : null,
    game_clock: on ? "6:12" : null,
    arena: null,
  })) as GamesOnDateData["games"],
};

// ---- players: [name, NBA team, tonight's points if his game is on, status]

type P = [name: string, team: string, points?: number, status?: "OUT" | "Q"];

/** The NBA ids the demo's players go by, for their portraits and their Scout sheets (one has none, as a player can). */
const NBA_ID: Record<string, number> = {
  "Aday Mara": 1643530,
  "Alperen Sengun": 1630578,
  "Amen Thompson": 1641708,
  "Andrew Wiggins": 203952,
  "Anthony Black": 1641710,
  "Anthony Edwards": 1630162,
  "Ausar Thompson": 1641709,
  "Austin Reaves": 1630559,
  "Bam Adebayo": 1628389,
  "Brandon Miller": 1641706,
  "Cade Cunningham": 1630595,
  "Cam Thomas": 1630560,
  "Cameron Boozer": 1643409,
  "Chet Holmgren": 1631096,
  "Coby White": 1629632,
  "Cooper Flagg": 1642843,
  "Damian Lillard": 203081,
  "Darius Garland": 1629636,
  "Deni Avdija": 1630166,
  "Derrick White": 1628401,
  "Devin Booker": 1626164,
  "Donovan Clingan": 1642270,
  "Donovan Mitchell": 1628378,
  "Dyson Daniels": 1630700,
  "Evan Mobley": 1630596,
  "Franz Wagner": 1630532,
  "Fred VanVleet": 1627832,
  "Giannis Antetokounmpo": 203507,
  "Isaiah Hartenstein": 1628392,
  "Isaiah Joe": 1630198,
  "Jabari Smith Jr.": 1631095,
  "Jalen Brunson": 1628973,
  "Jalen Duren": 1631105,
  "Jalen Johnson": 1630552,
  "Jalen Suggs": 1630591,
  "Jalen Williams": 1631114,
  "Jamal Murray": 1627750,
  "Jarrett Allen": 1628386,
  "Jaylen Brown": 1627759,
  "Jayson Tatum": 1628369,
  "Joel Embiid": 203954,
  "Josh Giddey": 1630581,
  "Kel'el Ware": 1642276,
  "Kevin Durant": 201142,
  "Keyonte George": 1641718,
  "Kyrie Irving": 202681,
  "LaMelo Ball": 1630163,
  "Lauri Markkanen": 1628374,
  "LeBron James": 2544,
  "Myles Turner": 1626167,
  "Naz Reid": 1629675,
  "Nic Claxton": 1629651,
  "Nikola Jokić": 203999,
  "Nikola Vučević": 202696,
  "OG Anunoby": 1628384,
  "Onyeka Okongwu": 1630168,
  "Paolo Banchero": 1631094,
  "Rudy Gobert": 203497,
  "Shaedon Sharpe": 1631101,
  "Stephen Curry": 201939,
  "Tobias Harris": 202699,
  "Trae Young": 1629027,
  "Tyler Herro": 1629639,
  "Tyrese Haliburton": 1630169,
  "Tyrese Maxey": 1630178,
  "Victor Wembanyama": 1641705,
  "Walker Kessler": 1631117,
};
const nbaOf = (name: string): number | null => NBA_ID[name] ?? null;

let nextId = 9000;
const ids = new Map<string, number>();
const idOf = (name: string) => ids.get(name) ?? (ids.set(name, ++nextId), nextId);

/** The football players', who go by ESPN's id everywhere. */
const NFL_ID: Record<string, number> = {
  "Amon-Ra St. Brown": 4374302,
  "Bijan Robinson": 4430807,
  "Bo Nix": 4426338,
  "Brandon Aubrey": 3953687,
  "Brock Bowers": 4432665,
  "Cameron Dicker": 4362081,
  "CeeDee Lamb": 4241389,
  "Chase Brown": 4362238,
  "Chris Olave": 4361370,
  "Christian McCaffrey": 3117251,
  "Derrick Henry": 3043078,
  "DeVonta Smith": 4241478,
  "Ja'Marr Chase": 4362628,
  "Jahmyr Gibbs": 4429795,
  "James Cook III": 4379399,
  "Jameson Williams": 4426388,
  "Joe Burrow": 3915511,
  "Josh Allen": 3918298,
  "Justin Jefferson": 4262921,
  "Kyren Williams": 4430737,
  "Nico Collins": 4258173,
  "Omarion Hampton": 4685382,
  "Rome Odunze": 4431299,
  "Steelers D/ST": -16023,
  "Texans D/ST": -16034,
  "Tony Pollard": 3916148,
  "Trey McBride": 4361307,
  "Tucker Kraft": 4572680,
  "Zay Flowers": 4429615,
};

/** And the baseball players'. */
const MLB_ID: Record<string, number> = {
  "Aroldis Chapman": 30442,
  "Ben Rice": 5016968,
  "Bobby Witt Jr.": 42403,
  "Bryce Harper": 30951,
  "Cade Smith": 4987924,
  "Cameron Schlittler": 5134581,
  "Corbin Carroll": 42404,
  "David Bednar": 38303,
  "Elly De La Cruz": 4917694,
  "Fernando Tatis Jr.": 35983,
  "Jacob Misiorowski": 5080761,
  "Jake Bauers": 35013,
  "James Wood": 4918256,
  "Juan Soto": 36969,
  "Junior Caminero": 4905921,
  "Ketel Marte": 32512,
  "Logan Gilbert": 41221,
  "Mason Miller": 4730225,
  "Matt Olson": 32767,
  "Paul Skenes": 4719507,
  "Pete Alonso": 37498,
  "Raisel Iglesias": 33618,
  "Randy Arozarena": 36488,
  "Shohei Ohtani": 39832,
  "Sonny Gray": 32082,
  "Tarik Skubal": 42409,
  "William Contreras": 39895,
};

/** What the demo's teams of a sport play in: their games, their seats, and who a name is. */
interface League {
  sport: SportKey;
  /** The lineup day under way, and the matchup it is in. */
  day: string;
  matchup: { period: number; start: string; end: string };
  games: Map<string, DemoGame>;
  /** The starting seats, by slot id. */
  seats: number[];
  idOf: (name: string) => number;
  /** The id his picture goes by. */
  photoOf: (name: string) => number | null;
}

const LEAGUES: Record<SportKey, League> = {
  nba: {
    sport: "nba",
    day: HOME_DEMO_DATE,
    matchup: { period: 5, start: "2026-11-16", end: "2026-11-22" },
    games: byTeam(GAMES.map(([away, home, tip, on]) => ({ away, home, tip, on, date: null }))),
    seats: [0, 1, 2, 3, 4, 5, 6, 11, 11, 11],
    idOf,
    photoOf: nbaOf,
  },
  nfl: {
    sport: "nfl",
    day: "2026-11-17",
    matchup: { period: 11, start: "2026-11-17", end: "2026-11-23" },
    games: byTeam(KICKOFFS.map(([away, home, date, tip]) => ({ away, home, tip, on: false, date }))),
    seats: [0, 2, 2, 4, 4, 6, 23, 16, 17],
    idOf: (name) => NFL_ID[name],
    photoOf: (name) => NFL_ID[name],
  },
  mlb: {
    sport: "mlb",
    day: HOME_DEMO_DATE,
    matchup: { period: 5, start: "2026-11-16", end: "2026-11-22" },
    games: byTeam(BALLGAMES.map(([away, home, tip, on]) => ({ away, home, tip, on, date: null }))),
    seats: [0, 1, 2, 3, 4, 5, 5, 5, 12, 13, 13, 13, 13, 13, 13, 13],
    idOf: (name) => MLB_ID[name],
    photoOf: (name) => MLB_ID[name],
  },
};

const STATUS = { OUT: "OUT", Q: "QUESTIONABLE" } as const;

function markOf(league: League, [, team, , status]: P): SeatMark {
  const g = league.games.get(team);
  if (!g) return "idle";
  if (status === "OUT") return "out";
  if (g.on) return "live";
  return status === "Q" ? "questionable" : "later";
}

function seat(league: League, slotId: number, p: P | null): OverviewSeat {
  const slot = SPORTS[league.sport].slotName(slotId);
  if (!p) return { slot, slot_id: slotId, mark: "empty", player_id: null, nba_player_id: null, name: null, team: null, injury_status: null, opponent: null, game_time_et: null, game_date: null, points: null };
  const g = league.games.get(p[1]);
  const mark = markOf(league, p);
  return {
    slot,
    slot_id: slotId,
    mark,
    player_id: league.idOf(p[0]),
    nba_player_id: league.photoOf(p[0]),
    name: p[0],
    team: p[1],
    injury_status: p[3] ? STATUS[p[3]] : null,
    opponent: g?.opp ?? null,
    game_time_et: g?.tip ?? null,
    game_date: g?.date ?? null,
    points: mark === "live" ? (p[2] ?? 0) : null,
  };
}

function rosterPlayer(league: League, slotId: number, p: P): LiveMatchupPlayer {
  const mark = markOf(league, p);
  const slot = SPORTS[league.sport].slotName(slotId);
  // As the live read has it: a basketball player's game is on the night's slate
  const g = SPORTS[league.sport].does.slate ? undefined : league.games.get(p[1]);
  return {
    player_id: league.idOf(p[0]),
    nba_player_id: league.photoOf(p[0]),
    name: p[0],
    team: p[1],
    position: slot,
    lineup_slot: slot,
    avg_points: 34,
    projected_points: 102,
    games_remaining: league.games.has(p[1]) ? (SPORTS[league.sport].weekly ? 1 : 2) : 0,
    injured: p[3] === "OUT",
    injury_status: p[3] ? STATUS[p[3]] : null,
    opponent: g?.opp ?? null,
    game_time_et: g?.tip ?? null,
    game_date: g?.date ?? null,
    starts: false,
    live:
      mark === "live"
        ? ({ nba_player_id: 0, game_status: 2, period: 2, game_clock: "6:12", last_updated: null, live_fpts: p[2] ?? 0, live_min: 14, live_pts: 8, live_reb: 3, live_ast: 2, live_stl: 0, live_blk: 0, live_tov: 1, live_fgm: 3, live_fga: 7, live_fg3m: 1, live_fg3a: 3, live_ftm: 1, live_fta: 2 } as LiveMatchupPlayer["live"])
        : null,
  };
}

interface Side {
  starters: Array<P | null>;
  bench: P[];
  ir?: P[];
}

function tonightOf(league: League, side: Side): NonNullable<TeamOverview["tonight"]> {
  const { bench, ir } = SPORTS[league.sport];
  const seats = league.seats.map((id, i) => seat(league, id, side.starters[i] ?? null));
  const counts: Record<string, number> = { live: 0, later: 0, final: 0, questionable: 0, out: 0, idle: 0, empty: 0 };
  for (const s of seats) counts[s.mark] += 1;
  const startsAt = (s: OverviewSeat) => etInstant(s.game_date ?? league.day, s.game_time_et)!;
  const all = seats.filter((s) => s.game_time_et).sort((a, b) => startsAt(a) - startsAt(b));
  const next = all.find((s) => s.mark === "later" || s.mark === "questionable");
  const points = seats.reduce((a, s) => a + (s.points ?? 0), 0);
  return {
    first_tip_et: all[0]?.game_time_et ?? null,
    next_lock_et: next?.game_time_et ?? null,
    next_lock_at: next ? new Date(startsAt(next)).toISOString() : null,
    seats,
    bench: side.bench.map((p) => seat(league, bench, p)),
    ir: (side.ir ?? []).map((p) => seat(league, ir, p)),
    counts,
    points: counts.live ? points : null,
  };
}

function liveOf(league: League, teamId: number, name: string, mine: Side, oppName: string, theirs: Side): LiveMatchupData {
  const roster = (side: Side) => [
    ...side.starters.flatMap((p, i) => (p ? [rosterPlayer(league, league.seats[i], p)] : [])),
    ...side.bench.map((p) => rosterPlayer(league, SPORTS[league.sport].bench, p)),
  ];
  return {
    sport: league.sport,
    matchup_period: league.matchup.period,
    matchup_period_start: league.matchup.start,
    matchup_period_end: league.matchup.end,
    game_date: league.day,
    scoring_format: "points",
    settings_synced: true,
    projection_available: true,
    baseline_stale_days: 0,
    live_age_ms: null,
    provider_read_ms: null,
    category_comparison: null,
    limit: null,
    minimum: null,
    projected_margin: 0,
    projected_winner: name,
    your_team: { team_id: teamId, team_name: name, current_score: 0, projected_score: 0, categories: null, roster: roster(mine) },
    opponent_team: { team_id: teamId + 100, team_name: oppName, current_score: 0, projected_score: 0, categories: null, roster: roster(theirs) },
  };
}

// ---- the week: three days played, today, three ahead

function weekOf(past: Array<[number, number]>, today: [number, number], ahead: Array<[number, number]>, categories = false): OverviewDay[] {
  const dates = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"];
  const day = (i: number, kind: OverviewDay["kind"], you: number | null, opp: number | null, yg: number, og: number): OverviewDay => ({
    date: dates[i], kind, your_points: categories ? null : you, opponent_points: categories ? null : opp, your_games: yg, opponent_games: og, estimated: false,
  });
  return [
    ...past.map(([a, b], i) => day(i, "past", a, b, categories ? a : 7, categories ? b : 7)),
    day(3, "today", today[0], today[1], categories ? today[0] : 9, categories ? today[1] : 7),
    ...ahead.map(([a, b], i) => day(4 + i, "future", null, null, a, b)),
  ];
}

// ---- today's moves, in the shapes the server sends them

const slotIds = (key: SportKey): Record<string, number> => Object.fromEntries(SPORT_TABLES[key].slots.map((s) => [s.name, s.id]));
const SLOT_ID: Record<SportKey, Record<string, number>> = { nba: slotIds("nba"), nfl: slotIds("nfl"), mlb: slotIds("mlb") };

const playerOf = (p: P, slot: string | null, avg: number, league: League = LEAGUES.nba): DailyActionPlayer => ({
  player_id: league.idOf(p[0]),
  nba_player_id: league.photoOf(p[0]),
  name: p[0],
  team: p[1],
  lineup_slot: slot,
  lineup_slot_id: slot ? SLOT_ID[league.sport][slot] : null,
  avg_points: avg,
  injury_status: p[3] === "OUT" ? "OUT" : p[3] === "Q" ? "QUESTIONABLE" : null,
});

const move = (p: P, from: string, to: string, role: LineupMoveResult["role"], note: string | null, league: League = LEAGUES.nba): LineupMoveResult => ({
  player_id: league.idOf(p[0]),
  name: p[0],
  from_slot: from,
  from_slot_id: SLOT_ID[league.sport][from],
  to_slot: to,
  to_slot_id: SLOT_ID[league.sport][to],
  role,
  note,
});

const action = (a: Pick<DailyAction, "id" | "kind" | "title" | "detail" | "player"> & Partial<DailyAction>): DailyAction => ({
  blocked_reason: null,
  game_time_et: null,
  game_date: null,
  counterpart: null,
  transaction: null,
  moves: [],
  ...a,
});

const item = (standing: OverviewItem["standing"], a: DailyAction, deadline: string | null = null, coveredBy: OverviewItem["covered_by"] = null, date?: string): OverviewItem => ({
  standing,
  covered_by: coveredBy,
  deadline_et: deadline,
  deadline_at: deadline ? at(deadline, date) : null,
  action: a,
});

// ---- the five teams

const IRVING: P = ["Kyrie Irving", "DAL", 0, "OUT"];
const CLINGAN: P = ["Donovan Clingan", "POR"];
const MAXEY: P = ["Tyrese Maxey", "PHI"];
const VANVLEET: P = ["Fred VanVleet", "NYK"];
const HARRIS: P = ["Tobias Harris", "DET", 0, "OUT"];
/** A free agent with a game tonight. */
const JOE: P = ["Isaiah Joe", "OKC"];

const BEASTS: Side = {
  starters: [
    ["Daniel Jenkins", "DET", 11.5], ["Anthony Black", "ORL", 14], ["Jayson Tatum", "BOS", 16], ["Cameron Boozer", "UTA"], ["Aday Mara", "DEN"],
    IRVING, ["Andrew Wiggins", "MIA"], MAXEY, ["Donovan Mitchell", "CLE"], ["Josh Giddey", "CHI"],
  ],
  bench: [CLINGAN, VANVLEET, ["Keyonte George", "GSW"]],
};
const SPLASH: Side = {
  starters: [
    ["Cade Cunningham", "DET", 12.5], ["Devin Booker", "PHX"], ["Franz Wagner", "ORL", 9], ["Evan Mobley", "CLE"], ["Alperen Sengun", "HOU", 16.5],
    ["Jalen Brunson", "NYK"], ["Jalen Johnson", "ATL", 0], ["Deni Avdija", "POR"], ["Cam Thomas", "BKN"], ["Brandon Miller", "CHA"],
  ],
  bench: [["Jalen Duren", "DET", 7], ["Coby White", "CHI"], ["Naz Reid", "GSW"], ["Kel'el Ware", "SAS"]],
};

const POOL: P[] = [
  ["Jalen Suggs", "ORL", 9.5], ["Derrick White", "BOS", 13], ["Dyson Daniels", "ATL", 15.5], ["Amen Thompson", "HOU", 12], ["Myles Turner", "MIL", 8.5],
  ["Cooper Flagg", "DAL"], ["Coby White", "CHI"], ["Bam Adebayo", "MIA"], ["Darius Garland", "CLE"], ["Jamal Murray", "DEN"],
  ["Anthony Edwards", "MIN"], ["Lauri Markkanen", "UTA"], ["Shaedon Sharpe", "POR"], ["Chet Holmgren", "OKC"], ["Austin Reaves", "LAL"],
  ["Paolo Banchero", "ORL", 18], ["Jaylen Brown", "BOS", 14.5], ["Trae Young", "ATL", 17], ["Jabari Smith Jr.", "HOU", 6.5], ["Damian Lillard", "MIL", 11],
  ["Nikola Jokić", "DEN"], ["Rudy Gobert", "MIN"], ["Walker Kessler", "UTA"], ["Jalen Williams", "OKC"], ["LeBron James", "LAL"],
  ["Tyler Herro", "MIA"], ["Jarrett Allen", "CLE"], ["Nikola Vučević", "CHI"], ["Kevin Durant", "PHX"], ["Joel Embiid", "PHI"],
  ["OG Anunoby", "NYK"], ["LaMelo Ball", "CHA"], ["Stephen Curry", "GSW"], ["Victor Wembanyama", "SAS"], ["Nic Claxton", "BKN"],
  ["Ausar Thompson", "DET", 10], ["Onyeka Okongwu", "ATL", 9], ["Giannis Antetokounmpo", "MIL", 0, "OUT"], ["Isaiah Hartenstein", "OKC"], ["Tyrese Haliburton", "LAL", 0, "Q"],
];
const pick = (from: number[]): Array<P | null> => from.map((i) => (i < 0 ? null : POOL[i]));
const GOBERT = POOL[21];
const BALL = POOL[31];

/** A starter ruled out before his tip: the bench player who plays takes a seat, another shifts to make room. */
const SCRATCH = action({
  id: `scratch:${idOf(CLINGAN[0])}`,
  kind: "scratch",
  title: "Kyrie Irving ruled out: start Donovan Clingan",
  detail: "vs PHI · 10:00 PM · UT · left calf strain, per the team's injury report",
  player: playerOf(CLINGAN, "BE", 31.2),
  counterpart: playerOf(IRVING, "G", 38.4),
  moves: [move(CLINGAN, "BE", "UT", "start", "vs PHI · 10:00 PM"), move(MAXEY, "UT", "G", "shift", null), move(IRVING, "G", "BE", "bench", "OUT")],
  game_time_et: "22:00",
});

/** A pickup who plays tonight for a bench player who doesn't. */
const STREAM = action({
  id: `add_drop:${idOf(JOE[0])}:${idOf(VANVLEET[0])}`,
  kind: "add_drop",
  title: "Drop Fred VanVleet, pick up Isaiah Joe",
  detail: "Fred VanVleet has no game today (next plays Sat) · Isaiah Joe plays tonight @ LAL · 10:00 PM · 21.4 vs 24.8",
  player: playerOf(JOE, null, 22.6),
  counterpart: playerOf(VANVLEET, "BE", 21.4),
  transaction: {
    drop_player_id: idOf(VANVLEET[0]),
    pickup: {
      player_id: idOf(JOE[0]),
      nba_player_id: nbaOf(JOE[0]),
      name: JOE[0],
      team: JOE[1],
      valid_positions: ["SG", "G", "UT"],
      default_position_id: 2,
      acquisition_status: "free_agent",
      waivers_until: null,
      avg_points_season: 22.6,
      avg_points_last_n: 24.8,
      avg_source: null,
      games_remaining: 3,
      game_days: [3, 5, 6],
      has_b2b: false,
      b2b_game_count: 0,
      injured: false,
      injury_status: null,
      live_day: null,
      live_week: null,
      live_values: null,
      streamer_score: 61.5,
    },
  },
  game_time_et: "22:00",
});

const IR_IN = action({
  id: `ir_in:${idOf(HARRIS[0])}`,
  kind: "ir_in",
  title: "Move Tobias Harris to IR",
  detail: "OUT · frees BE",
  player: playerOf(HARRIS, "BE", 27.9),
  moves: [move(HARRIS, "BE", "IR", "shift", "OUT")],
  game_time_et: "19:00",
});

/** A start Dime is set to make on its own team: a bench player with a game over a starter without one. */
const DIME_START = action({
  id: `start:${idOf(GOBERT[0])}`,
  kind: "start",
  title: "Start Rudy Gobert",
  detail: "@ UTA · 9:00 PM · UT over LaMelo Ball (no game today)",
  player: playerOf(GOBERT, "BE", 33.5),
  counterpart: playerOf(BALL, "UT", 41.8),
  moves: [move(GOBERT, "BE", "UT", "start", "@ UTA · 9:00 PM"), move(BALL, "UT", "BE", "bench", "no game today")],
  game_time_et: "21:00",
});

// ---- the football team, on its Thursday: a flex who won't play, and his swap days before his game

const BROWN: P = ["Chase Brown", "CIN", 0, "OUT"];
const FLOWERS: P = ["Zay Flowers", "BAL"];
const LONG: Side = {
  starters: [
    ["Josh Allen", "BUF"], ["Jahmyr Gibbs", "DET"], ["Derrick Henry", "BAL"], ["Justin Jefferson", "MIN"], ["CeeDee Lamb", "DAL"],
    ["Brock Bowers", "LV"], BROWN, ["Texans D/ST", "HOU"], ["Cameron Dicker", "LAC"],
  ],
  bench: [["Bo Nix", "DEN"], ["Tony Pollard", "TEN"], ["Kyren Williams", "LAR"], FLOWERS, ["Rome Odunze", "CHI"], ["Jameson Williams", "DET", 0, "Q"]],
  ir: [["Tucker Kraft", "GB", 0, "OUT"]],
};
const BLITZ: Side = {
  starters: [
    ["Joe Burrow", "CIN"], ["Bijan Robinson", "ATL"], ["Christian McCaffrey", "SF"], ["Ja'Marr Chase", "CIN"], ["Amon-Ra St. Brown", "DET"],
    ["Trey McBride", "ARI", 0, "Q"], ["Nico Collins", "HOU"], ["Steelers D/ST", "PIT"], ["Brandon Aubrey", "DAL"],
  ],
  bench: [["James Cook III", "BUF"], ["Chris Olave", "NO"], ["DeVonta Smith", "PHI"], ["Omarion Hampton", "LAC"]],
};
const FLEX_SWAP = action({
  id: `start:${LEAGUES.nfl.idOf(FLOWERS[0])}`,
  kind: "start",
  title: "Start Zay Flowers",
  detail: "@ CAR · 1:00 PM · FLEX over Chase Brown (OUT)",
  player: playerOf(FLOWERS, "BE", 13.4, LEAGUES.nfl),
  counterpart: playerOf(BROWN, "FLEX", 15.3, LEAGUES.nfl),
  moves: [move(FLOWERS, "BE", "FLEX", "start", "@ CAR · 1:00 PM", LEAGUES.nfl), move(BROWN, "FLEX", "BE", "bench", "OUT", LEAGUES.nfl)],
  game_time_et: "13:00",
  game_date: "2026-11-22",
});

const BASES: Side = {
  starters: [
    ["Ben Rice", "NYY", 3], ["Matt Olson", "ATL", 1], ["Ketel Marte", "ARI"], ["Junior Caminero", "TB"], ["Bobby Witt Jr.", "KC"],
    ["Juan Soto", "NYM", 2], ["Corbin Carroll", "ARI"], ["James Wood", "WSH"], ["Shohei Ohtani", "LAD"],
    ["Paul Skenes", "PIT", 9], ["Logan Gilbert", "SEA"], ["Aroldis Chapman", "BOS"], ["Mason Miller", "SD"], ["Tarik Skubal", "DET"], ["Cade Smith", "CLE"], ["Jacob Misiorowski", "MIL", 6],
  ],
  bench: [["Bryce Harper", "PHI"]],
};
const TRACK: Side = {
  starters: [
    ["William Contreras", "MIL", 1], ["Pete Alonso", "BAL", 4], null, null, ["Elly De La Cruz", "CIN"],
    ["Randy Arozarena", "SEA"], ["Fernando Tatis Jr.", "SD", 0], null, null,
    ["Cameron Schlittler", "NYY", 5], ["Sonny Gray", "BOS", 3], ["David Bednar", "NYY"], ["Raisel Iglesias", "ATL"],
  ],
  bench: [["Jake Bauers", "MIL", 0]],
};

const SIDES: Record<number, { mine: Side; theirs: Side }> = {
  [DEMO_TEAMS.nfl.id]: { mine: LONG, theirs: BLITZ },
  [DEMO_TEAMS.mlb.id]: { mine: BASES, theirs: TRACK },
  25: { mine: BEASTS, theirs: SPLASH },
  21: { mine: { starters: pick([0, 1, 16, 18, 4, 6, 7, 30, 31, 34]), bench: [POOL[26], POOL[33], HARRIS] }, theirs: { starters: pick([2, 3, 15, 19, 20, 8, 9, 32, 33, 30]), bench: [POOL[10], POOL[27]] } },
  23: { mine: { starters: pick([17, 3, 15, 5, 20, 8, 39, 11, 12, 13]), bench: [POOL[22], POOL[31]] }, theirs: { starters: pick([0, 36, 16, 7, 21, 9, 25, 28, 14, 34]), bench: [POOL[29], POOL[32]] } },
  24: { mine: { starters: pick([2, 1, 16, 35, 4, 6, 26, 10, 24, 29]), bench: [POOL[23], POOL[30]] }, theirs: { starters: pick([18, 19, 5, 27, 22, 31, 32, 33, 34, 30]), bench: [POOL[12]] } },
  30: { mine: { starters: pick([17, 36, 15, 38, 20, 9, 25, 28, 31, 33]), bench: [POOL[37], POOL[21]] }, theirs: { starters: pick([0, 3, 1, 7, 4, 6, 8, 30, 32, 34]), bench: [POOL[13], POOL[24]] } },
};

const AUTOMATION = { autopilot: false, dime: false, lineup: "act", daily_actions: "notify", lanes: "act", late_scratch: "notify" } as const;

interface Spec {
  /** What it plays in; the basketball night when left out. */
  plays?: League;
  id: number;
  name: string;
  league: string;
  state: TeamOverview["state"];
  opp: string;
  score: [number, number];
  proj: [number, number];
  win: number | null;
  season: [number, number, number, number, number | null] | null;
  week: OverviewDay[];
  items: OverviewItem[];
  next: TeamOverview["next"];
  categories?: [number, number, number];
  automation?: Partial<NonNullable<TeamOverview["automation"]>>;
}

function team(s: Spec): TeamOverview {
  const cats = s.categories;
  const league = s.plays ?? LEAGUES.nba;
  const tonight = tonightOf(league, SIDES[s.id].mine);
  // Today's line of the week is tonight's two lineups so far, as it is on the server
  const theirs = SIDES[s.id].theirs.starters.reduce((a, p) => a + (p ? (rosterPlayer(league, league.seats[0], p).live?.live_fpts ?? 0) : 0), 0);
  const week = cats ? s.week : s.week.map((d) => (d.kind === "today" ? { ...d, your_points: tonight.points ?? 0, opponent_points: theirs } : d));
  return {
    team_id: s.id,
    team_name: s.name,
    league_name: s.league,
    provider: "espn",
    sport: league.sport,
    scoring_format: cats ? "categories" : "points",
    state: s.state,
    error: null,
    items: s.items,
    automation: { ...AUTOMATION, ...s.automation },
    tonight,
    matchup: {
      matchup_period: league.matchup.period,
      start: league.matchup.start,
      end: league.matchup.end,
      opponent_name: s.opp,
      your_score: s.score[0],
      opponent_score: s.score[1],
      your_projected: s.proj[0],
      opponent_projected: s.proj[1],
      scoring_format: cats ? "categories" : "points",
      categories: cats ? { wins: cats[0], losses: cats[1], ties: cats[2] } : null,
      win_chance: s.win,
    },
    week,
    season: s.season ? { wins: s.season[0], losses: s.season[1], ties: 0, standing: s.season[2], teams: s.season[3], playoff_teams: 4, playoff_odds: s.season[4], as_of: at("19:20") } : null,
    season_state: s.season && !cats ? "ready" : "unavailable",
    next: s.next,
    nba_date: league.day,
    roster_version: "demo",
    scoring_period_id: 31,
    can_write: true,
    write_blocked_reason: null,
    missing: [],
  };
}

const TEAMS: TeamOverview[] = [
  team({
    id: 25, name: "Paint Beasts", league: "The Sunday Run · 10 teams", state: "needs_you", opp: "Splash Dept.",
    score: [596.5, 641], proj: [1339, 1328], win: 0.54, season: [4, 0, 1, 10, 0.81],
    week: weekOf([[214, 230], [188, 186], [153, 187]], [41.5, 38], [[5, 8], [9, 6], [8, 5]]),
    items: [
      item("needs_you", SCRATCH, "20:00"),
      item("your_call", STREAM),
    ],
    next: { kind: "lane", at: at("03:02", "2026-11-20"), label: "Stream lane keeps Wiggins through Friday" },
  }),
  team({
    id: 21, name: "Nine Lives", league: "Office Cats League", state: "your_call", opp: "Board Men",
    score: [3, 5], proj: [4, 5], win: 0.41, season: [2, 2, 5, 8, null], categories: [3, 5, 0],
    week: weekOf([[4, 4], [3, 5], [3, 5]], [3, 5], [[4, 6], [7, 7], [6, 4]], true),
    items: [item("your_call", IR_IN)],
    next: { kind: "auto_lineup", at: at("18:15", "2026-11-20"), label: "Auto-lineup sets the lineup" },
  }),
  team({
    id: 23, name: "Glass Cleaners", league: "Rec Center Run · 8 teams", state: "set", opp: "Dunk Dynasty",
    score: [612.5, 588], proj: [1285, 1189], win: 0.78, season: [2, 2, 4, 8, 0.99],
    week: weekOf([[190, 202], [221, 195], [162, 158]], [39, 34], [[7, 6], [8, 8], [9, 7]]),
    items: [],
    next: { kind: "lane", at: at("03:02", "2026-11-21"), label: "Lane switch: Lopez for Kessler" },
  }),
  team({
    id: 24, name: "Bank Shots", league: "Family League · 4 teams", state: "set", opp: "Uncle Drop Step",
    score: [471.5, 668], proj: [1033, 1279], win: 0.01, season: [1, 3, 4, 4, 0.12],
    week: weekOf([[171, 225], [146, 198], [124, 193]], [32, 52.5], [[5, 6], [7, 9], [6, 7]]),
    items: [],
    next: { kind: "auto_lineup", at: at("18:15", "2026-11-20"), label: "Auto-lineup sets the lineup" },
  }),
  team({
    id: 30, name: "Set and Forget", league: "Beginner H2H · 10 teams", state: "autopilot", opp: "Net Profits",
    score: [655, 512.5], proj: [1362, 1023], win: 0.98, season: [3, 1, 2, 10, 0.96],
    week: weekOf([[201, 163], [220, 188], [192, 128]], [42, 33], [[6, 7], [8, 6], [8, 8]]),
    items: [item("covered", DIME_START, "21:00", "dime")],
    next: { kind: "checkin", at: at("06:00", "2026-11-20"), label: "Morning check-in" },
    automation: { autopilot: true, dime: true, lineup: "ai", daily_actions: "ai", lanes: "ai", late_scratch: "ai" },
  }),
];

/** The team of each sport the demo shows among the basketball ones (`/home?demo=mlb`). */
const GUESTS: Partial<Record<SportKey, TeamOverview>> = {
  nfl: team({
    plays: LEAGUES.nfl,
    id: DEMO_TEAMS.nfl.id, name: DEMO_TEAMS.nfl.name, league: "Tailgate League · 12 teams", state: "needs_you", opp: "Blitz Brigade",
    score: [0, 0], proj: [131.4, 126.2], win: 0.56, season: [7, 3, 2, 12, 0.93],
    week: [{ date: LEAGUES.nfl.day, kind: "today", your_points: 0, opponent_points: 0, your_games: 8, opponent_games: 8, estimated: false }],
    items: [item("needs_you", FLEX_SWAP, "13:00", null, "2026-11-22")],
    next: null,
  }),
  mlb: team({
    plays: LEAGUES.mlb,
    id: DEMO_TEAMS.mlb.id, name: DEMO_TEAMS.mlb.name, league: "Bleacher League · 10 teams", state: "set", opp: "Warning Track",
    score: [124, 111], proj: [251.3, 240.8], win: 0.57, season: [9, 6, 3, 10, 0.74],
    week: weekOf([[38, 31], [22, 35], [43, 32]], [21, 13], [[12, 11], [13, 12], [14, 12]]),
    items: [],
    next: null,
  }),
};

function overviewOf(teams: TeamOverview[]): TeamsOverviewData {
  const counts = { needs_you: 0, your_call: 0, set: 0, autopilot: 0, cant_read: 0 };
  for (const t of teams) counts[t.state] += 1;
  return { as_of: new Date(HOME_DEMO_NOW).toISOString(), counts, next_deadline_at: at("20:00"), teams };
}

export const HOME_DEMO: TeamsOverviewData = overviewOf(TEAMS);

/** The demo's teams, with one of `sport` after the first where they aren't of it already. */
export function homeDemo(sport: SportKey): TeamsOverviewData {
  const guest = GUESTS[sport];
  return guest ? overviewOf([TEAMS[0], guest, ...TEAMS.slice(1)]) : HOME_DEMO;
}

/** Tonight's two rosters for one demo team, as the live matchup read returns them. */
export function demoLiveMatchup(teamId: number | null): LiveMatchupData | null {
  const t = [...TEAMS, ...Object.values(GUESTS)].find((x) => x.team_id === teamId);
  const sides = teamId != null ? SIDES[teamId] : undefined;
  if (!t || !sides) return null;
  return liveOf(LEAGUES[sportOf(t.sport).key], t.team_id, t.team_name, sides.mine, t.matchup!.opponent_name, sides.theirs);
}

/** Dime's last check-in on the demo's autopilot team. */
export const HOME_DEMO_CHECKINS = new Map<number, { title: string; conversationId: number | null; at: string }>([
  [30, { title: "Started Hartenstein for Antetokounmpo, who is out.", conversationId: null, at: at("18:10") }],
]);
