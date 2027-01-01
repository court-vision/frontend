/**
 * The Account desk's demo: a made-up account with three teams on two
 * providers, an ESPN account that lists two more teams than are tracked, a
 * Yahoo account nobody has checked, and lineup alerts half set up. Every
 * write lands in memory. Nothing here is real.
 */
import type { AiActing, AiAutomationName, AiAutopilotChange, AiAutopilotTeam, AiFeatures, AiLevel } from "@cv/core/types/ai";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { AppPhone } from "@cv/core/types/app-sign-in";
import type { CvTerminal } from "@cv/core/types/cv";
import type { DailyActionsLevel, LateScratchLevel, NotificationPreference, NotificationTeamPreference, PushDevice } from "@cv/core/types/notifications";
import type { LeagueDetail, LeagueSummary, TeamResponseData } from "@cv/core/types/team";
import type { YahooLeague, YahooTeam } from "@cv/core/types/yahoo";
import type { Capabilities } from "@cv/core/lib/account";
import type { BrowserPush } from "@cv/core/platform/device-push";
import { AI_ROWS, ROW_LABEL, LEVEL_LABEL, lineupLevel, lineupPrefs, offersAi, runLevel, tableOf } from "@cv/core/lib/ai-autonomy";
import { DEFAULT_9CAT } from "@cv/core/lib/category-format";
import { sportOf, type SportKey } from "@cv/core/lib/sports";

export const DEMO_NOW = Date.parse("2026-10-09T15:00:00Z");
const h = (hours: number) => new Date(DEMO_NOW - hours * 3600_000).toISOString();

const ESPN_CAPS: Capabilities = {
  account_teams: true,
  daily_lineups: true,
  draft_import: true,
  draft_sync: true,
  lineup_read: true,
  lineup_write: true,
  live_totals: false,
  position_limits: true,
  transactions: true,
  waiver_claims: false,
  write_scope: true,
};

const YAHOO_CAPS: Capabilities = {
  account_teams: true,
  daily_lineups: true,
  draft_import: false,
  draft_sync: false,
  lineup_read: true,
  lineup_write: false,
  live_totals: true,
  position_limits: false,
  transactions: false,
  waiver_claims: false,
  write_scope: false,
};

/** What a team of a sport that is new here can do for now: be read. */
const READ_CAPS: Capabilities = { ...ESPN_CAPS, draft_import: false, draft_sync: false, lineup_write: false, transactions: false, daily_lineups: false };

/** What an ESPN team of each sport can do in the demo. */
export const DEMO_CAPS: Record<SportKey, Capabilities> = { nba: ESPN_CAPS, nfl: READ_CAPS, mlb: READ_CAPS };

const POINT_WEIGHTS = { pts: 1, reb: 1, ast: 2, stl: 4, blk: 4, tov: -2, fg3m: 1, fgm: 2, fga: -1, ftm: 1, fta: -1 };

const SUNDAY_RUN: LeagueSummary = {
  id: 1,
  provider: "espn",
  sport: "nba",
  provider_league_id: "123456789",
  season: 2027,
  name: "The Sunday Run",
  scoring_type: "points",
  category_win_mode: null,
  categories: [],
  point_weights: POINT_WEIGHTS,
  position_weights: {},
  settings_synced: true,
  settings_synced_at: h(30),
  scoring_preview: null,
};

const CATS: LeagueSummary = {
  id: 2,
  provider: "espn",
  sport: "nba",
  provider_league_id: "1180204011",
  season: 2027,
  name: "Hardwood Nine",
  scoring_type: "categories",
  category_win_mode: "each_category",
  categories: DEFAULT_9CAT,
  point_weights: {},
  position_weights: {},
  settings_synced: true,
  settings_synced_at: h(54),
  scoring_preview: null,
};

/** What a league reads as once its settings are synced: ESPN's usual points league of its sport. */
export const DEMO_LEAGUES: Record<SportKey, LeagueSummary> = {
  nba: SUNDAY_RUN,
  nfl: {
    ...SUNDAY_RUN,
    sport: "nfl",
    season: 2026,
    point_weights: { pass_yds: 0.04, pass_td: 4, pass_int: -2, rush_yds: 0.1, rush_td: 6, rec: 1, rec_yds: 0.1, rec_td: 6, fum_lost: -2 },
  },
  mlb: {
    ...SUNDAY_RUN,
    sport: "mlb",
    season: 2026,
    point_weights: { tb: 1, r: 1, rbi: 1, bb: 1, so: -1, sb: 1, outs: 1, k: 1, p_h: -1, p_bb: -1, er: -2, w: 2, l: -2, sv: 5, hld: 2 },
  },
};

