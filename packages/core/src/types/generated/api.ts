// Generated from backend-api's contract by typestry (python -m gen types). Do not edit.

/** The contract of the Court Vision API. Fantasy basketball analytics and insights */

import type * as features from "typestry/features";
import type * as sqlmate from "typestry/sqlmate";

/** Standard API response statuses */
export type ApiStatus =
  | "success"
  | "error"
  | "skipped"
  | "bad_request"
  | "validation_error"
  | "authentication_error"
  | "authorization_error"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "server_error";

/** What a lineup move does */
export type MoveRole =
  /** a bench player enters an active slot */
  | "start"
  /** an active player leaves for the bench */
  | "bench"
  /** an active player moves between active slots to make a chain work */
  | "shift";

/** Supported fantasy providers. */
export type FantasyProvider =
  | "espn"
  | "yahoo";

/** Whether Anthropic's bill could be read */
export type AiBillState =
  /** Anthropic answered */
  | "ok"
  /** ANTHROPIC_ADMIN_KEY isn't set on the backend */
  | "no_key"
  /** Anthropic refused the key (401 or 403): not an Admin key, or revoked */
  | "refused"
  /** the organization has no Usage and Cost Analytics API (404) */
  | "unavailable"
  /** Anthropic didn't answer, or answered with an error of its own */
  | "unreachable";

/** What a cap can be set on */
export type AiCapLine =
  /** Dime's chat, its draft room and the user's replies in a check-in */
  | "desk"
  /** the check-ins Dime starts itself */
  | "autopilot"
  /** the live rankings' morning reads */
  | "analyst"
  /** the whole app's spend, on every line together (migration 0056): a cap only, no ledger row is on it */
  | "app";

/** A line of AI spend, each with a monthly cap */
export type AiLine =
  /** Dime's chat, its draft room and the user's replies in a check-in */
  | "desk"
  /** the check-ins Dime starts itself */
  | "autopilot"
  /** the live rankings' morning reads */
  | "analyst";

/** What spent a row of the ledger */
export type AiFeature =
  /** a message to Dime on the AI desk */
  | "chat"
  /** a note in Dime's draft room (the desk's budget) */
  | "draft"
  /** the user's reply inside a check-in's conversation (the desk's budget) */
  | "checkin_reply"
  /** a check-in Dime started itself (the autopilot budget); `detail` is its kind */
  | "checkin"
  /** one of the live rankings' analyst reads */
  | "analyst"
  /** desk spend whose turn is gone (a deleted chat) or was never written */
  | "unlinked";

/** How one read went */
export type AnalystOutcome =
  /** a proposal came back */
  | "read"
  /** the model declined the request */
  | "declined"
  /** the answer could not be read as a proposal */
  | "malformed"
  /** this month's budget for reads is used up: nothing was asked */
  | "budget"
  /** the analyst is switched off: nothing was asked */
  | "off";

/** How sure the news is */
export type AnalystConfidence =
  /** the team or the league has said it */
  | "confirmed"
  /** a credible report has, and nothing contradicts it */
  | "likely"
  /** anything less */
  | "possible";

/** What a read says to do with the player's note */
export type AnalystDecision =
  /** a note should stand from today, given whole: it replaces the analyst's own */
  | "write"
  /** the analyst's own note still says it: only its review date and what it cites are new */
  | "keep"
  /** the analyst's own note no longer holds, and nothing replaces it */
  | "retire"
  /** no note is warranted, and there is none to retire */
  | "none";

/** What a note is about */
export type AnalystNoteKind =
  /** a player who is out */
  | "injury_current"
  /** limits on his way back */
  | "injury_return"
  /** a change in his minutes or his share of the offense */
  | "role"
  /** a trade */
  | "trade"
  /** none of these */
  | "other";

/** How one team's pass went */
export type DailyActionsOutcome =
  /** at least one write went */
  | "applied"
  /** the list had no IR move or open-spot pickup */
  | "noop"
  /** the pass can't run on this team today (why in `reason`) */
  | "skipped"
  /** ESPN refused the first write, so nothing went */
  | "rejected"
  /** the first write couldn't reach the writer, so nothing went */
  | "failed";

/** How a look at one team's lineup went */
export type EvaluationOutcome =
  /** there are moves, and none was made: that wasn't asked for, or writes are switched off */
  | "planned"
  /** the moves were made */
  | "applied"
  /** there is no move to make */
  | "noop"
  /** ESPN refused the moves, or the user's sign-in to it */
  | "rejected"
  /** ESPN or the writer couldn't be reached */
  | "failed"
  /** the team can't be looked at, or its moves can't be made (why in `reason`) */
  | "skipped";

export type StreamerMode =
  | "week"
  | "daily";

export interface BreakoutResp {
  data: BreakoutData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface BreakoutData {
  /** (YYYY-MM-DD) */
  as_of_date: string;
  candidates: BreakoutCandidateResp[];
}

/** A single breakout streamer recommendation. */
export interface BreakoutCandidateResp {
  beneficiary: BreakoutBeneficiary;
  injured_player: BreakoutInjuredPlayer;
  signals: BreakoutSignals;
}

/** The player expected to benefit from the minutes vacuum. */
export interface BreakoutBeneficiary {
  avg_fpts: number;
  avg_min: number;
  depth_rank: number;
  games_remaining: number;
  has_b2b: boolean;
  name: string;
  nba_player_id: number | null;
  player_id: number;
  position: string;
  team: string;
}

/** The prominent injured player creating the opportunity. */
export interface BreakoutInjuredPlayer {
  avg_min: number;
  /** (YYYY-MM-DD) */
  expected_return: string | null;
  name: string;
  player_id: number;
  status: string;
}

/** Evidence supporting this breakout recommendation. */
export interface BreakoutSignals {
  breakout_score: number;
  depth_rank: number;
  opp_fpts_avg: number | null;
  opp_game_count: number;
  opp_min_avg: number | null;
  projected_min_boost: number;
}

export interface AppKeyReq {
  /** The code the page came back with. */
  code: string;
  /** What the app made before it opened the page. */
  secret: string;
}

export interface AppKeyResp {
  data: AppKey | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AppKey {
  /** The app's key, once. It goes in the phone's Keychain. */
  key: string;
}

export interface CvLoginStartReq {
  /** What the terminal calls its computer. The approve page shows it. */
  name?: string;
}

export interface CvLoginStartResp {
  data: CvLoginStarted | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface CvLoginStarted {
  /** The code the person checks on the approve page, like WDJB-MJHT. */
  code: string;
  /** The terminal's own secret, to trade for its token. Never shown. */
  device_code: string;
  expires_in_seconds: number;
  /** How long to wait between two asks for the token. */
  poll_seconds: number;
  /** The approve page, with the code in it. */
  url: string;
}

export interface CvLoginClaimReq {
  device_code: string;
}

export interface CvLoginClaimResp {
  data: CvLoginClaim | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface CvLoginClaim {
  state: "pending" | "approved" | "denied" | "expired";
  /** cv's token, once, when the login was approved. */
  token: string | null;
}

/** Response for GET /v1/games/{date}. */
export interface GamesOnDateResp {
  data: GamesOnDateData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for games on a specific date. */
export interface GamesOnDateData {
  /** Number of games on this date */
  count: number;
  /** Date queried (YYYY-MM-DD) */
  date: string;
  /** List of games on this date */
  games: GameInfo[];
  /**
   * Today only: how old the live pipeline's newest score snapshot of these games was when this was
   * answered, in milliseconds. Null on any other date and before the first snapshot.
   */
  live_age_ms: number | null;
}

/** Individual game information. */
export interface GameInfo {
  /** Arena name */
  arena: string | null;
  /** Away team score (null if not started) */
  away_score: number | null;
  /** Away team abbreviation */
  away_team: string;
  /** Remaining time in period (ISO 8601 duration, null if not live) */
  game_clock: string | null;
  /** Date of the game (YYYY-MM-DD) */
  game_date: string;
  /** NBA game ID */
  game_id: string | null;
  /** Home team score (null if not started) */
  home_score: number | null;
  /** Home team abbreviation */
  home_team: string;
  /** Current period (null if not started) */
  period: number | null;
  /** Scheduled tip-off time in ET (HH:MM format) */
  start_time_et: string | null;
  /** Game status: scheduled, in_progress, or final */
  status: string;
}

/** Response for GET /v1/games/{date}/{game_id}. */
export interface GameDetailResp {
  data: GameDetailData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** One game as it stood at its last read: the final buzzer, for a game that is over. */
export interface GameDetailData {
  /** Away points per period (Q1-Q4, then each OT) */
  away_periods: number[];
  game: GameInfo;
  /**
   * Home points per period (Q1-Q4, then each OT); added up from its plays; empty while they don't add
   * up to its score
   */
  home_periods: number[];
  /** Every player who took the floor, by fantasy points */
  lines: GameLine[];
  /**
   * settled: the game log the post-game run wrote; live: the live box score's last read, until the
   * game log lands; null: no lines on record
   */
  lines_source: "settled" | "live" | null;
  /** The score through the game, oldest first, from tip to final; empty when no snapshots were kept */
  score_history: GameScoreSnapshot[];
}

/** One player's line in one game. */
export interface GameLine {
  ast: number;
  blk: number;
  /** ESPN player ID, when mapped */
  espn_id: number | null;
  fg3a: number;
  fg3m: number;
  fga: number;
  fgm: number;
  fpts: number;
  fta: number;
  ftm: number;
  /** Whole minutes played (a cameo under a minute is 0) */
  min: number;
  /** NBA player ID */
  player_id: number;
  player_name: string;
  /** Plus-minus; null on live lines and older settled rows */
  plus_minus: number | null;
  pts: number;
  reb: number;
  stl: number;
  /** Abbreviation of the team the player played for; null when it cannot be told */
  team: string | null;
  tov: number;
}

/** Score snapshot for an NBA game at a specific point in time. */
export interface GameScoreSnapshot {
  away_score: number;
  captured_at: string;
  game_clock: string | null;
  game_status: number;
  home_score: number;
  /**
   * The home side's chance to win at this snapshot, 0 to 1 (the features service's model); null where
   * it couldn't be worked out
   */
  home_win_chance: number | null;
  period: number | null;
}

/** Response for GET /v1/games/{date}/{game_id}/plays. */
export interface GamePlaysResp {
  data: GamePlaysData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Every play of one game so far, in order. */
export interface GamePlaysData {
  /** The game is over. The league can still correct a play that night */
  final: boolean;
  game_id: string;
  /** Oldest first; empty when none are on record */
  plays: GamePlay[];
  /**
   * Goes up by one each time the game's plays change, corrections included; 0 before the first play.
   * The live wire's changes carry the rev they lead to
   */
  rev: number;
}

/** One play of a game, in the words Court Vision shows it with. */
export interface GamePlay {
  /** Away score after it */
  away_score: number;
  /** Time left in the period (ISO 8601 duration) */
  clock: string;
  /** When it happened, by the league's clock: puts several games' plays in one order (RFC 3339) */
  happened_at: string | null;
  /** Home score after it */
  home_score: number;
  /**
   * The league's word for it: 2pt, 3pt, heave, freethrow, rebound, steal, block, turnover, foul,
   * violation, substitution, timeout, jumpball, period, game; others can appear
   */
  kind: string;
  /** Whether a shot or a free throw went in; null for any other play */
  made: boolean | null;
  /** What goes beside it: the assist, his points so far */
  note: string | null;
  /** 1-4, then 5 and up for overtimes */
  period: number;
  /** Names the play within its game; not its place in it */
  play_id: number;
  /** His name, shortened (V. Wembanyama) */
  player: string | null;
  /** NBA id of the player whose play it is; null for a team's play */
  player_id: number | null;
  /**
   * NBA ids of everyone in it: whose play it is, the assister, the fouled. For a feed of some players'
   * plays
   */
  players: number[];
  /** Points it scored */
  points: number;
  /** Its place in the game: plays sorted by this are in order */
  position: number;
  /** Whose play it is; null for the game's own, such as a period's end */
  team: string | null;
  /** What happened, without the player's name */
  words: string;
}

export interface GuestStartReq {
  /** The visitor's team in it */
  espn_team_id: number;
  /** The league's number at ESPN */
  league_id: number;
}

export interface GuestStartResp {
  data: GuestStarted | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface GuestStarted {
  /** Unused for this many days, the key ends and what was kept is deleted */
  idle_days: number;
  /** The team as Court Vision keeps it, for every route that takes one */
  team_id: number;
  /** The guest's key, sent as a bearer token from now on. Handed over once. */
  token: string;
}

export interface GuestLeagueResp {
  data: GuestLeague | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface GuestLeague {
  /** The league's number at ESPN */
  league_id: number;
  name: string;
  teams: GuestLeagueTeam[];
}

export interface GuestLeagueTeam {
  /** The team's number in its ESPN league */
  espn_team_id: number;
  name: string;
}

/** Response for GET /v1/internal/ai/asks. */
export interface AiAsksResp {
  data: AiAsksData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiAsksData {
  /** The others due in the last day, latest first */
  recent: AiAskView[];
  team_id: number;
  /** Asks still to run, soonest first */
  waiting: AiAskView[];
}

/**
 * Something the user asked Dime to do at a time. It runs as a check-in of kind ask at `due_at`, one
 * Dime turn on the check-ins budget.
 */
export interface AiAskView {
  ask_id: number;
  /** The conversation it was asked in */
  asked_in: number | null;
  /** The check-in that ran it */
  checkin_id: number | null;
  /** That check-in's conversation */
  conversation_id: number | null;
  /** (RFC 3339) */
  created_at: string;
  /** (RFC 3339) */
  due_at: string;
  /** The move it comes down to, when the user named one */
  move: AiAskMove | null;
  /**
   * Why it closed without running: user (cancelled), late (missed), budget, not_allowed or off
   * (skipped; off: Dime was switched off on the server at its time), start_failed
   */
  reason: string | null;
  state: "pending" | "running" | "done" | "failed" | "cancelled" | "missed" | "skipped";
  team_id: number;
  /** What to do, in the words Dime saved */
  what: string;
}

/** The one move an ask comes down to, which the user may let Dime send itself when the ask runs. */
export interface AiAskMove {
  /** The user lets Dime send it; until then it waits for them as a chip, unless `automatic` */
  approved: boolean;
  /** Dime may send it unapproved as well: the automation it counts under is at AI on the team */
  automatic: boolean;
  /** The day it is for (YYYY-MM-DD) */
  date: string;
  /** The move in plain words, e.g. 'Add Kel'el Ware, drop Jalen Green, for Fri 1/1' */
  summary: string;
}

/** Response for DELETE /v1/internal/ai/asks/{ask_id} and PUT /v1/internal/ai/asks/{ask_id}/approval. */
export interface AiAskResp {
  data: AiAskView | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Body for PUT /v1/internal/ai/asks/{ask_id}/approval. */
export interface AiAskApprovalReq {
  /** true: Dime may send the ask's move itself; false takes that back */
  approved: boolean;
}

/**
 * Body for PUT /v1/internal/ai/autopilot/{team_id}: the check-ins, the autopilot switch or the levels;
 * what is left out stays as it is.
 */
export interface AiAutopilotReq {
  /**
   * The autopilot switch. On puts every automation that offers AI at AI and turns check-ins and the AI
   * features on; off puts back what it changed
   */
  autopilot?: boolean | null;
  /**
   * true starts (or resumes, a pause Dime made itself included) the team's check-ins, false pauses
   * them
   */
  checkins?: boolean | null;
  /**
   * Automations to set, to a level each offers. Changing one while autopilot is on turns autopilot off
   * and keeps the rest at AI
   */
  levels?: { [key: string]: "off" | "notify" | "act" | "ai" } | null;
  /** The same as checkins (step 3's name for it) */
  on?: boolean | null;
}

export interface AiAutopilotResp {
  data: AiAutopilotTeam | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A team Dime may run check-ins on: its check-ins, the autopilot switch and its automations table. */
export interface AiAutopilotTeam {
  /** When it was last switched on or resumed (RFC 3339) */
  active_since: string | null;
  /** The autopilot switch: every automation that offers AI is at AI */
  autopilot: boolean;
  /** The next scheduled check-in, while on */
  next: AiCheckinSlot | null;
  /** Check-ins run on the schedule (the Check-ins row at AI) */
  on: boolean;
  /** (RFC 3339) */
  paused_at: string | null;
  paused_by: "user" | "system" | null;
  paused_reason: string | null;
  /** The automations table, in order */
  rows: AiAutomationRow[];
  team_id: number;
}

export interface AiCheckinSlot {
  /** (YYYY-MM-DD) */
  date: string;
  /** (RFC 3339) */
  due_at: string;
  kind: "morning" | "weekly" | "pre_lock" | "night" | "event" | "ask";
}

/**
 * One automation on the team: off, notify (an email), act (Court Vision does it, no AI) or ai (Dime
 * does it).
 */
export interface AiAutomationRow {
  label: string;
  /** Its level now (at AI while the autopilot switch is on) */
  level: "off" | "notify" | "act" | "ai";
  /** When the row does less than its level says (paused, acting off on the server) */
  note: string | null;
  /** Every level, in order off, notify, act, ai */
  options: AiLevelOption[];
  row: "lineup" | "daily_actions" | "lanes" | "late_scratch" | "checkins";
}

/** One level of an automation: whether it can be picked, and why not. */
export interface AiLevelOption {
  available: boolean;
  level: "off" | "notify" | "act" | "ai";
  /** Why it can't be picked (not built yet, Dime's own, ...) */
  reason: string | null;
}

/** Response for GET /v1/internal/ai/checkins. */
export interface AiCheckinsResp {
  data: AiCheckinsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiCheckinsData {
  acting: AiActing | null;
  /** The check-ins' monthly budget, apart from the AI desk's */
  cap_usd: number;
  /** Newest first */
  checkins: AiCheckinSummary[];
  /** The account's AI features */
  features: AiFeatures | null;
  /** This month's check-in spend, every autopilot team */
  month_usd: number;
  /** The caller's teams Dime may run check-ins on */
  teams: AiAutopilotTeam[];
}

/** Whether Dime can act on its own at all, and the policy it acts within. */
export interface AiActing {
  /** AI_ENABLED and AUTOPILOT_ENABLED, the server's kill switches: off, nothing at AI runs or sends */
  available: boolean;
  policy: AiActingPolicy;
  /** ROSTER_WRITES_ENABLED: writes to ESPN are on */
  writes: boolean;
}

/** The rules every move Dime sends itself is held to (core/settings.py). */
export interface AiActingPolicy {
  /**
   * Dime's own adds a day; over the matchup it keeps to the league's own add limits, which every add
   * counts toward
   */
  adds_per_day: number;
  /** It pauses itself after this many refused writes in a day */
  pause_refused: number;
  /** ...or this many blocks by the same rule in a day */
  pause_same_block: number;
  /**
   * Dime never drops a player the user protected; a team it starts acting on gets this many of its
   * first draft picks protected, once
   */
  seed_protected: number;
}

/** One check-in: a turn Dime started itself, about one fantasy day. */
export interface AiCheckinSummary {
  agree: number;
  /** Of those, the ones that would change an automation's plan or the roster */
  changes: number;
  checkin_id: number;
  /** Its conversation; null when it never ran */
  conversation_id: number | null;
  cost_usd: number;
  /** The fantasy day it is about (YYYY-MM-DD) */
  date: string;
  /** Calls it logged, holds included */
  decisions: number;
  disagree: number;
  /** (RFC 3339) */
  due_at: string;
  /** What came in that it was told about: an event check-in's reason, or what a scheduled one picked up */
  events: AiCheckinEvent[];
  /** (RFC 3339) */
  finished_at: string | null;
  /**
   * morning, weekly (a matchup's first morning), pre_lock (before the first tip), night (the next
   * morning's follow-up), event (news about a rostered player) or ask (the user's ask, run at its
   * time)
   */
  kind: "morning" | "weekly" | "pre_lock" | "night" | "event" | "ask";
  /** Run from the AI desk rather than on the schedule */
  manual: boolean;
  /** Why it failed, was missed or skipped (e.g. window_closed, budget, daily_cap, AI_TIMEOUT) */
  reason: string | null;
  /** Moves it sent on its own (on automations at AI) */
  sent: number;
  /** (RFC 3339) */
  started_at: string;
  state: "running" | "done" | "failed" | "missed" | "skipped";
  team_id: number;
  title: string;
}

/**
 * Something that came in about a rostered player that this check-in was told about (the Dime autopilot
 * plan, step 6).
 */
export interface AiCheckinEvent {
  /** news: the item's id */
  news_id: number | null;
  /** NBA player id */
  player_id: number;
  /** (RFC 3339) */
  received_at: string;
  source: "availability" | "news";
  /** The server's line about it, as the brief gave it */
  summary: string;
  /** availability: the new verdict (out, doubtful, available) */
  verdict: string | null;
}

/** The user's AI features, for the whole account. */
export interface AiFeatures {
  /** Dime's side of the Draft desk */
  draft_rooms: boolean;
  /** Dime keeps notes and reads them back */
  memory: boolean;
}

/** Body for POST /v1/internal/ai/checkins: run one now. */
export interface AiCheckinRunReq {
  /** Default: by the clock against today's first tip */
  kind?: "morning" | "weekly" | "pre_lock" | "night" | null;
  team_id: number;
}

export interface AiCheckinResp {
  data: AiCheckinSummary | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiConversationListResp {
  data: AiConversationSummary[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiConversationSummary {
  /** (RFC 3339) */
  created_at: string;
  id: number;
  /**
   * chat (the user's), a check-in's conversation, one of Dime's notes in a draft room, or a draft
   * room's Dime chat (room)
   */
  kind: "chat" | "checkin" | "draft" | "room";
  team_id: number | null;
  /** The first message, shortened; null until one is sent */
  title: string | null;
  turns: number;
  /** (RFC 3339) */
  updated_at: string;
}

/** Body for POST /v1/internal/ai/conversations. */
export interface AiConversationCreateReq {
  /** One of the caller's teams: what 'my team' means in this conversation */
  team_id?: number | null;
}

export interface AiConversationResp {
  data: AiConversationDetail | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiConversationDetail {
  /**
   * The check-in that started it, for a check-in's conversation: its first turn's message is the
   * server's brief, not the user's
   */
  checkin: AiCheckinSummary | null;
  /** (RFC 3339) */
  created_at: string;
  /** True when the conversation takes no more turns: start a new one */
  full: boolean;
  /** Every turn, oldest first, failed ones included */
  history: AiTurnView[];
  id: number;
  /**
   * chat (the user's), a check-in's conversation, one of Dime's notes in a draft room, or a draft
   * room's Dime chat (room)
   */
  kind: "chat" | "checkin" | "draft" | "room";
  /**
   * The user's turn running now, until it is written: read this again every few seconds while it is
   * set
   */
  pending: AiPendingTurn | null;
  team_id: number | null;
  /** The first message, shortened; null until one is sent */
  title: string | null;
  turns: number;
  /** (RFC 3339) */
  updated_at: string;
}

export interface AiTurnView {
  /** The user's own note on this answer */
  comment: string | null;
  cost_usd: number;
  /** (RFC 3339) */
  created_at: string;
  feedback: "up" | "down" | null;
  id: number;
  message: string;
  /** 'ok', or the error code the turn ended with */
  outcome: string;
  /** The answer as the user saw it: text and blocks, in order */
  parts: (AiBlockPart | AiTextPart)[];
}

export interface AiBlockPart {
  block: AiAskBlock | AiChart | AiDecisionBlock | AiPlace | AiProposal | AiTable;
  kind: "block";
}

/**
 * Something the user asked Dime to do at a time, saved (or cancelled) in this chat: shown with its
 * time, a Cancel while it waits, and its check-in's conversation once it ran. Shown as it stands now.
 */
export interface AiAskBlock {
  ask_id: number;
  /** The check-in that ran it */
  checkin_id: number | null;
  /** That check-in's conversation, to open it */
  conversation_id: number | null;
  /** (RFC 3339) */
  due_at: string;
  /** Unique within its turn, e.g. 'a1' */
  id: string;
  /** The move it comes down to, when the user named one */
  move: AiAskMove | null;
  /**
   * Why it closed without running: user (cancelled), late (missed), budget, not_allowed or off
   * (skipped; off: Dime was switched off on the server at its time), start_failed
   */
  reason: string | null;
  state: "pending" | "running" | "done" | "failed" | "cancelled" | "missed" | "skipped";
  team_id: number;
  type: "ask";
  /** What to do, in the words Dime saved */
  what: string;
}

/**
 * A bar or line chart the server built from the agent's tool results; the model never types its
 * values.
 */
export interface AiChart {
  /** The x values, in drawing order */
  categories: string[];
  /** Unique within its turn, e.g. 'c1' */
  id: string;
  kind: "bar" | "line";
  /** The tool results the values were copied from */
  result_ids: string[];
  series: AiChartSeries[];
  title: string;
  /** The lookups behind those results */
  tools: string[];
  /** X values before the chart's limit */
  total_rows: number;
  type: "chart";
  /** The column along the x axis */
  x: AiChartAxis;
}

export interface AiChartSeries {
  key: string;
  label: string;
  /** One value per category, in order; null is a gap */
  values: (number | null)[];
}

export interface AiChartAxis {
  key: string;
  label: string;
}

/**
 * One call a check-in made (usr.ai_decisions), holds included: shown in its conversation for the user
 * to agree or disagree with. A change to the lineup or the roster names the shadow proposal behind it,
 * the chip shown just above it in the same turn.
 */
export interface AiDecisionBlock {
  /** What Dime did about it on its own, where its row is at AI; null where the change is a review */
  action: AiDecisionAction | null;
  area: "lineup" | "streaming" | "adds_drops" | "other";
  /** Whose plan it reviewed; none for a move no automation makes */
  automation: "auto_lineup" | "stream_lane" | "scheduled_pickup" | "none";
  /** hold: keep the plan (or do nothing) · change: do something else */
  call: "hold" | "change";
  decision_id: number;
  /** Unique within its turn, e.g. 'd1' */
  id: string;
  /** The shadow proposal behind a change */
  proposal_id: number | null;
  reason: string;
  /** What Dime would do, one line */
  summary: string;
  type: "decision";
  /** The user's call on it; null until they make one */
  verdict: "agree" | "disagree" | null;
}

/**
 * What Dime did about a change on its own, on automations at AI (the Dime autopilot plan, step 5;
 * usr.autopilot_actions). A blocked or refused move is left as a chip.
 */
export interface AiDecisionAction {
  /** (RFC 3339) */
  at: string | null;
  /** What happened, in a sentence */
  message: string;
  /**
   * sent (it went out) · blocked (a rule of the policy stopped it before anything was sent) · refused
   * (the route or ESPN said no) · failed (ESPN unreachable, credentials, an error)
   */
  outcome: "sent" | "blocked" | "refused" | "failed";
  /**
   * The rule that blocked it (cap_day, league_limit, user_protected (the user protected him), paused,
   * writes_off, ...; reserve, protected and churn only on moves held back before they were removed) or
   * the error code
   */
  rule: string | null;
}

/**
 * A place in the app, from the app map: the server builds its steps and link, the model never types
 * them.
 */
export interface AiPlace {
  /** The desk's name, e.g. 'Week' */
  desk: string;
  /** href opens the screen itself; otherwise the steps lead there from href */
  direct: boolean;
  /** A path in the app: the screen's own link, or its desk's when it has none */
  href: string;
  /** Unique within its turn, e.g. 'pl1' (a proposal's are p1, p2, ...) */
  id: string;
  /** The map is of the build the user has open */
  matches_build: boolean;
  /** The app map's id of the screen */
  screen_id: string;
  /** The clicks from the desk's front, e.g. 'Week › Market P › ONE DAY' */
  steps: string;
  type: "place";
}

/** The chip as a block in a turn's parts. */
export interface AiProposal {
  add: AiProposalPlayer | null;
  /**
   * Projected change for the matchup (points, or category wins); for a lineup chip the day's change in
   * points, if a points league
   */
  change: number | null;
  /** The NBA date the move is for (YYYY-MM-DD) */
  date: string;
  /** Matchup day index, 0 = the matchup's first day */
  day: number;
  /** Mon, Tue, ... */
  dow: string;
  drop: AiProposalPlayer | null;
  /** When the chip stops being stageable (the day's first tip, or its rollover) (RFC 3339) */
  expires_at: string;
  /** Unique within its turn, e.g. 'p1' */
  id: string;
  kind: "transaction" | "scheduled" | "lineup" | "steer" | "lane" | "cancel_pickup";
  lane: AiLaneAction | null;
  /** A lineup chip's slot moves; empty otherwise */
  moves: AiProposalMove[];
  pickup: AiCancelPickupAction | null;
  proposal_id: number;
  /** The agent's reason, as it wrote it */
  reason: string;
  /** The league's scoring format the change is in */
  scoring: string | null;
  /**
   * ESPN's day for the move (the scheduled pickup's day; a lineup chip's board,
   * `ApplyLineupMovesReq.expected_scoring_period_id`)
   */
  scoring_period_id: number;
  /** (RFC 3339) */
  sent_at: string | null;
  /**
   * A scheduled pickup's, when his day's lineup is full and he can start over a starter with no game;
   * none: nothing to choose, or it couldn't be worked out
   */
  start: AiPickupStart | null;
  /**
   * proposed (can be staged), sent, dismissed, expired, or shadow (a check-in's: what Dime would have
   * done, never staged or sent)
   */
  state: "proposed" | "sent" | "dismissed" | "expired" | "shadow";
  steer: AiSteerAction | null;
  /** One sentence: the move, its day, and what sending does */
  summary: string;
  team_id: number;
  type: "proposal";
}

export interface AiProposalPlayer {
  /** ESPN player id: what the roster transaction / scheduled pickup takes */
  espn_id: number;
  name: string;
  /** nba.players.id when known (Scout, headshot) */
  nba_player_id: number | null;
  /** NBA tricode */
  team: string | null;
}

/**
 * A lane chip: `op` start (`POST /teams/{team_id}/stream-lanes` with `holder.espn_id` as player_id),
 * pause or resume (`PATCH .../stream-lanes/{lane_id}`), stop (`DELETE .../stream-lanes/{lane_id}`),
 * each with its proposal_id.
 */
export interface AiLaneAction {
  adds: number | null;
  adds_left: number | null;
  /** start: who would hold the spot each day */
  days: AiLaneDay[];
  /** (YYYY-MM-DD) */
  end_date: string;
  /** (RFC 3339) */
  first_decision_at: string | null;
  /** start: the projected gain over holding */
  gain: number | null;
  hold_value: number | null;
  /** Who holds the spot (a start: whose spot it streams) */
  holder: AiProposalPlayer;
  /** The lane; none for a start */
  lane_id: number | null;
  op: "start" | "pause" | "resume" | "stop";
  /** pause, resume, stop: the lane's status when proposed */
  status: string | null;
  value: number | null;
}

export interface AiLaneDay {
  /** (YYYY-MM-DD) */
  date: string;
  player: AiProposalPlayer;
  switch: boolean;
  value: number;
}

/**
 * One slot move of a lineup chip, as the lineup write takes it (`LineupMoveReq`: espn_id,
 * from_slot_id, to_slot_id) and the tray shows it.
 */
export interface AiProposalMove {
  /** ESPN player id: `LineupMoveReq.player_id` */
  espn_id: number;
  /** Its name (PG, UT, BE, IR, ...) */
  from_slot: string;
  /** The slot he is in on the chip's board */
  from_slot_id: number;
  name: string;
  /** nba.players.id when known (Scout, headshot) */
  nba_player_id: number | null;
  /** The planner's note: his game, 'no game today', 'OUT' */
  note: string | null;
  /** start (bench to active), bench (to the bench), shift (the rest) */
  role: MoveRole;
  /** NBA tricode */
  team: string | null;
  to_slot: string;
  to_slot_id: number;
}

/**
 * A cancel_pickup chip: applied with `DELETE /teams/{team_id}/pickups/{pickup_id}` and its
 * proposal_id.
 */
export interface AiCancelPickupAction {
  add: AiProposalPlayer;
  /** (YYYY-MM-DD) */
  date: string;
  drop: AiProposalPlayer | null;
  /** The stream lane that scheduled it, if one did */
  lane_id: number | null;
  pickup_id: number;
}

/**
 * A pickup for a later day whose lineup is full, where he can start all the same: the tray's box. What
 * it says is sent as `SchedulePickupReq.start_over_idle`.
 */
export interface AiPickupStart {
  /** Dime proposed that he joins the bench instead */
  bench: boolean;
  /** The starter with no game who would sit; none: others only shift to make room */
  over: AiProposalPlayer | null;
}

/** A steer chip: applied with `POST /teams/{team_id}/holds` and its proposal_id. */
export interface AiSteerAction {
  clear: AiHoldCleared[];
  holds: AiHoldChange[];
}

/** A live hold a steer chip clears. */
export interface AiHoldCleared {
  /** What it does, in a line */
  effect: string;
  /** (YYYY-MM-DD) */
  ends_on: string;
  hold_id: number;
  kind: "keep" | "block" | "override" | "pin";
  player: AiProposalPlayer;
  /** Why it was set */
  reason: string;
  /** override only: the share of his usual value (0 = he misses) */
  share: number | null;
  /** (YYYY-MM-DD) */
  starts_on: string;
}

/** One hold a steer chip sets (usr.team_holds once applied). */
export interface AiHoldChange {
  /** What it does, in a line */
  effect: string;
  /** (YYYY-MM-DD) */
  ends_on: string;
  kind: "keep" | "block" | "override" | "pin";
  player: AiProposalPlayer;
  /** override only: the share of his usual value (0 = he misses) */
  share: number | null;
  /** (YYYY-MM-DD) */
  starts_on: string;
}

/** A table the server built from the agent's tool results; the model never types its values. */
export interface AiTable {
  columns: AiTableColumn[];
  /** Unique within its turn, e.g. 't1' */
  id: string;
  /** The tool results the rows were copied from */
  result_ids: string[];
  /** One list of cells per row, in column order */
  rows: unknown[][];
  title: string;
  /** The lookups behind those results */
  tools: string[];
  /** Rows before the table's limit */
  total_rows: number;
  type: "table";
}

export interface AiTableColumn {
  key: string;
  label: string;
}

export interface AiTextPart {
  kind: "text";
  text: string;
}

/**
 * The user's turn running now, as its stream had shown it about a second ago: what a page that lost
 * the stream (left the desk, reloaded, dropped the connection) shows until the turn is written and
 * joins `history`.
 */
export interface AiPendingTurn {
  /** The user's message */
  message: string;
  /** The answer so far: text and blocks, in order */
  parts: (AiBlockPart | AiTextPart)[];
  /** (RFC 3339) */
  started_at: string;
  /** What the agent is doing, as the stream's last `status` said; null while it writes the answer */
  status: string | null;
}

/**
 * Base response model that all API responses should extend. Provides consistent structure across all
 * endpoints.
 */
export interface BaseResponse {
  data: unknown | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Body for POST /v1/internal/ai/conversations/{conversation_id}/turns. */
export interface AiTurnReq {
  /**
   * The frontend build the user has open, its commit's full SHA: CV AI reads that build's app map, or
   * the newest when it has none yet
   */
  build?: string | null;
  message: string;
  /**
   * Where in the app the user asked from, in the client's words (the terminal pane says its desk,
   * team, day and view): the turn's header carries it, so 'this page' and 'here' mean that place
   */
  place?: string | null;
}

/** What the agent is doing. */
export interface AiTurnStatus {
  /**
   * tool (a lookup) · note (the agent's own progress note) · step (each step after the first starts,
   * when whatever the last status said is done)
   */
  kind: "tool" | "note" | "step";
  text: string;
  /** Which lookup, for a tool */
  tool: string | null;
}

/** More of the answer's prose, as it is written. */
export interface AiTurnText {
  delta: string;
}

/** The turn failed. */
export interface AiTurnError {
  /** AI_DECLINED, AI_TIMEOUT, AI_INCOMPLETE, AI_BUSY, ... */
  code: string;
  message: string;
}

/** The turn is over: always the last event. */
export interface AiTurnDone {
  cost_usd: number;
  duration_ms: number;
  model_calls: number;
  /** ok, or the code of the error that ended it */
  outcome: string;
  /** Null when it couldn't be read */
  spend: AiTurnSpend | null;
  /** Its row; null when it couldn't be written */
  turn_id: number | null;
}

/** The caller's month so far, this turn included. */
export interface AiTurnSpend {
  cap_usd: number;
  month_usd: number;
}

/** Body for PUT /v1/internal/ai/decisions/{decision_id}/verdict. */
export interface AiDecisionVerdictReq {
  /** null clears it */
  verdict: "agree" | "disagree" | null;
}

export interface AiDecisionVerdictResp {
  data: AiDecisionVerdictData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiDecisionVerdictData {
  decision_id: number;
  verdict: "agree" | "disagree" | null;
}

/** Response for GET /v1/internal/ai/notes. */
export interface AiNoteListResp {
  data: AiNote[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiNote {
  author: "dime" | "user";
  kind: "plan" | "player" | "league" | "opponent" | "preference" | "lesson" | "note";
  note_id: number;
  /** (YYYY-MM-DD) */
  recheck_on: string | null;
  retired_by: "dime" | "user" | null;
  /** (YYYY-MM-DD) */
  retired_on: string | null;
  retired_reason: string | null;
  /** The team it is about; null for a note about the user */
  team_id: number | null;
  text: string;
  /** (YYYY-MM-DD) */
  written_on: string;
}

/** Body for POST /v1/internal/ai/notes: a note the user writes for the agent. */
export interface AiNoteCreateReq {
  /** Left out, it reads as "preference". */
  kind?: "plan" | "player" | "league" | "opponent" | "preference" | "lesson" | "note";
  /** (YYYY-MM-DD) */
  recheck_on?: string | null;
  team_id?: number | null;
  text: string;
}

export interface AiNoteResp {
  data: AiNote | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Body for PATCH /v1/internal/ai/notes/{note_id}: the note is replaced by the user's version. */
export interface AiNoteEditReq {
  clear_recheck?: boolean;
  kind?: "plan" | "player" | "league" | "opponent" | "preference" | "lesson" | "note" | null;
  /** (YYYY-MM-DD) */
  recheck_on?: string | null;
  text?: string | null;
}

/** Response for GET /v1/internal/ai/proposals/{proposal_id}. */
export interface AiProposalResp {
  data: AiProposalCheckData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiProposalCheckData {
  chip: AiProposalChip;
  /** Why the chip can't be staged now; empty when it can */
  problems: string[];
}

/**
 * A move the agent proposed and the server checked: the chip the AI desk shows. Staged, it goes into
 * the Week desk's tray (rendered in the AI desk) and is sent by its slider through the Week desk's own
 * write with `proposal_id` on the request, which marks it sent: the roster transaction (`kind`
 * transaction: `add` / `drop`, today), the scheduled pickup (`kind` scheduled: `add` / `drop`, a later
 * day) or the lineup write (`kind` lineup: `moves`, one day's board, today's or a later day's, written
 * at once). Never executed from here. Dime's steering chips (`kind` steer, lane, cancel_pickup) change
 * no ESPN roster, so they are never staged: the AI desk applies one with a button through the Week
 * desk's own route for it (`steer`, `lane` or `pickup` says which, and what it does), with
 * `proposal_id`.
 */
export interface AiProposalChip {
  add: AiProposalPlayer | null;
  /**
   * Projected change for the matchup (points, or category wins); for a lineup chip the day's change in
   * points, if a points league
   */
  change: number | null;
  /** The NBA date the move is for (YYYY-MM-DD) */
  date: string;
  /** Matchup day index, 0 = the matchup's first day */
  day: number;
  /** Mon, Tue, ... */
  dow: string;
  drop: AiProposalPlayer | null;
  /** When the chip stops being stageable (the day's first tip, or its rollover) (RFC 3339) */
  expires_at: string;
  kind: "transaction" | "scheduled" | "lineup" | "steer" | "lane" | "cancel_pickup";
  lane: AiLaneAction | null;
  /** A lineup chip's slot moves; empty otherwise */
  moves: AiProposalMove[];
  pickup: AiCancelPickupAction | null;
  proposal_id: number;
  /** The agent's reason, as it wrote it */
  reason: string;
  /** The league's scoring format the change is in */
  scoring: string | null;
  /**
   * ESPN's day for the move (the scheduled pickup's day; a lineup chip's board,
   * `ApplyLineupMovesReq.expected_scoring_period_id`)
   */
  scoring_period_id: number;
  /** (RFC 3339) */
  sent_at: string | null;
  /**
   * A scheduled pickup's, when his day's lineup is full and he can start over a starter with no game;
   * none: nothing to choose, or it couldn't be worked out
   */
  start: AiPickupStart | null;
  /**
   * proposed (can be staged), sent, dismissed, expired, or shadow (a check-in's: what Dime would have
   * done, never staged or sent)
   */
  state: "proposed" | "sent" | "dismissed" | "expired" | "shadow";
  steer: AiSteerAction | null;
  /** One sentence: the move, its day, and what sending does */
  summary: string;
  team_id: number;
}

/** Response for POST /v1/internal/ai/proposals/{proposal_id}/dismiss. */
export interface AiProposalDismissResp {
  data: AiProposalChip | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response for GET and PUT /v1/internal/ai/settings. */
export interface AiSettingsResp {
  data: AiFeatures | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Body for PUT /v1/internal/ai/settings: the features to change; what is left out stays as it is. */
export interface AiSettingsReq {
  draft_rooms?: boolean | null;
  memory?: boolean | null;
}

/** Response for GET /v1/internal/ai/timeline. */
export interface AiTimelineResp {
  data: AiTimelineData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiTimelineData {
  /**
   * The user's asks due in the day that haven't run: waiting, or closed without running (cancelled,
   * missed, skipped). One that ran is its check-in, with `ask` set
   */
  asks: AiAskView[];
  /**
   * The check-ins that ran in the day, oldest first (by when they ran: the night follow-up about
   * Thursday is on Friday)
   */
  checkins: AiTimelineCheckin[];
  /** The team's check-ins run on the schedule */
  checkins_on: boolean;
  /** The fantasy day shown (ESPN's day, turning at 3 AM ET) (YYYY-MM-DD) */
  date: string;
  /** When it ends: 3 AM ET the next day (RFC 3339) */
  ends_at: string;
  /** The day's first fantasy tip; null on a day with no games (RFC 3339) */
  first_tip: string | null;
  /** Live notes set to recheck on the day */
  notes_due: AiNote[];
  /** When the day began: 3 AM ET on it (RFC 3339) */
  starts_at: string;
  team_id: number;
  /** The fantasy day it is now (YYYY-MM-DD) */
  today: string;
  /** The day's scheduled check-ins still to come; none on a past day or while check-ins are off */
  upcoming: AiCheckinSlot[];
}

/** A check-in on the timeline: its summary, its calls and the notes its own turn wrote. */
export interface AiTimelineCheckin {
  agree: number;
  /** The ask it ran (kind ask) */
  ask: AiAskView | null;
  /** In the order it made them */
  calls: AiTimelineCall[];
  /** Of those, the ones that would change an automation's plan or the roster */
  changes: number;
  checkin_id: number;
  /** Its conversation; null when it never ran */
  conversation_id: number | null;
  cost_usd: number;
  /** The fantasy day it is about (YYYY-MM-DD) */
  date: string;
  /** Calls it logged, holds included */
  decisions: number;
  disagree: number;
  /** (RFC 3339) */
  due_at: string;
  /** What came in that it was told about: an event check-in's reason, or what a scheduled one picked up */
  events: AiCheckinEvent[];
  /** (RFC 3339) */
  finished_at: string | null;
  /**
   * morning, weekly (a matchup's first morning), pre_lock (before the first tip), night (the next
   * morning's follow-up), event (news about a rostered player) or ask (the user's ask, run at its
   * time)
   */
  kind: "morning" | "weekly" | "pre_lock" | "night" | "event" | "ask";
  /** Run from the AI desk rather than on the schedule */
  manual: boolean;
  /** Notes its own turn wrote (a revision is a new note), retired ones included */
  notes: AiNote[];
  /** Why it failed, was missed or skipped (e.g. window_closed, budget, daily_cap, AI_TIMEOUT) */
  reason: string | null;
  /** Moves it sent on its own (on automations at AI) */
  sent: number;
  /** (RFC 3339) */
  started_at: string;
  state: "running" | "done" | "failed" | "missed" | "skipped";
  team_id: number;
  title: string;
}

/**
 * One call a check-in made, as the timeline shows it: the decision, what Dime did about it on its own,
 * and how the move it sent went.
 */
export interface AiTimelineCall {
  /** What Dime did about it on its own, where its row is at AI; null where the change is a review */
  action: AiDecisionAction | null;
  area: "lineup" | "streaming" | "adds_drops" | "other";
  automation: "auto_lineup" | "stream_lane" | "scheduled_pickup" | "none";
  call: "hold" | "change";
  decision_id: number;
  proposal_id: number | null;
  reason: string;
  /**
   * How the move it sent went: the move ledger's row for its proposal, rebuilt each night; null until
   * the ledger has it, and for anything not sent
   */
  result: MoveOutcome | null;
  summary: string;
  /** The user's call on it; null until they make one */
  verdict: "agree" | "disagree" | null;
}

export interface MoveOutcome {
  add: MoveOutcomePlayer | null;
  date: string;
  drop: MoveOutcomePlayer | null;
  forecast: MoveForecast | null;
  mine: boolean;
  move_id: number;
  paired: boolean;
  reason: string | null;
  source: "you" | "scheduled" | "lane" | "dime" | "outside";
  team_name: string;
  windows: MoveWindows;
}

export interface MoveOutcomePlayer {
  name: string | null;
  player_id: number | null;
}

/** What the proposal the move was sent from projected. Its other fields are the proposal's kind's own. */
export interface MoveForecast {
  /** Points, or categories in a category league */
  change?: number | null;
  scoring?: string | null;
}

/**
 * What a move earned, as the rebuild stored it: the day it counted, the rest of that matchup and two
 * weeks.
 */
export interface MoveWindows extends features.LedgerWindows {
  /** The last day the added player was still on the team (YYYY-MM-DD) */
  held_through: string | null;
  /**
   * The team's last stored day that the rebuild read: he is still held when `held_through` reached it
   * (YYYY-MM-DD). Not on a move of a league that was last rebuilt before December 15, 2026
   */
  through?: string | null;
}

/** Body for POST /v1/internal/ai/turns/{turn_id}/comment. */
export interface AiTurnCommentReq {
  /** The note; null or blank clears it */
  comment: string | null;
}

export interface AiTurnCommentResp {
  data: AiTurnCommentData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiTurnCommentData {
  comment: string | null;
  turn_id: number;
}

export interface AiFeedbackReq {
  /** null clears earlier feedback */
  feedback: "up" | "down" | null;
}

export interface AiTurnFeedbackResp {
  data: AiTurnFeedbackData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiTurnFeedbackData {
  feedback: "up" | "down" | null;
  turn_id: number;
}

export interface AiUsageResp {
  data: AiUsageData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiUsageData {
  /** Whether the caller may use the agent (it is invite-only) */
  access: boolean;
  /** The caller's monthly cap */
  cap_usd: number;
  effort: string;
  model: string;
  /** The caller's agent spend this calendar month (UTC) */
  month_usd: number;
}

/** GET /v1/internal/api-keys/ */
export interface ApiKeyListResp {
  data: ApiKeyListItem[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Single API key item for list responses (never includes the raw key or hash). */
export interface ApiKeyListItem {
  /** (RFC 3339) */
  created_at: string;
  /** (RFC 3339) */
  expires_at: string | null;
  id: string;
  is_active: boolean;
  key_prefix: string;
  /** (RFC 3339) */
  last_used_at: string | null;
  name: string;
  rate_limit: number;
  scopes: string[];
}

/** Request body for creating a new API key. */
export interface CreateApiKeyRequest {
  expires_days?: number | null;
  name: string;
  /** Left out, it reads as ["read"]. */
  scopes?: string[];
}

/** POST /v1/internal/api-keys/ — raw_key appears here once and never again. */
export interface CreateApiKeyResp {
  data: CreateApiKeyData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data returned when a new API key is created. */
export interface CreateApiKeyData {
  key: ApiKeyListItem;
  raw_key: string;
}

/** DELETE /v1/internal/api-keys/{key_id} — data is always null. */
export interface RevokeApiKeyResp {
  data: unknown | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** PUT /v1/internal/app-map/maps/{build} */
export interface AppMapUploadResp {
  data: AppMapUploadData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AppMapUploadData {
  build: string;
  /** (RFC 3339) */
  crawled_at: string;
  pruned: number;
  stats: AppMapStats;
  stored: boolean;
}

export interface AppMapStats {
  bytes: number;
  desks: number;
  findings: number;
  screens: number;
  signed_in_screens: number;
  unseen_copy: number;
}

/** POST /v1/internal/app-map/sign-in-token */
export interface AppMapSignInResp {
  data: AppMapSignInData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A one-time Clerk sign-in ticket for the app map's account. */
export interface AppMapSignInData {
  expires_in_seconds: number;
  ticket: string;
}

export interface AppMeResp {
  data: AppMe | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The account a phone is signed in to. */
export interface AppMe {
  email: string;
  /** Whether this phone can change a team. Which it can is settled as it signs in. */
  may_move: boolean;
  /** What this phone is called in the account's list. */
  name: string;
  /** (RFC 3339) */
  signed_in_at: string;
  user_id: number;
}

export interface AppPhonesResp {
  data: AppPhone[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A phone signed in to the account. Never its key, which nobody can read back. */
export interface AppPhone {
  id: number;
  /** (RFC 3339) */
  last_used_at: string;
  name: string;
  /** (RFC 3339) */
  signed_in_at: string;
}

export interface AppSignInReq {
  /** The app's secret as RFC 7636 hashes it (S256). */
  challenge: string;
  /**
   * The way back the app asked for: `link`, an address of the website that iOS gives to our app alone,
   * or `scheme`, which any app can claim. Only `link` ends in a key that may move. Left out, it reads
   * as "scheme".
   */
  door?: "link" | "scheme";
  /** What the app calls its phone. The page and the account's list show it. */
  name?: string;
}

export interface AppSignInAllowedResp {
  data: AppSignInAllowed | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AppSignInAllowed {
  /** The app's own address with the code in it, for the page to go to at once. */
  return_to: string;
}

export interface ProviderConnectionListResp {
  data: ProviderConnectionInfo[];
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ProviderConnectionInfo {
  account_hint: string | null;
  /** (RFC 3339) */
  auth_failed_at: string | null;
  /** (RFC 3339) */
  created_at: string;
  id: number;
  provider: FantasyProvider;
  status: "ok" | "expired" | "unknown";
  teams: ConnectionTeamInfo[];
  /** (RFC 3339) */
  updated_at: string;
  /** (RFC 3339) */
  verified_at: string | null;
}

export interface ConnectionTeamInfo {
  league_id: number | null;
  league_name: string | null;
  team_id: number;
  team_name: string;
  year: number | null;
}

export interface EspnConnectReq {
  espn_s2: string;
  swid: string;
}

export interface ProviderConnectionResp {
  created: boolean;
  data: ProviderConnectionInfo | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ProviderConnectionDeleteResp {
  data: ProviderConnectionDeleteData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ProviderConnectionDeleteData {
  id: number;
  unlinked_team_ids: number[];
}

export interface EspnAccountTeamsResp {
  data: EspnAccountTeam[];
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface EspnAccountTeam {
  espn_team_id: number;
  league_id: number;
  league_name: string | null;
  league_size: number | null;
  previous_season_team_id: number | null;
  scoring_type: string | null;
  season: number;
  sport: "nba" | "nfl" | "mlb";
  team_abbrev: string | null;
  team_name: string;
  tracked_team_id: number | null;
}

export interface CvLoginWaitingResp {
  data: CvLoginWaiting | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface CvLoginWaiting {
  /** (RFC 3339) */
  asked_at: string;
  code: string;
  /** (RFC 3339) */
  expires_at: string;
  name: string;
  state: "pending" | "approved" | "denied";
}

export interface CvMeResp {
  data: CvMe | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface CvMe {
  email: string;
  /** What this terminal is called in the account's list. */
  name: string;
  /** (RFC 3339) */
  signed_in_at: string;
}

export interface CvTerminalsResp {
  data: CvTerminal[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A terminal signed in to the account. Never the token, which nobody can read back. */
export interface CvTerminal {
  id: number;
  /** (RFC 3339) */
  last_used_at: string;
  name: string;
  /** (RFC 3339) */
  signed_in_at: string;
}

/** Every draft session the caller owns, newest first. */
export interface DraftSessionListResponse {
  data: DraftSessionResp[];
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DraftSessionResp {
  /** (RFC 3339) */
  completed_at: string | null;
  /** (RFC 3339) */
  created_at: string | null;
  draft_type: "snake" | "auction";
  /** The ESPN draft this room follows; null until a mock or league-pending room links to one */
  espn_league_id: number | null;
  id: number;
  /** Keepers the league allows, from its draft settings */
  keeper_count: number | null;
  keepers: DraftKeeperOutput[];
  kind: "live" | "manual" | "mock" | "import";
  league_id: number | null;
  /**
   * A live room started without a team: on the first INIT it adopts the ESPN league the Draft Tap
   * connected to (settings synced, your team added) and this turns false. Until then its teams,
   * scoring and rounds are the placeholders it was created with.
   */
  league_pending: boolean;
  /** Teams in the draft: len(pick_order) when known */
  league_size: number | null;
  /**
   * Next overall pick belonging to my_slot, counted from the draft front rather than from a hole an
   * undo left (snake drafts with a slot confirmed)
   */
  my_next_pick: number | null;
  my_slot: number | null;
  name: string | null;
  /**
   * The number a new pick takes by default: the lowest unused one, so an undo is re-fillable in place.
   * Not necessarily where the draft front is — see my_next_pick.
   */
  next_overall_pick: number;
  /** Picks recorded so far */
  pick_count: number;
  pick_order: number[];
  /** Populated on the detail route; empty in list responses */
  picks: DraftPickResp[];
  /** Picks between the draft front and my turn; 0 means I am on the clock */
  picks_until_my_turn: number | null;
  /** Category keys this room concedes; they weigh 0 in the board's fit column */
  punts: string[];
  rounds: number | null;
  /**
   * The format a league-less room drafts for; null when the room takes its league's format instead (or
   * when a league-less room drafts for points, the default)
   */
  scoring_format: "points" | "categories" | null;
  /** What the room drafts: its league's, or the one it was made for */
  sport: "nba" | "nfl" | "mlb";
  /** (RFC 3339) */
  started_at: string | null;
  status: "active" | "completed" | "abandoned";
  team_id: number | null;
  /** league_size x rounds, when both are known */
  total_picks: number | null;
  /** (RFC 3339) */
  updated_at: string | null;
}

/**
 * One pre-designated keeper. Identity is whatever the client knows; the room resolves it the same way
 * a pick is resolved.
 */
export interface DraftKeeperOutput {
  espn_player_id: number | null;
  name: string | null;
  /**
   * Computed on read, ignored on input: the pick this keeper consumes — the caller's slot in `round`,
   * once the session has a slot and a pick order.
   */
  overall_pick: number | null;
  /** Our id for the player: the NBA's in basketball (nba.players.id), ESPN's in any other sport */
  player_id: number | null;
  /** Round the keeper costs, when the league assigns one */
  round: number | null;
}

export interface DraftPickResp {
  bid: number | null;
  by_me: boolean;
  /** (RFC 3339) */
  created_at: string | null;
  espn_player_id: number | null;
  /** The ESPN team that made the pick, when ESPN said */
  espn_team_id: number | null;
  overall_pick: number;
  /**
   * Our id for the player: the NBA's in basketball (nba.players.id), ESPN's in any other sport; null
   * until the pick resolves to one
   */
  player_id: number | null;
  player_name: string | null;
  /** His primary position on ESPN (PG, SG, SF, PF or C); null while ESPN's market has no word on him */
  position: string | null;
  /** 1-based round; None for auction drafts */
  round: number | null;
  /**
   * 1-based seat in pick_order that made the pick: the ESPN team's seat when the pick's team is known,
   * else derived from the pick number (snake drafts only)
   */
  slot: number | null;
  source: "manual" | "espn_sync" | "import" | "keeper" | "mock" | "dime";
}

/**
 * Everything omitted here is prefilled from the team's synced league. `my_slot` is the exception. A
 * room that follows an ESPN draft can go without: the draft says which seat is yours on the first
 * INIT. In any other room only the user knows.
 */
export interface DraftSessionCreate {
  /** Defaults to the league's draft type, else snake */
  draft_type?: "snake" | "auction" | null;
  /** Left out, it reads as []. */
  keepers?: DraftKeeperInput[];
  /**
   * Where the picks come from. `live`: an ESPN draft. With a `team_id` it is that team's own draft
   * (the team needs a synced ESPN league) and the room is linked to it at once; without one the room
   * is `league_pending`: it links to the ESPN draft the Draft Tap connects to, reads that league's
   * settings and adds your team there on the first INIT. `mock`: an ESPN mock lobby, linked on the
   * first INIT it reconciles with. `manual`: the caller enters every pick. Left out, it reads as
   * "manual".
   */
  kind?: "live" | "manual" | "mock" | "import";
  /** 1-based slot the caller drafts from */
  my_slot?: number | null;
  /** A label of the caller's choosing */
  name?: string | null;
  /** Provider team ids in first-round order; defaults to the league's */
  pick_order?: number[] | null;
  /**
   * Defaults to the league's draftable roster spots (starters plus bench, IR excluded), else to those
   * of ESPN's default league in the sport (13 in basketball)
   */
  rounds?: number | null;
  /**
   * What a room with no team drafts for: `points` (the default) or `categories`, the sport's standard
   * ones (the 9-cat in basketball). Rejected with a `team_id` — a room that has a league takes that
   * league's format, and the team's `scoring_preview` is how that one is overridden.
   */
  scoring_format?: "points" | "categories" | null;
  /**
   * What a room with no team drafts: basketball unless it says. Rejected with a `team_id`, whose
   * league has one
   */
  sport?: "nba" | "nfl" | "mlb" | null;
  /** Owned team whose league settings the room uses; omit for generic settings */
  team_id?: number | null;
}

/**
 * One pre-designated keeper. Identity is whatever the client knows; the room resolves it the same way
 * a pick is resolved.
 */
export interface DraftKeeperInput {
  espn_player_id?: number | null;
  name?: string | null;
  /**
   * Computed on read, ignored on input: the pick this keeper consumes — the caller's slot in `round`,
   * once the session has a slot and a pick order.
   */
  overall_pick?: number | null;
  /** Our id for the player: the NBA's in basketball (nba.players.id), ESPN's in any other sport */
  player_id?: number | null;
  /** Round the keeper costs, when the league assigns one */
  round?: number | null;
}

/** One draft session. */
export interface DraftSessionResponse {
  data: DraftSessionResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The id of the session that was deleted. */
export interface DraftSessionDeleteResponse {
  data: number | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Partial update — only the fields present are written. */
export interface DraftSessionUpdate {
  draft_type?: "snake" | "auction" | null;
  /**
   * Link the room to one ESPN draft (a real league's id, or a mock lobby's). Exclusive: one active
   * room per ESPN draft, so linking to a draft another active room already follows is refused with
   * that room's id. An explicit null unlinks.
   */
  espn_league_id?: number | null;
  keepers?: DraftKeeperInput[] | null;
  my_slot?: number | null;
  /** A label of the caller's choosing; empty clears it */
  name?: string | null;
  pick_order?: number[] | null;
  /**
   * Category keys this room concedes (e.g. `["ft_pct", "tov"]`). Every key must be one of the league's
   * own rankable categories; a points-scored room has none to punt.
   */
  punts?: string[] | null;
  rounds?: number | null;
  status?: "active" | "completed" | "abandoned" | null;
}

export interface DraftBoardResp {
  data: DraftBoardRow[];
  error_code: string | null;
  message: string;
  meta: DraftBoardMeta | null;
  /**
   * Best available for the caller's next pick, best first. Cap-blocked players and rows with no value
   * are never recommended. Empty when nothing can be valued.
   */
  recommendations: DraftRecommendation[];
  /** The caller's drafted players (session picks plus `mine`), in big-board order */
  roster: DraftRosterEntry[];
  status: ApiStatus;
  timestamp: string | null;
}

export interface DraftBoardRow {
  /**
   * Average draft position across real ESPN drafts. Unlike `market_rank` this is NOT format-specific:
   * ESPN publishes one crowd average, sampled from the reference league's own format (points). A
   * category room should read it as a rough availability signal, not as its own format's ADP.
   */
  adp: number | null;
  /** ESPN editorial auction value from the same board as `market_rank` */
  auction_value: number | null;
  /**
   * Whether the player is likely to survive to the caller's next pick (the pick after that, when the
   * caller is on the clock): `likely`, `tossup` or `gone`, from the gap between ADP (or market rank)
   * and that pick, and in season between `market_rank` and that pick, ADP being the preseason's. None
   * without a confirmed slot or market data. Deliberately a bucket, not a probability — ESPN publishes
   * a point estimate, and a percentage would imply a calibration we do not have.
   */
  availability: "likely" | "tossup" | "gone" | null;
  /**
   * The row's place on the board `meta.rank_basis` names — ESPN's published rank for the league's
   * format in an ESPN room, `cv_rank` on Court Vision's board, `room_rank` on `my_team`. Rows come
   * back in this order. None for a player the basis does not rank; those trail every ranked row,
   * ordered by the other opinion, and are never given a number that looks like ESPN's.
   */
  board_rank: number | null;
  /**
   * Drafting this player would exceed a hard per-position roster cap (league position_limits vs the
   * caller's current roster). Shown greyed with a CAP badge, never hidden.
   */
  cap_blocked: boolean;
  /** Per-game value per category; rates are 0-1 fractions (None when the player has no attempts) */
  categories: { [key: string]: number | null } | null;
  /**
   * Signed contribution per category (positive is always good; TOV is inverted): the player's expected
   * weekly total, games included, against the league's draftable cohort, with each category's
   * week-to-week noise in the denominator (G-score). Roto uses season totals and no noise term.
   */
  category_z: { [key: string]: number } | null;
  /**
   * Rank by CV value over the full pool, picked players included — a pre-draft big board rank that
   * stays stable (and comparable to market_rank) as picks remove rows. None for market-only rows,
   * which carry no value to rank.
   */
  cv_rank: number | null;
  espn_id: number | null;
  /**
   * In season: the stored morning ESPN's rank became `market_rank`, so how long ESPN has left it
   * alone. Null when `market_rank` is the preseason snapshot's. (YYYY-MM-DD)
   */
  espn_rank_since: string | null;
  /**
   * True when ESPN has held the rank since the first morning its ranks were stored: the rank is at
   * least as old as `espn_rank_since`, and may be older.
   */
  espn_rank_since_first_stored: boolean;
  /**
   * Rank by `fit_value` among the players still available. Unlike `cv_rank` this moves with every pick
   * — it is a statement about the roster, not about the player.
   */
  fit_rank: number | null;
  /**
   * Category leagues only: `value` re-scored for *this* roster — the same per-category z's weighted by
   * how far the roster trails an average team, with punted categories at zero. None for points leagues
   * and for rows with no stat line to score.
   */
  fit_value: number | null;
  /**
   * Per-game fantasy points under the platform default formula (familiar scale, tiebreak); None for
   * market-only rows
   */
  fpts_avg: number | null;
  /** ESPN injury status (OUT, DAY_TO_DAY, ...); None when active or unknown */
  injury_status: string | null;
  /** Games played last season; None for rookies */
  last_season_gp: number | null;
  /** market_rank − cv_rank; positive means the market ranks the player worse than CV does (a bargain) */
  market_delta: number | null;
  /**
   * ESPN editorial draft rank from the latest snapshot, taken from the board that matches the league's
   * format — see `meta.market_rank_type`. Falls back to the points board on snapshots written before
   * the category board was captured. In a draft held in season with ESPN's ranks stored that morning
   * (`meta.live_ranks.espn_as_of`), it is that morning's rank instead: the one ESPN's own room shows
   * today, null for a player ESPN no longer ranks.
   */
  market_rank: number | null;
  /**
   * In season: places he gained on Court Vision's stored standard board for this format
   * (`meta.live_ranks.board`) since the previous stored morning (`meta.live_ranks.day`); negative is a
   * fall. Null when he was not ranked then, when no board is near enough, and before opening night. A
   * room with scoring of its own ranks players a little differently: the move is the standard board's.
   */
  move_1d: number | null;
  /** The same since the stored board about a week back (`meta.live_ranks.week`) */
  move_7d: number | null;
  name: string;
  /**
   * In a sport where no lineup slot takes everybody: his season's value over that of the last starter
   * the league has at his position, before anybody is drafted, which is what `cv_rank` goes by there.
   * Null in basketball, where it goes by the season's value.
   */
  over: number | null;
  /**
   * Our id for the player: the NBA's in basketball (nba.players.id), ESPN's in any other sport: the id
   * terminal panels expect
   */
  player_id: number;
  /**
   * Games his current NBA team plays in the league's fantasy-playoff weeks (`meta.playoffs.weeks`).
   * None when his team or the season calendar is unknown, and in roto leagues, which have no playoffs.
   */
  playoff_games: number | null;
  /** `playoff_games` split by playoff week, in `meta.playoffs.weeks` order */
  playoff_games_by_week: number[] | null;
  /**
   * Of `playoff_games`, those on light nights — 7 or fewer NBA games — when a daily-lineup manager can
   * nearly always start him.
   */
  playoff_light_games: number | null;
  /** NBA-style position (G, F, C, F-C, ...). Null in any other sport */
  position: string | null;
  /**
   * ESPN lineup slots the player is eligible for, verbatim and authoritative (a pure centre is simply
   * not F-eligible). None until the market snapshot carries them.
   */
  positions: string[] | null;
  /**
   * ESPN primary position (PG/SG/SF/PF/C, or the sport's own) — what hard position caps are counted
   * against. In basketball from the market snapshot: None until it carries the player.
   */
  primary_position: string | null;
  /** Projected games this season, when a projection exists */
  projected_gp: number | null;
  /**
   * In season, on the live projection: one line on why he is ranked where he is this morning, from
   * what the projection read about him. An absence and when he is expected back, a note in force, or,
   * for a player who moved at least five places, the minutes he has been playing lately when they
   * moved the same way. Null when none of those applies.
   */
  rank_reason: string | null;
  /**
   * Rank by `room_score` among the players the caller can still draft — the `my_team` board's order.
   * Like `fit_rank` and unlike `cv_rank`, it moves with every pick.
   */
  room_rank: number | null;
  /**
   * Court Vision's value for *this roster*, in season-value points: value over the league's
   * replacement level, plus what the room's punts add, minus the starts this roster could not use
   * (lineup congestion). The number the recommendation cards decompose, on every row it was computed
   * for. None for drafted, cap-blocked and market-only rows.
   */
  room_score: number | null;
  /** Sum of `category_z`; what `value` is mapped from and `cv_rank` is ordered by */
  score: number | null;
  /**
   * In a draft held after opening night: this season's fantasy points per game under the platform
   * default formula, unblended (compare `fpts_avg`, the blended line's).
   */
  season_fpts_avg: number | null;
  /**
   * The games Court Vision's value is built on: projected games (65 when nothing projects him) spread
   * over his team's schedule, with games in the league's fantasy-playoff weeks counted
   * `meta.playoffs.weight` times and games after the fantasy season not at all, renormalized so the
   * league-average player keeps his games. Roto counts every game once.
   */
  season_games: number | null;
  /**
   * In a draft held after opening night (`meta.in_season`): games he has played this season, which is
   * how much this season counts in his value. None before opening night, and for a player who hasn't
   * played.
   */
  season_gp: number | null;
  /**
   * What he is worth over his season, in a sport where a game isn't worth the same to everybody (a
   * starter's 28 games are not a hitter's 140): `value` over `season_games`, each of a two-way
   * player's kinds over its own games. Null in basketball.
   */
  season_value: number | null;
  /**
   * Current team's abbreviation. In basketball (nba.player_profiles) falling back to last season's
   * stats team; None when neither knows him (a rookie before his profile syncs)
   */
  team: string | null;
  /**
   * League-scored per-game value: fantasy points under the league's weights, or the fpts-scale
   * category value. None for a market-only row — a player ESPN ranks but neither a projection nor last
   * season's baseline can value (a rookie, before projections).
   */
  value: number | null;
  /**
   * Set only when a baseline `value` came from an OLDER season than the board's own previous one, e.g.
   * `2024-25` on a 2026-27 board — a player who missed last season entirely is valued off the most
   * recent one he played, and that value is a year staler than every other row. None for everyone
   * valued from last season, and for projection and market-only rows.
   */
  value_season: string | null;
  /**
   * projection: a per-game projection for the coming season (`meta.projection_source` says whose).
   * baseline: last season's per-game averages. In a draft held after opening night (`meta.in_season`)
   * both are blended with this season's games (`season_gp`). season: nothing projects him and he had
   * no qualifying last season, so this season's games alone value him (in season only, and only with
   * enough of them). live: Court Vision's live projection, repriced every morning of the season
   * (`meta.in_season.live_as_of`): his line in a game he plays from here on, and the games he is
   * expected to play. market: no stat line at all — the row exists because ESPN drafts him.
   */
  value_source: "projection" | "baseline" | "season" | "live" | "market";
}

export interface DraftBoardMeta {
  available: number;
  baseline_count: number;
  categories: CategoryDefResp[];
  /**
   * Category leagues only: where the caller's roster stands after the same number of picks, and the
   * weight fit gives each category
   */
  category_need: CategoryNeedResp[];
  /**
   * Lineup congestion for the roster zone: what the roster benches on its real game nights and which
   * NBA teams it stacks. Set on every board.
   */
  congestion: DraftCongestionResp | null;
  format: string;
  /**
   * Set for a draft held after opening night: values blend this season's games with the projection,
   * count only the games left, and injury flags are today's. ADP stays the last preseason snapshot
   * (`market_as_of`), and so do ESPN's ranks unless that morning's are stored
   * (`live_ranks.espn_as_of`). None for a draft before opening night, an imported draft, and a room
   * whose draft started before it.
   */
  in_season: DraftInSeasonResp | null;
  league_size: number | null;
  /** The caller's drafted players in the league's lineup, and its caps. Set on every board. */
  lineup: DraftLineupResp | null;
  /**
   * In season: the stored daily boards behind every row's `move_1d`, `move_7d` and ESPN rank. None
   * before opening night, and while nothing near enough is stored.
   */
  live_ranks: DraftLiveRanksResp | null;
  /** (YYYY-MM-DD) */
  market_as_of: string | null;
  market_only_count: number;
  /**
   * Which of ESPN's two boards `market_rank` and `auction_value` come from: `standard` for points
   * leagues, `roto` for category leagues. They are separate opinions — over ESPN's own top 150 they
   * disagree by a mean of 28 places.
   */
  market_rank_type: "standard" | "roto";
  /**
   * What `category_need` was measured against: `seats` reads the opposing rosters in this room, `tier`
   * estimates an average team from the draftable pool (a room with no confirmed slot, or before enough
   * seats have drafted). None for points leagues.
   */
  pace_source: "seats" | "tier" | null;
  /**
   * The fantasy-playoff weeks behind every row's `playoff_games`, and the weight the CV value gives
   * them. None in roto leagues and when the season calendar is unavailable.
   */
  playoffs: DraftPlayoffsResp | null;
  pool_size: number;
  position_limits: { [key: string]: number };
  /**
   * Where position data came from: espn (default_position_id on the market snapshot, exact caps),
   * coarse (nba.players G/F/C, caps enforced per group only), none
   */
  position_source: "espn" | "coarse" | "none";
  projection_count: number;
  /**
   * Whose projection the `projection` rows were valued from: `cv` (Court Vision's own — three seasons
   * of history, ESPN's line and curated adjustments) once the cv-projection pipeline has published,
   * `espn` until then. None when no projection exists yet.
   */
  projection_source: "cv" | "espn" | null;
  /** (YYYY-MM-DD) */
  projections_as_of: string | null;
  /** Category keys this room concedes, as stored on the session */
  punts: string[];
  /**
   * Whose rank orders the rows and fills `board_rank`. `espn` in an ESPN room: a league ESPN runs, a
   * room with no league at all, or one following an ESPN draft. `cv` when the caller asked for Court
   * Vision's rankings (`board=cv`), for a league elsewhere, or while no market snapshot exists.
   * `my_team` when the caller asked for those rankings re-ordered for their own roster
   * (`board=my_team`): rows in `room_rank` order. `board` asks; this is what ran.
   */
  rank_basis: "espn" | "cv" | "my_team";
  /** Why `rank_basis` is what it is, in the words the room shows */
  rank_basis_reason: "espn_league" | "league_less_room" | "linked_espn_draft" | "caller_chose_cv" | "caller_chose_my_team" | "provider_not_espn" | "no_market_snapshot";
  /**
   * What the caller asked `board` for. Differs from `rank_basis` only when `espn` was asked for and
   * the room cannot have it: a league elsewhere, or no market snapshot yet.
   */
  rank_basis_requested: "espn" | "cv" | "my_team";
  /** What actually ordered `recommendations` on this response */
  rank_source: "cv" | "espn";
  /**
   * What the caller asked for. Differs from `rank_source` only when `espn` was asked for and no market
   * snapshot exists yet, which falls back to `cv`.
   */
  rank_source_requested: "cv" | "espn";
  roster_slots: { [key: string]: number };
  season: string;
  /**
   * Opposing seats holding at least one player the pool can score. The pace reads them once there are
   * three, so this is how far a `tier` room is from switching — not a claim that it did. Read
   * `pace_source` for that.
   */
  seats_drafted: number;
  session_id: number | null;
  settings_synced: boolean | null;
  /**
   * League scoring keys the board cannot honor: dd/td are per-game bonuses, and the aggregate
   * projection and season-baseline lines the board is valued from cannot carry them
   */
  unsupported: string[];
  value_kind: "fpts" | "cat_value";
}

export interface CategoryDefResp {
  higher_is_better: boolean;
  is_rate: boolean;
  key: string;
  label: string;
}

/**
 * One category's standing on the caller's roster, and what fit does about it. `need` is in standard
 * deviations of a k-pick sum: positive means the roster is *behind* an average team after the same
 * number of picks. It is not a probability and does not claim to be one.
 */
export interface CategoryNeedResp {
  key: string;
  label: string;
  /** Summed per-category z the caller's drafted players hold */
  mine: number;
  /**
   * Where this roster stands in the category among the teams in the draft, 1 = most. Counted on what
   * the rosters hold right now, unscaled. None until the other seats can be read (no confirmed slot,
   * or nobody else has drafted).
   */
  my_rank: number | null;
  /** (pace - mine) / spread, clamped to +/-2; positive means behind */
  need: number;
  /** What an average team holds after the same number of picks */
  pace: number;
  punted: boolean;
  /** Teams `my_rank` is out of, the caller included */
  seats: number | null;
  /** What fit multiplies this category by; 0 when punted */
  weight: number;
}

/**
 * Lineup congestion on the caller's roster: starter value that would sit on nights more rostered
 * players play than the league can start, measured on every week of the calendar the league scores.
 */
export interface DraftCongestionResp {
  /** Starter value the roster benches per sampled fantasy week */
  benched_per_week: number;
  /** `benched_per_week` scaled to `season_weeks` */
  benched_season: number;
  /**
   * Candidates the congestion term was measured for: everyone the caller can still draft, or 0 when
   * there is no lineup or calendar to measure against
   */
  evaluated: number;
  /** Roster players with no team on file: never benched, never penalized */
  no_team: number[];
  /**
   * Fantasy week numbers measured — every week the league scores, so the weeks after its playoffs are
   * left out; empty when no calendar could be read
   */
  sample_weeks: number[];
  /** Weeks `benched_season` covers (the measured weeks); 0 when no calendar could be read */
  season_weeks: number;
  /**
   * Active lineup slots the matching fills; 0 when the league's slots are unknown, which zeroes every
   * penalty
   */
  slots: number;
  /** NBA teams with two or more roster players, largest first */
  stacks: DraftStackResp[];
}

/** Roster players sharing one NBA team's schedule. */
export interface DraftStackResp {
  count: number;
  /** The players on that team, best first */
  player_ids: number[];
  team: string;
}

/** A draft held after opening night, and what the board valued differently for it. */
export interface DraftInSeasonResp {
  /** Players whose value took this season's games */
  blended: number;
  /** The first day counted: values and lineup congestion cover the games from here on (YYYY-MM-DD) */
  games_from: string;
  /** Players with an injury flag on today's report, which replaces the market snapshot's flags */
  injured: number;
  /**
   * Of them, those the market snapshot listed healthy and the live projection does not value: their
   * injury term applies even where their games are projected, since an October projection couldn't
   * know
   */
  injured_since_projection: number;
  /** Players valued by the live projection (`value_source` live) */
  live: number;
  /** The morning of the live projection the board read; null when it is built on the blend (YYYY-MM-DD) */
  live_as_of: string | null;
  /**
   * What built the values. three-part-1: the live projection, repriced every morning (skill per minute
   * with a weight per stat, minutes by who is out, a chance for each game left); a game he misses is
   * charged at the gap to a replacement, and no injury term is added on top. season-blend-1: the
   * projection blended with this season's games by `prior_games`, his projected share of the games
   * left; what a board shows on a morning with no fresh live projection. season-lines-1: in baseball,
   * each player's season so far and what was projected of him, over the games his team has left
   */
  model: string;
  /**
   * On the blend: how many of this season's games the projection (or last season's line) counts as, so
   * a player with this many games played is valued half on this season. The live projection weighs
   * each stat on its own instead
   */
  prior_games: number;
  /** The newest of this season's stat rows the values were blended with (YYYY-MM-DD) */
  season_as_of: string | null;
  /** Players valued off this season alone (`value_source` season) */
  season_only: number;
}

/**
 * The caller's drafted players in the league's lineup, best first at the most specific slot each can
 * play. A slot is open only when no arrangement of them fills it.
 */
export interface DraftLineupResp {
  /** Every position the league caps, in position order */
  caps: DraftCapResp[];
  /** Starting slots still empty, the bench left out */
  open: DraftOpenSlotResp[];
  /** Players no slot is left for */
  overflow: DraftedPlayer[];
  /** Every slot but IR, the bench last; empty when the league's lineup is unknown */
  seats: DraftSeatResp[];
}

/** The caller's players at one capped primary position. */
export interface DraftCapResp {
  count: number;
  limit: number;
  position: string;
}

export interface DraftOpenSlotResp {
  count: number;
  slot: string;
}

/**
 * One of the caller's drafted players: his id, or the pick that took him when our tables don't have
 * him yet.
 */
export interface DraftedPlayer {
  /** The overall pick; set only without a `player_id` */
  pick: number | null;
  player_id: number | null;
}

/** One lineup slot and who fills it. */
export interface DraftSeatResp {
  /** None: the slot is open */
  holder: DraftedPlayer | null;
  slot: string;
}

/** The stored daily boards an in-season board's moves and ESPN ranks were read from. */
export interface DraftLiveRanksResp {
  /**
   * The stored board the moves are measured to: this morning's, or the newest within three days. Null
   * when none is that near, and every move is then null. (YYYY-MM-DD)
   */
  as_of: string | null;
  /**
   * Which of Court Vision's two standard boards the rows' moves are measured on: the one for this
   * room's format
   */
  board: "points" | "categories";
  /** The earlier board `move_1d` is measured from; null when none is near enough (YYYY-MM-DD) */
  day: string | null;
  /**
   * The morning of ESPN's ranks on the rows (`market_rank`, `auction_value`, `espn_rank_since`). Null
   * when none is stored within three days: the rows then carry the preseason snapshot's ranks
   * (`market_as_of`). (YYYY-MM-DD)
   */
  espn_as_of: string | null;
  /** The earlier board `move_7d` is measured from; null when none is near enough (YYYY-MM-DD) */
  week: string | null;
}

/** The league's fantasy-playoff weeks and how much the CV value weighs them. */
export interface DraftPlayoffsResp {
  /** Most playoff-week games any NBA team plays */
  games_max: number;
  /** Average playoff-week games across the 30 teams */
  games_mean: number;
  /** Fewest playoff-week games any NBA team plays */
  games_min: number;
  /** Human label, e.g. `weeks 20-23` */
  label: string;
  /** The weeks of each playoff round */
  rounds: number[][];
  /**
   * league: read from the league's synced schedule settings. espn_default: the league has none
   * (league-less room, unsynced league), so ESPN's default shape — two two-week rounds ending the week
   * before the NBA's last. yahoo_weeks_assumed: Yahoo's playoff start week, read as this calendar's
   * week number.
   */
  source: "league" | "espn_default" | "yahoo_weeks_assumed";
  /** Calendar week numbers of the playoffs, in order */
  weeks: number[];
  /** λ: how many regular-season games one playoff-week game counts as */
  weight: number;
  /** The weights the caller may ask for (`playoff_weight`) */
  weights: number[];
}

/** One candidate for the caller's next pick, with the whole score decomposed. */
export interface DraftRecommendation {
  components: RecommendationComponent[];
  /** Court Vision's rank over the full pool — the board's `cv_rank` for this player */
  cv_rank: number | null;
  /** ESPN's draft rank for the league's format; None for a player ESPN does not rank */
  market_rank: number | null;
  name: string;
  player_id: number;
  primary_position: string | null;
  /** One-sentence summary of the dominant terms */
  reason: string;
  /**
   * vorp + punts + injury + congestion, every term in season-value points — the board row's
   * `room_score`. Court Vision's own number, always computed — it only *orders* this list when
   * `source` is `cv`.
   */
  score: number;
  /** value x projected games */
  season_value: number;
  /**
   * What ordered the list: `cv` (the default) the composite `score`, `espn` the best remaining on
   * ESPN's board for the league's format. The other opinion rides along either way — `market_rank` on
   * a CV card, `score` on an ESPN one — as the visible dissent rather than the ranking key.
   */
  source: "cv" | "espn";
  /** Per-game league-scored value (the board row's `value`) */
  value: number;
  /**
   * season_value minus the replacement level: the league's last starter still to be filled, or the
   * lower level at a position whose own lineup seats the league cannot fill
   */
  vorp: number;
}

/** One visible term of a recommendation score, in season-value points. */
export interface RecommendationComponent {
  /** One line of why, for the room to render verbatim */
  detail: string | null;
  /**
   * Whether this term is summed into `score`. `season_value` is the base the other terms are computed
   * from and is shown for context, not added on top of `vorp`. `category_fit` (category leagues) is
   * what weighting categories by this roster's needs would add: information for the drafter,
   * deliberately not part of the score. `punts` (category leagues) is how the room's conceded
   * categories move his value over replacement.
   */
  in_score: boolean;
  key: "season_value" | "vorp" | "punts" | "injury" | "congestion" | "category_fit";
  label: string;
  value: number;
}

/**
 * A player the caller has drafted, with what the roster zone needs to place him: primary position for
 * caps, eligible slots for the lineup, NBA team for stacking. The session's picks say when he was
 * taken.
 */
export interface DraftRosterEntry {
  /** As on his board row: per-game stats in the league's categories. Null in a points league */
  categories: { [key: string]: number | null } | null;
  injury_status: string | null;
  name: string;
  player_id: number;
  positions: string[] | null;
  primary_position: string | null;
  /** As on his board row: projected games this season */
  projected_gp: number | null;
  /** As on his board row: the games `season_value` is over. Null in basketball */
  season_games: number | null;
  /** As on his board row. Null in basketball */
  season_value: number | null;
  team: string | null;
  value: number | null;
  value_source: "projection" | "baseline" | "season" | "live" | "market";
}

export interface DimeDraftRoomResp {
  data: DimeDraftRoom | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DimeDraftRoom {
  /**
   * enabled, the caller is on the AI desk's list, and their Dime in draft rooms switch is on: the room
   * shows Dime
   */
  available: boolean;
  /** Dime can hold the user's seat here (a mock, or a room that follows an ESPN draft) */
  can_seat: boolean | null;
  /**
   * The room's Dime chat (a conversation of kind room), once the user has started one: GET
   * /ai/conversations/{id} reads it and its turns go to /ai/conversations/{id}/turns
   */
  chat_id: number | null;
  /** AI_ENABLED on the server */
  enabled: boolean;
  /**
   * The room asks for Dime's pick once the user's pick is this many picks away, the pick on the clock
   * included
   */
  lead: number;
  /** Newest first */
  notes: DimeDraftNote[];
  /**
   * The old notes switch, kept on the room; the Draft lab no longer reads it (Dime's pick comes
   * whenever Dime in draft rooms is on)
   */
  notes_on: boolean;
  /** The note being written now */
  running: number | null;
  seat: DimeDraftSeat;
  /** Why it can't, in a line */
  seat_blocker: string | null;
  /**
   * enabled and on the list, but the account's Dime in draft rooms switch (Account, AI and automation)
   * is off
   */
  switched_off: boolean;
}

/**
 * One note Dime wrote in the room: its words (`text`, null while it runs), the board's numbers the
 * server read for it (`facts`), and what it set or made.
 */
export interface DimeDraftNote {
  /** Opens in the AI desk */
  conversation_id: number | null;
  cost_usd: number;
  /** (RFC 3339) */
  created_at: string;
  facts: DimeDraftFacts;
  /** (RFC 3339) */
  finished_at: string | null;
  /** A pick note: the user's overall pick it is about */
  for_pick: number | null;
  id: number;
  kind: "plan" | "pick" | "recap";
  /**
   * Dime's pick (a pick note that is not the seat's): the player it would take at for_pick, whom the
   * board highlights
   */
  pick: DimeDraftPick | null;
  /** A plan note: the plan it set */
  plan: string | null;
  /** A plan note: the room's punts it set */
  punts: string[] | null;
  /** A plan note: the room's punts before it */
  punts_before: string[] | null;
  /**
   * Why it failed: an error code, no_pick (the turn chose or made no pick), stale, undone (the seat's
   * pick was undone), taken (Dime's pick was drafted by another seat first, and Dime picked again),
   * superseded (a note from before Dime chose players, replaced by Dime's pick)
   */
  reason: string | null;
  /** A pick Dime made itself, holding the user's seat in a mock */
  seat: boolean;
  state: "running" | "done" | "failed";
  text: string | null;
  /**
   * The pick Dime made, holding the seat: the one a mock's seat note recorded, or, in a room that
   * follows an ESPN draft, Dime's pick once ESPN named him for the user's team at for_pick
   */
  took: DimeDraftTook | null;
}

/**
 * The numbers the server read for a note. These are a recap's, of the user's seat (all null when it
 * wasn't in the recap). A pick's are what the board said: pick, picks_until, on_clock, gone_before
 * (the pick `gone` is about), top (three recommendations), gone (who won't last), punts, roster and
 * needs. A plan has none.
 */
export interface DimeDraftFacts {
  /** Picks of the user's that Dime made */
  by_dime?: number | null;
  complete?: boolean | null;
  grade?: string | null;
  place?: number | null;
  /** Seats in the draft */
  seats?: number | null;
  value_over_slot?: number | null;
}

/** The player Dime chose for the user. */
export interface DimeDraftPick {
  name: string;
  /** NBA id */
  player_id: number;
  position: string | null;
  /** One line on why, for this roster */
  reason: string;
  team: string | null;
}

/** The pick Dime made, holding the seat. */
export interface DimeDraftTook {
  name: string;
  overall_pick: number;
  /** NBA id */
  player_id: number;
  position: string | null;
  /** One line on why, for this roster */
  reason: string;
  round: number | null;
  team: string | null;
}

export interface DimeDraftSeat {
  /**
   * The room follows an ESPN draft, so nothing on the server drafts the seat: the room in the user's
   * browser sends Dime's pick to ESPN
   */
  espn: boolean;
  /**
   * Dime is drafting it now: in a mock its loop is still running (one whose process died reads false),
   * in a room that follows an ESPN draft the draft isn't over
   */
  live: boolean;
  /**
   * Why it last stopped: done, stopped, pick_failed, cap_blocked, pool_exhausted, blocked, or an error
   * code
   */
  reason: string | null;
  state: "off" | "drafting" | "stopping";
}

export interface DimeDraftRoomReq {
  /** A note when each of the user's picks is near */
  notes: boolean;
}

export interface DimeDraftChatReq {
  /** Start a new chat in place of the room's current one (a full chat starts over; the old one is kept) */
  fresh?: boolean;
}

export interface DimeDraftNoteReq {
  kind: "plan" | "pick" | "recap";
  /** Answer once the note is written, not as it starts */
  wait?: boolean;
}

export interface DimeDraftNoteResp {
  data: DimeDraftNote | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DimeDraftSeatReq {
  /**
   * true: Dime drafts the user's seat to the end; false: hand it back (in a mock, after the pick it is
   * making)
   */
  on: boolean;
}

/** What the import recorded, in the shape `sync/init` reports. */
export interface DraftImportResponse {
  data: DraftImportResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DraftImportResp {
  conflicts: DraftSyncConflict[];
  draft_type: "snake" | "auction";
  espn_league_id: number;
  /** The session team's ESPN team id — what `by_me` is counted against */
  espn_team_id: number;
  /**
   * Whether pick order / slot / rounds / type were written from ESPN (only on an empty session). An
   * empty `my_slot` is filled on any session with the same pick order, and alone it doesn't count here
   */
  header_applied: boolean;
  /** Picks newly recorded from this import */
  inserted: number;
  /** Picks in the completed ESPN draft */
  made: number;
  session: DraftSessionResp;
  /** Picks the session already held (a re-import) */
  skipped: number;
  /** Header disagreements on a session that already has picks (not applied) */
  warnings: string[];
}

/**
 * One INIT pick that disagrees with what the session already has — reported, never applied. The fix is
 * a resync (INIT is authoritative) or a manual undo.
 */
export interface DraftSyncConflict {
  espn_player_id: number;
  /** Where the player is already recorded (player_already_drafted) */
  held_at: number | null;
  /** Who already holds this pick number (pick_number_taken) */
  held_espn_player_id: number | null;
  message: string;
  pick_number: number;
  reason: "pick_number_taken" | "player_already_drafted";
}

/** How far to play the draft forward. */
export interface MockAdvanceRequest {
  /**
   * `my_turn`: run the other seats up to — not including — your next pick, so the room lands on the
   * clock at your pick. When you have no turn left, it runs to the end, which is how a mock finishes
   * on this button alone. `end`: run every remaining pick, yours included — the autopicker plays your
   * seat exactly as it plays the others, and those picks are recorded as yours. Left out, it reads as
   * "my_turn".
   */
  until?: "my_turn" | "end";
}

/** The advanced room. */
export interface MockAdvanceResponse {
  data: MockAdvanceResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** What the autopicker did, and the room it left behind. */
export interface MockAdvanceResp {
  /** The session auto-completed on this advance */
  completed: boolean;
  /**
   * What the seats took players by. `adp`: ESPN's average draft position, before opening night.
   * `espn_rank`: ESPN's rank that morning, in a draft held in season, when ADP is still the
   * preseason's. `cv_value`: Court Vision's value (`fallback`).
   */
  drafted_by: "adp" | "espn_rank" | "cv_value";
  /**
   * The seats drafted by CV value because the season has no market snapshot yet, not by ESPN's list.
   * True exactly when `market_as_of` is null.
   */
  fallback: boolean;
  /** The pick the autopicker started at — the draft front when it was called */
  from_pick: number;
  /** Day of the ESPN list the seats drafted from (`drafted_by`) (YYYY-MM-DD) */
  market_as_of: string | null;
  /** Picks the autopicker recorded on this call */
  picks_made: number;
  /**
   * The room after the advance, with every pick — the newly simulated ones are those with `from_pick
   * <= overall_pick` (and `< stopped_at`, when the run stopped short)
   */
  session: DraftSessionResp;
  /**
   * The first pick the autopicker did not make: your next pick under `my_turn`, or the pick it could
   * not fill when the pool or a cap stopped it. Null when it ran the draft out.
   */
  stopped_at: number | null;
  /**
   * `my_turn`/`end`: it reached where it was going. `pool_exhausted`: nothing draftable was left.
   * `cap_blocked`: players were left, but every one would break the seat on the clock's hard position
   * caps — the autopicker stops rather than breach one.
   */
  stopped_reason: "my_turn" | "end" | "pool_exhausted" | "cap_blocked";
  until: "my_turn" | "end";
}

/**
 * One pick. The player is identified by whatever the client has; the service resolves our id -> ESPN
 * id -> normalized name, in that order.
 */
export interface DraftPickCreate {
  /** Auction price (v2; ignored by snake drafts) */
  bid?: number | null;
  /** Drafted by the caller (counts against position caps and fills the roster zone) */
  by_me?: boolean;
  espn_player_id?: number | null;
  /**
   * The ESPN team that made the pick (an id from `pick_order`), when the pick came from ESPN. Sets
   * `slot` by lookup rather than by the snake geometry — a traded pick or an auction pick lands in the
   * seat that actually made it.
   */
  espn_team_id?: number | null;
  /** Defaults to the session's next unused pick */
  overall_pick?: number | null;
  /** Our id for the player: the NBA's in basketball (nba.players.id), ESPN's in any other sport */
  player_id?: number | null;
  player_name?: string | null;
  /**
   * `keeper` records a pick spent before the draft started (at the pick its round costs): it leaves
   * the board like any pick but never counts as the draft front — and it is checked against the
   * session's designated keepers before it is written. `mock` is not accepted here: it means the
   * autopicker made the pick, and only the server may say that. Left out, it reads as "manual".
   */
  source?: "manual" | "espn_sync" | "import" | "keeper";
}

/** The pick that was just recorded. */
export interface DraftPickResponse {
  data: DraftPickResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The overall pick number that was undone. */
export interface DraftPickDeleteResponse {
  data: number | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The finished draft: every pick priced, every seat graded, standings projected. */
export interface DraftRecapResp {
  data: RecapPickResp[];
  error_code: string | null;
  message: string;
  meta: RecapMeta | null;
  seats: RecapSeatResp[];
  standings: RecapStandingResp[];
  status: ApiStatus;
  timestamp: string | null;
}

/** One pick, priced against the board CV would have drafted from. */
export interface RecapPickResp {
  /** Average draft position in real ESPN drafts, from the preseason (`meta.market_as_of`) */
  adp: number | null;
  bid: number | null;
  by_me: boolean;
  cv_rank: number | null;
  espn_player_id: number | null;
  /**
   * ESPN's rank for the league's format: the day the room was drafted for a draft held in season
   * (`meta.espn_ranks_as_of`), else the last preseason snapshot's (`meta.market_as_of`)
   */
  market_rank: number | null;
  /**
   * ESPN's auction value for the league's format, from the same list as `market_rank`; null for a
   * player ESPN does not price
   */
  market_value: number | null;
  /** market_value − bid; auctions only, null for a pick ESPN cannot price */
  market_value_over_bid: number | null;
  /**
   * market_value(player) − market_value(the ESPN-ranked player at this pick number); null in an
   * auction, and for a pick ESPN cannot price
   */
  market_value_over_slot: number | null;
  overall_pick: number;
  player_id: number | null;
  player_name: string | null;
  round: number | null;
  /** Seat that made the pick (index into `pick_order`) */
  slot: number | null;
  source: "manual" | "espn_sync" | "import" | "keeper" | "mock" | "dime";
  /** cv_rank − overall_pick; positive = taken later than his rank */
  surplus_cv: number | null;
  /** market_rank − overall_pick; positive = taken later than ESPN ranks him */
  surplus_espn: number | null;
  /** adp − overall_pick; positive = later than ESPN's crowd */
  surplus_market: number | null;
  team: string | null;
  /** League-scored value; null for a pick nothing can score */
  value: number | null;
  /** value(player) − value(the cv-ranked player at this pick number); null in an auction */
  value_over_slot: number | null;
}

export interface RecapMeta {
  categories: CategoryDefResp[];
  /** Whether every pick in the draft has been recorded */
  complete: boolean;
  draft_type: "snake" | "auction";
  /**
   * For a draft held in season, the morning of the ESPN ranks and auction values its picks are priced
   * on: the day it was drafted, or the newest stored within three days before. Null when they are the
   * preseason snapshot's (`market_as_of`). (YYYY-MM-DD)
   */
  espn_ranks_as_of: string | null;
  format: string;
  /**
   * Whose board the seats are graded against: ESPN's published board in an ESPN room, Court Vision's
   * otherwise — the same rule as the board's `rank_basis`, plus a fall-back to `cv` when the snapshot
   * carries no auction values to price picks with.
   */
  grade_basis: "espn" | "cv";
  /** Why `grade_basis` is what it is */
  grade_basis_reason: "espn_league" | "league_less_room" | "linked_espn_draft" | "provider_not_espn" | "no_market_snapshot" | "no_auction_values" | null;
  /**
   * What the seat grades rank on. Under `grade_basis: espn` a snake grades on ESPN's auction value
   * over the ESPN-ranked player at each pick and an auction on ESPN value over the bid; under `cv` a
   * snake grades on CV value over slot and an auction, which has no value ladder to price picks
   * against, on total value.
   */
  graded_by: "value_over_slot" | "value" | "market_value_over_slot" | "market_value_over_bid";
  league_size: number | null;
  /** Day of the preseason market snapshot, which ADP is always from (YYYY-MM-DD) */
  market_as_of: string | null;
  /** Which of ESPN's two boards `market_rank` and `market_value` come from */
  market_rank_type: "standard" | "roto";
  my_slot: number | null;
  picks_made: number;
  /**
   * Day of the projections the picks are priced on. In a sport whose prices are kept only as they are
   * today (baseball), a completed draft is graded once and its grades are kept: the day that was
   * (YYYY-MM-DD)
   */
  projections_as_of: string | null;
  rounds: number | null;
  session_id: number;
  /**
   * Category standings sum per-player z; they approximate a roto finish, they do not simulate a
   * season.
   */
  standings_basis: "z_sum" | "season_value";
  status: "active" | "completed" | "abandoned";
  total_picks: number | null;
  /** Picks with no seat — a room that never learned its pick order */
  unattributed: number;
  /** Picks nothing could value */
  unscored: number;
  value_kind: "fpts" | "cat_value";
}

/** One seat's draft, graded against the other seats in the same room. */
export interface RecapSeatResp {
  best_pick: number | null;
  espn_team_id: number | null;
  /** Relative letter A–F; a four-seat league tops out at D */
  grade: string | null;
  is_me: boolean;
  /** Σ market_value_over_bid over the seat's ESPN-priced picks; auctions only */
  market_value_over_bid: number | null;
  /** Σ market_value_over_slot over the seat's ESPN-priced picks; null in an auction */
  market_value_over_slot: number | null;
  picks: number;
  /** Rank among the seats, ties sharing the average position */
  position: number | null;
  slot: number;
  total_value: number;
  /** Picks ESPN cannot price — listed in `picks`, left out of the ESPN sums */
  unpriced: number;
  /** Picks with no value to price — listed in `picks`, left out of the sums */
  unscored: number;
  /** Σ over the seat's priced picks; null in an auction */
  value_over_slot: number | null;
  worst_pick: number | null;
}

/** Where a seat's drafted roster projects to finish. */
export interface RecapStandingResp {
  categories: RecapCategoryLine[];
  /** Categories won in an average matchup; a tie counts half */
  expected_wins: number | null;
  h2h: RecapH2HCell[];
  roto_points: number | null;
  roto_rank: number | null;
  /** Points leagues: Σ value × projected games */
  season_value: number | null;
  slot: number;
  value_rank: number | null;
}

export interface RecapCategoryLine {
  key: string;
  label: string;
  rank: number;
  roto_points: number;
  /** Summed per-category z of everyone the seat drafted */
  z_sum: number;
}

export interface RecapH2HCell {
  lost: number;
  opponent_slot: number;
  tied: number;
  won: number;
}

/**
 * The base64 body of the ESPN draft room's `INIT <base64>` frame. The room posts it on every connect,
 * so this endpoint is idempotent: picks it already holds are skipped, not re-recorded.
 */
export interface DraftInitSyncRequest {
  /** Base64 of the room's INIT snapshot (a leading `INIT ` prefix and whitespace are tolerated) */
  payload: string;
}

/** The reconciled session plus a report of what the INIT changed. */
export interface DraftInitSyncResponse {
  data: DraftInitSyncResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DraftInitSyncResp {
  conflicts: DraftSyncConflict[];
  /** ESPN's draft state code from the snapshot (0 = not started) */
  draft_state: number;
  draft_type: "snake" | "auction";
  /** Next pick number to assign — one past the last made pick; what the live path numbers from */
  espn_front: number;
  /** The ESPN league id decoded from the INIT frame */
  espn_league_id: number;
  /** The connecting user's ESPN team id (INIT.teamId) — what `by_me` is counted against */
  espn_team_id: number;
  /**
   * Whether pick order / slot / rounds / type were written from INIT (only on an empty session). An
   * empty `my_slot` is filled on any session with the same pick order, and alone it doesn't count here
   */
  header_applied: boolean;
  /** Picks newly recorded from this INIT */
  inserted: number;
  /**
   * Set when this INIT turned a league-pending room into a room on a real league (see
   * `session.league_pending`)
   */
  league_adopted: DraftLeagueAdoption | null;
  /**
   * Why a league-pending room could not adopt its league this time (ESPN unreachable, a private league
   * with no ESPN connection on the account, …). Picks still sync; the room keeps its placeholder
   * settings and tries again on the next connect.
   */
  league_adoption_error: string | null;
  /** Picks made in the INIT snapshot */
  made: number;
  /** Hard per-position caps decoded from the room (display; the league's own are authoritative) */
  position_limits: { [key: string]: number };
  session: DraftSessionResp;
  /** Picks the session already held (a normal reconnect) */
  skipped: number;
  /** Header disagreements on a session that already has picks (not applied) */
  warnings: string[];
}

/** What a league-pending room took from the ESPN draft it connected to. */
export interface DraftLeagueAdoption {
  espn_league_id: number;
  espn_team_id: number;
  /** The synced league row; null if ESPN's settings could not be read */
  league_id: number | null;
  league_name: string | null;
  /** False when the team was already on your account */
  team_created: boolean;
  /** Your team in that league, in `usr.teams` — created now unless it already existed */
  team_id: number;
  team_name: string;
}

export interface GuestForgetResp {
  data: boolean | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiBillResp {
  data: AiBill | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiBill {
  /** Every UTC day of both months to today */
  days: AiBillDay[];
  /** This month, largest first */
  keys: AiBillKey[];
  /** Why the check couldn't run, in Anthropic's words when it said */
  message: string | null;
  /** Last month, then this month */
  months: AiBillMonth[];
  /** When Anthropic was read (answers are kept a few minutes) (RFC 3339) */
  read_at: string;
  /** Anthropic's data_refreshed_at: its numbers are complete up to here, short after it (RFC 3339) */
  refreshed_at: string | null;
  state: AiBillState;
}

export interface AiBillDay {
  billed_micros: number;
  /** (YYYY-MM-DD) */
  day: string;
  ledger_micros: number;
  open_micros: number;
  ours_micros: number | null;
}

/** An API key Anthropic billed this month, as its key list names it. */
export interface AiBillKey {
  /** Null: usage made without a key (the Console) */
  api_key_id: string | null;
  billed_micros: number;
  /** Anthropic's partial hint, like sk-ant-api03-R2D...igAA */
  hint: string | null;
  name: string | null;
  /** The key this app sends its model calls with */
  ours: boolean;
}

/** One calendar month (UTC): what Anthropic bills against what the ledger priced. */
export interface AiBillMonth {
  /** Anthropic's cost for the whole organization, before credits */
  billed_micros: number;
  /** The ledger's settled spend */
  ledger_micros: number;
  /** Its first day (YYYY-MM-DD) */
  month: string;
  /** The ledger's reservations still open (turns running) */
  open_micros: number;
  /** Of it, on this app's API key; null: the key wasn't found */
  ours_micros: number | null;
}

/**
 * Set a line's monthly cap (no `user_id`), the whole app's (`line` app), or one user's on a line;
 * `monthly_usd` null deletes the row, so the environment's number applies again.
 */
export interface AiCapReq {
  author?: string | null;
  line: AiCapLine;
  monthly_usd?: number | string | null;
  user_id?: number | null;
}

export interface AiCapResp {
  data: AiCapData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiCapData {
  /** In force; null: no cap of the user's own on this line */
  cap_micros: number | null;
  /** A row from the dashboard sets it */
  cap_set: boolean;
  /** What applies with no row; null: none */
  default_cap_micros: number | null;
  line: AiCapLine;
  /** (RFC 3339) */
  updated_at: string | null;
  updated_by: string | null;
  user_id: number | null;
}

export interface AiSpendResp {
  data: AiSpendReport | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface AiSpendReport {
  /** The cap on the whole app, over every line */
  app: AiSpendApp;
  /** (RFC 3339) */
  as_of: string;
  days: number;
  lines: AiSpendLine[];
  /** (YYYY-MM-DD) */
  month_start: string;
  /** What one analyst read reserves before it starts */
  read_max_micros: number;
  rows: AiSpendRow[];
  /** First UTC day of the window (YYYY-MM-DD) */
  since: string;
  teams: AiSpendTeam[];
  /** What one desk turn or check-in reserves before it starts */
  turn_max_micros: number;
  usage: AiUsageRow[];
  users: AiSpendUser[];
}

/** The whole app's month so far against its cap: every line together. */
export interface AiSpendApp {
  /** In force; null: no cap of the user's own on this line */
  cap_micros: number | null;
  /** A row from the dashboard sets it */
  cap_set: boolean;
  /** What applies with no row; null: none */
  default_cap_micros: number | null;
  /** This month on every line, reservations not settled */
  open_micros: number;
  /** This month on every line, settled */
  spent_micros: number;
  /** (RFC 3339) */
  updated_at: string | null;
  updated_by: string | null;
}

/** One line's month so far. */
export interface AiSpendLine {
  /** In force; null: no cap of the user's own on this line */
  cap_micros: number | null;
  /** A row from the dashboard sets it */
  cap_set: boolean;
  /** What applies with no row; null: none */
  default_cap_micros: number | null;
  line: AiLine;
  /** This month, reservations not settled: running now, or died mid-call (counted at their ceiling) */
  open_micros: number;
  /** This month, settled turns and reads */
  spent_micros: number;
  /** (RFC 3339) */
  updated_at: string | null;
  updated_by: string | null;
}

/** The ledger over the window, summed per UTC day, line, feature, user and team. */
export interface AiSpendRow {
  /** Settled and open together, as the caps count it */
  cost_micros: number;
  /** (YYYY-MM-DD) */
  day: string;
  /** A check-in's kind: morning, weekly, pre_lock, night, event */
  detail: string | null;
  entries: number;
  feature: AiFeature;
  line: AiLine;
  open_micros: number;
  team_id: number | null;
  user_id: number | null;
}

export interface AiSpendTeam {
  name: string;
  team_id: number;
  user_id: number;
}

/**
 * What each call's own record says it used, per UTC day, feature and model: the AI desk's turns and
 * the analyst's reads. Spend whose record is gone (a deleted chat) or never written (an open
 * reservation) is in the ledger only.
 */
export interface AiUsageRow {
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  cost_micros: number;
  /** (YYYY-MM-DD) */
  day: string;
  feature: AiFeature;
  input_tokens: number;
  model: string;
  model_calls: number;
  output_tokens: number;
  /** Turns, or analyst reads */
  records: number;
}

/** A user on the AI desk's allowlist, or with spend or a cap: their month on each line. */
export interface AiSpendUser {
  /** On AI_AGENT_USER_IDS */
  allowed: boolean;
  autopilot: AiUserLine;
  desk: AiUserLine;
  email: string;
  user_id: number;
}

export interface AiUserLine {
  /** In force; null: no cap of the user's own on this line */
  cap_micros: number | null;
  /** A row from the dashboard sets it */
  cap_set: boolean;
  /** What applies with no row; null: none */
  default_cap_micros: number | null;
  /** This month, settled and open */
  spent_micros: number;
  /** (RFC 3339) */
  updated_at: string | null;
  updated_by: string | null;
}

export interface AnalystReadReq {
  /** The morning the read is for (YYYY-MM-DD) */
  as_of: string;
  /** The availability feed's latest verdict */
  availability?: { [key: string]: unknown } | null;
  /** The limits a note is held to */
  bounds?: { [key: string]: unknown };
  items?: AnalystItem[];
  name: string;
  /** The analyst's own live note, if it has one */
  own_note?: { [key: string]: unknown } | null;
  /** The note written by hand, if there is one */
  owner_note?: { [key: string]: unknown } | null;
  player_id: number;
  /** What the live projection assumes about him this morning (see the prompt) */
  projection?: { [key: string]: unknown };
  /** Why the screen picked him, in words */
  reasons?: string[];
  recent_games?: { [key: string]: unknown }[];
  season: string;
  team?: string | null;
  teammates?: AnalystTeammate[];
}

/** A stored item about the player: a news item or an availability report. */
export interface AnalystItem {
  /** When the source published it, Eastern */
  at?: string | null;
  /** Whether a note may rest on it: never a rumor or a performance item */
  citable: boolean;
  /** injury, availability, lineup, transaction, performance, rumor, other */
  kind: string;
  /** news:<id> or report:<id>: what a note cites */
  ref: string;
  source: string;
  /** The headline and the blurb */
  text: string;
}

/** A rotation teammate: who the player's role may depend on. */
export interface AnalystTeammate {
  /** (YYYY-MM-DD) */
  expected_return?: string | null;
  /** His usual minutes a game */
  minutes?: number | null;
  name: string;
  /** Whether the projection has him out now */
  out?: boolean;
  player_id: number;
  status?: string | null;
}

export interface AnalystReadResp {
  data: AnalystReadData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** How one read went, with the proposal when one came back. */
export interface AnalystReadData {
  detail: string | null;
  month_cap_micros: number;
  month_spent_micros: number;
  outcome: AnalystOutcome;
  prompt_version: string;
  proposal: AnalystProposal | null;
  usage: AnalystUsage | null;
}

/** What the analyst answered. Inputs only: a date, minutes, a share of the offense. */
export interface AnalystProposal {
  against_owner_note: string | null;
  cites: string[];
  confidence: AnalystConfidence;
  decision: AnalystDecision;
  kind: AnalystNoteKind;
  minutes: number | null;
  out_for_season: boolean;
  /** One or two plain sentences: what the items say and what follows */
  reason: string;
  /** (YYYY-MM-DD) */
  return_date: string | null;
  /** (YYYY-MM-DD) */
  return_earliest: string | null;
  /** (YYYY-MM-DD) */
  return_latest: string | null;
  /** (YYYY-MM-DD) */
  review_date: string | null;
  /** (YYYY-MM-DD) */
  until_date: string | null;
  until_player_id: number | null;
  usage: number | null;
}

export interface AnalystUsage {
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  cost_micros: number;
  fallback: boolean;
  input_tokens: number;
  model: string;
  output_tokens: number;
}

export interface AnalystSpendResp {
  data: AnalystSpendData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** This month's spend on reads and the line's cap, in millionths of a dollar. */
export interface AnalystSpendData {
  enabled: boolean;
  model: string;
  month_cap_micros: number;
  month_spent_micros: number;
  prompt_version: string;
  read_max_micros: number;
}

/** One team's pass, once a day before the first tip. */
export interface DailyActionsRunReq {
  /** (YYYY-MM-DD) */
  nba_date: string;
  team_id: number;
  user_id: number;
}

export interface DailyActionsRunResp {
  data: DailyActionsRunData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DailyActionsRunData {
  adds: DailyActionsAdd[];
  first_game_time_et: string | null;
  held: string | null;
  ir_moves: LineupMoveResult[];
  nba_date: string | null;
  open_spots: number;
  outcome: DailyActionsOutcome;
  reason: string | null;
  team_name: string;
}

/** A free agent the pass picked up for an open roster spot. */
export interface DailyActionsAdd {
  audit_id: number | null;
  detail: string | null;
  player: DailyActionPlayer;
  verified: boolean;
}

export interface DailyActionPlayer {
  avg_points: number | null;
  injury_status: string | null;
  lineup_slot: string | null;
  lineup_slot_id: number | null;
  name: string;
  nba_player_id: number | null;
  player_id: number;
  team: string;
}

export interface LineupMoveResult {
  from_slot: string;
  from_slot_id: number;
  name: string;
  note: string | null;
  player_id: number;
  role: MoveRole;
  to_slot: string;
  to_slot_id: number;
}

export interface LineupEvaluateReq {
  apply?: boolean;
  /** (YYYY-MM-DD) */
  nba_date: string;
  team_id: number;
  user_id: number;
}

export interface LineupEvaluationResp {
  data: LineupEvaluationData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LineupEvaluationData {
  audit_id: number | null;
  first_game_date: string | null;
  first_game_time_et: string | null;
  moves: LineupMoveResult[];
  nba_date: string | null;
  outcome: EvaluationOutcome;
  reason: string | null;
  scoring_period_id: number | null;
  team_name: string;
  unfilled: LineupUnfilled[];
  verified: boolean | null;
}

/** A bench player with a game today the planner could not start. */
export interface LineupUnfilled {
  name: string;
  player_id: number;
  reason: string;
  slot: string;
}

/** Response containing matchup data */
export interface MatchupResp {
  data: MatchupData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Complete matchup data structure */
export interface MatchupData {
  category_comparison: CategoryComparison | null;
  limit: MatchupLimit | null;
  matchup_period: number;
  matchup_period_end: string;
  matchup_period_start: string;
  minimum: MatchupMinimum | null;
  opponent_team: MatchupTeamResp;
  projected_category_comparison: CategoryComparison | null;
  projected_margin: number;
  projected_winner: string;
  projection_available: boolean;
  schedule_week: number | null;
  scoring_format: "points" | "categories";
  scoring_period_id: number | null;
  scoring_period_source: "provider" | "calendar" | "unknown";
  settings_synced: boolean;
  sport: "nba" | "nfl" | "mlb";
  your_team: MatchupTeamResp;
}

export interface CategoryComparison {
  items: CategoryScoreItem[];
  losses: number;
  ties: number;
  wins: number;
}

/** One category in a head-to-head comparison. */
export interface CategoryScoreItem {
  higher_is_better: boolean;
  is_rate: boolean;
  key: string;
  label: string;
  opp: number;
  winner: "you" | "opp" | "tie";
  you: number;
}

/**
 * The most of a stat a side may use in the matchup: a baseball league's starts. A day that begins with
 * all of it used counts no more of it.
 */
export interface MatchupLimit {
  label: string;
  most: number;
  opponent: StatUse;
  stat: string;
  you: StatUse;
}

/** What a side has used of a stat its league limits. */
export interface StatUse {
  before: number;
  today: number;
}

/** The least of a stat a side needs in the matchup: a baseball league's innings, in outs. */
export interface MatchupMinimum {
  label: string;
  least: number;
  loses: string[];
  opponent: number;
  stat: string;
  you: number;
}

/** Team data within a matchup */
export interface MatchupTeamResp {
  categories: CategoryTeamScore | null;
  current_score: number;
  projected_score: number;
  roster: MatchupPlayerResp[];
  team_id: number;
  team_name: string;
}

/** A team's per-category totals (rates as 0-1 fractions) and record. */
export interface CategoryTeamScore {
  live_adjusted: boolean;
  losses: number;
  raw: { [key: string]: number } | null;
  ties: number;
  totals: { [key: string]: number };
  wins: number;
}

/** Player data within a matchup context */
export interface MatchupPlayerResp {
  avg_points: number;
  games_remaining: number;
  injured: boolean;
  injury_status: string | null;
  lineup_slot: string;
  name: string;
  nba_player_id: number | null;
  player_id: number;
  position: string;
  projected_points: number;
  team: string;
}

/** Response containing matchup score history */
export interface MatchupScoreHistoryResp {
  data: MatchupScoreHistory | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Historical score data for a matchup period */
export interface MatchupScoreHistory {
  history: DailyScorePoint[];
  matchup_period: number;
  opponent_team_name: string;
  scoring_format: "points" | "categories";
  team_id: number;
  team_name: string;
}

/** Single day's score snapshot for chart visualization */
export interface DailyScorePoint {
  date: string;
  day_of_matchup: number;
  opponent_categories: { [key: string]: number } | null;
  opponent_score: number;
  your_categories: { [key: string]: number } | null;
  your_score: number;
}

export interface LiveMatchupResp {
  data: LiveMatchupData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LiveMatchupData {
  baseline_stale_days: number;
  category_comparison: CategoryComparison | null;
  game_date: string;
  limit: MatchupLimit | null;
  live_age_ms: number | null;
  matchup_period: number;
  matchup_period_end: string;
  matchup_period_start: string;
  minimum: MatchupMinimum | null;
  opponent_team: LiveMatchupTeam;
  projected_margin: number;
  projected_winner: string;
  projection_available: boolean;
  provider_read_ms: number | null;
  scoring_format: "points" | "categories";
  settings_synced: boolean;
  sport: "nba" | "nfl" | "mlb";
  your_team: LiveMatchupTeam;
}

export interface LiveMatchupTeam {
  categories: CategoryTeamScore | null;
  current_score: number;
  projected_score: number;
  roster: LiveMatchupPlayer[];
  team_id: number;
  team_name: string;
}

/** MatchupPlayerResp extended with live game stats (None if no game today). */
export interface LiveMatchupPlayer {
  avg_points: number;
  game_date: string | null;
  game_time_et: string | null;
  games_remaining: number;
  injured: boolean;
  injury_status: string | null;
  lineup_slot: string;
  live: PlayerLiveStats | null;
  name: string;
  nba_player_id: number | null;
  opponent: string | null;
  player_id: number;
  position: string;
  projected_points: number;
  starts: boolean;
  team: string;
}

/** Live in-game stat overlay for a player (from live_player_stats table). */
export interface PlayerLiveStats {
  game_clock: string | null;
  game_status: number;
  last_updated: string | null;
  live_ast: number;
  live_blk: number;
  live_fg3a: number;
  live_fg3m: number;
  live_fga: number;
  live_fgm: number;
  live_fpts: number;
  live_fta: number;
  live_ftm: number;
  live_min: number;
  live_pts: number;
  live_reb: number;
  live_stl: number;
  live_tov: number;
  nba_player_id: number;
  on_court: boolean;
  period: number | null;
  stats: { [key: string]: number } | null;
}

export interface PastWeeksResp {
  data: PastWeeksData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PastWeeksData {
  team_id: number;
  weeks: PastWeek[];
}

/** One finished week of the team's season, for the Week desk's week picker. */
export interface PastWeek {
  days: number;
  end_date: string;
  final: WeekFinal | null;
  matchup_period: number;
  opponent_team_name: string | null;
  start_date: string;
  stored_days: number;
}

/**
 * How a finished week ended (a past week read by number; never the current week). Points leagues: each
 * side's points. Category leagues: categories won and lost (`your_score` / `opponent_score`), with the
 * comparison behind them. `score_source` says whose numbers: "provider" is ESPN's own day totals
 * summed (every day of both sides on record), "box_scores" our box scores scored with the league's
 * settings.
 */
export interface WeekFinal {
  category_comparison: CategoryComparison | null;
  opponent_score: number;
  opponent_team_name: string;
  result: "win" | "loss" | "tie";
  score_source: "provider" | "box_scores";
  scoring_format: "points" | "categories";
  your_score: number;
  your_team_name: string;
}

export interface SeasonSummaryResp {
  data: SeasonSummaryData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface SeasonSummaryData {
  best_week: WeekResult | null;
  losses: number;
  scoring_format: "points" | "categories";
  team_id: number;
  team_name: string;
  total_points_against: number;
  total_points_for: number;
  weeks: WeekResult[];
  wins: number;
  worst_week: WeekResult | null;
}

export interface WeekResult {
  categories_lost: number | null;
  categories_tied: number | null;
  categories_won: number | null;
  matchup_period: number;
  opponent_team_name: string;
  points_against: number;
  points_for: number;
  won: boolean;
}

export interface UpcomingWeeksResp {
  data: UpcomingWeeksData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface UpcomingWeeksData {
  team_id: number;
  weeks: UpcomingWeek[];
}

/** One later week of the team's season, for the Week desk's week picker. */
export interface UpcomingWeek {
  end_date: string;
  matchup_period: number;
  opponent_team_name: string | null;
  playoffs: boolean;
  start_date: string;
}

/** Response containing all days for a matchup period. */
export interface WeeklyMatchupResp {
  data: WeeklyMatchupData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/**
 * Every day of a matchup period: the current one (one provider read), or a finished one by number
 * (stored lineups only, every day past, with `final`).
 */
export interface WeeklyMatchupData {
  days: DailyMatchupData[];
  final: WeekFinal | null;
  matchup_period: number;
  sport: "nba" | "nfl" | "mlb";
}

/** Response data for daily matchup drill-down. */
export interface DailyMatchupData {
  category_comparison: CategoryComparison | null;
  date: string;
  day_index: number;
  day_of_week: string;
  day_type: "past" | "today" | "future";
  matchup_period: number;
  matchup_period_end: string;
  matchup_period_start: string;
  opponent_team: DailyMatchupTeam;
  scoring_format: "points" | "categories";
  your_team: DailyMatchupTeam;
}

/** Team data for a daily matchup view. */
export interface DailyMatchupTeam {
  categories: { [key: string]: number } | null;
  lineup_captured_at: string | null;
  roster: DailyMatchupPlayerStats[] | DailyMatchupFuturePlayer[];
  roster_source: "snapshot" | "provider_history" | "current";
  team_id: number;
  team_name: string;
  total_fpts: number | null;
}

/**
 * Player stats for a single past day. The lineup fields are set when the day's roster came from a
 * lineup snapshot (or ESPN's per-day history) and left None when the team's current roster stood in
 * for it — today's slots are never presented as that day's.
 */
export interface DailyMatchupPlayerStats {
  ast: number | null;
  blk: number | null;
  fg3a: number | null;
  fg3m: number | null;
  fga: number | null;
  fgm: number | null;
  fpts: number | null;
  fta: number | null;
  ftm: number | null;
  game_date: string | null;
  game_time_et: string | null;
  had_game: boolean;
  injury_status: string | null;
  lineup_slot: string | null;
  lineup_slot_id: number | null;
  min: number | null;
  name: string;
  nba_player_id: number | null;
  opponent: string | null;
  over_limit: boolean;
  player_id: number;
  position: string;
  pts: number | null;
  reb: number | null;
  starts: boolean;
  stats: { [key: string]: number } | null;
  stl: number | null;
  team: string;
  tov: number | null;
}

/** Player info for a future day. Shows whether they have a game. */
export interface DailyMatchupFuturePlayer {
  game_date: string | null;
  game_time_et: string | null;
  has_game: boolean;
  injured: boolean;
  injury_status: string | null;
  name: string;
  nba_player_id: number | null;
  opponent: string | null;
  player_id: number;
  position: string;
  starts: boolean;
  team: string;
}

/** API response wrapper for notification preferences. */
export interface NotificationPreferenceResponse {
  data: NotificationPreferenceResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Notification preference data. */
export interface NotificationPreferenceResp {
  alert_minutes_before: number;
  auto_lineup_enabled: boolean;
  channels: { [key: string]: "off" | "email" | "push" | "both" };
  daily_actions_level: "off" | "act";
  delivery: "email" | "push" | "both";
  email: string | null;
  late_scratch_level: "off" | "notify" | "act";
  lineup_alerts_enabled: boolean;
}

/** Request model for creating/updating notification preferences. */
export interface NotificationPreferenceReq {
  /** Left out, it reads as 90. */
  alert_minutes_before?: number;
  auto_lineup_enabled?: boolean;
  channels?: { [key: string]: "off" | "email" | "push" | "both" } | null;
  daily_actions_level?: "off" | "act" | null;
  delivery?: "email" | "push" | "both" | null;
  email?: string | null;
  late_scratch_level?: "off" | "notify" | "act" | null;
  /** Left out, it reads as true. */
  lineup_alerts_enabled?: boolean;
}

/** API response wrapper for the account's push state. */
export interface PushStateResponse {
  data: PushStateResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/**
 * The account's push: whether the server can send it, the key a browser subscribes with, how alerts go
 * out, and its devices.
 */
export interface PushStateResp {
  delivery: "email" | "push" | "both";
  devices: PushDeviceResp[];
  enabled: boolean;
  public_key: string | null;
}

/** A device that turned push alerts on. `endpoint` lets a page tell its own browser's row. */
export interface PushDeviceResp {
  /** (RFC 3339) */
  created_at: string;
  endpoint: string;
  failures: number;
  id: number;
  label: string | null;
  /** (RFC 3339) */
  last_sent_at: string | null;
}

/**
 * A browser turning push alerts on: its PushSubscription (`subscription.toJSON()`'s endpoint and keys)
 * and what to call it.
 */
export interface PushDeviceReq {
  auth: string;
  endpoint: string;
  label?: string | null;
  p256dh: string;
}

/** One of the user's devices, by its PushSubscription endpoint. */
export interface PushEndpointReq {
  endpoint: string;
}

/** A test push: to one device (its endpoint), or left out, to every device. */
export interface PushTestReq {
  endpoint?: string | null;
}

/** API response wrapper for a test push. */
export interface PushTestResponse {
  data: PushTestResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** What became of a test push: devices a push service took it for, failed, and dropped as gone. */
export interface PushTestResp {
  devices: PushDeviceResp[];
  failed: number;
  gone: number;
  sent: number;
}

/** API response wrapper for listing team preference overrides. */
export interface NotificationTeamPreferenceListResponse {
  data: NotificationTeamPreferenceResp[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Team-level notification preference override data. */
export interface NotificationTeamPreferenceResp {
  alert_minutes_before: number | null;
  auto_lineup_enabled: boolean | null;
  channels: { [key: string]: "off" | "email" | "push" | "both" } | null;
  daily_actions_level: "off" | "act" | null;
  email: string | null;
  has_override: boolean;
  late_scratch_level: "off" | "notify" | "act" | null;
  lineup_alerts_enabled: boolean | null;
  team_id: number;
}

/** Request model — all fields optional; only supplied fields are overridden. */
export interface NotificationTeamPreferenceReq {
  alert_minutes_before?: number | null;
  auto_lineup_enabled?: boolean | null;
  channels?: { [key: string]: "off" | "email" | "push" | "both" } | null;
  daily_actions_level?: "off" | "act" | null;
  email?: string | null;
  late_scratch_level?: "off" | "notify" | "act" | null;
  lineup_alerts_enabled?: boolean | null;
}

/** API response wrapper for a single team preference override. */
export interface NotificationTeamPreferenceSingleResponse {
  data: NotificationTeamPreferenceResp | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface RankingsResp {
  data: RankingsPlayer[];
  error_code: string | null;
  message: string;
  meta: RankingsMeta | null;
  status: ApiStatus;
  timestamp: string | null;
}

export interface RankingsPlayer {
  avg_fpts: number;
  /** Per-game value per category; rates are 0-1 fractions (None when the player has no attempts) */
  categories: { [key: string]: number | null } | null;
  /** Signed z-score per category over the ranked pool (positive is always good; TOV is inverted) */
  category_z: { [key: string]: number } | null;
  gp: number | null;
  id: number;
  player_name: string;
  /** Primary position (e.g. 'G', 'F-C'); null when nba.players has none for the player */
  position: string | null;
  rank: number;
  /**
   * Change in league-wide rank versus 7 days ago; positive is an improvement. 0 for rolling-window and
   * category rankings, which do not track movement, and for everyone during the first week of a
   * season.
   */
  rank_change: number;
  /** Sum of category z-scores; the ranking key */
  score: number | null;
  team: string;
  total_fpts: number;
}

export interface RankingsMeta {
  /** (YYYY-MM-DD) */
  as_of: string | null;
  categories: CategoryDefResp[];
  format: string;
  max_gp: number | null;
  min_games: number | null;
  pool_size: number;
  scoring: RankingsScoring | null;
  season: string | null;
  season_day: number | null;
  window: number | null;
}

/**
 * What the ranking was scored by. `points` rankings are not universal: the stored `fpts` columns every
 * points ranking sorts on are one hardcoded formula (one ESPN league's settings). This block says so,
 * and says whose settings were used when a league supplied them.
 */
export interface RankingsScoring {
  /**
   * default_points: the platform's default points formula. league_points: the league's own point
   * weights. categories: summed per-category z-scores (see `categories` on the meta).
   */
  basis: "default_points" | "league_points" | "categories";
  league_id: number | null;
  league_name: string | null;
  /** Per-stat point values used; null for category rankings */
  point_weights: { [key: string]: number } | null;
  /**
   * Whether the league's settings were successfully read from the provider. False means the defaults
   * below were substituted. Null when no league is involved.
   */
  settings_synced: boolean | null;
  /** League scoring keys that could not be honored (e.g. dd/td, which need per-game detail) */
  unsupported: string[];
}

/** Get user teams response */
export interface TeamGetResp {
  data: TeamResponse[] | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Team data response model */
export interface TeamResponse {
  capabilities: ProviderCapabilitiesResp;
  league: LeagueSummary | null;
  league_info: LeagueInfoPublic;
  team_id: number;
}

/**
 * What this team's provider can do for it. The client reads these instead of branching on the provider
 * name: a feature is offered when its capability is true and renders the empty state with
 * `write_blocked_reason` otherwise.
 */
export interface ProviderCapabilitiesResp {
  account_teams: boolean;
  daily_lineups: boolean;
  draft_import: boolean;
  draft_sync: boolean;
  lineup_read: boolean;
  lineup_write: boolean;
  live_totals: boolean;
  position_limits: boolean;
  transactions: boolean;
  waiver_claims: boolean;
  write_scope: boolean;
}

/** Provider-detected league settings (scoring format), embedded in team responses. */
export interface LeagueSummary {
  categories: CategoryDefResp[];
  category_win_mode: "each_category" | "most_categories" | null;
  id: number;
  name: string | null;
  point_weights: { [key: string]: number };
  position_weights: { [key: string]: { [key: string]: number } };
  provider: FantasyProvider;
  provider_league_id: string;
  scoring_preview: "points" | "categories" | null;
  scoring_type: "points" | "categories" | "roto";
  season: number;
  settings_synced: boolean;
  settings_synced_at: string | null;
  sport: "nba" | "nfl" | "mlb";
}

/**
 * What a client is allowed to see about a stored team. Deliberately a separate model rather than
 * `LeagueInfo` with fields excluded: a model that cannot *represent* a credential cannot leak one,
 * however it is constructed. `LeagueInfo` stays the internal working object that carries secrets to
 * the provider services. `yahoo_team_key` is here because it identifies a team, not because it grants
 * anything — it is useless without a token.
 */
export interface LeagueInfoPublic {
  espn_team_id: number | null;
  has_espn_credentials: boolean;
  has_yahoo_credentials: boolean;
  league_id: number;
  league_name: string | null;
  provider: FantasyProvider;
  scoring_preview: "points" | "categories" | null;
  sport: "nba" | "nfl" | "mlb";
  team_name: string;
  yahoo_team_key: string | null;
  year: number;
}

export interface TeamAddReq {
  league_info: LeagueInfoWrite;
}

/**
 * What a client is allowed to *send* about a team. The request-side twin of `LeagueInfoPublic`, and
 * separate from `LeagueInfo` for the same reason: a model that cannot represent a Yahoo token cannot
 * accept one. The browser stopped handling raw tokens with the credential boundary (7b) — it sends
 * `yahoo_connection_id`, an opaque handle the OAuth callback issued — but the request schema still
 * advertised the token fields, so a generated client would have typed them right back into the UI.
 * Pydantic silently drops unknown fields, so a legacy client posting raw tokens loses them rather than
 * erroring; post-7b no shipped client does. ESPN cookies stay accepted here: the browser legitimately
 * collects them (empty string = "keep what is stored" on update).
 */
export interface LeagueInfoWrite {
  espn_connection_id?: number | null;
  /** Left out, it reads as "". */
  espn_s2?: string | null;
  /** League ID must be positive */
  league_id: number;
  /** Left out, it reads as "N/A". */
  league_name?: string | null;
  /** Left out, it reads as "espn". */
  provider?: FantasyProvider;
  /** Override the rendered scoring format for this team only; None uses the league's synced format */
  scoring_preview?: "points" | "categories" | null;
  /**
   * What the league plays: ESPN numbers each sport's leagues on their own. Left out, it reads as
   * "nba".
   */
  sport?: "nba" | "nfl" | "mlb";
  /** Left out, it reads as "". */
  swid?: string | null;
  /** Team name cannot be empty */
  team_name: string;
  yahoo_connection_id?: number | null;
  yahoo_team_key?: string | null;
  /** ESPN's season: the year a football season starts in, and the one a basketball season ends in */
  year: number;
}

/** Add team response */
export interface TeamAddResp {
  already_exists: boolean;
  data: TeamResponse | null;
  error_code: string | null;
  message: string;
  moved_from_season: number | null;
  status: ApiStatus;
  team_id: number | null;
  timestamp: string | null;
}

export interface TeamsOverviewResp {
  data: TeamsOverviewData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamsOverviewData {
  /** (RFC 3339) */
  as_of: string;
  counts: { [key: string]: number };
  /** (RFC 3339) */
  next_deadline_at: string | null;
  teams: TeamOverview[];
}

export interface TeamOverview {
  automation: OverviewAutomation | null;
  can_write: boolean;
  error: OverviewError | null;
  items: OverviewItem[];
  league_name: string | null;
  matchup: OverviewMatchup | null;
  missing: ("automation" | "matchup" | "week" | "next")[];
  nba_date: string | null;
  next: OverviewNext | null;
  provider: FantasyProvider;
  roster_version: string | null;
  scoring_format: "points" | "categories" | null;
  scoring_period_id: number | null;
  season: OverviewSeason | null;
  season_state: "ready" | "pending" | "unavailable";
  sport: "nba" | "nfl" | "mlb";
  state: "needs_you" | "your_call" | "set" | "autopilot" | "cant_read";
  team_id: number;
  team_name: string;
  tonight: OverviewTonight | null;
  week: OverviewDay[] | null;
  write_blocked_reason: "provider_not_supported" | "provider_read_only" | "no_credentials" | "writes_disabled" | "no_scoring_period" | "not_team_owner" | "team_id_unresolved" | "sport_not_supported" | null;
}

export interface OverviewAutomation {
  autopilot: boolean;
  daily_actions: "off" | "notify" | "act" | "ai";
  dime: boolean;
  lanes: "off" | "notify" | "act" | "ai";
  late_scratch: "off" | "notify" | "act" | "ai";
  lineup: "off" | "notify" | "act" | "ai";
}

export interface OverviewError {
  code: string;
  message: string;
}

export interface OverviewItem {
  action: DailyAction;
  covered_by: "auto_lineup" | "late_scratch" | "daily_actions" | "dime" | null;
  /** (RFC 3339) */
  deadline_at: string | null;
  deadline_et: string | null;
  standing: "needs_you" | "your_call" | "covered";
}

export interface DailyAction {
  blocked_reason: "roster_full" | null;
  counterpart: DailyActionPlayer | null;
  detail: string | null;
  game_date: string | null;
  game_time_et: string | null;
  id: string;
  kind: "start" | "scratch" | "ir_in" | "ir_out" | "add" | "add_drop";
  moves: LineupMoveResult[];
  player: DailyActionPlayer;
  title: string;
  transaction: DailyActionTransaction | null;
}

export interface DailyActionTransaction {
  drop_player_id: number | null;
  pickup: StreamerPlayerResp;
}

/** A streaming candidate player. */
export interface StreamerPlayerResp {
  acquisition_status: "free_agent" | "waivers" | null;
  avg_points_last_n: number | null;
  avg_points_season: number;
  avg_source: string | null;
  b2b_game_count: number;
  default_position_id: number | null;
  game_days: number[];
  games_remaining: number;
  has_b2b: boolean;
  injured: boolean;
  injury_status: string | null;
  live_day: number | null;
  live_values: number[] | null;
  live_week: number | null;
  name: string;
  nba_player_id: number | null;
  player_id: number;
  streamer_score: number;
  team: string;
  valid_positions: string[];
  /** (YYYY-MM-DD) */
  waivers_until: string | null;
}

export interface OverviewMatchup {
  categories: OverviewCategories | null;
  end: string;
  matchup_period: number;
  opponent_name: string;
  opponent_projected: number | null;
  opponent_score: number;
  scoring_format: "points" | "categories";
  start: string;
  win_chance: number | null;
  your_projected: number | null;
  your_score: number;
}

export interface OverviewCategories {
  losses: number;
  ties: number;
  wins: number;
}

export interface OverviewNext {
  /** (RFC 3339) */
  at: string;
  kind: "auto_lineup" | "pickup" | "lane" | "checkin";
  label: string;
}

export interface OverviewSeason {
  /** (RFC 3339) */
  as_of: string;
  losses: number;
  playoff_odds: number | null;
  playoff_teams: number;
  standing: number | null;
  teams: number;
  ties: number;
  wins: number;
}

export interface OverviewTonight {
  bench: OverviewSeat[];
  counts: { [key: string]: number };
  first_tip_et: string | null;
  ir: OverviewSeat[];
  /** (RFC 3339) */
  next_lock_at: string | null;
  next_lock_et: string | null;
  points: number | null;
  seats: OverviewSeat[];
}

export interface OverviewSeat {
  game_date: string | null;
  game_time_et: string | null;
  injury_status: string | null;
  mark: "live" | "later" | "final" | "questionable" | "out" | "idle" | "empty";
  name: string | null;
  nba_player_id: number | null;
  opponent: string | null;
  player_id: number | null;
  points: number | null;
  slot: string;
  slot_id: number;
  team: string | null;
}

export interface OverviewDay {
  date: string;
  estimated: boolean;
  kind: "past" | "today" | "future";
  opponent_games: number;
  opponent_points: number | null;
  your_games: number;
  your_points: number | null;
}

/** Remove team response */
export interface TeamRemoveResp {
  data: number | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamUpdateReq {
  league_info: LeagueInfoWrite;
  /** Team ID must be positive */
  team_id: number;
}

/** Update team response */
export interface TeamUpdateResp {
  data: TeamResponse | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DailyActionsResp {
  data: DailyActionsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface DailyActionsData {
  actions: DailyAction[];
  adds_blocked: string | null;
  can_write: boolean;
  lineup: LineupState | null;
  nba_date: string | null;
  roster_version: string | null;
  scoring_period_id: number | null;
  streamers_error: string | null;
  unfilled: LineupUnfilled[];
  value_kind: "fpts" | "cat_value";
  write_blocked_reason: "provider_not_supported" | "provider_read_only" | "no_credentials" | "writes_disabled" | "no_scoring_period" | "not_team_owner" | "team_id_unresolved" | "sport_not_supported" | null;
}

export interface LineupState {
  acquisitions: AcquisitionState | null;
  can_write: boolean;
  current_scoring_period_id: number | null;
  espn_team_id: number | null;
  fetched_at: string;
  final_scoring_period_id: number | null;
  first_game_date: string | null;
  first_game_time_et: string | null;
  limit: LineupLimit | null;
  lock_type: string | null;
  nba_date: string | null;
  players: LineupPlayer[];
  position_limits: { [key: string]: number };
  provider: FantasyProvider;
  roster_version: string;
  scoring_period_id: number | null;
  scoring_period_source: "provider" | "calendar" | "none";
  slot_counts: { [key: string]: number };
  slots: LineupSlotDef[];
  sport: "nba" | "nfl" | "mlb";
  team_name: string;
  write_blocked_reason: "provider_not_supported" | "provider_read_only" | "no_credentials" | "writes_disabled" | "no_scoring_period" | "not_team_owner" | "team_id_unresolved" | "sport_not_supported" | null;
}

/**
 * ESPN's limits on adds and what this team has used: `settings.acquisitionSettings` (mSettings) and
 * the team's `transactionCounter` (mTeam). Either kind of limit is a matchup total the team may use on
 * any day: `per` says how ESPN sets it.
 */
export interface AcquisitionState {
  bids: boolean;
  game_days: number | null;
  limit: number | null;
  /** (YYYY-MM-DD) */
  matchup_end: string | null;
  matchup_period_id: number | null;
  /** (YYYY-MM-DD) */
  matchup_start: string | null;
  matchup_used: number;
  per: "matchup" | "game_day";
  per_game_day: number | null;
  season_limit: number | null;
  season_used: number;
  waiver_hours: number | null;
}

/**
 * The most of a stat the league counts for this team in the board's matchup, a baseball league's
 * starts: a day that begins with all of it used counts no more of it.
 */
export interface LineupLimit {
  before: number;
  label: string;
  /** (YYYY-MM-DD) */
  last_day: string;
  most: number;
  stat: string;
  today: number;
}

export interface LineupPlayer {
  avg_points: number;
  default_position_id: number | null;
  eligible_slot_ids: number[];
  eligible_slots: string[];
  game_date: string | null;
  game_started: boolean;
  game_time_et: string | null;
  has_game_today: boolean;
  injured: boolean;
  injury_status: string | null;
  lineup_locked: boolean;
  lineup_slot: string;
  lineup_slot_id: number;
  live_night: number | null;
  live_season: number | null;
  locked: boolean;
  name: string;
  nba_player_id: number | null;
  opponent: string | null;
  playable: boolean;
  player_id: number;
  starts: boolean;
  team: string;
  value_kind: "fpts" | "cat_value";
  value_source: string | null;
}

export interface LineupSlotDef {
  count: number;
  slot: string;
  slot_id: number;
}

export interface TeamActivityResp {
  data: TeamActivityData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamActivityData {
  /** (RFC 3339) */
  as_of: string;
  entries: ActivityEntry[];
  /**
   * ESPN's own list of the team's moves: true when all of the window was read, false when some or all
   * of it couldn't be (the log then holds Court Vision's rows and whatever was read). Null when it
   * wasn't asked for, or the team has no ESPN side to read
   */
  espn_read: boolean | null;
  more: boolean;
  /** (RFC 3339) */
  since: string;
  team_id: number;
}

export interface ActivityEntry {
  /** (RFC 3339) */
  at: string;
  by: "you" | "auto_lineup" | "late_scratch" | "daily_actions" | "scheduled_pickup" | "stream_lane" | "dime" | "alerts" | "espn";
  checkin: ActivityCheckin | null;
  /** Dime's: the check-in conversation that explains it */
  conversation_id: number | null;
  email: ActivityEmail | null;
  espn: ActivityEspn | null;
  id: string;
  kind: "write" | "pickup" | "lane" | "checkin" | "email" | "espn";
  lane_event: StreamLaneEvent | null;
  /** (YYYY-MM-DD) */
  nba_date: string | null;
  pickup: ScheduledPickup | null;
  /**
   * A stream lane's entry: the player whose roster spot the lane streams (who held it when the lane
   * started)
   */
  spot: string | null;
  write: ActivityWrite | null;
}

export interface ActivityCheckin {
  changes: number;
  checkin_id: number;
  decisions: number;
  kind: "morning" | "weekly" | "pre_lock" | "night" | "event" | "ask";
  manual: boolean;
  reason: string | null;
  sent: number;
  state: "running" | "done" | "failed" | "missed" | "skipped";
}

export interface ActivityEmail {
  moves: number;
  outcome: string | null;
  reason: string | null;
  type: "lineup_alert" | "auto_lineup";
  unfilled: number;
}

export interface ActivityEspn {
  how: "free_agent" | "waiver" | "roster";
  moves: ActivityMove[];
  transaction_id: string;
}

export interface ActivityMove {
  action: "start" | "bench" | "shift" | "add" | "drop";
  from_slot: string | null;
  name: string;
  nba_player_id: number | null;
  note: string | null;
  player_id: number | null;
  to_slot: string | null;
}

export interface StreamLaneEvent {
  action: "started" | "switch" | "keep" | "blocked" | "paused" | "resumed" | "ended";
  add: LanePlayer | null;
  /** (RFC 3339) */
  created_at: string;
  detail: string | null;
  drop: LanePlayer | null;
  id: number;
  /** (YYYY-MM-DD) */
  nba_date: string | null;
  pickup_id: number | null;
  pickup_status: string | null;
  projected: LanePlayer | null;
  reason: string | null;
  scoring_period_id: number | null;
}

export interface LanePlayer {
  name: string;
  nba_player_id: number | null;
  player_id: number;
  team: string | null;
}

export interface ScheduledPickup {
  add: ScheduledPickupPlayer;
  attempts: number;
  audit_id: number | null;
  claim_on_waivers: boolean;
  /** (RFC 3339) */
  created_at: string;
  /** (RFC 3339) */
  deadline_at: string | null;
  detail: string | null;
  drop: ScheduledPickupPlayer | null;
  /** (RFC 3339) */
  executed_at: string | null;
  id: number;
  lane_id: number | null;
  lineup_audit_id: number | null;
  /** (YYYY-MM-DD) */
  nba_date: string;
  /** (RFC 3339) */
  next_attempt_at: string | null;
  /** (RFC 3339) */
  not_before_at: string;
  reason: string | null;
  scoring_period_id: number;
  seated_slot: string | null;
  seated_slot_id: number | null;
  start_over_idle: boolean;
  status: "pending" | "executed" | "skipped" | "failed" | "cancelled" | "expired";
  team_id: number;
}

export interface ScheduledPickupPlayer {
  name: string;
  nba_player_id: number | null;
  player_id: number;
  team: string | null;
}

export interface ActivityWrite {
  audit_id: number;
  emailed: boolean;
  error: string | null;
  kind: "lineup" | "transaction";
  moves: ActivityMove[];
  status: "applied" | "applied_unverified" | "rejected" | "failed" | "noop";
  trigger: string | null;
}

export interface TeamAvailabilityResp {
  data: TeamAvailabilityData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamAvailabilityData {
  end: string;
  start: string;
  verdicts: Verdict[];
}

export interface Verdict {
  /** (RFC 3339) */
  changed_at: string | null;
  decided_by: string | null;
  detail: string | null;
  expected_return: string | null;
  final: boolean;
  game_date: string;
  nba_player_id: number;
  previous_verdict: string | null;
  reason: string | null;
  verdict: "out" | "doubtful" | "questionable" | "day_to_day" | "probable" | "available";
}

/** One ask of the desk. All empty: the week as ESPN holds it. */
export interface WeekDeskReq {
  act?: ActAdd | ActAutoslot | ActClear | ActDrop | ActMove | ActReset | ActRow | ActRows | ActSent | ActUnmove | null;
  /** The `boards_id` the browser holds: the same boards aren't sent again */
  boards?: string | null;
  choices?: WeekChoices;
  /** The free agents the choices, the look and the open lanes name, as the searches gave them */
  free_agents?: WeekFreeAgent[];
  look?: WeekLook;
  /** Another matchup period than the one under way: a finished one, read-only, or a later one */
  period?: number | null;
  /**
   * How much of the week to read again: nothing (a press), tonight's box scores (live), today's lineup
   * too, or everything. Left out, it reads as "kept".
   */
  read?: "kept" | "live" | "lineup" | "all";
  /** Today's moves on screen */
  rows?: WeekRow[];
}

/** Keep an add in the tray; null lets the one there go. */
export interface ActAdd {
  do: "add";
  pick?: WeekAdd | null;
}

/** A free agent picked up: kept in the tray, or previewed under the pointer. */
export interface WeekAdd {
  /** Scheduled, he joins the bench of a full lineup, where he would start over a starter with no game */
  bench?: boolean;
  /** Who leaves for him; null: into an open spot */
  drop?: number | null;
  /** The day it is scheduled for; null: made now */
  from?: number | null;
  player: number;
  /** The staged drop it took over, given back when it is let go */
  took?: number | null;
}

/** Plan these days' best lineups. Today's is the server's own fill, which knows ESPN's locks. */
export interface ActAutoslot {
  days: number[];
  do: "autoslot";
}

/** Everything staged on a day let go. */
export interface ActClear {
  day: number;
  do: "clear";
}

/** A player staged to drop, or taken back. */
export interface ActDrop {
  do: "drop" | "undrop";
  player: number;
}

/** Lineup moves on a day: a drag, the move menu. */
export interface ActMove {
  day: number;
  do: "move";
  /** [player id, slot id] pairs */
  moves: [number, number][];
}

/** Let go of everything. */
export interface ActReset {
  do: "reset";
}

/** One of today's moves staged, or taken back. */
export interface ActRow {
  do: "row" | "unrow";
  id: string;
}

/** Every one of today's moves that fits staged together. */
export interface ActRows {
  do: "rows";
}

/** What a send made: those days' moves, those drops (the one an add rode on among them), the add. */
export interface ActSent {
  add?: boolean;
  days?: number[];
  do: "sent";
  drops?: number[];
}

/** One player's move taken back. */
export interface ActUnmove {
  day: number;
  do: "unmove";
  player: number;
}

/** Everything staged on the desk, none of it on ESPN yet. */
export interface WeekChoices {
  /** The add kept in the tray */
  add?: WeekAdd | null;
  /** Per held day, the places its plan had for those whom an earlier day's IR move puts elsewhere */
  before_ir?: { [key: string]: { [key: string]: number } };
  /** Players staged to drop now */
  drops?: number[];
  /** Days autoslot planned whole */
  held?: number[];
  /** Lineups as set on ESPN, or each day's best. Left out, it reads as "espn". */
  mode?: "espn" | "best";
  /** Per day index, that day's staged moves */
  staged?: { [key: string]: { [key: string]: number } };
  /** The player view's day; null: the desk's own */
  view_day?: number | null;
}

/** A free agent as a search gave him (`StreamerPlayerResp`), the fields the week's math reads. */
export interface WeekFreeAgent {
  acquisition_status?: string | null;
  avg_points_last_n?: number | null;
  avg_points_season?: number;
  game_days?: number[];
  games_remaining?: number;
  injury_status?: string | null;
  live_values?: number[] | null;
  name: string;
  nba_player_id?: number | null;
  player_id: number;
  team: string;
  valid_positions?: string[];
}

/** What the user is looking at: it changes what is previewed, never what is staged. */
export interface WeekLook {
  /** The free agent under the pointer */
  add?: WeekAdd | null;
  /** The stream lane whose plan is previewed */
  lane?: number | null;
  /** The matchup view is open */
  matchup?: boolean;
  /** The free agent whose stats are open */
  stats?: number | null;
}

/** One of today's moves as `GET /teams/{id}/actions` gave it, the fields staging reads. */
export interface WeekRow {
  blocked_reason?: string | null;
  id: string;
  kind: string;
  moves?: WeekRowMove[];
  transaction?: WeekRowAdd | null;
}

export interface WeekRowMove {
  player_id: number;
  to_slot_id: number;
}

export interface WeekRowAdd {
  drop_player_id?: number | null;
  pickup: WeekRowPickup;
}

export interface WeekRowPickup {
  player_id: number;
}

export interface WeekDeskResp {
  data: WeekDeskData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface WeekDeskData {
  /**
   * Each day's lineup as ESPN holds it, for the writes; null when they are the ones the browser said
   * it holds
   */
  boards: (LineupState | null)[] | null;
  boards_id: string;
  /** Everything the desk draws, with the choices the press leaves */
  desk: Omit<features.DeskView, "ms">;
  /** How old tonight's box scores were when read */
  live_age_ms: number | null;
  period: number;
  /** ESPN's day number for each day */
  periods: (number | null)[];
  /** Why autoslot left today alone, if it couldn't be planned */
  plan_error: string | null;
  /** A game of either roster is on */
  playing: boolean;
  /** When the week's scores were last read, epoch ms (each board has its own `fetched_at`) */
  read_at: number;
  /** The index of ESPN's today in the week */
  today_day: number | null;
}

/** The free agents weighed against the week on the desk. */
export interface WeekDeskMarketReq {
  /**
   * Everyone by what he adds to the week, or to `day`; one `player` against everyone he could replace;
   * or everyone who could take a roster `player`'s place. Left out, it reads as "week".
   */
  ask?: "week" | "day" | "drops" | "replace";
  choices?: WeekChoices;
  /** The one-day search's day */
  day?: number | null;
  /** The free agents the choices, the look and the open lanes name, as the searches gave them */
  free_agents?: WeekFreeAgent[];
  /** The day the add is scheduled for */
  from?: number | null;
  player?: number | null;
  /** The `pool_id` the browser holds: the same free agents aren't sent again */
  pool?: string | null;
}

export interface WeekDeskMarketResp {
  data: WeekDeskMarketData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface WeekDeskMarketData {
  /** The free agents ranked: what each adds, and for whom */
  market: Omit<features.PoolAnswer, "ms">;
  /** The free agents; null when they are the ones the browser said it holds */
  pool: StreamerPlayerResp[] | null;
  pool_id: string;
}

export interface TeamHoldsResp {
  data: TeamHoldsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamHoldsData {
  /**
   * Dime can set holds for this account (it is on the AI desk); a hold already set is listed either
   * way
   */
  enabled: boolean;
  holds: TeamHold[];
}

export interface TeamHold {
  applied_by: "user" | "dime";
  /** (RFC 3339) */
  created_at: string;
  /** What it does, in a line */
  effect: string;
  /** Its last day; it is read through this day and never after (YYYY-MM-DD) */
  ends_on: string;
  hold_id: number;
  kind: "keep" | "block" | "override" | "pin";
  player: TeamHoldPlayer;
  /** The steer chip it was made from */
  proposal_id: number | null;
  /** Why Dime set it */
  reason: string;
  /** override only: the share of his usual value (0 = he misses) */
  share: number | null;
  /** (YYYY-MM-DD) */
  starts_on: string;
}

export interface TeamHoldPlayer {
  espn_id: number;
  name: string;
  nba_player_id: number | null;
  team: string | null;
}

export interface ApplyHoldsReq {
  proposal_id: number;
}

export interface LeagueGetResp {
  data: LeagueDetail | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueDetail {
  categories: CategoryDefResp[];
  category_win_mode: "each_category" | "most_categories" | null;
  draft_settings: LeagueDraftSettings;
  id: number;
  matchup_periods: MatchupPeriods;
  name: string | null;
  point_weights: { [key: string]: number };
  position_limits: { [key: string]: number };
  position_weights: { [key: string]: { [key: string]: number } };
  provider: FantasyProvider;
  provider_league_id: string;
  roster_slots: { [key: string]: number };
  scoring_preview: "points" | "categories" | null;
  scoring_type: "points" | "categories" | "roto";
  season: number;
  settings_synced: boolean;
  settings_synced_at: string | null;
  sport: "nba" | "nfl" | "mlb";
  unsupported: string[];
  warnings: string[];
}

/** ESPN's draft settings as last synced; empty until then, and for a Yahoo league. */
export interface LeagueDraftSettings {
  auction_budget?: number | null;
  /** When it starts, in milliseconds since 1970 */
  date?: number | null;
  keeper_count?: number | null;
  /** ESPN team ids, by their place in the first round */
  pick_order?: number[];
  /** Seconds */
  time_per_selection?: number | null;
  type?: string | null;
}

/** The league's weeks as last synced, which say what the provider does; empty until then. */
export interface MatchupPeriods {
  /** Yahoo */
  end_week?: number | null;
  /** ESPN: matchups before the playoffs. Yahoo: weeks in the season, the playoffs' too */
  period_count?: number | null;
  /** ESPN: weeks in a matchup */
  period_length?: number | null;
  /** ESPN: a matchup's scoring weeks, by its number */
  periods?: { [key: string]: number[] };
  /** ESPN: weeks in a playoff round */
  playoff_period_length?: number | null;
  /** Yahoo */
  playoff_start_week?: number | null;
  playoff_team_count?: number | null;
  /** Yahoo */
  start_week?: number | null;
}

/**
 * A move by ESPN ids: yours out (`give` in a trade, `drop` to waivers), others in (`get` from the
 * trade partner, `add` from the free agents).
 */
export interface LeagueMoveReq {
  add?: number[];
  drop?: number[];
  get?: number[];
  give?: number[];
  partner_league_team_id?: number | null;
}

export interface LeagueMoveTestResp {
  data: LeagueMoveTestData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueMoveTestData {
  format: string;
  from_day: string;
  in_playoffs: boolean;
  incomplete_weeks: number[];
  league_name: string | null;
  matchups: MoveMatchup[];
  move: MoveSummary;
  notes: string[];
  partner: SideChange | null;
  projection_as_of: string | null;
  simulations: number;
  today: string;
  you: SideChange;
}

export interface MoveMatchup {
  after: MatchupView;
  before: MatchupView;
  end: string | null;
  matchup: number;
  opponent: string | null;
  opponent_league_team_id: number | null;
  playoffs: boolean;
  schedule_incomplete: boolean;
  start: string | null;
  status: string;
  weeks: number[];
}

export interface MatchupView {
  opponent_score: number | null;
  partner: number | null;
  rank: number | null;
  win_chance: number | null;
  you: number | null;
}

export interface MoveSummary {
  add: MovePlayer[];
  drop: MovePlayer[];
  get: MovePlayer[];
  give: MovePlayer[];
  open_spots: number;
  partner_adds: MovePlayer[];
  partner_drops: MovePlayer[];
  partner_league_team_id: number | null;
  partner_name: string | null;
}

export interface MovePlayer {
  espn_id: number | null;
  name: string;
  nba_team: string | null;
  per_game: number | null;
  player_id: number | null;
  positions: string[];
  projected: boolean;
  season_value: number | null;
  slot: string | null;
  window_value: number | null;
}

export interface SideChange {
  after: SideNumbers;
  before: SideNumbers;
  change: SideNumbers;
  league_team_id: number;
  team_name: string;
}

/**
 * One team's projection: points a week (regular season, playoffs) and rank among the league's rosters
 * (1 = most), projected wins, playoff and title odds.
 */
export interface SideNumbers {
  playoff_odds: number | null;
  playoff_rank: number | null;
  playoff_week: number | null;
  projected_wins: number | null;
  regular_season_rank: number | null;
  regular_season_week: number | null;
  title_odds: number | null;
}

export interface LeagueProjectionResp {
  data: LeagueProjectionData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueProjectionData {
  benchmarks: LeagueBenchmarks;
  current_matchup: number;
  format: string;
  in_playoffs: boolean;
  incomplete_weeks: number[];
  league_name: string | null;
  lineup_slots: { [key: string]: number };
  matchups: MatchupBenchmark[];
  notes: string[];
  playoff_matchups: number[];
  playoff_teams: number;
  playoff_weeks: number[];
  projection_as_of: string | null;
  regular_season_matchups: number;
  seed_tiebreaker: string | null;
  simulations: number;
  teams: TeamProjection[];
  teams_count: number;
  today: string;
  typical_week: number | null;
}

export interface LeagueBenchmarks {
  playoffs: Benchmark;
  regular_season: Benchmark;
}

/** One measure across the league, and where your team stands in it (rank 1 = best). */
export interface Benchmark {
  average: number | null;
  best: number | null;
  high: number | null;
  line: number | null;
  low: number | null;
  median: number | null;
  rank: number | null;
  teams: number;
  worst: number | null;
  you: number | null;
}

/**
 * One matchup across the league: scores when final, ESPN's settled score (through yesterday) plus the
 * days left when current, projections when to come.
 */
export interface MatchupBenchmark {
  average: number | null;
  best: number | null;
  end: string | null;
  high: number | null;
  line: number | null;
  low: number | null;
  matchup: number;
  median: number | null;
  opponent: string | null;
  opponent_league_team_id: number | null;
  opponent_score: number | null;
  playoffs: boolean;
  rank: number | null;
  result: string | null;
  schedule_incomplete: boolean;
  scores: TeamScore[];
  start: string | null;
  status: string;
  teams: number;
  weeks: number[];
  win_chance: number | null;
  worst: number | null;
  you: number | null;
}

/**
 * A roster's points in one matchup: its score when final, else what it has (`so_far`) plus what the
 * rest is expected to add.
 */
export interface TeamScore {
  league_team_id: number;
  score: number;
  so_far: number;
}

export interface TeamProjection {
  league_team_id: number;
  losses: number;
  mine: boolean;
  players_projected: number;
  players_unprojected: string[];
  playoff_odds: number | null;
  playoff_rank: number | null;
  playoff_week: number | null;
  points_against: number | null;
  points_for: number | null;
  projected_wins: number | null;
  regular_season_rank: number | null;
  regular_season_week: number | null;
  seed_odds: number[];
  standing: number | null;
  team_name: string;
  ties: number;
  title_odds: number | null;
  wins: number;
}

export interface StreamingLineResp {
  data: StreamingLineData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface StreamingLineData {
  current_matchup: number;
  first_matchup: number;
  free_agents_read: number | null;
  key: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season" | null;
  last_matchup: number;
  league_name: string | null;
  line: number | null;
  line_low: number | null;
  matchups: MatchupStreamingLine[];
  notes: string[];
  players: LinePlayerValue[];
  projection_as_of: string | null;
  today: string;
}

export interface MatchupStreamingLine {
  adds: number | null;
  base: number;
  days: number;
  end: string | null;
  games: number;
  lanes: LineLane[];
  line: number | null;
  line_low: number | null;
  matchup: number;
  playoffs: boolean;
  proven: boolean;
  start: string | null;
  streamed: LineSpot[];
  worth_running: number;
}

/**
 * The kth lane: the player who holds it now, the team's total with k lanes, and what the kth lane
 * gains over k - 1.
 */
export interface LineLane {
  adds: number;
  gain: number;
  holder: string;
  holder_espn_id: number;
  lane: number;
  total: number;
}

export interface LineSpot {
  espn_id: number;
  name: string;
}

export interface LinePlayerValue {
  below_line: boolean | null;
  by_matchup: number[];
  espn_id: number;
  injury_status: string | null;
  name: string;
  nba_team: string | null;
  on_ir: boolean;
  per_game: number;
  player_id: number | null;
  positions: string[];
  protected: boolean;
  slot: string | null;
  streamed_in: number[];
  worth: number;
}

export interface LeagueSyncResp {
  data: LeagueSummary | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueTradesResp {
  data: LeagueTradesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueTradesData {
  both_gain: number;
  complete: boolean;
  format: string;
  free_agent_moves: FreeAgentMove[];
  from_day: string;
  league_name: string | null;
  min_gain_week: number;
  notes: string[];
  partner_free_agent_moves: PartnerFreeAgentMove[];
  projection_as_of: string | null;
  protected: string[];
  protections_read: boolean;
  today: string;
  trades: FoundTrade[];
  tried: number;
  valued: number;
  window: TradeWindow;
}

/** A free-agent move a side gains from without any trade: the trades count from after it. */
export interface FreeAgentMove {
  add: MovePlayer;
  drop: MovePlayer | null;
  gain: number | null;
  gain_week: number | null;
}

export interface PartnerFreeAgentMove {
  add: MovePlayer;
  drop: MovePlayer | null;
  gain: number | null;
  gain_week: number | null;
  partner_league_team_id: number;
  partner_name: string;
}

export interface FoundTrade {
  add: MovePlayer[];
  drop: MovePlayer[];
  get: MovePlayer[];
  give: MovePlayer[];
  kind: string;
  partner_adds: MovePlayer[];
  partner_drops: MovePlayer[];
  partner_league_team_id: number;
  partner_name: string;
  them_gain: number | null;
  them_gain_week: number | null;
  you_gain: number | null;
  you_gain_week: number | null;
}

export interface TradeWindow {
  days: number;
  end: string | null;
  first_matchup: number;
  key: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season" | null;
  last_matchup: number;
  playoffs: boolean;
  start: string | null;
}

export interface LeagueValuesResp {
  data: LeagueValuesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LeagueValuesData {
  current_matchup: number;
  edge: TierEdge | null;
  final_matchup: number;
  format: string;
  free_agents_read: number | null;
  league_name: string | null;
  lineup_tiers: TierBenchmark[];
  notes: string[];
  players: PlayerWindowValue[];
  projection_as_of: string | null;
  ranked_players: number;
  regular_season_matchups: number;
  season_end: string | null;
  starters: number;
  tiers: TierBenchmark[];
  today: string;
  tracks: LeagueTrack[];
  window: ValueWindow;
}

/** Your starters' tiers against the league's average, added up. */
export interface TierEdge {
  ahead: number;
  best: number | null;
  tiers: number;
  total: number;
  worst: number | null;
}

/** The league's Nth-best players: each roster's Nth-best window value, and yours among them. */
export interface TierBenchmark {
  average: number | null;
  best: number | null;
  median: number | null;
  rank: number | null;
  teams: number;
  tier: number;
  vs_average: number | null;
  worst: number | null;
  you: number | null;
}

/**
 * One player priced over the window and the rest of the season. Points are the league's; ranks are
 * among every player priced (rank 1 = most).
 */
export interface PlayerWindowValue {
  availability: string | null;
  espn_id: number | null;
  expected_return: string | null;
  games: number;
  injury_status: string | null;
  league_team_id: number | null;
  mine: boolean;
  name: string;
  nba_team: string | null;
  per_game: number;
  player_id: number | null;
  positions: string[];
  projected: boolean;
  season_games: number;
  season_rank: number;
  season_value: number;
  slot: string | null;
  started: number | null;
  team_games: number;
  team_name: string | null;
  value: number;
  window_rank: number;
}

/** Where points come from over the window: your roster's number among every roster's. */
export interface LeagueTrack {
  best: number;
  higher: boolean;
  id: "lineup" | "guards" | "forwards" | "centers" | "bench" | "depth" | "missed";
  line: number;
  median: number;
  rank: number;
  teams: number;
  worst: number;
  you: number;
}

export interface ValueWindow {
  days: number;
  end: string | null;
  first_matchup: number;
  incomplete_weeks: number[];
  key: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season" | null;
  last_matchup: number;
  playoffs: boolean;
  schedule_incomplete: boolean;
  start: string | null;
  weeks: number[];
}

export interface LineupStateResp {
  data: LineupState | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LineupSnapshotListResp {
  data: LineupSnapshotListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LineupSnapshotListData {
  from_date: string;
  missing_dates: string[];
  provider_team_id: number | null;
  snapshots: LineupSnapshot[];
  team_id: number;
  to_date: string;
}

export interface LineupSnapshot {
  applied_stat_total: number | null;
  captured_at: string | null;
  matchup_period_id: number | null;
  nba_date: string;
  opponent_provider_team_id: number | null;
  players: LineupSnapshotPlayer[];
  provider: FantasyProvider;
  provider_league_id: string;
  provider_team_id: number;
  scoring_period_id: number;
  season: number;
  source: "snapshot" | "provider_history";
  team_name: string;
}

export interface LineupSnapshotPlayer {
  applied_total: number | null;
  eligible_slots: string[];
  injured: boolean;
  injury_status: string | null;
  lineup_slot: string;
  lineup_slot_id: number;
  name: string;
  nba_player_id: number | null;
  player_id: number;
  position: string;
  team: string;
}

export interface LineupSnapshotResp {
  data: LineupSnapshot | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ApplyLineupMovesReq {
  expected_scoring_period_id: number;
  moves: LineupMoveReq[];
  proposal_id?: number | null;
  roster_version: string;
}

export interface LineupMoveReq {
  from_slot_id: number;
  player_id: number;
  to_slot_id: number;
}

export interface ApplyLineupMovesResp {
  data: ApplyLineupMovesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ApplyLineupMovesData {
  applied_moves: LineupMoveResult[];
  audit_id: number | null;
  ir_counts_from: string | null;
  lineup: LineupState;
  verified: boolean;
}

export interface LineupPlanResp {
  data: LineupPlanData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LineupPlanData {
  moves: LineupMoveResult[];
  nba_date: string | null;
  roster_version: string;
  scoring_period_id: number | null;
  summary: string;
  unfilled: LineupUnfilled[];
}

export interface SendLineupsReq {
  days: LineupDayReq[];
  leave_full_days?: boolean;
}

/**
 * Who goes where on one ESPN day, from wherever ESPN has him by then. Who isn't named stays where he
 * is.
 */
export interface LineupDayReq {
  proposal_id?: number | null;
  roster_version?: string | null;
  scoring_period_id: number;
  slots: LineupSlotReq[];
}

export interface LineupSlotReq {
  player_id: number;
  to_slot_id: number;
}

export interface SendLineupsResp {
  data: SendLineupsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface SendLineupsData {
  days: DaySent[];
}

export interface DaySent {
  ir_counts_from: string | null;
  lineup: LineupState | null;
  outcome: "sent" | "had_it" | "waits" | "refused" | "not_sent";
  refusal: DayRefusal | null;
  scoring_period_id: number;
  verified: boolean;
}

/** Why a day wasn't made: what the answer would be, were it the only day. */
export interface DayRefusal {
  code: string;
  data: { [key: string]: unknown } | null;
  message: string;
  status_code: number;
}

export interface MoveOutcomeListResp {
  data: MoveOutcomeListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface MoveOutcomeListData {
  format: "points" | "categories";
  moves: MoveOutcome[];
  scope: "team" | "league";
  summary: MoveSourceSummary[];
  team_id: number;
  total: number;
}

export interface MoveSourceSummary {
  ahead: number | null;
  behind: number | null;
  categories_lost: number | null;
  categories_won: number | null;
  moves: number;
  net_points: number | null;
  settled: number;
  source: "you" | "scheduled" | "lane" | "dime" | "outside";
}

export interface ScheduledPickupListResp {
  data: ScheduledPickupListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ScheduledPickupListData {
  pending: ScheduledPickup[];
  recent: ScheduledPickup[];
}

export interface SchedulePickupReq {
  add_player_id: number;
  /**
   * Put in a waiver claim when he is still on waivers the evening before and clears on that day;
   * false: wait until he clears. Sent true only by what told the user that a won claim moves the team
   * to the back of the waiver order. Refused in a league that bids for its claims
   */
  claim_on_waivers?: boolean;
  drop_player_id?: number | null;
  proposal_id?: number | null;
  scoring_period_id: number;
  /**
   * On a full lineup he starts over a starter with no game that day; false: he joins the bench. Sent
   * true only by what showed the user who sits, a chip's pickup too
   */
  start_over_idle?: boolean;
}

export interface ScheduledPickupResp {
  data: ScheduledPickup | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerLinesResp {
  data: PlayerLinesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerLinesData {
  lines: PlayerLine[];
  season: string;
  window: string;
}

/** One player's averages a game over the window. */
export interface PlayerLine {
  ast: number;
  blk: number;
  fg3m: number;
  fg_pct: number | null;
  fpts: number | null;
  ft_pct: number | null;
  gp: number;
  min: number;
  nba_player_id: number;
  pts: number;
  reb: number;
  stl: number;
  tov: number;
}

export interface RosterProtectionsResp {
  data: RosterProtectionsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface RosterProtectionsData {
  /** Protecting only: what would have dropped him and was cancelled */
  cancelled: ProtectionCancelled[];
  /**
   * Protecting only: what would drop him and was already being sent to ESPN, so it could not be
   * cancelled; the check before ESPN still refuses it unless it was out already. A pickup whose waiver
   * claim ESPN couldn't take back too: that one still drops him if it is won
   */
  not_cancelled: string[];
  players: ProtectedPlayer[];
}

/** Something protecting a player cancelled, because it would have dropped him. */
export interface ProtectionCancelled {
  /** The scheduled pickup's id, or the stream lane's */
  id: number;
  kind: "pickup" | "lane";
  /** What it was, in a few words ("Thu's pickup of K. Murray") */
  summary: string;
}

export interface ProtectedPlayer {
  espn_id: number;
  name: string;
  nba_player_id: number | null;
  /** (RFC 3339) */
  protected_at: string;
  team: string | null;
}

export interface RosterTransactionReq {
  add_player_id?: number | null;
  drop_player_id?: number | null;
  expected_scoring_period_id: number;
  proposal_id?: number | null;
  roster_version: string;
}

export interface RosterTransactionResp {
  data: RosterTransactionData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface RosterTransactionData {
  added: RosterTransactionPlayer | null;
  audit_id: number | null;
  counts_from: string | null;
  dropped: RosterTransactionPlayer | null;
  lineup: LineupState;
  scoring_period_id: number | null;
  verified: boolean;
}

export interface RosterTransactionPlayer {
  name: string;
  player_id: number;
  team: string;
}

export interface StreamLaneListResp {
  data: StreamLaneListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface StreamLaneListData {
  open: StreamLane[];
  recent: StreamLane[];
}

export interface StreamLane {
  /** (RFC 3339) */
  created_at: string;
  detail: string | null;
  /** (YYYY-MM-DD) */
  end_date: string;
  end_period: number;
  /** (RFC 3339) */
  ended_at: string | null;
  events: StreamLaneEvent[];
  holder: LanePlayer;
  id: number;
  /** (RFC 3339) */
  next_decision_at: string | null;
  next_period: number | null;
  notify: "email" | "desk";
  original: LanePlayer;
  projection: LaneProjection | null;
  reason: string | null;
  start_period: number;
  status: "active" | "paused" | "ended";
  team_id: number;
}

export interface LaneProjection {
  adds: number;
  adds_left: number | null;
  /** (RFC 3339) */
  as_of: string;
  days: LaneProjectionDay[];
  gain: number;
  hold_value: number;
  lanes: number;
  rehold_after: number;
  value: number;
}

export interface LaneProjectionDay {
  /** (YYYY-MM-DD) */
  nba_date: string;
  player: LanePlayer;
  scoring_period_id: number;
  switch: boolean;
  value: number;
}

export interface StreamLaneStartReq {
  /** Left out, it reads as "email". */
  notify?: "email" | "desk";
  player_id: number;
  proposal_id?: number | null;
}

export interface StreamLaneResp {
  data: StreamLane | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface StreamLanePlanReq {
  player_id: number;
}

export interface StreamLanePlanResp {
  data: StreamLanePlan | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The dry run: what a lane started now on this spot would do. */
export interface StreamLanePlan {
  /** (YYYY-MM-DD) */
  end_date: string;
  end_period: number;
  /** (RFC 3339) */
  first_decision_at: string;
  holder: LanePlayer;
  others: StreamLanePlanOther[];
  projection: LaneProjection;
  start_period: number;
}

/** An open lane the new one would be planned with, and its projection then. */
export interface StreamLanePlanOther {
  holder: LanePlayer;
  lane_id: number;
  projection: LaneProjection;
}

export interface StreamLaneUpdateReq {
  notify?: "email" | "desk" | null;
  proposal_id?: number | null;
  status?: "active" | "paused" | null;
}

/**
 * Streamer search options for a saved team (`POST /teams/{id}/streamers/find`); the league and its
 * credentials come from the team, never from the body.
 */
export interface StreamerFindReq {
  /** Number of days to use for rolling average calculation. Left out, it reads as 7. */
  avg_days?: number;
  /** Only show B2B players (week: any remaining B2B, daily: target day + next day) */
  b2b_only?: boolean;
  /** Left out, it reads as true. */
  exclude_injured?: boolean;
  /** Left out, it reads as 300. */
  fa_count?: number;
  /**
   * Scoring mode: 'week' for rest-of-week hold, 'daily' for single-day pickup. Left out, it reads as
   * "week".
   */
  mode?: StreamerMode;
  /** Day index for daily mode (0-indexed). If None, uses current day. */
  target_day?: number | null;
}

/** Response containing streamer candidates. */
export interface StreamerResp {
  data: StreamerData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Complete streamer search results. */
export interface StreamerData {
  avg_days: number;
  current_day_index: number;
  /** (YYYY-MM-DD) */
  end_date: string;
  game_span: number;
  /** (YYYY-MM-DD) */
  live_as_of: string | null;
  matchup_number: number;
  mode: StreamerMode;
  /** (YYYY-MM-DD) */
  start_date: string;
  streamers: StreamerPlayerResp[];
  target_day: number | null;
  teams_with_b2b: string[];
  upcoming: boolean;
  value_kind: "fpts" | "cat_value";
}

/** The desk's what-ifs. All empty: the week as ESPN holds it. */
export interface WeekAsk {
  dropping?: WeekLeave[];
  /** Days autoslot planned whole */
  held?: number[];
  incoming?: WeekIncoming[];
  /** Days ahead as set on ESPN, or the best fit. Left out, it reads as "espn". */
  mode?: "espn" | "best";
  /** Per day index: player id -> slot id, staged on that day */
  staged?: { [key: string]: { [key: string]: number } };
  /** The day the roster column describes; default today */
  view_day?: number | null;
}

/** A player staged to drop, gone from day `from` (an index into the week's days) on. */
export interface WeekLeave {
  from: number;
  id: number;
}

/**
 * A free agent previewed in place of a rostered player: one stretch of a stream lane's chain, or an
 * add (`from` the day a scheduled pickup lands, `until` the day the stretch ends, exclusive).
 */
export interface WeekIncoming {
  from?: number | null;
  /** The previewed player, as the week's source lists one */
  player: features.SourcePlayerIn;
  replaces: number;
  until?: number | null;
}

export interface TeamWeekResp {
  data: TeamWeekData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamWeekData {
  /** Every day's lineup, cells and totals */
  grid: features.WeekGrid;
  /** The week's players and games */
  source: features.WeekSource;
}

export interface TerminalFreeAgentsResp {
  data: Omit<features.TerminalReadFreeAgents, "ms"> | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalGamesResp {
  data: Omit<features.TerminalReadGames, "ms"> | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalLogResp {
  data: TerminalLog | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalLog {
  /** Newest first */
  entries: TerminalLogEntry[];
  /** false: ESPN's own list couldn't be read, so a move made in its app may be missing */
  espn_read: boolean;
  /** There are older ones since then */
  more: boolean;
  /** How far back it goes: 12/9 */
  since: string;
}

/** One change made to the roster or a lineup, or tried. */
export interface TerminalLogEntry {
  /** When, on the reader's clock: Tue 5:12P */
  at: string | null;
  /**
   * you, auto-lineup, late scratch, daily actions, scheduled pickup, stream lane, Dime or ESPN (its
   * own app)
   */
  by: string;
  /** The day it is for, when it wasn't made that day: Thu 12/24 */
  day: string | null;
  /** The same on every read: w812, p44, or ESPN's own for a move made there */
  id: string;
  moves: TerminalLogMove[];
  /** It was made: ESPN took it; false: it was refused, failed or never ran */
  ok: boolean;
  /**
   * Why it wasn't made, or what fell short: ESPN hadn't shown it yet, nobody was dropped, he was left
   * on the bench
   */
  why: string | null;
}

/** One player of a change: who starts or sits, or who came and went. */
export interface TerminalLogMove {
  action: "start" | "bench" | "shift" | "add" | "drop";
  /** A lineup move's: BE, UT, IR */
  from_slot: string | null;
  name: string;
  nba_id: number | null;
  to_slot: string | null;
  /** The planner's reason: no game today */
  why: string | null;
}

/**
 * `data`: who the macro names, or why it names nobody (`error`: no day to work on, a lineup that can't
 * be read, nobody who can be dropped).
 */
export interface TerminalMacroResp {
  data: Omit<features.MacroAnswer, "ms"> | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalMatchupResp {
  data: TerminalMatchup | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** The matchup, and what the service isn't told of it. */
export interface TerminalMatchup extends Omit<features.TerminalReadMatchup, "ms"> {
  /** How many seconds ago its scores were read */
  age: number;
  /** The chance you win the week, 0 to 1; none when it can't be told */
  chance: number | null;
}

export interface TerminalNewsResp {
  data: TerminalNews | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalNews {
  items: TerminalNewsItem[];
  /** Whose news; none for a roster's or the league's */
  player: TerminalNewsPlayer | null;
  verdict: TerminalVerdict | null;
}

export interface TerminalNewsItem {
  /** When it was published, on the reader's clock */
  at: string | null;
  /** One player's news only */
  body: string | null;
  headline: string;
  kind: string;
  players: TerminalNewsPlayer[];
  source: string;
  url: string | null;
}

export interface TerminalNewsPlayer {
  name: string;
  nba_id: number | null;
}

/** Whether a player plays his next game. */
export interface TerminalVerdict {
  /** When he is expected back: 12/28 */
  back: string | null;
  /** The game it is about: Wed 12/23 */
  day: string | null;
  /** When it last changed, on the reader's clock */
  since: string | null;
  /** Who decided it: the NBA injury report */
  source: string | null;
  why: string | null;
  /** out, doubtful, questionable, day to day, probable or available */
  word: string;
}

export interface TerminalPickupsResp {
  data: Omit<features.TerminalReadPickups, "ms"> | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A write the shell asks to plan. */
export interface TerminalPlanReq {
  /** The day the prompt is in, by index in the week; default today. A chip is planned on its own day */
  day?: number | null;
  op: OpAdd | OpAuto | OpOne | OpCancel | OpChip | OpMove | OpProtect | OpSwap;
  /** IANA time zone for tip times (America/Chicago); default ET */
  tz?: string | null;
}

/** Pick up a free agent, into an open spot or in place of one of your players. */
export interface OpAdd {
  /**
   * Scheduled for a day with a full lineup: he joins the bench. False: he starts over a starter with
   * no game, which the plan then says. A `cv` too old to show who sits leaves it out. Left out, it
   * reads as true.
   */
  bench?: boolean;
  /** Who leaves for him; null: an open spot */
  drop?: number | null;
  /** The free agent's ESPN player id */
  fa: number;
  kind: "add";
}

/** The best lineup, as the Week desk's autoslot plans it. */
export interface OpAuto {
  kind: "auto";
  /** Every day left in the week; false: the day alone */
  week?: boolean;
}

/** Start one of your players, bench him, drop him or put him on IR. */
export interface OpOne {
  kind: "start" | "bench" | "drop" | "ir";
  /** ESPN player id */
  p: number;
}

/** Call off a pickup scheduled for a later day. */
export interface OpCancel {
  kind: "cancel";
  /** The scheduled pickup's id */
  pickup: number;
}

/**
 * Send a move Dime proposed: an AI desk chip that moves players on ESPN (an add / drop, a pickup for a
 * later day, a day's lineup), planned on the chip's own day as the terminal's other writes are.
 */
export interface OpChip {
  /**
   * As an add's: a pickup for a day with a full lineup joins the bench. False: as Dime proposed it,
   * and the plan says who sits. A `cv` too old to show who sits leaves it out. Left out, it reads as
   * true.
   */
  bench?: boolean;
  kind: "chip";
  /** The chip's proposal_id */
  proposal: number;
}

/** Put one of your players in the open spot named, where `start` takes the first he can play. */
export interface OpMove {
  kind: "move";
  /** ESPN player id */
  p: number;
  /** The spot, as the roster shows it */
  slot: "PG" | "SG" | "SF" | "PF" | "C" | "G" | "F" | "SG/SF" | "G/F" | "PF/C" | "F/C" | "UT" | "BE" | "IR";
}

/**
 * The roster lock on one of your players: nothing drops him until it is lifted. ESPN has no part in
 * it.
 */
export interface OpProtect {
  kind: "protect" | "unprotect";
  /** ESPN player id */
  p: number;
}

/** Swap two of your players' slots. */
export interface OpSwap {
  /** ESPN player id */
  a: number;
  /** ESPN player id */
  b: number;
  kind: "swap";
}

/** `data`: the plan, kept for its send for 15 minutes. */
export interface TerminalPlanResp {
  data: TerminalPlanData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalPlanData {
  plan: KeptWritePlan | KeptLockPlan;
}

/** What a write does, as the shell prints it, kept for its send. */
export interface KeptWritePlan extends features.WritePlan {
  /** Names it to the send */
  id: number;
}

/** A roster lock's plan, kept for its send. */
export interface KeptLockPlan {
  /** Whom it is about */
  add: LockedPlayer;
  /** What protecting him calls off, a line each: the pickup of A Free Agent on Thu 12/24 */
  cancels: string[];
  /** Names it to the send */
  id: number;
  kind: "protect" | "unprotect";
  /** The fantasy team's name */
  team: string;
}

export interface LockedPlayer {
  team: string | null;
  who: features.TerminalPlayer;
}

export interface TerminalSentResp {
  data: TerminalSent | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** How a send went: made (`ok`), or not made and why. */
export interface TerminalSent {
  message: string;
  /** How long the send took, in milliseconds */
  ms: number;
  ok: boolean;
}

export interface TerminalRosterResp {
  data: Omit<features.TerminalReadRoster, "ms"> | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalTodayResp {
  data: TerminalToday | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalToday {
  /** Why no pickup is offered, when it is the league's adds */
  adds_blocked: string | null;
  /** Wed 12/23 */
  day: string | null;
  /** Bench players with a game today and no spot to play it in */
  idle: string[];
  moves: TerminalMove[];
  /** The free agents couldn't be read, so no pickup was looked for */
  no_pool: boolean;
}

/** One of today's moves, as the app words it, and the write that makes it. */
export interface TerminalMove {
  /** Why, its times on the reader's clock */
  detail: string | null;
  kind: "start" | "scratch" | "ir_in" | "ir_out" | "add" | "add_drop";
  /** Who he trades spots with (`swap`), or who is dropped for him (`add`) */
  other: TerminalMovePlayer | null;
  player: TerminalMovePlayer;
  /** Start Victor Wembanyama */
  title: string;
  /**
   * The terminal's command for it (`auto`: with today's other lineup moves); none when nothing can
   * make it yet
   */
  write: "start" | "bench" | "swap" | "add" | "ir" | "auto" | null;
}

export interface TerminalMovePlayer {
  espn_id: number;
  name: string;
  nba_id: number | null;
}

/**
 * `data`: the terminal's layout of the week (its days, both sides' totals, each player's cells), what
 * `ls` prints.
 */
export interface TerminalWeekResp {
  data: features.TeamWeek | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TerminalWhereResp {
  data: TerminalWhere | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Who in the league has a player. */
export interface TerminalWhere {
  /** The fantasy team that has him */
  holder: string | null;
  nba_team: string | null;
  place: "yours" | "taken" | "waivers" | "free";
  player: TerminalMovePlayer;
  /** On waivers: the day the claims are settled, Thu 12/24 */
  until: string | null;
}

/** Response containing Yahoo OAuth authorization URL. */
export interface YahooAuthUrlResponse {
  auth_url: string | null;
  data: unknown | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response containing user's Yahoo leagues. */
export interface YahooLeaguesResponse {
  data: unknown | null;
  error_code: string | null;
  leagues: YahooLeagueResponse[] | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Yahoo league information. */
export interface YahooLeagueResponse {
  league_id: string;
  league_key: string;
  name: string;
  num_teams: number;
  scoring_type: string;
  season: string;
}

/** Response containing teams in a Yahoo league. */
export interface YahooTeamsResponse {
  data: unknown | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  teams: YahooTeamResponse[] | null;
  timestamp: string | null;
}

/** Yahoo team information. */
export interface YahooTeamResponse {
  is_owned_by_current_login: boolean;
  name: string;
  team_id: string;
  team_key: string;
}

/** GET /v1/live/players/today */
export interface LivePlayersResp {
  data: LivePlayersData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LivePlayersData {
  game_date: string;
  live_age_ms: number | null;
  player_count: number;
  players: LivePlayerItem[];
}

/** One player's current box score from nba.live_player_stats. */
export interface LivePlayerItem {
  ast: number;
  blk: number;
  espn_id: number | null;
  fg3a: number;
  fg3m: number;
  fga: number;
  fgm: number;
  fpts: number;
  fta: number;
  ftm: number;
  game_clock: string | null;
  game_date: string;
  game_id: string;
  game_status: number;
  last_updated: string | null;
  min: number;
  on_court: boolean;
  period: number | null;
  player_id: number;
  player_name: string;
  pts: number;
  reb: number;
  stl: number;
  tov: number;
}

/** Response for GET /v1/ownership/trending. */
export interface OwnershipTrendingResp {
  data: OwnershipTrendingData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for ownership trending. */
export interface OwnershipTrendingData {
  /** Lookback period in days */
  days: number;
  /** Minimum ownership filter applied */
  min_ownership: number;
  /** Sort method used (velocity or change) */
  sort_by: string;
  /** Players with falling ownership */
  trending_down: TrendingPlayer[];
  /** Players with rising ownership */
  trending_up: TrendingPlayer[];
}

/** Player in trending list. */
export interface TrendingPlayer {
  /** Change in ownership percentage points */
  change: number;
  /** Current ownership percentage */
  current_ownership: number;
  /** NBA player ID */
  player_id: number;
  /** Player name */
  player_name: string;
  /** Ownership at start of period */
  previous_ownership: number;
  /** Team abbreviation */
  team: string | null;
  /** Relative change as percentage (change / previous * 100) */
  velocity: number;
}

/** One beacon: a page that was just opened, or how fast the pages before it were. */
export interface PagesSeen {
  /** the host of the page with the link that led here; null when there was none, or it was ours */
  came_from: string | null;
  /** two letters, as Vercel's edge says; null when it didn't */
  country: string | null;
  device: "phone" | "tablet" | "computer";
  /** null in a beacon that only has speeds */
  opened: "/" | "/home" | "/week" | "/draft" | "/draft/room" | "/draft/recap" | "/scout" | "/team" | "/ai" | "/developer" | "/account" | "/sign-in" | "/sign-up" | "/cv" | "/app/sign-in" | "/app/signed-in" | "/privacy" | "not found" | "/home?demo" | "/week?demo" | "/draft?demo" | "/draft/room?demo" | "/draft/recap?demo" | "/scout?demo" | "/team?demo" | "/ai?demo" | "/developer?demo" | "/account?demo" | null;
  /** at most 10: any more are dropped */
  speeds: PageSpeed[];
  /** signed out, looking at a league without an account, or signed in */
  who: "visitor" | "guest" | "user";
}

/** One of the web vitals (https://web.dev/articles/vitals) of one page. */
export interface PageSpeed {
  page: "/" | "/home" | "/week" | "/draft" | "/draft/room" | "/draft/recap" | "/scout" | "/team" | "/ai" | "/developer" | "/account" | "/sign-in" | "/sign-up" | "/cv" | "/app/sign-in" | "/app/signed-in" | "/privacy" | "not found" | "/home?demo" | "/week?demo" | "/draft?demo" | "/draft/room?demo" | "/draft/recap?demo" | "/scout?demo" | "/team?demo" | "/ai?demo" | "/developer?demo" | "/account?demo";
  /** in milliseconds; for `cls`, the share of the screen that moved times how far it did */
  value: number;
  vital: "ttfb" | "fcp" | "lcp" | "inp" | "cls";
}

/** Response for GET /v1/players. */
export interface PlayersListResp {
  data: PlayersListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for player list. */
export interface PlayersListData {
  /** Newest snapshot date in the selected season */
  as_of_date: string | null;
  /** Number of results returned */
  limit: number;
  /** Offset from start */
  offset: number;
  /** List of players */
  players: PlayerListItem[];
  /** Season actually served (may be the previous season before opening night) */
  season: string | null;
  /** Total number of players matching filters */
  total: number;
}

/** Individual player in the players list. */
export interface PlayerListItem {
  /** Average fantasy points per game */
  avg_fpts: number;
  /** ESPN player ID */
  espn_id: number | null;
  /** Games played this season */
  games_played: number;
  /** NBA player ID */
  id: number;
  /** Player name */
  name: string;
  /** Player position */
  position: string | null;
  /** Current fantasy ranking */
  rank: number | null;
  /** Team abbreviation */
  team: string | null;
}

/** Response for GET /v1/players/search. */
export interface PlayerSearchResp {
  data: PlayerSearchData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerSearchData {
  limit: number;
  offset: number;
  players: PlayerSearchItem[];
  query: string;
  total: number;
}

/** Minimal dimension-backed player identity for search results. */
export interface PlayerSearchItem {
  /** ESPN player ID, when mapped */
  espn_id: number | null;
  /** NBA player ID */
  id: number;
  name: string;
  /** UTC timestamp of the player identity row (RFC 3339) */
  player_updated_at: string;
  position: string | null;
  /** UTC timestamp of the joined profile snapshot, or null when no profile is stored (RFC 3339) */
  profile_updated_at: string | null;
  /** Team abbreviation from the player-profile snapshot; not a current-roster guarantee */
  team: string | null;
}

/** Response for GET /v1/players/season. */
export interface SeasonPlayersResp {
  data: SeasonPlayersData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface SeasonPlayersData {
  /** (YYYY-MM-DD) */
  as_of_date: string | null;
  players: SeasonPlayer[];
  season: string;
}

/** A player and his averages a game this season, fantasy points under the standard scoring. */
export interface SeasonPlayer {
  ast: number;
  blk: number;
  /** (YYYY-MM-DD) */
  expected_return: string | null;
  fg3m: number;
  fg_pct: number | null;
  fpts: number | null;
  ft_pct: number | null;
  gp: number;
  injury_status: string | null;
  min: number;
  name: string;
  nba_player_id: number;
  position: string | null;
  pts: number;
  reb: number;
  stl: number;
  team: string | null;
  tov: number;
}

export interface PlayerStatsResp {
  data: PlayerStats | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerStats {
  advanced_stats: AdvancedStatsData | null;
  avg_stats: AvgStats;
  game_logs: GameLog[];
  games_played: number;
  id: number;
  name: string;
  point_weights: { [key: string]: number };
  team: string;
  window: string;
  window_games: number;
}

/** Advanced stats from pipeline - always season-level. */
export interface AdvancedStatsData {
  ast_pct: number | null;
  ast_to_tov: number | null;
  def_rating: number | null;
  dreb_pct: number | null;
  net_rating: number | null;
  off_rating: number | null;
  oreb_pct: number | null;
  pace: number | null;
  pie: number | null;
  plus_minus: number | null;
  reb_pct: number | null;
  tov_pct: number | null;
  usg_pct: number | null;
}

export interface AvgStats {
  avg_assists: number;
  avg_blocks: number;
  avg_efg_pct: number;
  avg_fg3_pct: number;
  avg_fg3a: number;
  avg_fg3m: number;
  avg_fg_pct: number;
  avg_fga: number;
  avg_fgm: number;
  avg_fpts: number;
  avg_ft_pct: number;
  avg_ft_rate: number;
  avg_fta: number;
  avg_ftm: number;
  avg_minutes: number;
  avg_points: number;
  avg_rebounds: number;
  avg_steals: number;
  avg_three_rate: number;
  avg_ts_pct: number;
  avg_turnovers: number;
}

/** Individual game in a player's game log. */
export interface GameLog {
  /** Assists */
  ast: number;
  /** Blocks */
  blk: number;
  /** Game date (YYYY-MM-DD) */
  date: string;
  /** Three-pointers attempted */
  fg3a: number;
  /** Three-pointers made */
  fg3m: number;
  /** Field goals attempted */
  fga: number;
  /** Field goals made */
  fgm: number;
  /** Fantasy points scored */
  fpts: number;
  /** Free throws attempted */
  fta: number;
  /** Free throws made */
  ftm: number;
  /** NBA game ID when the stored schedule identifies a unique matchup */
  game_id: string | null;
  /** Whether this was a home game */
  home: boolean | null;
  /** Minutes played */
  min: number;
  /** The opponent's final score; null until the game is final or when the game is unknown */
  opp_score: number | null;
  /** Opponent team abbreviation */
  opponent: string | null;
  /** Points */
  pts: number;
  /** Rebounds */
  reb: number;
  /** Steals */
  stl: number;
  /** His team's final score; null until the game is final or when the game is unknown */
  team_score: number | null;
  /** Turnovers */
  tov: number;
}

/** Response for GET /v1/players/{id}/games. */
export interface PlayerGamesResp {
  data: PlayerGamesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for a player's game log. */
export interface PlayerGamesData {
  /** List of games */
  games: GameLog[];
  /** NBA player ID */
  player_id: number;
  /** Player name */
  player_name: string;
  /** Current team abbreviation */
  team: string | null;
  /** Number of games in response */
  total_games: number;
}

export interface NewsListResp {
  data: NewsListData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface NewsListData {
  items: NewsItemResp[];
}

export interface NewsItemResp {
  attribution: string | null;
  /** The blurb (a player's news only) */
  body: string | null;
  headline: string;
  kind: "injury" | "availability" | "lineup" | "transaction" | "performance" | "rumor" | "other";
  news_id: number;
  players: NewsPlayerRef[];
  /** The source's time, else when it was fetched (RFC 3339) */
  published_at: string | null;
  /** espn_injuries, espn_player_news, rotowire_rss or realgm_rss */
  source: string;
  /** NBA tricodes */
  teams: string[];
  url: string | null;
}

export interface NewsPlayerRef {
  name: string;
  /** NBA player id */
  player_id: number;
}

export interface PlayerOwnershipResp {
  data: PlayerOwnershipData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerOwnershipData {
  change: number | null;
  current_ownership: number;
  /**
   * His reading on every stored day since this season's opening night, oldest first, whatever `days`
   * is. A day without a reading is left out. Empty before opening night.
   */
  history: OwnershipDay[];
  prev_ownership: number | null;
  snapshot_date: string;
}

/** The share of ESPN leagues that rostered a player on one stored day. */
export interface OwnershipDay {
  /** (YYYY-MM-DD) */
  day: string;
  /** Percent of ESPN leagues that roster him, 0 to 100, to one decimal */
  pct: number;
}

export interface PlayerPercentilesResp {
  data: PercentileData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PercentileData {
  avg_assists: number;
  avg_blocks: number;
  avg_fg3_pct: number;
  avg_fg3m: number;
  avg_fg_pct: number;
  avg_fpts: number;
  avg_ft_pct: number;
  avg_minutes: number;
  avg_points: number;
  avg_rebounds: number;
  avg_steals: number;
  avg_turnovers: number;
}

/** Response for GET /v1/players/{player_id}/profile. */
export interface PlayerProfileResp {
  data: PlayerProfileData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Player identity plus its optional profile snapshot. */
export interface PlayerProfileData {
  /** UTC timestamp when the player identity was created (RFC 3339) */
  created_at: string;
  /** ESPN player ID, when mapped */
  espn_id: number | null;
  /** NBA player ID */
  id: number;
  name: string;
  /** Position from the player dimension */
  position: string | null;
  /** Biographical/profile snapshot; null until the profile pipeline has supplied one */
  profile: PlayerProfileDetails | null;
  /** UTC timestamp when the player identity was last updated (RFC 3339) */
  updated_at: string;
}

/** The optional ``nba.player_profiles`` row for a player identity. */
export interface PlayerProfileDetails {
  /** (YYYY-MM-DD) */
  birthdate: string | null;
  country: string | null;
  /** Overall draft pick */
  draft_number: number | null;
  draft_round: number | null;
  draft_year: number | null;
  first_name: string | null;
  from_year: number | null;
  /** NBA height text, for example "6-11" */
  height: string | null;
  height_inches: number | null;
  jersey_number: string | null;
  last_name: string | null;
  position: string | null;
  school: string | null;
  season_exp: number | null;
  /** Team abbreviation at profile refresh time; not a current-roster guarantee */
  team: string | null;
  to_year: number | null;
  /** UTC timestamp of this profile snapshot (RFC 3339) */
  updated_at: string;
  /** Weight in pounds */
  weight: number | null;
}

export interface PlayerProjectionResp {
  data: PlayerProjectionData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerProjectionData {
  /** (YYYY-MM-DD) */
  as_of_date: string;
  espn_id: number | null;
  name: string;
  /** NBA player ID */
  player_id: number;
  projected_gp: number | null;
  season: string;
  source: "espn";
  stats: ProjectionStats;
}

/** Per-game projections. Shooting rates use a 0–1 scale. */
export interface ProjectionStats {
  ast: number | null;
  blk: number | null;
  /** Projected 3PM / 3PA (0–1); null without positive attempts */
  fg3_pct: number | null;
  fg3a: number | null;
  fg3m: number | null;
  /** Projected FGM / FGA (0–1); null without positive attempts */
  fg_pct: number | null;
  fga: number | null;
  fgm: number | null;
  /** Projected FTM / FTA (0–1); null without positive attempts */
  ft_pct: number | null;
  fta: number | null;
  ftm: number | null;
  min: number | null;
  pts: number | null;
  reb: number | null;
  stl: number | null;
  tov: number | null;
}

export interface PlayerStatusResp {
  data: PlayerStatusData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface PlayerStatusData {
  expected_return: string | null;
  injury_detail: string | null;
  injury_type: string | null;
  report_age_days: number;
  report_date: string | null;
  status: string | null;
}

/** Response for GET /v1/players/{id}/trends. */
export interface PlayerTrendsResp {
  data: PlayerTrendsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for player trends. */
export interface PlayerTrendsData {
  /** Current fantasy ranking */
  current_rank: number | null;
  /** Ownership trend data */
  ownership: OwnershipTrend | null;
  /** NBA player ID */
  player_id: number;
  /** Player name */
  player_name: string;
  /** Current team abbreviation */
  team: string | null;
  /** Trend data for different periods (last_7_days, last_14_days, last_30_days) */
  trends: { [key: string]: TrendPeriod };
}

/** Ownership trend data. */
export interface OwnershipTrend {
  /** Change over last 7 days */
  change_7d: number;
  /** Current ownership percentage */
  current: number;
}

/** Stats for a trend period. */
export interface TrendPeriod {
  /** Date the rolling snapshot runs through */
  as_of_date: string | null;
  /** Average fantasy points per game */
  avg_fpts: number;
  /** Number of games in period */
  games: number;
}

export interface ESPNMarketResp {
  data: ESPNMarketData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ESPNMarketData {
  /** (YYYY-MM-DD) */
  as_of_date: string | null;
  limit: number;
  offset: number;
  players: ESPNMarketPlayer[];
  season: string;
  sort_by: "rank" | "adp" | "auction_value" | "auction_value_avg";
  source: "espn";
  total: number;
}

export interface ESPNMarketPlayer {
  /** Average pick in real ESPN drafts; lower is earlier */
  adp: number | null;
  /** ESPN editorial auction value */
  auction_value: number | null;
  /** Average auction price in real ESPN drafts */
  auction_value_avg: number | null;
  /** ESPN primary position: 1=PG, 2=SG, 3=SF, 4=PF, 5=C */
  default_position_id: number | null;
  /**
   * ESPN lineup slot IDs: 0=PG, 1=SG, 2=SF, 3=PF, 4=C, 5=G, 6=F, 11=UT; distinct from primary position
   * IDs
   */
  eligible_slot_ids: number[] | null;
  espn_id: number | null;
  /** ESPN status at snapshot time (ACTIVE, OUT, DAY_TO_DAY, etc.) */
  injury_status: string | null;
  name: string;
  /** ESPN STANDARD editorial draft rank; lower is better */
  overall_rank: number | null;
  /** NBA player ID */
  player_id: number;
}

export interface ESPNMarketMovementResp {
  data: ESPNMarketMovementData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ESPNMarketMovementData {
  direction: "up" | "down" | "both";
  /** (YYYY-MM-DD) */
  from_as_of_date: string | null;
  limit: number;
  metric: "rank" | "adp" | "auction_value" | "auction_value_avg";
  offset: number;
  players: ESPNMarketMovementPlayer[];
  season: string;
  source: "espn";
  /** (YYYY-MM-DD) */
  to_as_of_date: string | null;
  total: number;
}

export interface ESPNMarketMovementPlayer {
  /** Measurements in the resolved to snapshot; null when the player was absent */
  after: MarketMeasurements | null;
  /** Measurements in the resolved from snapshot; null when the player was absent */
  before: MarketMeasurements | null;
  changes: MarketChanges;
  espn_id: number | null;
  name: string;
  /** NBA player ID */
  player_id: number;
}

export interface MarketMeasurements {
  adp: number | null;
  auction_value: number | null;
  auction_value_avg: number | null;
  overall_rank: number | null;
}

export interface MarketChanges {
  /** Positive means the player improved to an earlier average draft position */
  adp: number | null;
  /** Positive means ESPN's editorial auction value increased */
  auction_value: number | null;
  /** Positive means the average ESPN auction price increased */
  auction_value_avg: number | null;
  /** Positive means the player improved to an earlier ESPN editorial rank */
  overall_rank: number | null;
}

export interface LiveRankingsResp {
  data: LiveRankingsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LiveRankingsData {
  /** The fantasy day of the board; null before the first one is stored (YYYY-MM-DD) */
  as_of: string | null;
  compared: LiveRankingsCompared;
  /** The day ESPN's ranks beside the board were read (YYYY-MM-DD) */
  espn_as_of: string | null;
  /** The name of the model that built the board */
  model: string | null;
  /** Every ranked player, in points-board order */
  players: LiveRankingsPlayer[];
  season: string;
}

/** The earlier boards the moves are measured against. */
export interface LiveRankingsCompared {
  /** The previous stored board, at most three days back; null when there is none (YYYY-MM-DD) */
  day: string | null;
  /** The newest board at least seven days back, at most ten; null when there is none (YYYY-MM-DD) */
  week: string | null;
}

export interface LiveRankingsPlayer {
  categories: LiveBoardPlace | null;
  /**
   * The day he is expected back: a note's when there is one, as his price goes by it, and ESPN's
   * otherwise. A day after the regular season means not this season. Null when nobody gives one, or he
   * carries no flag (YYYY-MM-DD)
   */
  expected_return: string | null;
  /** Games he is expected to play from the board's day to the end of the season */
  games: number | null;
  /** The availability flag the board was built with; null plays */
  injury_status: string | null;
  name: string;
  /** NBA player ID */
  player_id: number;
  points: LiveBoardPlace | null;
  position: string | null;
  /** Games played this season when the board was built */
  season_gp: number | null;
  /** Current NBA team abbreviation; null without a team on record */
  team: string | null;
}

/** One player's place on one board this morning. */
export interface LiveBoardPlace {
  /**
   * ESPN's own draft rank on `espn_as_of`: STANDARD beside the points board, ROTO beside the
   * categories board. Null when ESPN does not rank him.
   */
  espn_rank: number | null;
  /**
   * Places gained since the previous stored board (`compared.day`); positive is an improvement. Null
   * when there is no such board or he was not on it.
   */
  move_1d: number | null;
  /**
   * Places gained since the board of a week ago (`compared.week`); positive is an improvement. Null
   * when there is no such board or he was not on it.
   */
  move_7d: number | null;
  /** Rest-of-season rank on this board; 1 is best */
  rank: number;
  /**
   * The per-game number the board shows: fantasy points on the points board, the 9-cat index on the
   * categories board
   */
  value: number | null;
}

export interface LivePlayerRankResp {
  data: LivePlayerRankData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface LivePlayerRankData {
  /** The fantasy day of the newest board; null before the first one is stored (YYYY-MM-DD) */
  as_of: string | null;
  /**
   * Every day of the season a Court Vision board was stored, oldest first. A day here that `history`
   * has no Court Vision rank for is a day he was off the board, not a morning the board is missing.
   */
  board_days: string[];
  /** His place on the newest categories board; null when he is not on it */
  categories: LiveBoardPlace | null;
  compared: LiveRankingsCompared;
  espn: LivePlayerEspn;
  /**
   * Every day of the season ESPN's ranks were stored, oldest first; read beside `history` as
   * `board_days` is
   */
  espn_days: string[];
  games: number | null;
  /** His ranks on every stored day of the season he had one, oldest first */
  history: LiveRankDay[];
  injury_status: string | null;
  model: string | null;
  name: string;
  player_id: number;
  /** His place on the newest points board; null when he is not on it */
  points: LiveBoardPlace | null;
  position: string | null;
  season: string;
  season_gp: number | null;
  team: string | null;
}

export interface LivePlayerEspn {
  /** The day ESPN's ranks were last read (YYYY-MM-DD) */
  as_of: string | null;
  categories: EspnRankAge | null;
  points: EspnRankAge | null;
}

/** ESPN's rank for one player and how long it has stood. */
export interface EspnRankAge {
  rank: number;
  /**
   * True when the run reaches back to the first stored day, so the rank may be older than
   * `unchanged_since`
   */
  since_first_stored: boolean;
  /** The first stored day of the run of days ESPN has held this rank (YYYY-MM-DD) */
  unchanged_since: string;
}

/** One player's ranks on one stored day. */
export interface LiveRankDay {
  /** (YYYY-MM-DD) */
  as_of: string;
  categories: number | null;
  espn_categories: number | null;
  espn_points: number | null;
  points: number | null;
}

export interface ScheduleWeeksResp {
  data: ScheduleWeeksData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface ScheduleWeeksData {
  current_week: number | null;
  season: SeasonInfo;
  weeks: ScheduleWeek[];
}

/** The active season as the calendar sees it (frontend copy/phase come from here). */
export interface SeasonInfo {
  espn_year: number;
  key: string;
  label: string;
  phase: "preseason" | "regular" | "offseason";
  preseason_start: string | null;
  regular_season_end: string;
  regular_season_start: string;
  season_day: number | null;
  week_count: number;
}

export interface ScheduleWeek {
  end_date: string;
  game_span: number;
  start_date: string;
  week: number;
}

export interface SportsResp {
  data: SportTable[];
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface SportTable {
  flex_slot: string;
  key: "nba" | "nfl" | "mlb";
  league: string;
  lineup_period: "day" | "week";
  name: string;
  positions: string[];
  slots: SportSlot[];
  stats: SportStat[];
}

export interface SportSlot {
  id: number;
  kind: "start" | "bench" | "ir" | "other";
  name: string;
}

export interface SportStat {
  higher_is_better: boolean;
  is_rate: boolean;
  key: string;
  label: string;
}

/** Response for GET /v1/teams. */
export interface NBATeamsResp {
  data: NBATeamsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Every NBA team's season-to-date stats. */
export interface NBATeamsData {
  /** Season the stats are from; null when none are stored */
  season: string | null;
  /** One entry per team with games in that season, by abbreviation */
  teams: NBATeamStatsData[];
}

/** Season-to-date stats for an NBA team. */
export interface NBATeamStatsData {
  as_of_date: string;
  ast: number | null;
  blk: number | null;
  conference: string;
  def_rating: number | null;
  division: string;
  efg_pct: number | null;
  fg3_pct: number | null;
  fg_pct: number | null;
  ft_pct: number | null;
  gp: number | null;
  l: number | null;
  net_rating: number | null;
  off_rating: number | null;
  pace: number | null;
  pie: number | null;
  pts: number | null;
  reb: number | null;
  season: string;
  stl: number | null;
  team: string;
  team_name: string;
  tov: number | null;
  ts_pct: number | null;
  w: number | null;
  w_pct: number | null;
}

/** Response for GET /v1/teams/{team_abbrev}/lines. */
export interface TeamLinesResp {
  data: TeamLinesData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface TeamLinesData {
  players: TeamPlayerLines[];
  season: string;
  team: string;
}

/** A player's games for the team. The ones he had for another team are in that team's answer. */
export interface TeamPlayerLines {
  games: TeamGameLine[];
  name: string;
  nba_player_id: number;
  position: string | null;
}

/** What a player did in one game for the team. */
export interface TeamGameLine {
  ast: number;
  blk: number;
  /** (YYYY-MM-DD) */
  date: string;
  fg3m: number;
  fga: number;
  fgm: number;
  fpts: number;
  fta: number;
  ftm: number;
  min: number;
  pts: number;
  reb: number;
  stl: number;
  tov: number;
}

/** Response for GET /v1/teams/{abbrev}/live-game. */
export interface NBATeamLiveGameResp {
  data: NBATeamLiveGameData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Current, most recent, or upcoming game for an NBA team. */
export interface NBATeamLiveGameData {
  arena: string | null;
  away_periods: number[];
  away_score: number | null;
  away_team: string;
  away_top_performers: TopPerformer[];
  game_clock: string | null;
  game_date: string;
  game_id: string | null;
  home_periods: number[];
  home_score: number | null;
  home_team: string;
  home_top_performers: TopPerformer[];
  injured_players: InjuredPlayer[];
  is_today: boolean;
  is_upcoming: boolean;
  period: number | null;
  score_history: GameScoreSnapshot[];
  start_time_et: string | null;
  status: string;
}

/** Top performer in a game. */
export interface TopPerformer {
  ast: number;
  blk: number;
  fg3m: number;
  fga: number;
  fgm: number;
  min: number;
  name: string;
  player_id: number;
  pts: number;
  reb: number;
  stl: number;
}

/** Player with an injury status. */
export interface InjuredPlayer {
  expected_return: string | null;
  injury_type: string | null;
  name: string;
  player_id: number;
  status: string;
}

/** Response for GET /v1/teams/{abbrev}/roster. */
export interface NBATeamRosterResp {
  data: NBATeamRosterData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Roster data for an NBA team. */
export interface NBATeamRosterData {
  as_of_date: string;
  players: NBATeamRosterPlayer[];
  /** Season supplying the roster's last known team assignments and statistics */
  season: string | null;
  team: string;
  team_name: string;
}

/** Player on an NBA team roster with per-game averages. */
export interface NBATeamRosterPlayer {
  ast: number;
  blk: number;
  /**
   * The day he is expected back, while he is hurt: a note's when there is one, and ESPN's otherwise.
   * Null when nobody gives one (YYYY-MM-DD)
   */
  expected_return: string | null;
  fg3_pct: number | null;
  fg_pct: number | null;
  fpts: number;
  ft_pct: number | null;
  gp: number;
  injury_status: string | null;
  name: string;
  player_id: number;
  position: string | null;
  pts: number;
  reb: number;
  stl: number;
  tov: number;
}

/** Response for GET /v1/teams/{abbrev}/schedule. */
export interface TeamScheduleResp {
  data: TeamScheduleData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Response data for a team's schedule. */
export interface TeamScheduleData {
  /** Number of remaining scheduled games */
  remaining_games: number;
  /** List of games */
  schedule: ScheduleGame[];
  /** Team abbreviation */
  team: string;
  /** Full team name */
  team_name: string;
  /** Total games in response */
  total_games: number;
}

/** Individual game in a team's schedule. */
export interface ScheduleGame {
  /** Whether this game is a back-to-back */
  back_to_back: boolean;
  /** The NBA Cup final, which is in no team's record */
  cup_final: boolean;
  /** Game date (YYYY-MM-DD) */
  date: string;
  /** Whether this is a home game */
  home: boolean;
  /** Opponent team abbreviation */
  opponent: string;
  /** Opponent's defensive rating (points allowed per 100 possessions) */
  opponent_def_rating: number | null;
  /** Opponent's score (if game completed) */
  opponent_score: number | null;
  /** Game status: scheduled, in_progress, or final */
  status: string;
  /** Team's score (if game completed) */
  team_score: number | null;
}

/** Response for GET /v1/teams/{abbrev}/stats. */
export interface NBATeamStatsResp {
  data: NBATeamStatsData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** One beacon: the calls that finished since the last. */
export interface BrowserTimings {
  /** at most 100: any more are dropped */
  timings: BrowserTiming[];
}

/** What only the browser saw of one call. The page rounds each time to a tenth of a millisecond. */
export interface BrowserTiming {
  /** the call's own, from the `cv` entry of its Server-Timing header */
  key: string;
  /** as the browser names it (h2, h3); null when it doesn't say */
  protocol: string | null;
  /** the fetch starting to the request leaving, less setup: the browser's queue and any CORS preflight */
  queued_ms: number;
  /** what the `route` entry of that header says, as it is; left out when there is none */
  route?: string | null;
  /** DNS, TCP and TLS for a new connection; 0 on a reused one */
  setup_ms: number;
  /** the request leaving to the reply's last byte, less the api's own time: the trip both ways */
  transit_ms: number;
}

export interface SampleWeekResp {
  data: SampleWeekData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** What never changes about the sample. */
export interface SampleWeekData {
  breakouts: BreakoutCandidateResp[];
  past_weeks: PastWeek[];
  /** Each NBA team's games that week */
  schedules: { [key: string]: ScheduleGame[] };
  team_name: string;
}

export interface SampleBase {
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
}

export interface SentCancel {
  do: "cancel_pickup";
  id: number;
}

/** A stream lane started on the plan shown for it. Its id is its place in the list, from 1. */
export interface SentLane {
  do: "lane";
  /** Left out, it reads as "email". */
  notify?: "email" | "desk";
  /** The plan as `POST /week/sample/lane-plan` gave it */
  plan: { [key: string]: unknown };
  player: number;
}

/**
 * A day's lineup moves, [player id, slot id] each. They hold for the later days too, up to one with
 * moves of its own.
 */
export interface SentLineup {
  day: number;
  do: "lineup";
  /** [player id, slot id] pairs */
  moves: [number, number][];
}

/**
 * Several days' lineups, made in turn, soonest first: each as the moves that make it once those before
 * it are carried into its day.
 */
export interface SentLineups {
  days: SentDay[];
  do: "lineups";
}

/** A day's whole lineup, [player id, slot id] each. */
export interface SentDay {
  day: number;
  /** [player id, slot id] pairs */
  lineup: [number, number][];
}

/** A pickup scheduled for a later day. Its id is its place in the list, from 1. */
export interface SentPickup {
  add: number;
  claim_on_waivers?: boolean;
  day: number;
  do: "pickup";
  drop?: number | null;
  start_over_idle?: boolean;
}

/** The roster lock on a player, set or lifted. */
export interface SentProtect {
  do: "protect" | "unprotect";
  player: number;
}

/** An add, a drop or both. */
export interface SentRoster {
  add?: number | null;
  do: "roster";
  drop?: number | null;
}

export interface SentLaneStop {
  do: "stop_lane";
  id: number;
}

export interface SentLaneUpdate {
  do: "update_lane";
  id: number;
  notify?: "email" | "desk" | null;
  status?: "active" | "paused" | null;
}

/** One ask of the sample desk. `read` changes nothing: the sample never moves on its own. */
export interface SampleDeskReq {
  act?: ActAdd | ActAutoslot | ActClear | ActDrop | ActMove | ActReset | ActRow | ActRows | ActSent | ActUnmove | null;
  /** The `boards_id` the browser holds: the same boards aren't sent again */
  boards?: string | null;
  choices?: WeekChoices;
  /** The free agents the choices, the look and the open lanes name, as the searches gave them */
  free_agents?: WeekFreeAgent[];
  look?: WeekLook;
  /** Another matchup period than the one under way: a finished one, read-only, or a later one */
  period?: number | null;
  /**
   * How much of the week to read again: nothing (a press), tonight's box scores (live), today's lineup
   * too, or everything. Left out, it reads as "kept".
   */
  read?: "kept" | "live" | "lineup" | "all";
  /** Today's moves on screen */
  rows?: WeekRow[];
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** Whose sample week: any but basketball's is one week, to look at. Left out, it reads as "nba". */
  sport?: "nba" | "nfl" | "mlb";
}

export interface SampleDeskResp {
  data: SampleDeskData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** A real desk reads these from their own routes. */
export interface SampleDeskData {
  /**
   * Each day's lineup as ESPN holds it, for the writes; null when they are the ones the browser said
   * it holds
   */
  boards: (LineupState | null)[] | null;
  boards_id: string;
  /** Everything the desk draws, with the choices the press leaves */
  desk: Omit<features.DeskView, "ms">;
  lanes: StreamLaneListData;
  /** How old tonight's box scores were when read */
  live_age_ms: number | null;
  period: number;
  /** ESPN's day number for each day */
  periods: (number | null)[];
  pickups: ScheduledPickupListData;
  /** Why autoslot left today alone, if it couldn't be planned */
  plan_error: string | null;
  /** A game of either roster is on */
  playing: boolean;
  /** The protected players */
  protected: number[];
  /** When the week's scores were last read, epoch ms (each board has its own `fetched_at`) */
  read_at: number;
  /** The index of ESPN's today in the week */
  today_day: number | null;
}

/** The sample's free agents weighed against the week on the desk. */
export interface SampleMarketReq {
  /**
   * Everyone by what he adds to the week, or to `day`; one `player` against everyone he could replace;
   * or everyone who could take a roster `player`'s place. Left out, it reads as "week".
   */
  ask?: "week" | "day" | "drops" | "replace";
  choices?: WeekChoices;
  /** The one-day search's day */
  day?: number | null;
  /** The free agents the choices, the look and the open lanes name, as the searches gave them */
  free_agents?: WeekFreeAgent[];
  /** The day the add is scheduled for */
  from?: number | null;
  player?: number | null;
  /** The `pool_id` the browser holds: the same free agents aren't sent again */
  pool?: string | null;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** Whose sample week: any but basketball's is one week, to look at. Left out, it reads as "nba". */
  sport?: "nba" | "nfl" | "mlb";
}

export interface SampleLaneReq {
  /** The player whose spot to stream */
  player_id: number;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** Whose sample week: any but basketball's is one week, to look at. Left out, it reads as "nba". */
  sport?: "nba" | "nfl" | "mlb";
}

export interface SampleTerminalMacroReq {
  /** The day the prompt is in, by index in the week; default today */
  day?: number | null;
  /** How many `@fa` names; default 10 */
  n?: number | null;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** IANA time zone for tip times (America/Chicago); default ET */
  tz?: string | null;
}

/** A write the terminal asks to plan on the sample. The sample has no chips: Dime doesn't answer there. */
export interface SampleTerminalPlanReq {
  /** The day the prompt is in, by index in the week; default today. A chip is planned on its own day */
  day?: number | null;
  op: OpAdd | OpAuto | OpOne | OpCancel | OpMove | OpProtect | OpSwap;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** IANA time zone for tip times (America/Chicago); default ET */
  tz?: string | null;
}

export interface SampleTerminalPlanResp {
  data: SampleTerminalPlanData | null;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

export interface SampleTerminalPlanData {
  /** What the write does, as the shell prints it. It has no id: the sample keeps no plans */
  plan: features.WritePlan | LockPlan;
  /** What a `y` adds to `sent` */
  sent: SentCancel | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster;
}

/**
 * What the roster lock does, set on a player or lifted, as the shell prints it. The features service
 * has no part in it.
 */
export interface LockPlan {
  /** Whom it is about */
  add: LockedPlayer;
  /** What protecting him calls off, a line each: the pickup of A Free Agent on Thu 12/24 */
  cancels: string[];
  kind: "protect" | "unprotect";
  /** The fantasy team's name */
  team: string;
}

export interface SampleTerminalWeekReq {
  /** Also name the sample's free agents */
  market?: boolean;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  /** IANA time zone for tip times (America/Chicago); default ET */
  tz?: string | null;
}

/** One read of the sample team, with what each command takes. */
export interface SampleReadReq {
  day?: number | null;
  n?: number | null;
  pos?: string | null;
  /** What was sent in the demo so far, oldest first */
  sent?: (SentCancel | SentLane | SentLineup | SentLineups | SentPickup | SentProtect | SentRoster | SentLaneStop | SentLaneUpdate)[];
  status?: "waivers" | "free" | null;
  them?: boolean;
  tz?: string | null;
  when?: string | null;
}

/** `data`: what the command's own route answers. */
export interface SampleReadResp {
  data: Omit<features.TerminalReadFreeAgents, "ms"> | Omit<features.TerminalReadRoster, "ms"> | Omit<features.TerminalReadGames, "ms"> | Omit<features.TerminalReadPickups, "ms"> | TerminalMatchup | TerminalToday;
  error_code: string | null;
  message: string;
  status: ApiStatus;
  timestamp: string | null;
}

/** Every type by the name the API gives it. */
export interface components {
  schemas: {
    "BreakoutResp": BreakoutResp;
    "BreakoutData": BreakoutData;
    "BreakoutCandidateResp": BreakoutCandidateResp;
    "BreakoutBeneficiary": BreakoutBeneficiary;
    "BreakoutInjuredPlayer": BreakoutInjuredPlayer;
    "BreakoutSignals": BreakoutSignals;
    "ApiStatus": ApiStatus;
    "AppKeyReq": AppKeyReq;
    "AppKeyResp": AppKeyResp;
    "AppKey": AppKey;
    "CvLoginStartReq": CvLoginStartReq;
    "CvLoginStartResp": CvLoginStartResp;
    "CvLoginStarted": CvLoginStarted;
    "CvLoginClaimReq": CvLoginClaimReq;
    "CvLoginClaimResp": CvLoginClaimResp;
    "CvLoginClaim": CvLoginClaim;
    "GamesOnDateResp": GamesOnDateResp;
    "GamesOnDateData": GamesOnDateData;
    "GameInfo": GameInfo;
    "GameDetailResp": GameDetailResp;
    "GameDetailData": GameDetailData;
    "GameLine": GameLine;
    "GameScoreSnapshot": GameScoreSnapshot;
    "GamePlaysResp": GamePlaysResp;
    "GamePlaysData": GamePlaysData;
    "GamePlay": GamePlay;
    "GuestStartReq": GuestStartReq;
    "GuestStartResp": GuestStartResp;
    "GuestStarted": GuestStarted;
    "GuestLeagueResp": GuestLeagueResp;
    "GuestLeague": GuestLeague;
    "GuestLeagueTeam": GuestLeagueTeam;
    "AiAsksResp": AiAsksResp;
    "AiAsksData": AiAsksData;
    "AiAskView": AiAskView;
    "AiAskMove": AiAskMove;
    "AiAskResp": AiAskResp;
    "AiAskApprovalReq": AiAskApprovalReq;
    "AiAutopilotReq": AiAutopilotReq;
    "AiAutopilotResp": AiAutopilotResp;
    "AiAutopilotTeam": AiAutopilotTeam;
    "AiCheckinSlot": AiCheckinSlot;
    "AiAutomationRow": AiAutomationRow;
    "AiLevelOption": AiLevelOption;
    "AiCheckinsResp": AiCheckinsResp;
    "AiCheckinsData": AiCheckinsData;
    "AiActing": AiActing;
    "AiActingPolicy": AiActingPolicy;
    "AiCheckinSummary": AiCheckinSummary;
    "AiCheckinEvent": AiCheckinEvent;
    "AiFeatures": AiFeatures;
    "AiCheckinRunReq": AiCheckinRunReq;
    "AiCheckinResp": AiCheckinResp;
    "AiConversationListResp": AiConversationListResp;
    "AiConversationSummary": AiConversationSummary;
    "AiConversationCreateReq": AiConversationCreateReq;
    "AiConversationResp": AiConversationResp;
    "AiConversationDetail": AiConversationDetail;
    "AiTurnView": AiTurnView;
    "AiBlockPart": AiBlockPart;
    "AiAskBlock": AiAskBlock;
    "AiChart": AiChart;
    "AiChartSeries": AiChartSeries;
    "AiChartAxis": AiChartAxis;
    "AiDecisionBlock": AiDecisionBlock;
    "AiDecisionAction": AiDecisionAction;
    "AiPlace": AiPlace;
    "AiProposal": AiProposal;
    "AiProposalPlayer": AiProposalPlayer;
    "AiLaneAction": AiLaneAction;
    "AiLaneDay": AiLaneDay;
    "AiProposalMove": AiProposalMove;
    "MoveRole": MoveRole;
    "AiCancelPickupAction": AiCancelPickupAction;
    "AiPickupStart": AiPickupStart;
    "AiSteerAction": AiSteerAction;
    "AiHoldCleared": AiHoldCleared;
    "AiHoldChange": AiHoldChange;
    "AiTable": AiTable;
    "AiTableColumn": AiTableColumn;
    "AiTextPart": AiTextPart;
    "AiPendingTurn": AiPendingTurn;
    "BaseResponse": BaseResponse;
    "AiTurnReq": AiTurnReq;
    "AiTurnStatus": AiTurnStatus;
    "AiTurnText": AiTurnText;
    "AiTurnError": AiTurnError;
    "AiTurnDone": AiTurnDone;
    "AiTurnSpend": AiTurnSpend;
    "AiDecisionVerdictReq": AiDecisionVerdictReq;
    "AiDecisionVerdictResp": AiDecisionVerdictResp;
    "AiDecisionVerdictData": AiDecisionVerdictData;
    "AiNoteListResp": AiNoteListResp;
    "AiNote": AiNote;
    "AiNoteCreateReq": AiNoteCreateReq;
    "AiNoteResp": AiNoteResp;
    "AiNoteEditReq": AiNoteEditReq;
    "AiProposalResp": AiProposalResp;
    "AiProposalCheckData": AiProposalCheckData;
    "AiProposalChip": AiProposalChip;
    "AiProposalDismissResp": AiProposalDismissResp;
    "AiSettingsResp": AiSettingsResp;
    "AiSettingsReq": AiSettingsReq;
    "AiTimelineResp": AiTimelineResp;
    "AiTimelineData": AiTimelineData;
    "AiTimelineCheckin": AiTimelineCheckin;
    "AiTimelineCall": AiTimelineCall;
    "MoveOutcome": MoveOutcome;
    "MoveOutcomePlayer": MoveOutcomePlayer;
    "MoveForecast": MoveForecast;
    "MoveWindows": MoveWindows;
    "AiTurnCommentReq": AiTurnCommentReq;
    "AiTurnCommentResp": AiTurnCommentResp;
    "AiTurnCommentData": AiTurnCommentData;
    "AiFeedbackReq": AiFeedbackReq;
    "AiTurnFeedbackResp": AiTurnFeedbackResp;
    "AiTurnFeedbackData": AiTurnFeedbackData;
    "AiUsageResp": AiUsageResp;
    "AiUsageData": AiUsageData;
    "ApiKeyListResp": ApiKeyListResp;
    "ApiKeyListItem": ApiKeyListItem;
    "CreateApiKeyRequest": CreateApiKeyRequest;
    "CreateApiKeyResp": CreateApiKeyResp;
    "CreateApiKeyData": CreateApiKeyData;
    "RevokeApiKeyResp": RevokeApiKeyResp;
    "AppMapUploadResp": AppMapUploadResp;
    "AppMapUploadData": AppMapUploadData;
    "AppMapStats": AppMapStats;
    "AppMapSignInResp": AppMapSignInResp;
    "AppMapSignInData": AppMapSignInData;
    "AppMeResp": AppMeResp;
    "AppMe": AppMe;
    "AppPhonesResp": AppPhonesResp;
    "AppPhone": AppPhone;
    "AppSignInReq": AppSignInReq;
    "AppSignInAllowedResp": AppSignInAllowedResp;
    "AppSignInAllowed": AppSignInAllowed;
    "ProviderConnectionListResp": ProviderConnectionListResp;
    "ProviderConnectionInfo": ProviderConnectionInfo;
    "FantasyProvider": FantasyProvider;
    "ConnectionTeamInfo": ConnectionTeamInfo;
    "EspnConnectReq": EspnConnectReq;
    "ProviderConnectionResp": ProviderConnectionResp;
    "ProviderConnectionDeleteResp": ProviderConnectionDeleteResp;
    "ProviderConnectionDeleteData": ProviderConnectionDeleteData;
    "EspnAccountTeamsResp": EspnAccountTeamsResp;
    "EspnAccountTeam": EspnAccountTeam;
    "CvLoginWaitingResp": CvLoginWaitingResp;
    "CvLoginWaiting": CvLoginWaiting;
    "CvMeResp": CvMeResp;
    "CvMe": CvMe;
    "CvTerminalsResp": CvTerminalsResp;
    "CvTerminal": CvTerminal;
    "DraftSessionListResponse": DraftSessionListResponse;
    "DraftSessionResp": DraftSessionResp;
    "DraftKeeper-Output": DraftKeeperOutput;
    "DraftPickResp": DraftPickResp;
    "DraftSessionCreate": DraftSessionCreate;
    "DraftKeeper-Input": DraftKeeperInput;
    "DraftSessionResponse": DraftSessionResponse;
    "DraftSessionDeleteResponse": DraftSessionDeleteResponse;
    "DraftSessionUpdate": DraftSessionUpdate;
    "DraftBoardResp": DraftBoardResp;
    "DraftBoardRow": DraftBoardRow;
    "DraftBoardMeta": DraftBoardMeta;
    "CategoryDefResp": CategoryDefResp;
    "CategoryNeedResp": CategoryNeedResp;
    "DraftCongestionResp": DraftCongestionResp;
    "DraftStackResp": DraftStackResp;
    "DraftInSeasonResp": DraftInSeasonResp;
    "DraftLineupResp": DraftLineupResp;
    "DraftCapResp": DraftCapResp;
    "DraftOpenSlotResp": DraftOpenSlotResp;
    "DraftedPlayer": DraftedPlayer;
    "DraftSeatResp": DraftSeatResp;
    "DraftLiveRanksResp": DraftLiveRanksResp;
    "DraftPlayoffsResp": DraftPlayoffsResp;
    "DraftRecommendation": DraftRecommendation;
    "RecommendationComponent": RecommendationComponent;
    "DraftRosterEntry": DraftRosterEntry;
    "DimeDraftRoomResp": DimeDraftRoomResp;
    "DimeDraftRoom": DimeDraftRoom;
    "DimeDraftNote": DimeDraftNote;
    "DimeDraftFacts": DimeDraftFacts;
    "DimeDraftPick": DimeDraftPick;
    "DimeDraftTook": DimeDraftTook;
    "DimeDraftSeat": DimeDraftSeat;
    "DimeDraftRoomReq": DimeDraftRoomReq;
    "DimeDraftChatReq": DimeDraftChatReq;
    "DimeDraftNoteReq": DimeDraftNoteReq;
    "DimeDraftNoteResp": DimeDraftNoteResp;
    "DimeDraftSeatReq": DimeDraftSeatReq;
    "DraftImportResponse": DraftImportResponse;
    "DraftImportResp": DraftImportResp;
    "DraftSyncConflict": DraftSyncConflict;
    "MockAdvanceRequest": MockAdvanceRequest;
    "MockAdvanceResponse": MockAdvanceResponse;
    "MockAdvanceResp": MockAdvanceResp;
    "DraftPickCreate": DraftPickCreate;
    "DraftPickResponse": DraftPickResponse;
    "DraftPickDeleteResponse": DraftPickDeleteResponse;
    "DraftRecapResp": DraftRecapResp;
    "RecapPickResp": RecapPickResp;
    "RecapMeta": RecapMeta;
    "RecapSeatResp": RecapSeatResp;
    "RecapStandingResp": RecapStandingResp;
    "RecapCategoryLine": RecapCategoryLine;
    "RecapH2HCell": RecapH2HCell;
    "DraftInitSyncRequest": DraftInitSyncRequest;
    "DraftInitSyncResponse": DraftInitSyncResponse;
    "DraftInitSyncResp": DraftInitSyncResp;
    "DraftLeagueAdoption": DraftLeagueAdoption;
    "GuestForgetResp": GuestForgetResp;
    "AiBillResp": AiBillResp;
    "AiBill": AiBill;
    "AiBillDay": AiBillDay;
    "AiBillKey": AiBillKey;
    "AiBillMonth": AiBillMonth;
    "AiBillState": AiBillState;
    "AiCapReq": AiCapReq;
    "AiCapLine": AiCapLine;
    "AiCapResp": AiCapResp;
    "AiCapData": AiCapData;
    "AiSpendResp": AiSpendResp;
    "AiSpendReport": AiSpendReport;
    "AiSpendApp": AiSpendApp;
    "AiSpendLine": AiSpendLine;
    "AiLine": AiLine;
    "AiSpendRow": AiSpendRow;
    "AiFeature": AiFeature;
    "AiSpendTeam": AiSpendTeam;
    "AiUsageRow": AiUsageRow;
    "AiSpendUser": AiSpendUser;
    "AiUserLine": AiUserLine;
    "AnalystReadReq": AnalystReadReq;
    "AnalystItem": AnalystItem;
    "AnalystTeammate": AnalystTeammate;
    "AnalystReadResp": AnalystReadResp;
    "AnalystReadData": AnalystReadData;
    "AnalystOutcome": AnalystOutcome;
    "AnalystProposal": AnalystProposal;
    "AnalystConfidence": AnalystConfidence;
    "AnalystDecision": AnalystDecision;
    "AnalystNoteKind": AnalystNoteKind;
    "AnalystUsage": AnalystUsage;
    "AnalystSpendResp": AnalystSpendResp;
    "AnalystSpendData": AnalystSpendData;
    "DailyActionsRunReq": DailyActionsRunReq;
    "DailyActionsRunResp": DailyActionsRunResp;
    "DailyActionsRunData": DailyActionsRunData;
    "DailyActionsAdd": DailyActionsAdd;
    "DailyActionPlayer": DailyActionPlayer;
    "LineupMoveResult": LineupMoveResult;
    "DailyActionsOutcome": DailyActionsOutcome;
    "LineupEvaluateReq": LineupEvaluateReq;
    "LineupEvaluationResp": LineupEvaluationResp;
    "LineupEvaluationData": LineupEvaluationData;
    "EvaluationOutcome": EvaluationOutcome;
    "LineupUnfilled": LineupUnfilled;
    "MatchupResp": MatchupResp;
    "MatchupData": MatchupData;
    "CategoryComparison": CategoryComparison;
    "CategoryScoreItem": CategoryScoreItem;
    "MatchupLimit": MatchupLimit;
    "StatUse": StatUse;
    "MatchupMinimum": MatchupMinimum;
    "MatchupTeamResp": MatchupTeamResp;
    "CategoryTeamScore": CategoryTeamScore;
    "MatchupPlayerResp": MatchupPlayerResp;
    "MatchupScoreHistoryResp": MatchupScoreHistoryResp;
    "MatchupScoreHistory": MatchupScoreHistory;
    "DailyScorePoint": DailyScorePoint;
    "LiveMatchupResp": LiveMatchupResp;
    "LiveMatchupData": LiveMatchupData;
    "LiveMatchupTeam": LiveMatchupTeam;
    "LiveMatchupPlayer": LiveMatchupPlayer;
    "PlayerLiveStats": PlayerLiveStats;
    "PastWeeksResp": PastWeeksResp;
    "PastWeeksData": PastWeeksData;
    "PastWeek": PastWeek;
    "WeekFinal": WeekFinal;
    "SeasonSummaryResp": SeasonSummaryResp;
    "SeasonSummaryData": SeasonSummaryData;
    "WeekResult": WeekResult;
    "UpcomingWeeksResp": UpcomingWeeksResp;
    "UpcomingWeeksData": UpcomingWeeksData;
    "UpcomingWeek": UpcomingWeek;
    "WeeklyMatchupResp": WeeklyMatchupResp;
    "WeeklyMatchupData": WeeklyMatchupData;
    "DailyMatchupData": DailyMatchupData;
    "DailyMatchupTeam": DailyMatchupTeam;
    "DailyMatchupPlayerStats": DailyMatchupPlayerStats;
    "DailyMatchupFuturePlayer": DailyMatchupFuturePlayer;
    "NotificationPreferenceResponse": NotificationPreferenceResponse;
    "NotificationPreferenceResp": NotificationPreferenceResp;
    "NotificationPreferenceReq": NotificationPreferenceReq;
    "PushStateResponse": PushStateResponse;
    "PushStateResp": PushStateResp;
    "PushDeviceResp": PushDeviceResp;
    "PushDeviceReq": PushDeviceReq;
    "PushEndpointReq": PushEndpointReq;
    "PushTestReq": PushTestReq;
    "PushTestResponse": PushTestResponse;
    "PushTestResp": PushTestResp;
    "NotificationTeamPreferenceListResponse": NotificationTeamPreferenceListResponse;
    "NotificationTeamPreferenceResp": NotificationTeamPreferenceResp;
    "NotificationTeamPreferenceReq": NotificationTeamPreferenceReq;
    "NotificationTeamPreferenceSingleResponse": NotificationTeamPreferenceSingleResponse;
    "RankingsResp": RankingsResp;
    "RankingsPlayer": RankingsPlayer;
    "RankingsMeta": RankingsMeta;
    "RankingsScoring": RankingsScoring;
    "TeamGetResp": TeamGetResp;
    "TeamResponse": TeamResponse;
    "ProviderCapabilitiesResp": ProviderCapabilitiesResp;
    "LeagueSummary": LeagueSummary;
    "LeagueInfoPublic": LeagueInfoPublic;
    "TeamAddReq": TeamAddReq;
    "LeagueInfoWrite": LeagueInfoWrite;
    "TeamAddResp": TeamAddResp;
    "TeamsOverviewResp": TeamsOverviewResp;
    "TeamsOverviewData": TeamsOverviewData;
    "TeamOverview": TeamOverview;
    "OverviewAutomation": OverviewAutomation;
    "OverviewError": OverviewError;
    "OverviewItem": OverviewItem;
    "DailyAction": DailyAction;
    "DailyActionTransaction": DailyActionTransaction;
    "StreamerPlayerResp": StreamerPlayerResp;
    "OverviewMatchup": OverviewMatchup;
    "OverviewCategories": OverviewCategories;
    "OverviewNext": OverviewNext;
    "OverviewSeason": OverviewSeason;
    "OverviewTonight": OverviewTonight;
    "OverviewSeat": OverviewSeat;
    "OverviewDay": OverviewDay;
    "TeamRemoveResp": TeamRemoveResp;
    "TeamUpdateReq": TeamUpdateReq;
    "TeamUpdateResp": TeamUpdateResp;
    "DailyActionsResp": DailyActionsResp;
    "DailyActionsData": DailyActionsData;
    "LineupState": LineupState;
    "AcquisitionState": AcquisitionState;
    "LineupLimit": LineupLimit;
    "LineupPlayer": LineupPlayer;
    "LineupSlotDef": LineupSlotDef;
    "TeamActivityResp": TeamActivityResp;
    "TeamActivityData": TeamActivityData;
    "ActivityEntry": ActivityEntry;
    "ActivityCheckin": ActivityCheckin;
    "ActivityEmail": ActivityEmail;
    "ActivityEspn": ActivityEspn;
    "ActivityMove": ActivityMove;
    "StreamLaneEvent": StreamLaneEvent;
    "LanePlayer": LanePlayer;
    "ScheduledPickup": ScheduledPickup;
    "ScheduledPickupPlayer": ScheduledPickupPlayer;
    "ActivityWrite": ActivityWrite;
    "TeamAvailabilityResp": TeamAvailabilityResp;
    "TeamAvailabilityData": TeamAvailabilityData;
    "Verdict": Verdict;
    "WeekDeskReq": WeekDeskReq;
    "ActAdd": ActAdd;
    "WeekAdd": WeekAdd;
    "ActAutoslot": ActAutoslot;
    "ActClear": ActClear;
    "ActDrop": ActDrop;
    "ActMove": ActMove;
    "ActReset": ActReset;
    "ActRow": ActRow;
    "ActRows": ActRows;
    "ActSent": ActSent;
    "ActUnmove": ActUnmove;
    "WeekChoices": WeekChoices;
    "WeekFreeAgent": WeekFreeAgent;
    "WeekLook": WeekLook;
    "WeekRow": WeekRow;
    "WeekRowMove": WeekRowMove;
    "WeekRowAdd": WeekRowAdd;
    "WeekRowPickup": WeekRowPickup;
    "WeekDeskResp": WeekDeskResp;
    "WeekDeskData": WeekDeskData;
    "WeekDeskMarketReq": WeekDeskMarketReq;
    "WeekDeskMarketResp": WeekDeskMarketResp;
    "WeekDeskMarketData": WeekDeskMarketData;
    "TeamHoldsResp": TeamHoldsResp;
    "TeamHoldsData": TeamHoldsData;
    "TeamHold": TeamHold;
    "TeamHoldPlayer": TeamHoldPlayer;
    "ApplyHoldsReq": ApplyHoldsReq;
    "LeagueGetResp": LeagueGetResp;
    "LeagueDetail": LeagueDetail;
    "LeagueDraftSettings": LeagueDraftSettings;
    "MatchupPeriods": MatchupPeriods;
    "LeagueMoveReq": LeagueMoveReq;
    "LeagueMoveTestResp": LeagueMoveTestResp;
    "LeagueMoveTestData": LeagueMoveTestData;
    "MoveMatchup": MoveMatchup;
    "MatchupView": MatchupView;
    "MoveSummary": MoveSummary;
    "MovePlayer": MovePlayer;
    "SideChange": SideChange;
    "SideNumbers": SideNumbers;
    "LeagueProjectionResp": LeagueProjectionResp;
    "LeagueProjectionData": LeagueProjectionData;
    "LeagueBenchmarks": LeagueBenchmarks;
    "Benchmark": Benchmark;
    "MatchupBenchmark": MatchupBenchmark;
    "TeamScore": TeamScore;
    "TeamProjection": TeamProjection;
    "StreamingLineResp": StreamingLineResp;
    "StreamingLineData": StreamingLineData;
    "MatchupStreamingLine": MatchupStreamingLine;
    "LineLane": LineLane;
    "LineSpot": LineSpot;
    "LinePlayerValue": LinePlayerValue;
    "LeagueSyncResp": LeagueSyncResp;
    "LeagueTradesResp": LeagueTradesResp;
    "LeagueTradesData": LeagueTradesData;
    "FreeAgentMove": FreeAgentMove;
    "PartnerFreeAgentMove": PartnerFreeAgentMove;
    "FoundTrade": FoundTrade;
    "TradeWindow": TradeWindow;
    "LeagueValuesResp": LeagueValuesResp;
    "LeagueValuesData": LeagueValuesData;
    "TierEdge": TierEdge;
    "TierBenchmark": TierBenchmark;
    "PlayerWindowValue": PlayerWindowValue;
    "LeagueTrack": LeagueTrack;
    "ValueWindow": ValueWindow;
    "LineupStateResp": LineupStateResp;
    "LineupSnapshotListResp": LineupSnapshotListResp;
    "LineupSnapshotListData": LineupSnapshotListData;
    "LineupSnapshot": LineupSnapshot;
    "LineupSnapshotPlayer": LineupSnapshotPlayer;
    "LineupSnapshotResp": LineupSnapshotResp;
    "ApplyLineupMovesReq": ApplyLineupMovesReq;
    "LineupMoveReq": LineupMoveReq;
    "ApplyLineupMovesResp": ApplyLineupMovesResp;
    "ApplyLineupMovesData": ApplyLineupMovesData;
    "LineupPlanResp": LineupPlanResp;
    "LineupPlanData": LineupPlanData;
    "SendLineupsReq": SendLineupsReq;
    "LineupDayReq": LineupDayReq;
    "LineupSlotReq": LineupSlotReq;
    "SendLineupsResp": SendLineupsResp;
    "SendLineupsData": SendLineupsData;
    "DaySent": DaySent;
    "DayRefusal": DayRefusal;
    "MoveOutcomeListResp": MoveOutcomeListResp;
    "MoveOutcomeListData": MoveOutcomeListData;
    "MoveSourceSummary": MoveSourceSummary;
    "ScheduledPickupListResp": ScheduledPickupListResp;
    "ScheduledPickupListData": ScheduledPickupListData;
    "SchedulePickupReq": SchedulePickupReq;
    "ScheduledPickupResp": ScheduledPickupResp;
    "PlayerLinesResp": PlayerLinesResp;
    "PlayerLinesData": PlayerLinesData;
    "PlayerLine": PlayerLine;
    "RosterProtectionsResp": RosterProtectionsResp;
    "RosterProtectionsData": RosterProtectionsData;
    "ProtectionCancelled": ProtectionCancelled;
    "ProtectedPlayer": ProtectedPlayer;
    "RosterTransactionReq": RosterTransactionReq;
    "RosterTransactionResp": RosterTransactionResp;
    "RosterTransactionData": RosterTransactionData;
    "RosterTransactionPlayer": RosterTransactionPlayer;
    "StreamLaneListResp": StreamLaneListResp;
    "StreamLaneListData": StreamLaneListData;
    "StreamLane": StreamLane;
    "LaneProjection": LaneProjection;
    "LaneProjectionDay": LaneProjectionDay;
    "StreamLaneStartReq": StreamLaneStartReq;
    "StreamLaneResp": StreamLaneResp;
    "StreamLanePlanReq": StreamLanePlanReq;
    "StreamLanePlanResp": StreamLanePlanResp;
    "StreamLanePlan": StreamLanePlan;
    "StreamLanePlanOther": StreamLanePlanOther;
    "StreamLaneUpdateReq": StreamLaneUpdateReq;
    "StreamerFindReq": StreamerFindReq;
    "StreamerMode": StreamerMode;
    "StreamerResp": StreamerResp;
    "StreamerData": StreamerData;
    "WeekAsk": WeekAsk;
    "WeekLeave": WeekLeave;
    "WeekIncoming": WeekIncoming;
    "TeamWeekResp": TeamWeekResp;
    "TeamWeekData": TeamWeekData;
    "TerminalFreeAgentsResp": TerminalFreeAgentsResp;
    "TerminalGamesResp": TerminalGamesResp;
    "TerminalLogResp": TerminalLogResp;
    "TerminalLog": TerminalLog;
    "TerminalLogEntry": TerminalLogEntry;
    "TerminalLogMove": TerminalLogMove;
    "TerminalMacroResp": TerminalMacroResp;
    "TerminalMatchupResp": TerminalMatchupResp;
    "TerminalMatchup": TerminalMatchup;
    "TerminalNewsResp": TerminalNewsResp;
    "TerminalNews": TerminalNews;
    "TerminalNewsItem": TerminalNewsItem;
    "TerminalNewsPlayer": TerminalNewsPlayer;
    "TerminalVerdict": TerminalVerdict;
    "TerminalPickupsResp": TerminalPickupsResp;
    "TerminalPlanReq": TerminalPlanReq;
    "OpAdd": OpAdd;
    "OpAuto": OpAuto;
    "OpOne": OpOne;
    "OpCancel": OpCancel;
    "OpChip": OpChip;
    "OpMove": OpMove;
    "OpProtect": OpProtect;
    "OpSwap": OpSwap;
    "TerminalPlanResp": TerminalPlanResp;
    "TerminalPlanData": TerminalPlanData;
    "KeptWritePlan": KeptWritePlan;
    "KeptLockPlan": KeptLockPlan;
    "LockedPlayer": LockedPlayer;
    "TerminalSentResp": TerminalSentResp;
    "TerminalSent": TerminalSent;
    "TerminalRosterResp": TerminalRosterResp;
    "TerminalTodayResp": TerminalTodayResp;
    "TerminalToday": TerminalToday;
    "TerminalMove": TerminalMove;
    "TerminalMovePlayer": TerminalMovePlayer;
    "TerminalWeekResp": TerminalWeekResp;
    "TerminalWhereResp": TerminalWhereResp;
    "TerminalWhere": TerminalWhere;
    "YahooAuthUrlResponse": YahooAuthUrlResponse;
    "YahooLeaguesResponse": YahooLeaguesResponse;
    "YahooLeagueResponse": YahooLeagueResponse;
    "YahooTeamsResponse": YahooTeamsResponse;
    "YahooTeamResponse": YahooTeamResponse;
    "LivePlayersResp": LivePlayersResp;
    "LivePlayersData": LivePlayersData;
    "LivePlayerItem": LivePlayerItem;
    "OwnershipTrendingResp": OwnershipTrendingResp;
    "OwnershipTrendingData": OwnershipTrendingData;
    "TrendingPlayer": TrendingPlayer;
    "PagesSeen": PagesSeen;
    "PageSpeed": PageSpeed;
    "PlayersListResp": PlayersListResp;
    "PlayersListData": PlayersListData;
    "PlayerListItem": PlayerListItem;
    "PlayerSearchResp": PlayerSearchResp;
    "PlayerSearchData": PlayerSearchData;
    "PlayerSearchItem": PlayerSearchItem;
    "SeasonPlayersResp": SeasonPlayersResp;
    "SeasonPlayersData": SeasonPlayersData;
    "SeasonPlayer": SeasonPlayer;
    "PlayerStatsResp": PlayerStatsResp;
    "PlayerStats": PlayerStats;
    "AdvancedStatsData": AdvancedStatsData;
    "AvgStats": AvgStats;
    "GameLog": GameLog;
    "PlayerGamesResp": PlayerGamesResp;
    "PlayerGamesData": PlayerGamesData;
    "NewsListResp": NewsListResp;
    "NewsListData": NewsListData;
    "NewsItemResp": NewsItemResp;
    "NewsPlayerRef": NewsPlayerRef;
    "PlayerOwnershipResp": PlayerOwnershipResp;
    "PlayerOwnershipData": PlayerOwnershipData;
    "OwnershipDay": OwnershipDay;
    "PlayerPercentilesResp": PlayerPercentilesResp;
    "PercentileData": PercentileData;
    "PlayerProfileResp": PlayerProfileResp;
    "PlayerProfileData": PlayerProfileData;
    "PlayerProfileDetails": PlayerProfileDetails;
    "PlayerProjectionResp": PlayerProjectionResp;
    "PlayerProjectionData": PlayerProjectionData;
    "ProjectionStats": ProjectionStats;
    "PlayerStatusResp": PlayerStatusResp;
    "PlayerStatusData": PlayerStatusData;
    "PlayerTrendsResp": PlayerTrendsResp;
    "PlayerTrendsData": PlayerTrendsData;
    "OwnershipTrend": OwnershipTrend;
    "TrendPeriod": TrendPeriod;
    "ESPNMarketResp": ESPNMarketResp;
    "ESPNMarketData": ESPNMarketData;
    "ESPNMarketPlayer": ESPNMarketPlayer;
    "ESPNMarketMovementResp": ESPNMarketMovementResp;
    "ESPNMarketMovementData": ESPNMarketMovementData;
    "ESPNMarketMovementPlayer": ESPNMarketMovementPlayer;
    "MarketMeasurements": MarketMeasurements;
    "MarketChanges": MarketChanges;
    "LiveRankingsResp": LiveRankingsResp;
    "LiveRankingsData": LiveRankingsData;
    "LiveRankingsCompared": LiveRankingsCompared;
    "LiveRankingsPlayer": LiveRankingsPlayer;
    "LiveBoardPlace": LiveBoardPlace;
    "LivePlayerRankResp": LivePlayerRankResp;
    "LivePlayerRankData": LivePlayerRankData;
    "LivePlayerEspn": LivePlayerEspn;
    "EspnRankAge": EspnRankAge;
    "LiveRankDay": LiveRankDay;
    "ScheduleWeeksResp": ScheduleWeeksResp;
    "ScheduleWeeksData": ScheduleWeeksData;
    "SeasonInfo": SeasonInfo;
    "ScheduleWeek": ScheduleWeek;
    "SportsResp": SportsResp;
    "SportTable": SportTable;
    "SportSlot": SportSlot;
    "SportStat": SportStat;
    "NBATeamsResp": NBATeamsResp;
    "NBATeamsData": NBATeamsData;
    "NBATeamStatsData": NBATeamStatsData;
    "TeamLinesResp": TeamLinesResp;
    "TeamLinesData": TeamLinesData;
    "TeamPlayerLines": TeamPlayerLines;
    "TeamGameLine": TeamGameLine;
    "NBATeamLiveGameResp": NBATeamLiveGameResp;
    "NBATeamLiveGameData": NBATeamLiveGameData;
    "TopPerformer": TopPerformer;
    "InjuredPlayer": InjuredPlayer;
    "NBATeamRosterResp": NBATeamRosterResp;
    "NBATeamRosterData": NBATeamRosterData;
    "NBATeamRosterPlayer": NBATeamRosterPlayer;
    "TeamScheduleResp": TeamScheduleResp;
    "TeamScheduleData": TeamScheduleData;
    "ScheduleGame": ScheduleGame;
    "NBATeamStatsResp": NBATeamStatsResp;
    "BrowserTimings": BrowserTimings;
    "BrowserTiming": BrowserTiming;
    "SampleWeekResp": SampleWeekResp;
    "SampleWeekData": SampleWeekData;
    "SampleBase": SampleBase;
    "SentCancel": SentCancel;
    "SentLane": SentLane;
    "SentLineup": SentLineup;
    "SentLineups": SentLineups;
    "SentDay": SentDay;
    "SentPickup": SentPickup;
    "SentProtect": SentProtect;
    "SentRoster": SentRoster;
    "SentLaneStop": SentLaneStop;
    "SentLaneUpdate": SentLaneUpdate;
    "SampleDeskReq": SampleDeskReq;
    "SampleDeskResp": SampleDeskResp;
    "SampleDeskData": SampleDeskData;
    "SampleMarketReq": SampleMarketReq;
    "SampleLaneReq": SampleLaneReq;
    "SampleTerminalMacroReq": SampleTerminalMacroReq;
    "SampleTerminalPlanReq": SampleTerminalPlanReq;
    "SampleTerminalPlanResp": SampleTerminalPlanResp;
    "SampleTerminalPlanData": SampleTerminalPlanData;
    "LockPlan": LockPlan;
    "SampleTerminalWeekReq": SampleTerminalWeekReq;
    "SampleReadReq": SampleReadReq;
    "SampleReadResp": SampleReadResp;
  };
}

/**
 * Every route by its method and path: what goes in the path and after the ?, what the caller has to
 * show, the body it takes and what it answers.
 */
export interface routes {
  "GET /": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: unknown;
  };
  "GET /health": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: unknown;
  };
  "GET /ping": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: unknown;
  };
  /**
   * Returns players likely to see increased minutes due to a prominent teammate being injured or
   * suspended. Updated daily. Requires API key with 'analytics' scope.
   */
  "GET /v1/analytics/breakout-streamers": {
    path: undefined;
    query: {
      /** Maximum candidates to return. Left out, it reads as 20. */
      limit?: number;
      /** Filter by NBA team abbreviation (e.g. LAL, BOS) */
      team?: string;
    };
    security: "APIKeyHeader";
    takes: undefined;
    answers: BreakoutResp;
  };
  /** The app's key, once. The code is spent by this call whatever the answer. */
  "POST /v1/app/key": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: AppKeyReq;
    answers: AppKeyResp;
  };
  /** A code to show the person, the page where they approve it, and the terminal's own secret. */
  "POST /v1/cv/login": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: CvLoginStartReq;
    answers: CvLoginStartResp;
  };
  /** How the login stands. Once approved it answers with the token, once, and the login is gone. */
  "POST /v1/cv/login/token": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: CvLoginClaimReq;
    answers: CvLoginClaimResp;
  };
  /** Returns all NBA games scheduled for or played on a specific date. */
  "GET /v1/games/{game_date}": {
    path: {
      /** Date in YYYY-MM-DD format (YYYY-MM-DD) */
      game_date: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: GamesOnDateResp;
  };
  /**
   * One game of a night: its score, the score by period, the score through the game, and every
   * player's line. A finished game comes back as it stood at the final buzzer: the lines are the
   * settled game log once the post-game run has written it, the live box score's last read before.
   */
  "GET /v1/games/{game_date}/{game_id}": {
    path: {
      /** Date in YYYY-MM-DD format (YYYY-MM-DD) */
      game_date: string;
      /** NBA game ID (e.g. 0022600001) */
      game_id: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: GameDetailResp;
  };
  /**
   * Every play of one game, in order: shots, free throws, rebounds, turnovers, fouls and the rest,
   * each with the score after it. A game in play has them up to a few seconds ago. The league corrects
   * plays as it goes, so one can change, move or disappear between two reads.
   */
  "GET /v1/games/{game_date}/{game_id}/plays": {
    path: {
      /** Date in YYYY-MM-DD format (YYYY-MM-DD) */
      game_date: string;
      /** NBA game ID (e.g. 0022600001) */
      game_id: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: GamePlaysResp;
  };
  /** The team, readable on Home, Week and Team with the key this answers with. */
  "POST /v1/guest": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: GuestStartReq;
    answers: GuestStartResp;
  };
  /**
   * The league's name and its teams, for a visitor to say which is theirs. Nothing is stored. 403
   * GUEST_LEAGUE_PRIVATE: ESPN shows the league to its members only. 404 GUEST_LEAGUE_NOT_FOUND: ESPN
   * has no such league this season.
   */
  "GET /v1/guest/leagues/{league_id}": {
    path: {
      /** The league's number at ESPN */
      league_id: number;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: GuestLeagueResp;
  };
  /**
   * The team's asks (saved by Dime's schedule_ask in a chat): the ones still to run, soonest first,
   * and the others due in the last day, latest first. Each runs at its time as a check-in of kind ask,
   * one Dime turn on the check-ins budget; its state is then that check-in's (running, done, failed).
   */
  "GET /v1/internal/ai/asks": {
    path: undefined;
    query: {
      team_id: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: AiAsksResp;
  };
  "DELETE /v1/internal/ai/asks/{ask_id}": {
    path: {
      ask_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiAskResp;
  };
  /**
   * While the ask waits. Once approved, Dime sends that very move itself when the ask runs and what
   * the user asked holds, whatever the team's automations say. Any other move, and this one
   * unapproved, waits as a chip.
   */
  "PUT /v1/internal/ai/asks/{ask_id}/approval": {
    path: {
      ask_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiAskApprovalReq;
    answers: AiAskResp;
  };
  /**
   * One of: `checkins` (or step 3's `on`) starts (or resumes) the team's check-ins and false pauses
   * them (a check-in whose window closed while they were off is not counted as missed; resuming also
   * lifts a pause Dime made itself). `autopilot` true puts every automation that offers AI at AI,
   * turns check-ins and the account's AI features on and the team's lineup email and auto-lineup on;
   * false puts back the lineup preferences and check-ins it changed, and the automations the user set
   * at AI count again. `levels` sets automations (lineup, daily_actions, lanes, late_scratch,
   * checkins) to off, notify, act or ai, each to a level it offers (GET /checkins gives every level's
   * availability and why not); lineup's off, notify and act are the team's lineup email and
   * auto-lineup. Changing a level while autopilot is on turns it off and keeps the other automations
   * at AI. `autopilot` and `levels` can't be sent together. Setting up a team that was never switched
   * on leaves its check-ins off unless something turns them on.
   */
  "PUT /v1/internal/ai/autopilot/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiAutopilotReq;
    answers: AiAutopilotResp;
  };
  /**
   * The caller's teams on the check-ins' allowlist with each one's switch and next scheduled check-in,
   * then the check-ins themselves, newest first (with `team_id`, that team's only), each with its
   * decisions' tallies and the user's verdicts. A check-in's conversation opens like any other.
   */
  "GET /v1/internal/ai/checkins": {
    path: undefined;
    query: {
      team_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: AiCheckinsResp;
  };
  /**
   * Starts a check-in on the team now, off the schedule, and returns it `running`; it runs on after
   * the response (poll GET /checkins, then open its conversation). Without `kind` the clock picks:
   * morning (weekly on a matchup's first day), pre_lock in the hours before the first tip, night
   * (yesterday's follow-up) after it. In shadow: nothing is sent to ESPN.
   */
  "POST /v1/internal/ai/checkins": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AiCheckinRunReq;
    answers: AiCheckinResp;
  };
  "GET /v1/internal/ai/conversations": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiConversationListResp;
  };
  "POST /v1/internal/ai/conversations": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes?: AiConversationCreateReq | null;
    answers: AiConversationResp;
  };
  /** Its stored turns, and the user's turn running now as `pending` (null when none runs). */
  "GET /v1/internal/ai/conversations/{conversation_id}": {
    path: {
      conversation_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiConversationResp;
  };
  "DELETE /v1/internal/ai/conversations/{conversation_id}": {
    path: {
      conversation_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /**
   * A `text/event-stream` of the turn as it happens: - `status`: what the agent is doing; - `text`:
   * the answer's prose, as it is written; - `block`: a table, chart, proposed move, place in the app,
   * ask saved for later or, in a check-in, logged call, which the server built from the agent's
   * lookups; - `error`: the turn failed; - `done`: always last. Text and blocks arrive in the order
   * the user should see them. Lines starting with `:` are keepalives. Errors before the stream starts
   * are ordinary JSON errors. The turn runs to the end and is written whether or not anyone still
   * reads the stream. Until it is written, the conversation (`GET /ai/conversations/{id}`) shows it as
   * `pending`, as the stream had it about a second ago: what a page that lost the stream shows in its
   * place.
   */
  "POST /v1/internal/ai/conversations/{conversation_id}/turns": {
    path: {
      conversation_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiTurnReq;
    answers: unknown;
    events:
      | { event: "status"; data: AiTurnStatus }
      | { event: "text"; data: AiTurnText }
      | { event: "block"; data: AiAskBlock | AiChart | AiDecisionBlock | AiPlace | AiProposal | AiTable }
      | { event: "error"; data: AiTurnError }
      | { event: "done"; data: AiTurnDone };
  };
  /**
   * The caller's verdict on one decision a check-in logged; null clears it. The measure for whether
   * Dime is ready to act: you agree with most of what it would have done.
   */
  "PUT /v1/internal/ai/decisions/{decision_id}/verdict": {
    path: {
      decision_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiDecisionVerdictReq;
    answers: AiDecisionVerdictResp;
  };
  /**
   * The notes the agent keeps between conversations, newest first: with `team_id`, that team's and the
   * ones about the caller; without, every one. `include_retired` adds the revised and forgotten ones.
   */
  "GET /v1/internal/ai/notes": {
    path: undefined;
    query: {
      team_id?: number;
      include_retired?: boolean;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: AiNoteListResp;
  };
  /** A note of the caller's own (author `user`): the agent reads it and may not change or retire it. */
  "POST /v1/internal/ai/notes": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AiNoteCreateReq;
    answers: AiNoteResp;
  };
  /** The note stops reaching the agent. It is kept as retired by the caller, not erased. */
  "DELETE /v1/internal/ai/notes/{note_id}": {
    path: {
      note_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /**
   * Any live note, the agent's or the caller's: it is retired and replaced by the caller's version,
   * which the agent may no longer change.
   */
  "PATCH /v1/internal/ai/notes/{note_id}": {
    path: {
      note_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiNoteEditReq;
    answers: AiNoteResp;
  };
  /**
   * The chip as it stands and a fresh check against the board and the player pool: what the desk reads
   * before it stages the chip into the tray. `problems` says why it can't be staged.
   */
  "GET /v1/internal/ai/proposals/{proposal_id}": {
    path: {
      proposal_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiProposalResp;
  };
  /**
   * The chip leaves the tray for good; a move that was already sent can't be dismissed (409
   * AI_PROPOSAL_SENT). Sending a chip is the Week desk's roster transaction / scheduled pickup with
   * `proposal_id` on the request, never a route here.
   */
  "POST /v1/internal/ai/proposals/{proposal_id}/dismiss": {
    path: {
      proposal_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiProposalDismissResp;
  };
  /**
   * memory (Dime keeps notes and reads them back) and draft_rooms (Dime's side of the Draft desk), for
   * the whole account; both on until the user turns one off.
   */
  "GET /v1/internal/ai/settings": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiSettingsResp;
  };
  /**
   * Any of memory and draft_rooms; what is left out stays as it is. With memory off, Dime's memory
   * tools answer that it is off and its notes stay as they are (What Dime knows still lists and edits
   * them).
   */
  "PUT /v1/internal/ai/settings": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AiSettingsReq;
    answers: AiSettingsResp;
  };
  /**
   * A fantasy day of one team (ESPN's day, turning at 3 AM ET; today's without `date`), read-only: the
   * check-ins that ran in it, oldest first, each with its calls, what Dime did about each on its own,
   * how each move it sent went (the move ledger's row for its proposal) and the notes its own turn
   * wrote; the day's scheduled check-ins still to come while the team's check-ins are on; the day's
   * first tip; the notes set to recheck that day; and the user's asks due that day that haven't run
   * (one that ran is its check-in, kind ask, with `ask` set).
   */
  "GET /v1/internal/ai/timeline": {
    path: undefined;
    query: {
      team_id: number;
      /** The fantasy day, YYYY-MM-DD; default today's (YYYY-MM-DD) */
      date?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: AiTimelineResp;
  };
  /** Free text beside the 👍 / 👎, read back when answers are reviewed; null or blank clears it. */
  "POST /v1/internal/ai/turns/{turn_id}/comment": {
    path: {
      turn_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiTurnCommentReq;
    answers: AiTurnCommentResp;
  };
  /** Thumbs up or down on one of the caller's own turns; null clears it. */
  "POST /v1/internal/ai/turns/{turn_id}/feedback": {
    path: {
      turn_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: AiFeedbackReq;
    answers: AiTurnFeedbackResp;
  };
  /** Open to any signed-in user, so the desk can say whether the agent is available to them. */
  "GET /v1/internal/ai/usage": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiUsageResp;
  };
  /** List all active API keys for the authenticated user. */
  "GET /v1/internal/api-keys/": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: ApiKeyListResp;
  };
  /** Create a new API key. The raw key is returned only once in this response. */
  "POST /v1/internal/api-keys/": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: CreateApiKeyRequest;
    answers: CreateApiKeyResp;
  };
  /** Soft-delete an API key (set is_active=False). */
  "DELETE /v1/internal/api-keys/{key_id}": {
    path: {
      key_id: string;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: RevokeApiKeyResp;
  };
  /** Store the map the App Map workflow crawled for one commit. */
  "PUT /v1/internal/app-map/maps/{build}": {
    path: {
      build: string;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: { [key: string]: unknown };
    answers: AppMapUploadResp;
  };
  /** A one-time sign-in as the app map's account, for the crawl's browser. */
  "POST /v1/internal/app-map/sign-in-token": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AppMapSignInResp;
  };
  /** The account this phone is signed in to. */
  "GET /v1/internal/app/me": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AppMeResp;
  };
  /** Sign this phone out. */
  "DELETE /v1/internal/app/me": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /** The phones signed in to the caller's account, the newest first. */
  "GET /v1/internal/app/phones": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AppPhonesResp;
  };
  /** Sign a phone out. Its next call is refused. */
  "DELETE /v1/internal/app/phones/{phone_id}": {
    path: {
      phone_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /** Let the app that made this challenge in to the caller's account. */
  "POST /v1/internal/app/sign-ins": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AppSignInReq;
    answers: AppSignInAllowedResp;
  };
  "GET /v1/internal/connections/": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: ProviderConnectionListResp;
  };
  /**
   * Connect an ESPN account, or refresh the cookies of one already connected. ESPN checks the pair
   * first, by reading one of the account's private leagues with it: 403 PROVIDER_AUTH_EXPIRED when it
   * refuses them, 400 ESPN_ACCOUNT_NOT_FOUND for a SWID it does not know, and nothing is saved. An
   * account with only public leagues cannot confirm a pair; it is saved with status "unknown".
   */
  "POST /v1/internal/connections/espn": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: EspnConnectReq;
    answers: ProviderConnectionResp;
  };
  /** Remove a connection. Its teams are unlinked, not deleted. */
  "DELETE /v1/internal/connections/{connection_id}": {
    path: {
      connection_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: ProviderConnectionDeleteResp;
  };
  /**
   * The fantasy teams on a connected ESPN account, as ESPN lists them, each marked with the Court
   * Vision team already tracking it.
   */
  "GET /v1/internal/connections/{connection_id}/espn/teams": {
    path: {
      connection_id: number;
    };
    query: {
      /**
       * Whose teams to list: a page names the sports it can add a team of. Left out, it reads as
       * ["nba"].
       */
      sports?: ("nba" | "nfl" | "mlb")[];
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: EspnAccountTeamsResp;
  };
  /**
   * Re-check a stored ESPN connection's cookies. A refusal is a 200 whose connection reads "expired";
   * an ESPN outage, or an account with no private league to check against, records nothing.
   */
  "POST /v1/internal/connections/{connection_id}/verify": {
    path: {
      connection_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: ProviderConnectionResp;
  };
  /** The terminal that shows this code, for its person to check before they approve it. */
  "GET /v1/internal/cv/logins/{code}": {
    path: {
      /** The short code the terminal shows, like WDJB-MJHT */
      code: string;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: CvLoginWaitingResp;
  };
  /** Sign that terminal in to the caller's account. */
  "POST /v1/internal/cv/logins/{code}/approve": {
    path: {
      /** The short code the terminal shows, like WDJB-MJHT */
      code: string;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: CvLoginWaitingResp;
  };
  /** Turn that terminal away. */
  "POST /v1/internal/cv/logins/{code}/deny": {
    path: {
      /** The short code the terminal shows, like WDJB-MJHT */
      code: string;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: CvLoginWaitingResp;
  };
  /** `cv whoami`: the account this terminal is signed in to. */
  "GET /v1/internal/cv/me": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: CvMeResp;
  };
  /** `cv logout`: sign this terminal out. */
  "DELETE /v1/internal/cv/me": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /** The terminals signed in to the caller's account, the newest first. */
  "GET /v1/internal/cv/terminals": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: CvTerminalsResp;
  };
  /** Sign a terminal out. Its next call is refused. */
  "DELETE /v1/internal/cv/terminals/{terminal_id}": {
    path: {
      terminal_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /**
   * Newest first, each with its pick count and whose turn is next. Picks themselves are on the detail
   * route.
   */
  "GET /v1/internal/drafts": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftSessionListResponse;
  };
  /**
   * Creates a draft room. With a `team_id`, everything the provider already told us is prefilled from
   * that team's synced league: draft type, pick order, rounds (the league's draftable roster spots,
   * starters plus bench) and the keeper allowance. Omit `team_id` for generic settings: a snake of the
   * sport's standard league, 13 rounds in basketball. A `live` room without a `team_id` is
   * `league_pending`: for a league joined minutes before its draft. It opens on the generic settings
   * and, when the Draft Tap connects, links to that ESPN draft, syncs the league and adds your team
   * there (`sync/init`). `kind` says where the picks come from. `live` follows the team's own ESPN
   * draft and is linked to it at once — one active live room per league, so a second is refused with
   * the first's id. `mock` follows an ESPN mock lobby and links to the first one it reconciles with.
   * `manual` follows nothing. `my_slot` is never prefilled. A room that follows an ESPN draft can go
   * without it: ESPN says which seat is yours when the Draft Tap connects. In any other room only the
   * caller knows.
   */
  "POST /v1/internal/drafts": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: DraftSessionCreate;
    answers: DraftSessionResponse;
  };
  "GET /v1/internal/drafts/{session_id}": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftSessionResponse;
  };
  /**
   * Removes the room and every pick recorded in it. There is no undo: a finished draft is better
   * closed (`status: completed`) than deleted.
   */
  "DELETE /v1/internal/drafts/{session_id}": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftSessionDeleteResponse;
  };
  /**
   * Partial update — only the fields present in the body are written. Used for confirming or
   * correcting `my_slot`, editing pre-designated `keepers`, setting the `punts` this room is drafting
   * around, and closing the room (`status: completed`, which stamps `completed_at` the first time).
   * `punts` must be categories this league actually scores; a points-scored room has none, and an
   * empty list clears the build. Changing `draft_type` or `pick_order` re-derives the round and slot
   * of every recorded pick. A change that would leave the session inconsistent — a slot outside the
   * new pick order, or a draft resized shorter than the picks already recorded — is refused. `name`
   * renames the room. `espn_league_id` links it to one ESPN draft (a real league's id, or a mock
   * lobby's): exclusive — one active room per draft, refused with the other room's id otherwise — and
   * an explicit null unlinks.
   */
  "PATCH /v1/internal/drafts/{session_id}": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DraftSessionUpdate;
    answers: DraftSessionResponse;
  };
  /**
   * The room's board: every draftable player valued for this league, with pick state taken from the
   * session, and with recommendations for the caller's next pick — every component of the score
   * visible (`season_value`, `vorp`, `punts`, `injury`, `congestion`), all in season-value points.
   * Every row the caller can still draft carries the same number as `room_score`, and its place by it
   * as `room_rank`; `board=my_team` returns the rows in that order. Players the league's hard position
   * caps have made undraftable for the caller are flagged `cap_blocked` (shown greyed, never hidden)
   * and are excluded from the recommendations. `roster` lists the caller's drafted players with
   * primary position, eligible slots and NBA team — what the roster zone needs to fill lineup slots,
   * count caps and flag stacking. Category leagues additionally carry `fit_value`/`fit_rank` — the
   * board re-scored for this roster's needs, with the session's `punts` at zero weight — and
   * `meta.category_need`, which says how far the roster trails an average team in each category. The
   * punts are part of the score (`punts`); the needs are shown on every recommendation as
   * `category_fit` and deliberately left out of it. Rows with market data carry `availability`
   * (`likely`/`tossup`/`gone`) for the caller's next pick — the pick after that while the caller is on
   * the clock. In a draft held in season it goes by ESPN's rank that morning, not by the preseason's
   * ADP. Rows come back in the order `meta.rank_basis` names: ESPN's published rank for the league's
   * format in an ESPN room (a league ESPN runs, a room with no league, or one following an ESPN
   * draft), with `board_rank` as each row's place and players ESPN does not rank trailing in CV order;
   * Court Vision's rank for a league elsewhere, or while no market snapshot exists; `room_rank` when
   * `board=my_team` asked for it. `meta.rank_basis_reason` says which. `rank_source` chooses what
   * orders the recommendations: Court Vision's room-aware pick (the default), or the best remaining on
   * ESPN's board. Every component is computed either way, so switching views never changes the numbers
   * on a card — only which of the two opinions put it at the top.
   */
  "GET /v1/internal/drafts/{session_id}/board": {
    path: {
      session_id: number;
    };
    query: {
      /**
       * Whose rankings order the rows. `espn` (the default) is ESPN's published draft rank for this
       * league's format — the order an ESPN draft room shows — wherever the room can have it; `cv` is
       * Court Vision's ranking, the opt-in; `my_team` is that ranking re-ordered for the caller's
       * roster (`room_rank`: value over replacement under the room's punts, less the starts the roster
       * could not use), which moves with every pick. `meta.rank_basis` says which actually ran and
       * `meta.rank_basis_reason` why. Left out, it reads as "espn".
       */
      board?: "espn" | "cv" | "my_team";
      /**
       * What orders `recommendations`. `cv` (the default) is Court Vision's room-aware pick — value
       * over replacement with the room's punts and lineup congestion applied; `espn` takes the best
       * remaining on ESPN's own board for this league's format. Every component is computed either
       * way, so switching never changes a card's numbers, only which opinion put it on top. `espn`
       * falls back to `cv` when no market snapshot exists; `meta.rank_source` says which actually ran.
       * Left out, it reads as "cv".
       */
      rank_source?: "cv" | "espn";
      /**
       * How many regular-season games one game in the league's fantasy-playoff weeks counts as in
       * Court Vision's value: 1 (playoffs weigh nothing extra) to 4, snapped to 1, 1.5, 2, 3 or 4.
       * Default 2. Moves `cv_rank`, `season_games` and the recommendations; ESPN's order never moves
       * with it. `meta.playoffs` names the weeks and echoes the weight used.
       */
      playoff_weight?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftBoardResp;
  };
  /**
   * What Dime has written in the room, newest first (its pick for each of the user's picks, with the
   * player in `pick`; a recap; older rooms' plans; each with the board's numbers the server read for
   * it in `facts`), whether a note is being written now, how near the user's pick is when the room
   * asks for Dime's pick (`lead`), the room's Dime chat (`chat_id`, once started), and whether Dime
   * holds the user's seat. Never refuses for a switched-off server or a user off the AI desk's list:
   * `available` says whether the room shows Dime at all, and `switched_off` that the account turned
   * Dime in draft rooms off (Account, AI and automation).
   */
  "GET /v1/internal/drafts/{session_id}/dime": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DimeDraftRoomResp;
  };
  /**
   * With `notes` on, the room asks Dime for a note whenever the user's pick is `lead` picks away or
   * nearer, one per pick. Each note is a turn on the AI desk's budget.
   */
  "PUT /v1/internal/drafts/{session_id}/dime": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DimeDraftRoomReq;
    answers: DimeDraftRoomResp;
  };
  /**
   * One conversation per room (kind `room`): the AI desk's agent and tools, with the room's state (the
   * user's next pick, their picks, the punts, Dime's pick on the board, the seat) given on every
   * message. Returns the conversation with its turns; send messages to `/ai/conversations/{id}/turns`,
   * each a turn on the AI desk's budget, as a chat there is. The AI desk does not list it among the
   * chats. `fresh` starts a new one in its place (a full chat starts over).
   */
  "POST /v1/internal/drafts/{session_id}/dime/chat": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes?: DimeDraftChatReq | null;
    answers: AiConversationResp;
  };
  /**
   * Starts the note and returns it `running`; it is written after the response (poll the GET, or open
   * its conversation). With `wait` the answer comes once it is written, so a room in a tab the browser
   * holds back hears of it at once; a note another call is having written still comes back `running`.
   * `plan` sets the plan the draft is played to: its concessions become the room's punts, and in a
   * real draft on a team the plan is saved to the team's notes (the Draft lab no longer asks for one).
   * `pick` is Dime's pick for the user's next pick, the one on the clock included, read off the room's
   * board: one player and one line on why (`pick`). One per pick, so asking again returns the one
   * already chosen, unless another seat drafted that player first (then Dime picks again, twice at
   * most) or the note was written before Dime chose players (then Dime chooses now). `recap` reads the
   * room's recap and, in a real draft, saves what the season starts from and league-mates' habits to
   * Dime's notes.
   */
  "POST /v1/internal/drafts/{session_id}/dime/notes": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DimeDraftNoteReq;
    answers: DimeDraftNoteResp;
  };
  /**
   * `on`: Dime drafts the user's seat to the end. In a mock the autopicker runs the other seats to the
   * user's turn, Dime makes the pick (recorded `dime`, with its reason as a note), and so on. In a
   * room that follows an ESPN draft nothing is sent from here: while Dime holds the seat, the room in
   * the user's browser sends the player Dime chose to ESPN when the user is on the clock, through the
   * Draft Tap and only with drafting switched on there. `off`: the seat is the user's again, in a mock
   * after the pick Dime is making. Each pick is a turn on the AI desk's budget.
   */
  "POST /v1/internal/drafts/{session_id}/dime/seat": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DimeDraftSeatReq;
    answers: DimeDraftRoomResp;
  };
  /**
   * Records a completed ESPN draft into this session, so a draft run without the room still gets a
   * recap. Only after the fact: ESPN writes the picks into `mDraftDetail` when the draft completes,
   * atomically with its `drafted` flag, and shows every slot empty until then — an unfinished draft
   * answers 409 `DRAFT_NOT_COMPLETE` rather than importing a skeleton. While a draft is running, the
   * tap (`/sync/init` plus live picks) is what tracks it. An empty session takes its pick order, slot,
   * length and type from the draft; one that already holds picks keeps its own and reports the
   * disagreements as `warnings`. Picks are recorded `source: import` (ESPN's keepers as `keeper`), and
   * `by_me` is the team whose name matches the session team's. Idempotent: re-importing skips every
   * pick already held and reports any that disagree instead of overwriting them. The session is marked
   * completed either way.
   */
  "POST /v1/internal/drafts/{session_id}/import": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftImportResponse;
  };
  /**
   * Plays the draft forward from where it stands. `until: my_turn` runs the other seats up to — not
   * including — your next pick, so the room lands on the clock at your pick; with no turn of yours
   * left it runs to the end, which is how a mock finishes on that button alone. `until: end` runs
   * every remaining pick, yours included, and completes the session. Each seat takes the best
   * available by ADP (ESPN's editorial rank where there is no ADP), or in season by ESPN's rank that
   * morning (`drafted_by`), with a small preference for reaching a few names down the board, and never
   * past a hard position cap — if every remaining player would break the caps of the seat on the
   * clock, the run stops and says so rather than breaching one. There is no roster-need modelling: the
   * other seats are a clock, not opponents, and neither is your own seat under `end`. Stop at your
   * turn and read the board if you want the pick made well. Deterministic: every pick is seeded from
   * `(session_id, overall_pick)`, so advancing a room turn by turn produces exactly the draft
   * advancing it in one call would, and a mock replays identically. A different room drafts
   * differently, on purpose. Mock rooms only, and only ones following nothing. A manual or live room
   * is tracking a real draft, and a mock room already linked to an ESPN lobby takes its picks from
   * there — simulating over either would be fiction. Picks are recorded `source: mock` and undo one by
   * one like any other. Before ESPN publishes a market snapshot for the season the seats fall back to
   * CV value and the response says so (`fallback`). The seats' picks are decided by the features
   * service. When it can't answer, nothing is simulated and the room is as it was (503). The board for
   * the pick the room lands on is its own read, with its own 503: the picks an advance recorded stay
   * recorded.
   */
  "POST /v1/internal/drafts/{session_id}/mock/advance": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: MockAdvanceRequest;
    answers: MockAdvanceResponse;
  };
  /**
   * Appends a pick. `overall_pick` defaults to the session's lowest unused number, so the normal path
   * is to post the player alone; passing it explicitly is how a correction lands in a hole an undo
   * left. The player is resolved our id → ESPN id → normalized name, and a pick whose player our
   * tables don't have yet is still recorded with the provider identity. A player already in the
   * session cannot be recorded a second time — undo the earlier pick to correct it. `source: keeper`
   * records a keeper at the pick its round costs (the session's `keepers` carry that number as
   * `overall_pick`). A keeper pick leaves the board like any other but never counts as the draft
   * front: whose-turn arithmetic steps over it, so it is checked against the session's designated
   * keepers rather than taken on trust. `source: mock` is rejected here — it claims the autopicker
   * made the pick, which only the server may say.
   */
  "POST /v1/internal/drafts/{session_id}/picks": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DraftPickCreate;
    answers: DraftPickResponse;
  };
  /**
   * Removes one pick by its overall number. The number becomes the next default, so a mis-entered pick
   * is re-recorded in place. A room that follows an ESPN draft may only undo what Court Vision
   * recorded itself — a hand-entered pick or the autopicker's. A pick ESPN reported is ESPN's record:
   * removing it here would change nothing on their side and the next sync would restore it, so it is
   * refused with `DRAFT_PICK_NOT_UNDOABLE`. The room that hears ESPN say a pick was undone names the
   * player in `undone_on_espn`, and then ESPN's pick goes too, while it is still his. `and_later`
   * takes the draft back to where the pick was made: every later pick goes with it, all or none,
   * keepers left out.
   */
  "DELETE /v1/internal/drafts/{session_id}/picks/{overall_pick}": {
    path: {
      session_id: number;
      overall_pick: number;
    };
    query: {
      /**
       * ESPN's draft room says its commissioner undid this pick, and the room follows it: the ESPN id
       * of the player whose pick it was. When the number is another player's by now, there is nothing
       * to undo (404)
       */
      undone_on_espn?: number;
      /** Undo every pick made after it as well */
      and_later?: boolean;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftPickDeleteResponse;
  };
  /**
   * The session's own picks, priced against the board they were drafted from — however they were
   * recorded (by hand, from a live ESPN room, from an import, or by the autopicker). Each pick carries
   * `value_over_slot`: what the player was worth against the player CV ranked at that pick number.
   * `surplus_cv` and `surplus_market` say the same in rank terms, against our board and against ESPN's
   * ADP. ESPN's ranks and prices are those of the day the room was drafted when that was in season
   * (`meta.espn_ranks_as_of`), so the grade goes by the list the room drafted from; ADP is always the
   * preseason's. Seats are graded A–F on the sum of their picks' `value_over_slot`, **ranked against
   * the other seats in this room only** — a grade says who drafted best here, not how the room
   * compares to any other league. An auction has no value ladder to price a pick number against, so
   * those rooms grade on total value instead (`meta.graded_by`). Category leagues also project the
   * standings: each seat's per-category z-sum ranked into roto points, plus the categories it would
   * win against every other seat. That is an approximation from the draft, not a season simulation
   * (`meta.standings_basis`). Points leagues get projected season value per seat. A pick whose player
   * never resolved, or who has no line to value, is listed with a null `value` and left out of its
   * seat's sums — never dropped, and never charged to the seat. Available before a draft finishes as
   * well: `meta.complete` and `picks_made` say how far it got.
   */
  "GET /v1/internal/drafts/{session_id}/recap": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DraftRecapResp;
  };
  /**
   * Decodes the ESPN draft room's INIT snapshot and folds it into this session. On a session with no
   * picks yet it sets the pick order, slot, rounds and draft type from the room; on one that has picks
   * it fills in an empty slot, if its pick order is the same, and only reports the rest. Then it
   * records every pick the room has made, at that pick's ESPN number, skipping the ones already
   * recorded and reporting (never overwriting) any that disagree. Idempotent by design: the room's tab
   * posts this on every connect, so a reconnect re-posts the whole snapshot and only the newly-made
   * picks are inserted. A `league_pending` room (a live room started without a team) links to the ESPN
   * draft this INIT came from and then adopts its league: the league's settings are synced and your
   * team in it is added to your account, as the add-team flow would, and the room takes the league's
   * scoring and roster. `league_adopted` reports it; when ESPN cannot be read `league_adoption_error`
   * says why and the next connect tries again.
   */
  "POST /v1/internal/drafts/{session_id}/sync/init": {
    path: {
      session_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: DraftInitSyncRequest;
    answers: DraftInitSyncResponse;
  };
  /**
   * Delete the guest whose key this is, with their team and all that was kept for it. An account
   * answers 404 GUEST_NOT_FOUND: nothing of it is touched.
   */
  "DELETE /v1/internal/guest": {
    path: undefined;
    query: {
      /** They are a guest no more because they signed in */
      signed_in?: boolean;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: GuestForgetResp;
  };
  /**
   * The bill check, for the data platform's AI spend page: what Anthropic bills the organization, last
   * month and this one by UTC day and by API key, beside the ledger. Read with ANTHROPIC_ADMIN_KEY and
   * kept 5 minutes; `state` says why when it couldn't be read (no key, a refused key). No model call:
   * it spends nothing.
   */
  "GET /v1/internal/jobs/ai/bill": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AiBillResp;
  };
  /**
   * Set a line's monthly cap, the whole app's (`line` app), or one user's cap on the desk or autopilot
   * line, from the next reservation on. `monthly_usd` null clears it: the environment's number applies
   * again (and a user's desk cap is an equal part of the desk's).
   */
  "PUT /v1/internal/jobs/ai/caps": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AiCapReq;
    answers: AiCapResp;
  };
  /**
   * What AI has spent, for the data platform's AI spend page: this month against each line's cap (the
   * desk, Dime's check-ins, the analyst) and against the whole app's, the ledger over the window split
   * by day, feature, user and team, what each call's record says it used (model and tokens), and every
   * user with spend or a cap, with their caps.
   */
  "GET /v1/internal/jobs/ai/spend": {
    path: undefined;
    query: {
      /** How many UTC days back, today included. Left out, it reads as 30. */
      days?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: AiSpendResp;
  };
  /**
   * One read of one player by the live rankings' analyst (the Live rankings plan, step 4). Called by
   * data-platform's analyst pipeline for each player its morning screen picks, with what the live
   * projection assumes about him and the stored items about him. The answer is a proposal in the
   * projection's own inputs (a return date, minutes, a share of the offense, an end, the items it
   * rests on), or that nothing should be written. Nothing is written here: the data platform checks
   * the proposal against its stored items and bounds and owns the tables. `data.outcome` carries every
   * business result (`read`, `declined`, `malformed`, `budget`, `off`); only a provider failure is an
   * error, and the pipeline reads the player again on its next run.
   */
  "POST /v1/internal/jobs/analyst/read": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: AnalystReadReq;
    answers: AnalystReadResp;
  };
  /**
   * What the analyst's reads have spent this month and what they may, for the data platform's morning
   * digest.
   */
  "GET /v1/internal/jobs/analyst/spend": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: AnalystSpendResp;
  };
  /**
   * Make one team's daily actions at Act: the Week desk's IR moves and a free agent for each open
   * roster spot, never a drop. Called by data-platform's daily_actions pipeline until its look before
   * the first tip is gone, as `evaluate_lineup` is. The outcome is reported in `data.outcome`, never
   * raised: applied (with the IR moves and pickups made, and `held` when something was left), noop,
   * skipped (why), rejected or failed (nothing went). @deprecated It is going away.
   */
  "POST /v1/internal/jobs/daily-actions/run": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: DailyActionsRunReq;
    answers: DailyActionsRunResp;
  };
  /**
   * Plan today's fill-only moves for one team; apply them when `apply` is set. Called by
   * data-platform's lineup-alerts pipeline until its look before the first tip is gone: a team's own
   * look here does the same, and only one of the two has the team at a time. Business outcomes are
   * reported in `data.outcome`, never raised. @deprecated It is going away.
   */
  "POST /v1/internal/jobs/lineup/evaluate": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: LineupEvaluateReq;
    answers: LineupEvaluationResp;
  };
  /**
   * Get matchup for a saved team using the team's stored league info. This endpoint is convenient when
   * you have a saved team and don't want to pass all the league credentials again.
   */
  "GET /v1/internal/matchups/current/{team_id}": {
    path: {
      team_id: number;
    };
    query: {
      /** Averaging window: season, last_7, last_14, or last_30. Left out, it reads as "season". */
      avg_window?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: MatchupResp;
  };
  /**
   * Get daily score history for a team's matchup period. Returns historical daily snapshots of both
   * teams' scores for charting the score progression over time.
   */
  "GET /v1/internal/matchups/history/{team_id}": {
    path: {
      team_id: number;
    };
    query: {
      /** Specific matchup period (week number). If omitted, returns the latest. */
      matchup_period?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: MatchupScoreHistoryResp;
  };
  /**
   * Get the current matchup with live in-game stats per player. Combines ESPN/Yahoo live scores
   * (correct for custom league scoring) with per-player box score stats from the live pipeline
   * (written every 15 s while games are on; `live_age_ms` says how old the newest is). Players with no
   * game today have live=null. Includes all roster slots (active and bench) so the frontend can render
   * the full matchup layout.
   */
  "GET /v1/internal/matchups/live/{team_id}": {
    path: {
      team_id: number;
    };
    query: {
      /**
       * The provider_read_ms of the answer the caller holds. Given, the ESPN/Yahoo read behind this
       * answer may be one made in the last 25 seconds, never one older than the caller's; the box
       * scores are read now either way. Left out, the provider is read.
       */
      reuse_from?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LiveMatchupResp;
  };
  /**
   * Every finished week of the team's season (ESPN teams), oldest first: its dates, opponent and
   * final, from the stored lineups. The Week desk's week picker. No provider read.
   */
  "GET /v1/internal/matchups/past-weeks/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: PastWeeksResp;
  };
  /**
   * Get the full-season W/L record, total points, and per-week results for a team. Aggregates
   * DailyMatchupScore snapshots across all matchup periods. The last snapshot per period is used as
   * the final score for that week.
   */
  "GET /v1/internal/matchups/season-summary/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: SeasonSummaryResp;
  };
  /**
   * Every week of the team's season after the one under way (ESPN teams), soonest first: its dates and
   * opponent, from the league's schedule. The Week desk's week picker. A playoff round has no opponent
   * until ESPN seeds it.
   */
  "GET /v1/internal/matchups/upcoming-weeks/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: UpcomingWeeksResp;
  };
  /**
   * Get all days in a matchup period in a single request. The current week (no `matchup_period`): one
   * ESPN/Yahoo API call returns per-day player data for every day in the matchup period. Today is
   * ESPN's own current day (the team's lineup board's), so the day ESPN rolled past at 3 AM ET is past
   * at once. Past days carry both sides' lineups as they stood (stored nightly; ESPN's history read
   * live for last night when it isn't stored yet), and their totals count the active slots. A finished
   * week (`matchup_period`, ESPN teams): built from the stored lineups and box scores with no provider
   * read, every day past, plus `final`. 404 WEEK_NOT_STORED when none of its lineups are stored, 400
   * WEEK_NOT_FINISHED for a week not over yet.
   */
  "GET /v1/internal/matchups/week/{team_id}": {
    path: {
      team_id: number;
    };
    query: {
      /**
       * A finished matchup period (week number) to read from the stored lineups. Omitted: the current
       * week.
       */
      matchup_period?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: WeeklyMatchupResp;
  };
  /** Get the current user's notification preferences (or defaults). */
  "GET /v1/internal/notifications/preferences": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: NotificationPreferenceResponse;
  };
  /** Create or update notification preferences for the current user. */
  "PUT /v1/internal/notifications/preferences": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: NotificationPreferenceReq;
    answers: NotificationPreferenceResponse;
  };
  /**
   * The account's push: whether the server can send it, the key a browser subscribes with, how its
   * alerts go out (Email, Push or Both) and the devices that turned push on.
   */
  "GET /v1/internal/notifications/push": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: PushStateResponse;
  };
  /**
   * Turn push on in this browser: store its subscription. The endpoint is the device, so the same
   * browser subscribing again replaces its row (another account's included: the browser is now this
   * one's, and starts afresh). The first device of an account that never picked a delivery sets Both,
   * so nothing it got by email stops; the account keeps this device and its newest others, up to
   * MAX_PUSH_DEVICES.
   */
  "POST /v1/internal/notifications/push/devices": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: PushDeviceReq;
    answers: PushStateResponse;
  };
  /**
   * Turn push off for one of the account's devices (the browser unsubscribes itself). The delivery
   * stays as chosen: Push with no device left emails.
   */
  "POST /v1/internal/notifications/push/devices/remove": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: PushEndpointReq;
    answers: PushStateResponse;
  };
  /**
   * Send a test notification to one device (its endpoint) or every device of the account. A device its
   * push service reports gone is dropped, as an alert's would be.
   */
  "POST /v1/internal/notifications/push/test": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: PushTestReq;
    answers: PushTestResponse;
  };
  /** List all team-level notification preference overrides for the current user. */
  "GET /v1/internal/notifications/team-preferences": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: NotificationTeamPreferenceListResponse;
  };
  /** Create or update a team-level notification preference override. */
  "PUT /v1/internal/notifications/team-preferences/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: NotificationTeamPreferenceReq;
    answers: NotificationTeamPreferenceSingleResponse;
  };
  /** Delete a team-level override, reverting that team to global defaults. */
  "DELETE /v1/internal/notifications/team-preferences/{team_id}": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: unknown;
  };
  /**
   * Ranks every NBA player by the scoring settings of the league this team belongs to: the league's
   * point weights, or its categories for a head-to-head category league. `meta.scoring` reports which
   * was used, whether the league's settings were successfully read from the provider, and any scoring
   * keys that could not be honored. The format is the league's — use the public `/v1/rankings/`
   * endpoint to rank by an arbitrary format or category set.
   */
  "GET /v1/internal/rankings/{team_id}": {
    path: {
      team_id: number;
    };
    query: {
      /** Rolling day window for averages: 7, 14, or 30. Omit for full-season. */
      window?: 7 | 14 | 30;
      /** Minimum games played to be ranked. Defaults to 1 — the floor is an opt-in filter. */
      min_games?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: RankingsResp;
  };
  "POST /v1/internal/sqlmate/users/delete_table": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: sqlmate.DeleteTableRequest;
    answers: sqlmate.DeleteTableResponse;
  };
  "GET /v1/internal/sqlmate/users/get_table_data": {
    path: undefined;
    query: {
      table_name: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: sqlmate.GetTableDataResponse;
  };
  "GET /v1/internal/sqlmate/users/get_tables": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: sqlmate.GetTablesResponse;
  };
  "POST /v1/internal/sqlmate/users/save_table": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: sqlmate.SaveTableRequest;
    answers: sqlmate.SaveTableResponse;
  };
  /** Return breakout streamer candidates for logged-in Court Vision users, and for guests. */
  "GET /v1/internal/streamers/breakout": {
    path: undefined;
    query: {
      /** Maximum candidates to return. Left out, it reads as 20. */
      limit?: number;
      /** Filter by NBA team abbreviation (e.g. LAL, BOS) */
      team?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: BreakoutResp;
  };
  "GET /v1/internal/teams/": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamGetResp;
  };
  "POST /v1/internal/teams/add": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: TeamAddReq;
    answers: TeamAddResp;
  };
  /**
   * Every team of the account at a glance: each one's state (needs you, your call, set, autopilot,
   * can't read) with the day's actions behind it, tonight's lineup, the matchup and its week, the
   * season line, and what is scheduled next. One team that can't be read never fails the others. Never
   * writes.
   */
  "GET /v1/internal/teams/overview": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamsOverviewResp;
  };
  "DELETE /v1/internal/teams/remove": {
    path: undefined;
    query: {
      team_id: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamRemoveResp;
  };
  "PUT /v1/internal/teams/update": {
    path: undefined;
    query: undefined;
    security: "HTTPBearer";
    takes: TeamUpdateReq;
    answers: TeamUpdateResp;
  };
  /** Today's recommended roster actions (start / IR / pickup), each ready to stage. Never writes. */
  "GET /v1/internal/teams/{team_id}/actions": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: DailyActionsResp;
  };
  /**
   * The team's log, newest first: each entry says what did it (`by`), what it is (`kind`) and carries
   * that row: a roster write with its moves, a settled pickup, a lane's event, one of Dime's
   * check-ins, a lineup alert email or, with `espn`, a move made on ESPN itself.
   */
  "GET /v1/internal/teams/{team_id}/activity": {
    path: {
      team_id: number;
    };
    query: {
      /** How far back to read. Left out, it reads as 7. */
      days?: number;
      /** At most this many entries, the newest. Left out, it reads as 80. */
      limit?: number;
      /**
       * Also list the moves made on ESPN itself (reads ESPN's transaction list; `espn_read` says
       * whether it could be read)
       */
      espn?: boolean;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamActivityResp;
  };
  /**
   * Our verdict on each player for each game date in the range (out, doubtful, questionable,
   * day_to_day, probable, available), the source that decided it and when it changed. A player with no
   * verdict that day has no row: ESPN's own status stands for him. Never reads ESPN.
   */
  "GET /v1/internal/teams/{team_id}/availability": {
    path: {
      team_id: number;
    };
    query: {
      /** First game date (ISO) (YYYY-MM-DD) */
      start: string;
      /** Last game date (ISO); start to end covers at most 14 dates, both included (YYYY-MM-DD) */
      end: string;
      /** NBA player ids, the matchup's two rosters (at most 60). Left out, it reads as []. */
      nba_ids?: number[];
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamAvailabilityResp;
  };
  /**
   * The Week desk after a press. The browser sends what the user has chosen (`choices`), the press
   * (`act`) and what is on screen (`look`); the answer (`desk`) is the choices the press leaves and
   * everything to draw: the week's grid and totals, every move still open and what it does, the tray,
   * the stream lanes, the race. Nothing is sent to ESPN. `read` says how much of the week to read
   * again: `kept` works on the week last read (a press), `live` reads tonight's box scores, `lineup`
   * today's board too, `all` everything. A week not read in the last quarter hour, or before a move
   * was sent, is read whole whatever `read` says. `period` is another week: a finished one, read-only,
   * or a later one, whose lineups can be set. An ask that names a day the week doesn't have is a 400
   * WEEK_BAD_ASK; a team with no matchup now answers with no data.
   */
  "POST /v1/internal/teams/{team_id}/desk": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes?: WeekDeskReq | null;
    answers: WeekDeskResp;
  };
  /**
   * The free agents weighed against the week as the user has it staged: everyone by what he adds to
   * the week or to a day (`ask`: `week`, `day`), one free agent against everyone he could replace
   * (`drops`), or everyone who could take a roster player's place (`replace`). The search behind the
   * list is kept for five minutes, or until a move is sent.
   */
  "POST /v1/internal/teams/{team_id}/desk/market": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes?: WeekDeskMarketReq | null;
    answers: WeekDeskMarketResp;
  };
  /**
   * The team's live holds (today's or later, not cleared), by first day, each with what it does and
   * Dime's reason.
   */
  "GET /v1/internal/teams/{team_id}/holds": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamHoldsResp;
  };
  /**
   * Apply a `steer` chip from the AI desk: its holds are set (each with the chip's reason) and the
   * holds it clears are cleared, in one transaction, and the chip is marked sent. Returns the team's
   * live holds then. 404 AI_PROPOSAL_NOT_FOUND (not the caller's, or not this team's); 409
   * AI_PROPOSAL_NOT_PENDING (already applied, dismissed, expired, or a check-in's shadow); 422
   * AI_PROPOSAL_MISMATCH (not a steer chip).
   */
  "POST /v1/internal/teams/{team_id}/holds": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: ApplyHoldsReq;
    answers: TeamHoldsResp;
  };
  /**
   * Clear one of the team's holds: from now on nothing reads it. Clearing one already cleared or past
   * its last day changes nothing. 404 HOLD_NOT_FOUND when it isn't this team's.
   */
  "DELETE /v1/internal/teams/{team_id}/holds/{hold_id}": {
    path: {
      team_id: number;
      hold_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: TeamHoldsResp;
  };
  /** Provider-detected league settings for an owned team (None until synced). */
  "GET /v1/internal/teams/{team_id}/league": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: LeagueGetResp;
  };
  /**
   * A trade, an add or a drop tested against the league: both teams' projected week and rank, playoff
   * weeks, projected wins, playoff and title odds before and after, with your matchups to come (ESPN
   * points leagues). Never sends the move.
   */
  "POST /v1/internal/teams/{team_id}/league/moves/test": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: LeagueMoveReq;
    answers: LeagueMoveTestResp;
  };
  /**
   * Every roster in the team's league projected under the league's scoring, the league's projections
   * as the team's benchmark, and playoff odds (ESPN points leagues).
   */
  "GET /v1/internal/teams/{team_id}/league/projections": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: LeagueProjectionResp;
  };
  /**
   * Each of the team's players against the streaming line: what the last stream lane worth running
   * adds to the lineup with the league's adds, matchup by matchup over a window of up to four matchups
   * (ESPN points leagues).
   */
  "GET /v1/internal/teams/{team_id}/league/streaming-line": {
    path: {
      team_id: number;
    };
    query: {
      /** A preset window; this_week when no matchups are given */
      window?: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season";
      /** The window's first matchup (wins over the preset) */
      first_matchup?: number;
      /** The window's last matchup */
      last_matchup?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: StreamingLineResp;
  };
  /**
   * Re-fetch the league's scoring settings from the provider and store them. Deliberately not wrapped
   * in `respond`: an ERROR envelope *with data* here is a soft warning ("provider settings
   * unavailable; using default points scoring") that the client renders, so it stays a 200.
   */
  "POST /v1/internal/teams/{team_id}/league/sync": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: LeagueSyncResp;
  };
  /**
   * The 1-for-1 and 2-for-1 trades with every other roster that both teams gain from over a window,
   * best for you first; your protected players are never offered (ESPN points leagues). Never sends a
   * trade.
   */
  "GET /v1/internal/teams/{team_id}/league/trades": {
    path: {
      team_id: number;
    };
    query: {
      /** A preset window; rest_of_season when no matchups are given */
      window?: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season";
      /** The window's first matchup (wins over the preset) */
      first_matchup?: number;
      /** The window's last matchup */
      last_matchup?: number;
      /** Search one team only, by its league team id */
      partner?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LeagueTradesResp;
  };
  /**
   * Every rostered player in the team's league and its best free agents priced over a window of
   * matchups under the league's scoring: expected games and points, what each adds to his roster's
   * lineup, ranks for the window and the rest of the season, and each roster's tiers against the
   * league's (ESPN points leagues).
   */
  "GET /v1/internal/teams/{team_id}/league/values": {
    path: {
      team_id: number;
    };
    query: {
      /** A preset window; this_week when no matchups are given */
      window?: "this_week" | "next_4" | "to_playoffs" | "playoffs" | "rest_of_season";
      /** The window's first matchup (wins over the preset) */
      first_matchup?: number;
      /** The window's last matchup */
      last_matchup?: number;
      /** Free agents to return. Left out, it reads as 50. */
      free_agents?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LeagueValuesResp;
  };
  /** Slots, eligibility, locks and game times for the team's current ESPN day, or a later one. */
  "GET /v1/internal/teams/{team_id}/lineup": {
    path: {
      team_id: number;
    };
    query: {
      /**
       * A later ESPN day to read; its board is writable like today's (POST .../moves with
       * expected_scoring_period_id = this day). Omit for today. 400 SCORING_PERIOD_OUT_OF_RANGE before
       * today or past the season's last day.
       */
      scoring_period_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LineupStateResp;
  };
  /** The team's stored lineups over a range of finished days, with the days that have none. */
  "GET /v1/internal/teams/{team_id}/lineup-snapshots": {
    path: {
      team_id: number;
    };
    query: {
      /** First day (YYYY-MM-DD). Default: the current matchup week. */
      from?: string;
      /** Last day (YYYY-MM-DD), at most 31 days after `from`. */
      to?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LineupSnapshotListResp;
  };
  /**
   * One team's roster and lineup slots as they stood on that day. The stored snapshot when there is
   * one; otherwise ESPN's own history of the day, read live (`source: provider_history`). 404
   * LINEUP_SNAPSHOT_NOT_FOUND when neither has it; 400 DATE_NOT_PAST for today or a later day.
   */
  "GET /v1/internal/teams/{team_id}/lineup-snapshots/{date}": {
    path: {
      team_id: number;
      /** A finished day (YYYY-MM-DD) */
      date: string;
    };
    query: {
      /** Another team in the same league (the opponent's ESPN team id). Default: this team. */
      provider_team_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: LineupSnapshotResp;
  };
  /**
   * Send slot moves to ESPN as one transaction for the board's day (`expected_scoring_period_id`,
   * today or later), then return the re-read board. @deprecated It is going away.
   */
  "POST /v1/internal/teams/{team_id}/lineup/moves": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: ApplyLineupMovesReq;
    answers: ApplyLineupMovesResp;
  };
  /** The fill-only moves Court Vision would make today. Never writes. */
  "GET /v1/internal/teams/{team_id}/lineup/plan": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: LineupPlanResp;
  };
  /**
   * Send one or several days' lineups to ESPN, soonest first, each worked out on the board ESPN has by
   * then. The answer says how each day went: a refused day ends the send, and the days before it stay
   * made. When it is the first, it is an error, as for a single day.
   */
  "POST /v1/internal/teams/{team_id}/lineups": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: SendLineupsReq;
    answers: SendLineupsResp;
  };
  /**
   * The moves, newest first, each with its day, matchup and two-week results, and a summary per source
   * (the desk, scheduled pickups, stream lanes, Dime, outside).
   */
  "GET /v1/internal/teams/{team_id}/move-outcomes": {
    path: {
      team_id: number;
    };
    query: {
      /** team: this team's moves; league: every team's in its league. Left out, it reads as "team". */
      scope?: "team" | "league";
      /** Only these sources */
      source?: ("you" | "scheduled" | "lane" | "dime" | "outside")[];
      /** Only moves that added or dropped this NBA player */
      player_id?: number;
      /** First day (YYYY-MM-DD) */
      since?: string;
      /** Left out, it reads as 50. */
      limit?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: MoveOutcomeListResp;
  };
  /** Pending pickups (soonest day first) and those settled in the last week (newest first). */
  "GET /v1/internal/teams/{team_id}/pickups": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: ScheduledPickupListResp;
  };
  /**
   * Schedule a pickup for a later ESPN day. The add/drop is made automatically at the earliest moment
   * it counts for that day — the previous day's first tip-off, or the rollover into the day when the
   * player to drop plays the day before — and is a no-op if the player is gone by then. The request is
   * checked against today's board and ESPN's pool before it is stored: 403 ROSTER_WRITE_DISABLED, 409
   * ROSTER_WRITE_BLOCKED, 400 SCORING_PERIOD_OUT_OF_RANGE (a day past the season), 422
   * SCHEDULED_PICKUP_INVALID with `data.reason` (not_future, add_not_available, drop_not_on_roster,
   * ...), 409 SCHEDULED_PICKUP_DUPLICATE when that player is already scheduled.
   */
  "POST /v1/internal/teams/{team_id}/pickups": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: SchedulePickupReq;
    answers: ScheduledPickupResp;
  };
  /**
   * Cancel a pending pickup. 404 when it is not this team's; 409 SCHEDULED_PICKUP_NOT_PENDING when it
   * already ran (or was cancelled); 409 SCHEDULED_PICKUP_IN_PROGRESS while an attempt is making it —
   * its outcome follows in a few minutes, and a deferred pickup can be cancelled again. `proposal_id`:
   * Dime's cancel_pickup chip for this pickup (the Dime autopilot plan, step 4), checked first (409
   * AI_PROPOSAL_NOT_PENDING, 422 AI_PROPOSAL_MISMATCH) and marked sent once the pickup is cancelled.
   */
  "DELETE /v1/internal/teams/{team_id}/pickups/{pickup_id}": {
    path: {
      team_id: number;
      pickup_id: number;
    };
    query: {
      proposal_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: ScheduledPickupResp;
  };
  /**
   * These players' averages a game over the season or their last N games, with fantasy points under
   * the team's league (null in a category league): the stats the Week desk's market shows beside its
   * free agents. A window counts games, not days. A player with no game this season has no line;
   * before the season's first game every line is last season's (`season`). Never reads ESPN.
   */
  "GET /v1/internal/teams/{team_id}/player-lines": {
    path: {
      team_id: number;
    };
    query: {
      /** 'season', or 'lN' for each player's last N games (l1 to l99). Left out, it reads as "season". */
      window?: string;
      /** NBA player ids (at most 200). Left out, it reads as []. */
      nba_ids?: number[];
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: PlayerLinesResp;
  };
  /** The team's protected players, by name. No ESPN call. */
  "GET /v1/internal/teams/{team_id}/protections": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: RosterProtectionsResp;
  };
  /**
   * Protect `player_id` (ESPN) on this team. He must be on the roster: today's on ESPN, or tomorrow's
   * once today's first game has tipped (a player added tonight). Protecting one already protected
   * changes nothing. What would drop him goes: the open stream lanes holding his spot are stopped and
   * the pending pickups dropping him are cancelled, each named in `cancelled`. One already being sent
   * to ESPN can't be cancelled and is named in `not_cancelled` (the check before ESPN still refuses it
   * unless it was out already), and so is one whose waiver claim ESPN couldn't take back. 422
   * PROTECTION_NOT_ON_ROSTER.
   */
  "PUT /v1/internal/teams/{team_id}/protections/{player_id}": {
    path: {
      team_id: number;
      player_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: RosterProtectionsResp;
  };
  /**
   * Unprotect `player_id`: from now on he can be dropped again. Nothing that protecting him cancelled
   * comes back. 404 PROTECTION_NOT_FOUND when he isn't protected.
   */
  "DELETE /v1/internal/teams/{team_id}/protections/{player_id}": {
    path: {
      team_id: number;
      player_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: RosterProtectionsResp;
  };
  /**
   * Pick up and/or release one player as a single ESPN transaction, then return the re-read board.
   * Failures keep the lineup editor's statuses — 403 ROSTER_WRITE_DISABLED, 409 ROSTER_WRITE_BLOCKED /
   * ROSTER_STALE (with the fresh board) / ROSTER_WRITE_REJECTED (ESPN's own sentence), 503
   * ROSTER_WRITE_UNAVAILABLE or ROSTER_WRITE_UNKNOWN (no answer, and ESPN can't be read to see) — plus
   * 422 ROSTER_TRANSACTION_INVALID with `data.reason` when the board or the player pool refuses the
   * request before ESPN is asked (a locked drop, a player on waivers, one already rostered, ...).
   * Roster limits are ESPN's call.
   */
  "POST /v1/internal/teams/{team_id}/roster/transactions": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: RosterTransactionReq;
    answers: RosterTransactionResp;
  };
  /**
   * The open lanes (active or paused, oldest first) and lanes that ended in the last week, each with
   * its latest projection and its events (newest first).
   */
  "GET /v1/internal/teams/{team_id}/stream-lanes": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: StreamLaneListResp;
  };
  /**
   * Start streaming `player_id`'s spot through the matchup's last day. The first decision is made when
   * a pickup for the first open day can first be made (possibly at once). `notify: desk` keeps the
   * lane from emailing. Besides the plan route's errors: 403 ROSTER_WRITE_DISABLED, 422
   * STREAM_LANE_INVALID `scheduled_out` (a pickup already scheduled drops that player).
   */
  "POST /v1/internal/teams/{team_id}/stream-lanes": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: StreamLaneStartReq;
    answers: StreamLaneResp;
  };
  /**
   * What a lane started now on `player_id`'s spot would do: who would hold the spot each remaining day
   * of the matchup, what each adds to that day's lineup, the gain over keeping the spot's player, and
   * the adds it would use. It is planned with the team's open lanes that decide its first day too
   * (they share the adds); `others` is their projections then. A projection only — the lanes re-plan
   * before each day with the players available then. Nothing is stored. 422 STREAM_LANE_INVALID with
   * `data.reason` (not_on_roster, on_ir, no_matchup_end, matchup_over); 409 STREAM_LANE_EXISTS (a lane
   * already streams that spot), STREAM_LANE_LIMIT (the team has four open lanes), ROSTER_WRITE_BLOCKED
   * for a league whose lineups can't be read from here day by day.
   */
  "POST /v1/internal/teams/{team_id}/stream-lanes/plan": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: StreamLanePlanReq;
    answers: StreamLanePlanResp;
  };
  /**
   * Stop a lane. A pickup it scheduled that hasn't run is cancelled with it; the player holding the
   * spot stays on the roster. 409 STREAM_LANE_BUSY while that pickup is being made (try again in a few
   * minutes); 404 STREAM_LANE_NOT_FOUND; 409 STREAM_LANE_ENDED. `proposal_id`: Dime's stop chip for
   * this lane, applied (see below).
   */
  "DELETE /v1/internal/teams/{team_id}/stream-lanes/{lane_id}": {
    path: {
      team_id: number;
      lane_id: number;
    };
    query: {
      proposal_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: StreamLaneResp;
  };
  /**
   * Pause (`status: paused`) or resume (`status: active`) a lane, or change `notify`. Pausing cancels
   * a pickup the lane scheduled that hasn't run, and that day is decided again on resume; 409
   * STREAM_LANE_BUSY while the pickup is being made. Resuming needs the spot's player still on the
   * roster (422 STREAM_LANE_INVALID `holder_gone`) and no pickup scheduled that drops them
   * (`scheduled_out`); a lane resumed after its matchup's last open day ends instead. 404
   * STREAM_LANE_NOT_FOUND; 409 STREAM_LANE_ENDED.
   */
  "PATCH /v1/internal/teams/{team_id}/stream-lanes/{lane_id}": {
    path: {
      team_id: number;
      lane_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: StreamLaneUpdateReq;
    answers: StreamLaneResp;
  };
  /**
   * Rank the free agents this team could pick up for the week it is (or will be) playing. Each
   * candidate says whether the pickup is immediate (`acquisition_status: free_agent`) or a waiver
   * claim (`waivers`, clearing on `waivers_until`). Before opening night the picks are for week 1
   * (`upcoming: true`). A 200 with `data: null` means there is no matchup on the calendar.
   */
  "POST /v1/internal/teams/{team_id}/streamers/find": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: StreamerFindReq;
    answers: StreamerResp;
  };
  /**
   * The team's matchup week with the desk's what-ifs (staged moves and drops, a previewed add or lane
   * chain, the lineup mode, the day on view, days autoslot planned): the week's players and games
   * (`source`) and every day's lineup, cells and totals (`grid`). Reads the provider's matchup once
   * (its days and tonight's box scores), ESPN's board for each day it will answer for and our
   * verdicts, and has the features service work the week out. An empty body is the week as ESPN holds
   * it. An ask that names a day the week doesn't have is a 400 WEEK_BAD_ASK; a team with no matchup
   * now answers with no data.
   */
  "POST /v1/internal/teams/{team_id}/week": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes?: WeekAsk | null;
    answers: TeamWeekResp;
  };
  /**
   * The free agents by what each adds to the projected week, with the cheapest player to lose given up
   * when the roster is full. With `day`, only those who play it, by what each adds to it.
   */
  "GET /v1/internal/terminal/{team_id}/fa": {
    path: {
      team_id: number;
    };
    query: {
      /** A day of the week, by index */
      day?: number;
      /** C, G, PG/SF: any of the positions named */
      pos?: string;
      /** How many; default 15 */
      n?: number;
      /** Only those on waivers, or only those free to add */
      status?: "waivers" | "free";
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalFreeAgentsResp;
  };
  /**
   * A night's games, each with who of the team's matchup plays in it when the night is one of the
   * week's. A night it can't read is a 400 NIGHT_INVALID.
   */
  "GET /v1/internal/terminal/{team_id}/games": {
    path: {
      team_id: number;
    };
    query: {
      /** today, tomorrow, yesterday, a weekday, 12/25 or 2026-12-25 */
      when?: string;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalGamesResp;
  };
  /**
   * The changes made to the roster and the lineups in the last two weeks, newest first: by you, by an
   * automation, by Dime, or on ESPN itself. `ok` is false for one ESPN refused or that never ran.
   */
  "GET /v1/internal/terminal/{team_id}/log": {
    path: {
      team_id: number;
    };
    query: {
      /** How many changes; default 12 */
      n?: number;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalLogResp;
  };
  /**
   * Who one of the terminal's macros names on the team's week as ESPN holds it, each with a note: the
   * best free agents by what each adds to the week (`fa`, from `day` when a pickup can be scheduled
   * for it), the cheapest player who can be dropped now (`worst`), your players ruled out (`out`),
   * starters with no game (`idle`) and bench players with one (`bench`) on the day, and the opponent's
   * roster (`opp`). A macro that names nobody says why (`error`). Reads today's lineup from ESPN
   * again; `fa` reads the market's search, kept for five minutes. A day the week doesn't have is a 400
   * WEEK_BAD_ASK, a time zone that isn't one a 400 TZ_INVALID.
   */
  "GET /v1/internal/terminal/{team_id}/macros/{name}": {
    path: {
      team_id: number;
      /** The macro: fa, worst, out, idle, bench or opp */
      name: "fa" | "worst" | "out" | "idle" | "bench" | "opp";
    };
    query: {
      /** The day the prompt is in, by index in the week; default today */
      day?: number;
      /** How many `@fa` names; default 10 */
      n?: number;
      /** IANA time zone for tip times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalMacroResp;
  };
  /**
   * The score and the projected finish, a category league's categories and record, the chance to win,
   * and one day spot against spot (`day`; today without one).
   */
  "GET /v1/internal/terminal/{team_id}/matchup": {
    path: {
      team_id: number;
    };
    query: {
      /** A day of the week, by index */
      day?: number;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalMatchupResp;
  };
  /** One player's verdict and latest news items, or without one the latest on the roster. */
  "GET /v1/internal/terminal/{team_id}/news": {
    path: {
      team_id: number;
    };
    query: {
      /** NBA player id */
      player?: number;
      /** ESPN player id, without an NBA one */
      espn_id?: number;
      /** How many items; default 10 */
      n?: number;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalNewsResp;
  };
  /** The pickups scheduled for later days, what became of the last week's, and the adds left. */
  "GET /v1/internal/terminal/{team_id}/pickups": {
    path: {
      team_id: number;
    };
    query: {
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalPickupsResp;
  };
  /**
   * What one of the terminal's writes would do on the team's week as ESPN holds it, as the shell
   * prints it above `Send to ESPN? [y/N]`: `swap` two players' slots, `start` or `bench` one on the
   * day, `drop` one, `add` a free agent (for an open spot or in place of one of yours; on a later day
   * the prompt is in, a pickup scheduled for that day), `ir` an injured player to an IR spot, `auto`
   * the best lineup for the day or for every day left in the week, `cancel` a pickup still to be made.
   * Nothing is sent: the plan is kept for 15 minutes under its `id` for the send. Reads today's lineup
   * from ESPN again; `add` reads the market's search too. A write the week can't take is a 400
   * TERMINAL_PLAN_REFUSED with the reason as the message; a day the week doesn't have a 400
   * WEEK_BAD_ASK, a time zone that isn't one a 400 TZ_INVALID.
   */
  "POST /v1/internal/terminal/{team_id}/plans": {
    path: {
      team_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: TerminalPlanReq;
    answers: TerminalPlanResp;
  };
  /** Let go of a plan that won't be sent. The same answer whether it was kept or not. */
  "DELETE /v1/internal/terminal/{team_id}/plans/{plan_id}": {
    path: {
      team_id: number;
      /** The plan's id, from its plan */
      plan_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: BaseResponse;
  };
  /**
   * Send a plan to ESPN, once. Its write is planned again on the week read now and made only when it
   * comes out the same (a lineup that moved since sends nothing), through the Week desk's own write
   * paths. Whether it was made is `ok`, with the sentence the shell prints: a refusal, ESPN's or ours,
   * is `ok` false, never an error status. A plan that is gone (expired, sent, forgotten, or not yours)
   * is a 404 TERMINAL_PLAN_GONE.
   */
  "POST /v1/internal/terminal/{team_id}/plans/{plan_id}/send": {
    path: {
      team_id: number;
      /** The plan's id, from its plan */
      plan_id: number;
    };
    query: undefined;
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalSentResp;
  };
  /**
   * A side's players in lineup order: each day's game, what each is worth a game, his health and what
   * is up with him (protected, streamed, leaving for a scheduled pickup).
   */
  "GET /v1/internal/terminal/{team_id}/roster": {
    path: {
      team_id: number;
    };
    query: {
      /** The opponent's */
      them?: boolean;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalRosterResp;
  };
  /**
   * Today's moves, as the Week desk lists them (`GET /teams/{team_id}/actions`), each with the
   * terminal command that makes it.
   */
  "GET /v1/internal/terminal/{team_id}/today": {
    path: {
      team_id: number;
    };
    query: {
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalTodayResp;
  };
  /**
   * The terminal's layout of the team's week as ESPN holds it (`TeamWeek`): its days, both sides'
   * totals and each player's cells, what `ls` prints in the pane and in `cv`. With `market`, the free
   * agents the market lists for the week are among its players (`marketReady`), for an `add` to name;
   * they are the market's search, kept for five minutes. A time zone that isn't one is a 400
   * TZ_INVALID.
   */
  "GET /v1/internal/terminal/{team_id}/week": {
    path: {
      team_id: number;
    };
    query: {
      /** IANA time zone for tip times (America/Chicago); default ET */
      tz?: string;
      /** Also name the free agents the market lists for the week */
      market?: boolean;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalWeekResp;
  };
  /**
   * Who in the team's league has a player: the team, or nobody (free to add, or on waivers). ESPN
   * leagues only.
   */
  "GET /v1/internal/terminal/{team_id}/whereis": {
    path: {
      team_id: number;
    };
    query: {
      /** NBA player id */
      player?: number;
      /** ESPN player id */
      espn_id?: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: TerminalWhereResp;
  };
  /**
   * Initiate Yahoo OAuth flow. Returns the Yahoo authorization URL that the frontend should redirect
   * to (503 YAHOO_NOT_CONFIGURED when the client credentials are missing). The callback lands on
   * `return_to` with `?yahoo_connected=true&yahoo_connection=<id>` or `?yahoo_error=<code>` added.
   */
  "GET /v1/internal/yahoo/authorize": {
    path: undefined;
    query: {
      /**
       * Frontend path the callback sends the browser back to, e.g. `/week`; a path on the app's own
       * origin only (optionally with a query), at most 200 characters. Anything else is ignored and
       * the callback returns to the Account desk.
       */
      return_to?: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: YahooAuthUrlResponse;
  };
  /**
   * Handle Yahoo OAuth callback. This endpoint is called by Yahoo after the user authorizes the app.
   * It exchanges the authorization code for tokens and redirects to the frontend. Anybody can call it,
   * so how it went is measured only with a state that we signed.
   */
  "GET /v1/internal/yahoo/callback": {
    path: undefined;
    query: {
      /** Authorization code from Yahoo */
      code?: string;
      /** State token for CSRF protection */
      state?: string;
      /** Error code if authorization failed */
      error?: string;
      /** Error description */
      error_description?: string;
    };
    security: undefined;
    takes: undefined;
    answers: unknown;
  };
  /**
   * Get all Yahoo fantasy basketball leagues for the authenticated user. Takes the connection id
   * issued by the callback rather than the access token itself, so no Yahoo credential ever appears in
   * a URL. A rejected token is a 403 PROVIDER_AUTH_EXPIRED; a Yahoo outage a 502/504.
   */
  "GET /v1/internal/yahoo/leagues": {
    path: undefined;
    query: {
      /** Opaque Yahoo connection id from the OAuth callback */
      connection_id: number;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: YahooLeaguesResponse;
  };
  /** Get all teams in a specific Yahoo league. Use this to let the user select which team they own. */
  "GET /v1/internal/yahoo/teams": {
    path: undefined;
    query: {
      /** Opaque Yahoo connection id from the OAuth callback */
      connection_id: number;
      /** Yahoo league key */
      league_key: string;
    };
    security: "HTTPBearer";
    takes: undefined;
    answers: YahooTeamsResponse;
  };
  /**
   * Get live stats for all players with games today. Returns current box score stats for every player
   * in an active or recently-completed game, ordered by fantasy points descending. Written every 15
   * seconds by the live pipeline while games are on; `live_age_ms` says how old its newest write is
   * (core/live_age.py).
   */
  "GET /v1/live/players/today": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: LivePlayersResp;
  };
  /**
   * Returns players with significant ownership changes over a specified period. Uses velocity-based
   * ranking by default, which measures relative change: - 5% → 15% = +200% velocity (breakout player)
   * - 60% → 65% = +8% velocity (established player with small uptick) This surfaces emerging players
   * better than absolute change alone.
   */
  "GET /v1/ownership/trending": {
    path: undefined;
    query: {
      /** Lookback period in days. Left out, it reads as 7. */
      days?: number;
      /** Minimum ownership change in percentage points. Left out, it reads as 5.0. */
      min_change?: number;
      /** Minimum ownership % to filter noise from deep roster players. Left out, it reads as 3.0. */
      min_ownership?: number;
      /** Sort by velocity (relative change) or change (absolute). Left out, it reads as "velocity". */
      sort_by?: "velocity" | "change";
      /** Trend direction. Left out, it reads as "both". */
      direction?: "up" | "down" | "both";
      /** Maximum players per direction. Left out, it reads as 20. */
      limit?: number;
    };
    security: undefined;
    takes: undefined;
    answers: OwnershipTrendingResp;
  };
  /** Count a page that was opened, and keep how fast the pages were. Who it was is never kept. */
  "POST /v1/pages/seen": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: PagesSeen;
    answers: undefined;
  };
  /** List NBA players with optional filters for team, position, games played, and name search. */
  "GET /v1/players/": {
    path: undefined;
    query: {
      /** Filter by team abbreviation (e.g., LAL) */
      team?: string;
      /** Filter by position (G, F, C) */
      position?: string;
      /** Minimum games played */
      min_games?: number;
      /** Search by player name */
      name?: string;
      /** Maximum results. Left out, it reads as 50. */
      limit?: number;
      /** Offset for pagination */
      offset?: number;
    };
    security: undefined;
    takes: undefined;
    answers: PlayersListResp;
  };
  /**
   * Search the NBA player dimension rather than season statistics. Results include mapped rookies and
   * players without games, with NBA/ESPN identities and profile freshness timestamps.
   */
  "GET /v1/players/search": {
    path: undefined;
    query: {
      /** Player name, NBA ID, or ESPN ID */
      q: string;
      /** Maximum results. Left out, it reads as 10. */
      limit?: number;
      /** Offset for pagination */
      offset?: number;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerSearchResp;
  };
  /**
   * Returns every NBA player with a game this season: his team, his averages a game and whether he is
   * hurt, in one answer. Before opening night it is last season's.
   */
  "GET /v1/players/season": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: SeasonPlayersResp;
  };
  /**
   * Retrieve detailed statistics for a player by ID or name/team combination. Use the `window`
   * parameter to get averages over a specific game window.
   */
  "GET /v1/players/stats": {
    path: undefined;
    query: {
      /** ESPN player ID; takes precedence over player_id */
      espn_id?: number;
      /** NBA player ID (distinct from espn_id) */
      player_id?: number;
      /** Player name (used for public/roster lookup) */
      name?: string;
      /** Player team abbreviation (used with name) */
      team?: string;
      /**
       * Stat window for averages: 'season' for full season, or 'lN' for last N games (e.g. l5, l10,
       * l15). Left out, it reads as "season".
       */
      window?: string;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerStatsResp;
  };
  /** Retrieve the recent game log for a player showing box scores for each game. */
  "GET /v1/players/{player_id}/games": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: {
      /** Number of games to return. Left out, it reads as 10. */
      limit?: number;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerGamesResp;
  };
  /**
   * The news items about a player, newest first, from ESPN's injury notes and player news, Rotowire
   * and RealGM: source, time, headline, blurb, attribution and link.
   */
  "GET /v1/players/{player_id}/news": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: {
      /** How far back. Left out, it reads as 7. */
      days?: number;
      /** Left out, it reads as 20. */
      limit?: number;
    };
    security: undefined;
    takes: undefined;
    answers: NewsListResp;
  };
  /**
   * Get the current fantasy ownership percentage for a player, its change over the last `days`, and
   * every day's reading of this season.
   */
  "GET /v1/players/{player_id}/ownership": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: {
      /** Lookback window in days for trend comparison. Left out, it reads as 14. */
      days?: number;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerOwnershipResp;
  };
  /** Get percentile ranks for a player's stats compared to all qualifying players. */
  "GET /v1/players/{player_id}/percentiles": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: {
      /** Minimum games played to qualify. Left out, it reads as 20. */
      min_games?: number;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerPercentilesResp;
  };
  /**
   * Return NBA/ESPN identity fields and the latest biographical profile snapshot. A known player whose
   * profile has not been ingested returns data with profile=null.
   */
  "GET /v1/players/{player_id}/profile": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: PlayerProfileResp;
  };
  /**
   * Projected games and per-game statistics from the latest ESPN projection snapshot in the requested
   * season. Shooting rates are recomputed from makes/attempts on a 0–1 scale. Missing measurements
   * remain null. A known player without a projection returns success with data=null; an unknown NBA
   * player ID returns 404.
   */
  "GET /v1/players/{player_id}/projection": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: {
      /** NBA season; defaults to the configured active season */
      season?: string;
      /** Latest snapshot on or before this date; omit for latest (YYYY-MM-DD) */
      as_of?: string;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerProjectionResp;
  };
  /**
   * Get a player's current injury status. Only reports from the last 7 days count; a player whose
   * latest report is older has no current status and `data` is null.
   */
  "GET /v1/players/{player_id}/status": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: PlayerStatusResp;
  };
  /**
   * Retrieve trend data for a player including performance over different periods and ownership
   * changes.
   */
  "GET /v1/players/{player_id}/trends": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: PlayerTrendsResp;
  };
  /**
   * Returns all NBA players ranked by fantasy points (`format=points`, the default) or by summed
   * per-category z-scores for head-to-head category leagues (`format=categories`). Use `window=7`,
   * `window=14`, or `window=30` for rolling averages over the last N calendar days. Omit for
   * full-season rankings. Responses are cached briefly and carry an `ETag`; a conditional request with
   * `If-None-Match` is answered 304.
   */
  "GET /v1/rankings/": {
    path: undefined;
    query: {
      /** Rolling day window for averages: 7, 14, or 30. Omit for full-season. */
      window?: 7 | 14 | 30;
      /**
       * Ranking format: `points` (fantasy points) or `categories` (sum of category z-scores). Left
       * out, it reads as "points".
       */
      format?: "points" | "categories";
      /**
       * Comma-separated category keys for `format=categories`; defaults to standard 9-cat. Allowed:
       * pts, reb, ast, stl, blk, tov, fgm, fga, fg_pct, ftm, fta, ft_pct, fg3m, fg3a, fg3_pct.
       */
      categories?: string;
      /**
       * Minimum games played to be ranked (`format=categories` only). Defaults to 1 for every window —
       * the floor is an opt-in filter.
       */
      min_games?: number;
    };
    security: undefined;
    takes: undefined;
    answers: RankingsResp;
  };
  /**
   * ESPN editorial draft ranks, ADP, auction values, position eligibility, and injury status. These
   * are preseason market snapshots, separate from Court Vision performance rankings. Includes mapped
   * players without game stats. Missing values are null and sort last; ties sort by NBA player ID.
   * `as_of` selects the newest snapshot on or before that date. An unavailable snapshot returns an
   * empty success response; there is no cross-season fallback.
   */
  "GET /v1/rankings/espn": {
    path: undefined;
    query: {
      /** NBA season, e.g. 2026-27; defaults to the configured active season */
      season?: string;
      /** Latest snapshot on or before this date; omit for latest (YYYY-MM-DD) */
      as_of?: string;
      /** Case- and accent-insensitive name search */
      name?: string;
      /** rank/adp ascend; auction values descend; nulls last. Left out, it reads as "rank". */
      sort_by?: "rank" | "adp" | "auction_value" | "auction_value_avg";
      /** Left out, it reads as 50. */
      limit?: number;
      offset?: number;
    };
    security: undefined;
    takes: undefined;
    answers: ESPNMarketResp;
  };
  /**
   * Compare the union of players in two independently resolved ESPN market snapshots. Each selector
   * uses the newest snapshot on or before its date. Positive rank and ADP changes mean an earlier,
   * improved position; positive auction changes mean an increase. Entrants, exits, and missing
   * measurements remain null instead of becoming zero. If the selectors cannot resolve two distinct
   * snapshots, the response is a successful empty collection.
   */
  "GET /v1/rankings/espn/movement": {
    path: undefined;
    query: {
      /** Resolve the before snapshot on or before this date (YYYY-MM-DD) */
      from_as_of: string;
      /** Resolve the after snapshot on or before this date (YYYY-MM-DD) */
      to_as_of: string;
      /** NBA season; defaults to the configured active season */
      season?: string;
      /** Case- and accent-insensitive name search */
      name?: string;
      /** Metric used to filter and order movement. Left out, it reads as "rank". */
      metric?: "rank" | "adp" | "auction_value" | "auction_value_avg";
      /** Return risers, fallers, or both. Left out, it reads as "both". */
      direction?: "up" | "down" | "both";
      /** Maximum results. Left out, it reads as 50. */
      limit?: number;
      /** Offset for pagination */
      offset?: number;
    };
    security: undefined;
    takes: undefined;
    answers: ESPNMarketMovementResp;
  };
  /**
   * Court Vision's two standard rest-of-season boards as stored this morning: ESPN default points
   * (`points`) and standard 9-cat (`categories`). Each player carries his rank and per-game value on
   * both, the places he gained since the previous stored board (`move_1d`) and since the board of a
   * week ago (`move_7d`), and ESPN's own draft rank that day. `compared` names the two earlier boards;
   * a move against a board that does not exist is null, never zero. The boards are rebuilt once a
   * morning from box scores and availability, and price each player from that day to the end of the
   * season; `GET /v1/rankings/` ranks what players have scored so far. Before the first board of a
   * season is stored the response is a successful empty one. Responses are cached briefly and carry an
   * `ETag`; a conditional request with `If-None-Match` is answered 304.
   */
  "GET /v1/rankings/live": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: LiveRankingsResp;
  };
  /**
   * One player's place on this morning's two boards with his moves over a day and a week, how long
   * ESPN has held its own rank for him, and his rank on every stored day of the season, oldest first.
   * `points` and `categories` are null when he is not on the newest board; his history still lists the
   * days he was. A player with no stored rank this season returns a successful response with an empty
   * history.
   */
  "GET /v1/rankings/live/players/{player_id}": {
    path: {
      /** NBA player ID */
      player_id: number;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: LivePlayerRankResp;
  };
  /**
   * Returns every fantasy week of the active season with start/end dates, the current week number, and
   * a `season` block (key, dates, phase).
   */
  "GET /v1/schedule/weeks": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: ScheduleWeeksResp;
  };
  /** Every sport people can add a team of. It changes only with a release, so it may be kept a while. */
  "GET /v1/sports": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: SportsResp;
  };
  "POST /v1/sqlmate/query": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: sqlmate.QueryRequest;
    answers: sqlmate.QueryResponse;
  };
  "GET /v1/sqlmate/schema": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: sqlmate.SchemaTable[];
  };
  /**
   * Returns the latest season-to-date statistics of all NBA teams in one answer, for records,
   * standings and league ranks.
   */
  "GET /v1/teams/": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: NBATeamsResp;
  };
  /**
   * Returns each player's box score line in each of the team's games this season, for averages over
   * any days of it. A traded player has only the games he played for this team.
   */
  "GET /v1/teams/{team_abbrev}/lines": {
    path: {
      /** Team abbreviation (e.g., LAL, BOS, GSW) */
      team_abbrev: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: TeamLinesResp;
  };
  /** Returns the live, most recent, or next upcoming game for an NBA team. */
  "GET /v1/teams/{team_abbrev}/live-game": {
    path: {
      /** Team abbreviation (e.g., LAL, BOS, GSW) */
      team_abbrev: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: NBATeamLiveGameResp;
  };
  /**
   * Returns players with last known season-stat team assignments, per-game averages, and injury
   * status. Each player's latest row is used, including inactive players. The response reports the
   * season served; before opening night this may be the previous season. This is not an authoritative
   * current roster feed.
   */
  "GET /v1/teams/{team_abbrev}/roster": {
    path: {
      /** Team abbreviation (e.g., LAL, BOS, GSW) */
      team_abbrev: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: NBATeamRosterResp;
  };
  /** Returns the schedule for an NBA team including upcoming and past games. */
  "GET /v1/teams/{team_abbrev}/schedule": {
    path: {
      /** Team abbreviation (e.g., LAL, BOS, GSW) */
      team_abbrev: string;
    };
    query: {
      /** Only return future games */
      upcoming?: boolean;
      /** Maximum number of games to return. Left out, it reads as 20. */
      limit?: number;
    };
    security: undefined;
    takes: undefined;
    answers: TeamScheduleResp;
  };
  /** Returns the latest season-to-date statistics for an NBA team. */
  "GET /v1/teams/{team_abbrev}/stats": {
    path: {
      /** Team abbreviation (e.g., LAL, BOS, GSW) */
      team_abbrev: string;
    };
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: NBATeamStatsResp;
  };
  /** A night's games, tips in the reader's zone. A night it can't read is a 400 NIGHT_INVALID. */
  "GET /v1/terminal/games": {
    path: undefined;
    query: {
      /** today, tomorrow, yesterday, a weekday, 12/25 or 2026-12-25 */
      when?: string;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: undefined;
    takes: undefined;
    answers: TerminalGamesResp;
  };
  /** One player's verdict and latest news items, or without one the league's latest. */
  "GET /v1/terminal/news": {
    path: undefined;
    query: {
      /** NBA player id */
      player?: number;
      /** ESPN player id, without an NBA one */
      espn_id?: number;
      /** How many items; default 10 */
      n?: number;
      /** IANA time zone for times (America/Chicago); default ET */
      tz?: string;
    };
    security: undefined;
    takes: undefined;
    answers: TerminalNewsResp;
  };
  /** Keep the browser's timing of earlier requests. An entry that isn't one is dropped. */
  "POST /v1/timings/browser": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: BrowserTimings;
    answers: undefined;
  };
  /** What never changes about the sample: its breakouts, each team's games and the finished weeks. */
  "GET /v1/week/sample": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: undefined;
    answers: SampleWeekResp;
  };
  /** The sample team's moves for today. */
  "POST /v1/week/sample/actions": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes?: SampleBase | null;
    answers: DailyActionsResp;
  };
  /**
   * The sample desk after a press, as `POST /teams/{id}/desk` answers a real team's. `sent` is what
   * was sent in the demo so far, oldest first: the week is worked out after it, and the send that
   * can't be made is refused as a real one is.
   */
  "POST /v1/week/sample/desk": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes?: SampleDeskReq | null;
    answers: SampleDeskResp;
  };
  /** The sample's free agents weighed against the week on the desk. */
  "POST /v1/week/sample/desk/market": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes?: SampleMarketReq | null;
    answers: WeekDeskMarketResp;
  };
  /** What a stream lane on a player's spot would do. */
  "POST /v1/week/sample/lane-plan": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: SampleLaneReq;
    answers: StreamLanePlanResp;
  };
  /**
   * The sample's players' averages over the season or their last N games, as `GET
   * /teams/{id}/player-lines` gives a real team's: their own real games, on the standard scoring.
   */
  "GET /v1/week/sample/player-lines": {
    path: undefined;
    query: {
      /** 'season', or 'lN' for each player's last N games (l1 to l99). Left out, it reads as "season". */
      window?: string;
    };
    security: undefined;
    takes: undefined;
    answers: PlayerLinesResp;
  };
  /**
   * Who one of the terminal's macros names on the sample week, as `GET /terminal/{id}/macros/{name}`
   * answers a real team's.
   */
  "POST /v1/week/sample/terminal/macros/{name}": {
    path: {
      /** The macro: fa, worst, out, idle, bench or opp */
      name: "fa" | "worst" | "out" | "idle" | "bench" | "opp";
    };
    query: undefined;
    security: undefined;
    takes?: SampleTerminalMacroReq | null;
    answers: TerminalMacroResp;
  };
  /**
   * What one of the terminal's writes would do on the sample week, as `POST /terminal/{id}/plans`
   * answers a real team's, and the send that makes it (`sent`). Nothing is kept: a `y` adds `sent` to
   * what the demo has sent, and the next ask refuses it if the week can't take it.
   */
  "POST /v1/week/sample/terminal/plans": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes: SampleTerminalPlanReq;
    answers: SampleTerminalPlanResp;
  };
  /**
   * The terminal's layout of the sample week, as `GET /terminal/{id}/week` answers a real team's (team
   * id 1, the app's demo team).
   */
  "POST /v1/week/sample/terminal/week": {
    path: undefined;
    query: undefined;
    security: undefined;
    takes?: SampleTerminalWeekReq | null;
    answers: TerminalWeekResp;
  };
  /**
   * What the terminal's `today`, `matchup`, `fa`, `roster`, `games` and `pickups` read of the sample
   * team, as `GET /terminal/{team_id}/{what}` answers a real team's.
   */
  "POST /v1/week/sample/terminal/{what}": {
    path: {
      what: "today" | "matchup" | "fa" | "roster" | "games" | "pickups";
    };
    query: undefined;
    security: undefined;
    takes?: SampleReadReq | null;
    answers: SampleReadResp;
  };
}