const ROSTERS: Record<SportKey, Pick<LeagueDetail, "roster_slots" | "position_limits" | "matchup_periods" | "unsupported">> = {
  nba: {
    roster_slots: { PG: 1, SG: 1, SF: 1, PF: 1, C: 1, G: 1, F: 1, UTIL: 3, BE: 3, IR: 1 },
    position_limits: { C: 4 },
    matchup_periods: { period_count: 19, period_length: 1, start_week: 1, end_week: 19, playoff_start_week: 20, playoff_team_count: 6, playoff_period_length: 1 },
    unsupported: ["dq", "ejct"],
  },
  nfl: {
    roster_slots: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, "D/ST": 1, K: 1, BE: 7, IR: 1 },
    position_limits: {},
    matchup_periods: { period_count: 14, period_length: 1, start_week: 1, end_week: 14, playoff_start_week: 15, playoff_team_count: 4, playoff_period_length: 1 },
    unsupported: [],
  },
  mlb: {
    roster_slots: { C: 1, "1B": 1, "2B": 1, "3B": 1, SS: 1, OF: 3, UTIL: 1, P: 7, BE: 3, IR: 3 },
    position_limits: {},
    matchup_periods: { period_count: 22, period_length: 1, start_week: 1, end_week: 22, playoff_start_week: 23, playoff_team_count: 4, playoff_period_length: 1 },
    unsupported: [],
  },
};

export const DEMO_TEAMS: TeamResponseData[] = [
  {
    team_id: 1,
    league_info: {
      sport: "nba",
      provider: "espn",
      league_id: 123456789,
      team_name: "Paint Beasts",
      league_name: "The Sunday Run",
      year: 2027,
      yahoo_team_key: null,
      espn_team_id: 4,
      scoring_preview: null,
      has_espn_credentials: true,
      has_yahoo_credentials: false,
    },
    league: SUNDAY_RUN,
    capabilities: ESPN_CAPS,
  },
  {
    team_id: 2,
    league_info: {
      sport: "nba",
      provider: "espn",
      league_id: 1180204011,
      team_name: "Corner Three Co.",
      league_name: "Hardwood Nine",
      year: 2027,
      yahoo_team_key: null,
      espn_team_id: 7,
      scoring_preview: null,
      has_espn_credentials: true,
      has_yahoo_credentials: false,
    },
    league: CATS,
    capabilities: ESPN_CAPS,
  },
  {
    team_id: 3,
    league_info: {
      sport: "nba",
      provider: "yahoo",
      league_id: 41822,
      team_name: "Night Shift",
      league_name: "Office Pub League",
      year: 2026,
      yahoo_team_key: "466.l.41822.t.6",
      espn_team_id: null,
      scoring_preview: null,
      has_espn_credentials: false,
      has_yahoo_credentials: true,
    },
    league: null,
    capabilities: YAHOO_CAPS,
  },
];

export const DEMO_CONNECTIONS: ProviderConnection[] = [
  {
    id: 1,
    provider: "espn",
    account_hint: "…E5F6",
    status: "ok",
    verified_at: h(20),
    auth_failed_at: null,
    created_at: h(24 * 40),
    updated_at: h(20),
    teams: [
      { team_id: 1, team_name: "Paint Beasts", league_name: "The Sunday Run", league_id: 123456789, year: 2027 },
      { team_id: 2, team_name: "Corner Three Co.", league_name: "Hardwood Nine", league_id: 1180204011, year: 2027 },
    ],
  },
  {
    id: 2,
    provider: "yahoo",
    account_hint: null,
    status: "unknown",
    verified_at: null,
    auth_failed_at: null,
    created_at: h(24 * 12),
    updated_at: h(24 * 12),
    teams: [{ team_id: 3, team_name: "Night Shift", league_name: "Office Pub League", league_id: 41822, year: 2026 }],
  },
];

/** What ESPN lists on the connected account: the two tracked teams, a renewal and an old season. */
export const DEMO_ACCOUNT_TEAMS: EspnAccountTeam[] = [
  { sport: "nba", espn_team_id: 4, league_id: 123456789, league_name: "The Sunday Run", league_size: 12, scoring_type: "H2H_POINTS", season: 2027, team_abbrev: "PB", team_name: "Paint Beasts", tracked_team_id: 1, previous_season_team_id: null },
  { sport: "nba", espn_team_id: 7, league_id: 1180204011, league_name: "Hardwood Nine", league_size: 10, scoring_type: "H2H_CATEGORY", season: 2027, team_abbrev: "C3", team_name: "Corner Three Co.", tracked_team_id: 2, previous_season_team_id: null },
  { sport: "nba", espn_team_id: 2, league_id: 2048811, league_name: "Sunday Dynasty", league_size: 14, scoring_type: "H2H_CATEGORY", season: 2027, team_abbrev: "SD", team_name: "Sixth Man Syndicate", tracked_team_id: null, previous_season_team_id: null },
  { sport: "nba", espn_team_id: 9, league_id: 77120, league_name: "Public Lobby 77120", league_size: 10, scoring_type: "H2H_POINTS", season: 2027, team_abbrev: "FB", team_name: "Free Throw Line", tracked_team_id: null, previous_season_team_id: null },
  { sport: "nba", espn_team_id: 4, league_id: 123456789, league_name: "The Sunday Run", league_size: 12, scoring_type: "H2H_POINTS", season: 2026, team_abbrev: "PB", team_name: "Paint Beasts", tracked_team_id: null, previous_season_team_id: null },
];

export const DEMO_YAHOO_LEAGUES: YahooLeague[] = [
  { league_key: "466.l.41822", league_id: "41822", name: "Office Pub League", season: "2026", num_teams: 12, scoring_type: "head" },
  { league_key: "466.l.90210", league_id: "90210", name: "Cousins Only", season: "2026", num_teams: 8, scoring_type: "headpoint" },
];

export const DEMO_YAHOO_TEAMS: Record<string, YahooTeam[]> = {
  "466.l.41822": [
    { team_key: "466.l.41822.t.1", team_id: "1", name: "Dunk Tank", is_owned_by_current_login: false },
    { team_key: "466.l.41822.t.6", team_id: "6", name: "Night Shift", is_owned_by_current_login: true },
    { team_key: "466.l.41822.t.9", team_id: "9", name: "Pick and Pop", is_owned_by_current_login: false },
  ],
  "466.l.90210": [
    { team_key: "466.l.90210.t.2", team_id: "2", name: "Aunt Rita's Revenge", is_owned_by_current_login: true },
    { team_key: "466.l.90210.t.3", team_id: "3", name: "The In-Laws", is_owned_by_current_login: false },
  ],
};

export function demoLeagueDetail(teamId: number, teams: readonly TeamResponseData[] = DEMO_TEAMS): LeagueDetail | null {
  const team = teams.find((t) => t.team_id === teamId);
  if (!team?.league) return null;
  const l = team.league;
  const nine = l.scoring_type === "categories";
  const shape = ROSTERS[sportOf(l.sport).key];
  return {
    ...l,
    draft_settings: { type: "SNAKE" },
    ...shape,
    ...(nine ? { matchup_periods: { ...shape.matchup_periods, playoff_team_count: 4 }, position_limits: {}, unsupported: [] } : {}),
    warnings: nine ? ["ESPN counts the turnovers category as lower-is-better; the league page agrees."] : [],
  };
}

export const DEMO_PREFS: NotificationPreference = {
  lineup_alerts_enabled: true,
  alert_minutes_before: 90,
  auto_lineup_enabled: false,
  late_scratch_level: "off",
  daily_actions_level: "off",
  email: null,
  // The laptop below turned push on, which made the account Both
  delivery: "both",
  // Late scratches only as a push, the lineup set for you only by email
  channels: { auto_lineup: "email", late_scratch: "push" },
};

export const DEMO_TEAM_PREFS: NotificationTeamPreference[] = [
  { team_id: 1, has_override: false, lineup_alerts_enabled: null, alert_minutes_before: null, auto_lineup_enabled: null, late_scratch_level: null, daily_actions_level: null, email: null, channels: null },
  { team_id: 2, has_override: true, lineup_alerts_enabled: true, alert_minutes_before: 45, auto_lineup_enabled: true, late_scratch_level: "act", daily_actions_level: null, email: null, channels: { stream_lane: "off" } },
  { team_id: 3, has_override: false, lineup_alerts_enabled: null, alert_minutes_before: null, auto_lineup_enabled: null, late_scratch_level: null, daily_actions_level: null, email: null, channels: null },
];

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Another device of the demo account with push alerts on (a computer; this browser starts off). */
export const DEMO_PUSH_DEVICES: PushDevice[] = [
  { id: 1, endpoint: "https://fcm.googleapis.com/fcm/send/demo-laptop", label: "Mac · Chrome", created_at: daysAgo(6), last_sent_at: daysAgo(1), failures: 0 },
];

/** This browser in the demo: push works, and turning it on asks nothing of the real browser. */
export const DEMO_THIS_BROWSER: BrowserPush & { demoEndpoint: string } = {
  support: "ok",
  permission: "default",
  endpoint: null,
  label: "This browser",
  demoEndpoint: "https://web.push.apple.com/demo-this-browser",
};

/** The demo account's terminal, signed in with `cv login`. */
export const DEMO_PHONES: AppPhone[] = [{ id: 1, name: "iPhone", signed_in_at: daysAgo(2), last_used_at: daysAgo(0.02) }];

export const DEMO_TERMINALS: CvTerminal[] = [{ id: 1, name: "macbook (macOS)", signed_in_at: daysAgo(3), last_used_at: daysAgo(0.1) }];

export const DEMO_USER = { name: "Demo Manager", email: "demo@courtvision.dev", imageUrl: null as string | null };

// ---- Dime: on every team (the demo account has CV AI), every change kept in memory

/** The server's switches and policy, as a running server sends them. */
export const DEMO_ACTING: AiActing = {
  available: true,
  writes: true,
  policy: { adds_per_day: 2, seed_protected: 6, pause_refused: 2, pause_same_block: 2 },
};

export const DEMO_FEATURES: AiFeatures = { memory: true, draft_rooms: true };

type LineupOverride = { lineup_alerts_enabled: boolean | null; auto_lineup_enabled: boolean | null };

/** What usr.autopilot holds for a demo team. */
export interface DemoDime {
  team_id: number;
  ai_rows: AiAutomationName[];
  autopilot: boolean;
  paused_at: string | null;
  paused_by: "user" | "system" | null;
  active_since: string;
  /** What the autopilot switch changed when it came on: the team's lineup override, whether check-ins were on. */
  restore: { lineup: LineupOverride; checkins_on: boolean } | null;
}

/** The demo's teams Dime was switched on for: the first with daily actions at AI, the second on autopilot. */
export function demoDime(now: number = Date.now()): DemoDime[] {
  const since = new Date(now - 7 * 86_400_000).toISOString();
  return [
    { team_id: DEMO_TEAMS[0].team_id, ai_rows: ["daily_actions"], autopilot: false, paused_at: null, paused_by: null, active_since: since, restore: null },
    {
      team_id: DEMO_TEAMS[1].team_id,
      ai_rows: [],
      autopilot: true,
      paused_at: null,
      paused_by: null,
      active_since: since,
      restore: { lineup: { lineup_alerts_enabled: true, auto_lineup_enabled: true }, checkins_on: false },
    },
  ];
}

/** A team Dime was never switched on for, as the server reads it: nothing at AI, check-ins off. */
export function idleDemoDime(teamId: number, now: number = Date.now()): DemoDime {
  const at = new Date(now).toISOString();
  return { team_id: teamId, ai_rows: [], autopilot: false, paused_at: at, paused_by: "user", active_since: at, restore: null };
}

/** The team as GET /ai/checkins would send it, its lineup row read from the demo's preferences. */
export function demoDimeTeam(
  d: DemoDime,
  prefs: NotificationPreference,
  override: NotificationTeamPreference | undefined,
  now: number = Date.now()
): AiAutopilotTeam {
  const date = new Date(now + 86_400_000).toISOString().slice(0, 10);
  const on = d.paused_at == null;
  const pick = <K extends keyof LineupOverride>(k: K) => override?.[k] ?? prefs[k];
  return {
    team_id: d.team_id,
    on,
    active_since: d.active_since,
    paused_at: d.paused_at,
    paused_by: d.paused_by,
    paused_reason: null,
    next: on ? { kind: "morning", date, due_at: `${date}T14:00:00Z` } : null,
    autopilot: d.autopilot,
    rows: tableOf({
      aiRows: d.ai_rows,
      autopilot: d.autopilot,
      paused: !on,
      pausedBy: d.paused_by,
      // The team's own lineup setting runs whatever the account's email says (data-platform's lineup alerts)
      lineupBelowAi: lineupLevel({ lineup_alerts_enabled: !!pick("lineup_alerts_enabled"), auto_lineup_enabled: !!pick("auto_lineup_enabled") }),
      lateScratchBelowAi: override?.late_scratch_level ?? prefs.late_scratch_level ?? "off",
      dailyActionsBelowAi: override?.daily_actions_level ?? prefs.daily_actions_level ?? "off",
      actingAvailable: DEMO_ACTING.available,
    }),
  };
}

/**
 * A change to a demo team, as the server would make it (services/ai/levels.py): the new row,
 * the lineup override to write when the change touches it, and late scratches' and daily actions'
 * levels below AI when the change sets one (at AI it writes none). Throws the server's refusal for
 * a level the row doesn't offer.
 */
export function demoDimeChange(
  d: DemoDime,
  team: AiAutopilotTeam,
  override: LineupOverride,
  change: AiAutopilotChange,
  now: number = Date.now()
): { dime: DemoDime; lineup: LineupOverride | null; lateScratch: LateScratchLevel | null; dailyActions: DailyActionsLevel | null } {
  const levels = Object.entries(change.levels ?? {}) as Array<[AiAutomationName, AiLevel]>;
  for (const [row, level] of levels) {
    const option = team.rows.find((r) => r.row === row)?.options.find((o) => o.level === level);
    if (option && !option.available) throw new Error(`${ROW_LABEL[row]} can't be ${LEVEL_LABEL[runLevel(level)]}: ${option.reason}`);
  }
  let rows = new Set(d.ai_rows);
  let autopilot = d.autopilot;
  let restore = d.restore;
  let checkins = change.checkins;
  let lineup: LineupOverride | null = null;
  let lateScratch: LateScratchLevel | null = null;
  let dailyActions: DailyActionsLevel | null = null;
  const fill = lineupPrefs("ai");
  if (change.autopilot === true && !autopilot) {
    restore = { lineup: override, checkins_on: d.paused_at == null };
    autopilot = true;
    lineup = fill;
    checkins = true;
  } else if (change.autopilot === false && autopilot) {
    autopilot = false;
    if (restore) {
      const unchanged = override.lineup_alerts_enabled === fill.lineup_alerts_enabled && override.auto_lineup_enabled === fill.auto_lineup_enabled;
      if (!rows.has("lineup") && unchanged) lineup = restore.lineup;
      if (!restore.checkins_on && rows.size === 0 && checkins == null) checkins = false;
    }
    restore = null;
  }
  if (levels.length) {
    if (autopilot) {
      rows = new Set(AI_ROWS.filter(offersAi));
      autopilot = false;
      restore = null;
    }
    for (const [row, level] of levels) {
      if (row === "checkins") {
        checkins = level === "ai";
        continue;
      }
      if (level === "ai") {
        rows.add(row);
        checkins = checkins ?? true;
      } else rows.delete(row);
      if (row === "lineup") lineup = lineupPrefs(level);
      else if (row === "late_scratch" && level !== "ai") lateScratch = level;
      else if (row === "daily_actions" && level !== "ai") dailyActions = level as DailyActionsLevel;
    }
  }
  let pause = { paused_at: d.paused_at, paused_by: d.paused_by, active_since: d.active_since };
  if (checkins === true && d.paused_at != null) pause = { paused_at: null, paused_by: null, active_since: new Date(now).toISOString() };
  else if (checkins === false && d.paused_at == null) pause = { ...pause, paused_at: new Date(now).toISOString(), paused_by: "user" };
  return { dime: { ...d, ...pause, ai_rows: AI_ROWS.filter((r) => rows.has(r)), autopilot, restore }, lineup, lateScratch, dailyActions };
}
