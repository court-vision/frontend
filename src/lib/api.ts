import { ApiError } from "./api-error";
import {
  fetchJson,
  nullOn404,
  unwrap,
  unwrapWithMessage,
  type GetTokenFn,
  type RequestOptions,
} from "./http";
import {
  API_BASE,
  LIVE_API,
  TEAMS_API,
  RANKINGS_API,
  RANKINGS_INTERNAL_API,
  PLAYERS_API,
  MATCHUPS_API,
  STREAMERS_API,
  YAHOO_API,
  GAMES_API,
  OWNERSHIP_API,
  SCHEDULE_API,
  SAMPLE_WEEK_API,
  TERMINAL_API,
  TERMINAL_INTERNAL_API,
  NOTIFICATIONS_API,
  API_KEYS_API,
  DRAFTS_API,
  CONNECTIONS_API,
  CV_API,
  AI_API,
} from "@/endpoints";
import type {
  LeagueInfoRequest,
  TeamResponseData,
  TeamGetResponse,
  TeamAddResponse,
  TeamRemoveResponse,
  TeamUpdateResponse,
  LeagueDetail,
  LeagueGetResponse,
  LeagueSyncResponse,
} from "@/types/team";
import type {
  EspnAccountTeam,
  EspnAccountTeamsResponse,
  EspnConnectRequest,
  ProviderConnection,
  ProviderConnectionDeleteResponse,
  ProviderConnectionListResponse,
  ProviderConnectionResponse,
} from "@/types/connections";
import type { CvLogin, CvLoginResponse, CvTerminal, CvTerminalsResponse } from "@/types/cv";
import type {
  ScheduleWeeksData,
} from "@/types/lineup";
import type { RankingsMeta, RankingsParams, RankingsPlayer, RankingsResult } from "@/types/rankings";
import type { TeamHolds, TeamHoldsResponse } from "@/types/team-hold";
import type { RosterProtections, RosterProtectionsResponse } from "@/types/roster-protection";
import type { DailyActionsData, DailyActionsResponse } from "@/types/daily-actions";
import type { TeamActivityData, TeamActivityResponse } from "@/types/team-activity";
import type { TeamsOverviewData, TeamsOverviewResponse } from "@/types/team-overview";
import type {
  LeagueProjectionData,
  LeagueProjectionResponse,
  LeagueTradesData,
  LeagueTradesResponse,
  LeagueValuesData,
  LeagueValuesResponse,
  StreamingLineData,
  StreamingLineResponse,
  ValueWindowKey,
} from "@/types/team-desk";
import type { TeamAvailabilityData, TeamAvailabilityResponse } from "@/types/availability";
import type { PlayerLinesData, PlayerLinesResponse } from "@/types/player-lines";
import { normalizeParams, toApiQuery } from "@/lib/rankings-params";
import type { PlayerStats, PercentileData, PlayerStatusData, PlayerOwnershipData } from "@/types/player";
import type { NewsListData } from "@/types/news";
import type { BaseApiResponse } from "@/types/auth";
import type {
  AiAsk,
  AiAskResponse,
  AiAsks,
  AiAsksResponse,
  AiAutopilotResponse,
  AiAutopilotChange,
  AiAutopilotTeam,
  AiCheckin,
  AiCheckinRunKind,
  AiCheckinResponse,
  AiCheckins,
  AiCheckinsResponse,
  AiConversation,
  AiConversationListResponse,
  AiConversationResponse,
  AiConversationSummary,
  AiDecisionVerdictResponse,
  AiFeatures,
  AiFeedback,
  AiNote,
  AiNoteCreateRequest,
  AiNoteEditRequest,
  AiNoteListResponse,
  AiNoteResponse,
  AiProposalCheck,
  AiProposalChip,
  AiProposalDismissResponse,
  AiProposalResponse,
  AiSettingsResponse,
  AiTimeline,
  AiTimelineResponse,
  AiTurnCommentResponse,
  AiTurnFeedbackResponse,
  AiUsage,
  AiUsageResponse,
  AiVerdict,
  MoveOutcomeList,
  MoveOutcomeListResponse,
  MoveScope,
} from "@/types/ai";
import type {
  ESPNMarketData,
  ESPNMarketMovementData,
  LivePlayerRankData,
  LiveRankingsData,
  MarketDirection,
  MarketSort,
  PlayerProfileData,
  PlayerProjectionData,
  PlayerSearchData,
  PlayerTrendsData,
} from "@/types/scout";
import type { GameDetailData, GamePlaysData, GamesOnDateData, TeamScheduleData, NBATeamLiveGameData } from "@/types/games";
import type { NBATeamStatsData, NBATeamRosterData } from "@/types/nba-team";
import type {
  MatchupData,
  MatchupResponse,
  AvgWindow,
  LiveMatchupData,
  LiveMatchupResponse,
  WeeklyMatchupData,
  WeeklyMatchupResponse,
  PastWeeksData,
  PastWeeksResponse,
  MatchupScoreHistory,
  MatchupScoreHistoryResponse,
} from "@/types/matchup";
import type { StreamerData, StreamerFindRequest, StreamerResponse } from "@/types/streamer";
import type {
  SampleDeskData,
  SampleSent,
  SampleWeek,
  WeekDeskData,
  WeekDeskRequest,
  WeekMarketData,
  WeekMarketRequest,
} from "@/types/week-desk";
import type {
  YahooAuthUrlResponse,
  YahooLeaguesResponse,
  YahooTeamsResponse,
  YahooLeague,
  YahooTeam,
} from "@/types/yahoo";
import type { OwnershipTrendingData, OwnershipTrendingParams } from "@/types/ownership";
import type {
  ApiKeyListItem,
  ApiKeyListResponse,
  CreateApiKeyRequest,
  CreateApiKeyResponse,
} from "@/types/api-keys";
import type { BreakoutData, BreakoutResponse } from "@/types/breakout";
import type { MacroAnswer, Plan, PlanOp, Sent, TeamWeek, TerminalOp } from "@/lib/terminal-data";
import type { LivePlayersData, LivePlayersResponse } from "@/types/live";
import type {
  NotificationPreference,
  NotificationPreferenceRequest,
  NotificationPreferenceResponse,
  NotificationTeamPreference,
  NotificationTeamPreferenceRequest,
  NotificationTeamPreferenceListResponse,
  NotificationTeamPreferenceSingleResponse,
  PushDeviceRequest,
  PushState,
  PushStateResponse,
  PushTestResponse,
  PushTestResult,
} from "@/types/notifications";
import type {
  ApplyLineupMovesData,
  ApplyLineupMovesRequest,
  ApplyLineupMovesResponse,
  LineupPlanData,
  LineupPlanResponse,
  LineupState,
  LineupStateResponse,
} from "@/types/lineup-editor";
import type {
  RosterTransactionData,
  RosterTransactionRequest,
  RosterTransactionResponse,
} from "@/types/roster-transaction";
import type {
  SchedulePickupRequest,
  ScheduledPickup,
  ScheduledPickupList,
  ScheduledPickupListResponse,
  ScheduledPickupResponse,
} from "@/types/scheduled-pickup";
import type {
  StreamLane,
  StreamLaneList,
  StreamLaneListResponse,
  StreamLanePlan,
  StreamLanePlanResponse,
  StreamLaneResponse,
  StreamLaneStartRequest,
  StreamLaneUpdateRequest,
} from "@/types/stream-lane";
import type {
  DraftBoardMeta,
  DraftBoardResult,
  DraftBoardRow,
  DraftImport,
  DraftInitSync,
  DraftRecapResult,
  MockAdvance,
  MockUntil,
  DraftPick,
  DraftPickCreate,
  DraftRecommendation,
  BoardSource,
  DraftRosterEntry,
  DraftSession,
  DraftSessionCreate,
  DraftSessionUpdate,
  RecapMeta,
  RecapPick,
  RecapSeat,
  RecapStanding,
  DimeDraftNote,
  DimeDraftNoteKind,
  DimeDraftNoteResponse,
  DimeDraftRoom,
  DimeDraftRoomResponse,
} from "@/types/draft";

/** The lineup optimiser runs a genetic algorithm; give it well beyond the default 15 s. */
const LINEUP_GENERATION_TIMEOUT_MS = 100_000;
/** Streamer search fans out to the league provider for the free-agent pool. */
const STREAMERS_TIMEOUT_MS = 30_000;
/** A lineup write goes to ESPN and re-reads the roster before answering. */
const LINEUP_WRITE_TIMEOUT_MS = 45_000;
/** Connecting or re-checking an ESPN account reads ESPN up to four times first. */
const ESPN_CHECK_TIMEOUT_MS = 30_000;
/** The Team desk's league reads: each reads the whole league from ESPN, and the line solves a plan per matchup. */
const LEAGUE_READ_TIMEOUT_MS = 40_000;
/**
 * A terminal send plans its write again on a fresh read of the team, then makes it through the
 * desk's own write paths (which wait up to LINEUP_WRITE_TIMEOUT_MS for ESPN and its read-back).
 */
const TERMINAL_SEND_TIMEOUT_MS = LINEUP_WRITE_TIMEOUT_MS + 15_000;

/** An answer and the server's sentence: `data` is null when there is nothing to answer, and `message` says why. */
export interface Said<T> {
  data: T | null;
  message: string;
}

function said<T>(env: BaseApiResponse<T>): Said<T> {
  return { data: env.data ?? null, message: env.message ?? "" };
}

/** A terminal macro's day (the prompt's; null: today), how many `@fa` names, and the zone tip times are in. */
interface TerminalMacroAsk {
  day: number | null;
  n: number | null;
  tz: string;
}

/** A write the terminal asks to plan, on the prompt's day (null: today; a chip is planned on its own day). */
interface TerminalPlanAsk<Op = TerminalOp> {
  day: number | null;
  op: Op;
  tz: string;
}

/**
 * Every method is one of three shapes:
 * - throw: returns the envelope's `data`; any failure is an `ApiError`
 * - nullOn404: returns null when the thing doesn't exist; other failures throw
 * - raw: returns the whole envelope (mutations read `status`/`message`)
 */
class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  /** GET a public envelope and return its `data` (null when the backend has none). */
  private async getData<T>(url: string, opts?: RequestOptions): Promise<T | null> {
    const env = await fetchJson<BaseApiResponse<T>>(url, opts);
    return unwrap(env, null);
  }

  // Teams API - calls backend directly
  async getTeams(getToken: GetTokenFn): Promise<TeamResponseData[]> {
    const env = await fetchJson<TeamGetResponse>(`${TEAMS_API}/`, { getToken });
    return unwrap(env, []);
  }

  async addTeam(
    getToken: GetTokenFn,
    teamData: LeagueInfoRequest
  ): Promise<TeamAddResponse> {
    return fetchJson<TeamAddResponse>(`${TEAMS_API}/add`, {
      getToken,
      method: "POST",
      body: { league_info: teamData },
      raw: true,
    });
  }

  async updateTeam(
    getToken: GetTokenFn,
    teamId: number,
    teamData: LeagueInfoRequest
  ): Promise<TeamUpdateResponse> {
    return fetchJson<TeamUpdateResponse>(`${TEAMS_API}/update`, {
      getToken,
      method: "PUT",
      body: { team_id: teamId, league_info: teamData },
      raw: true,
    });
  }

  async deleteTeam(
    getToken: GetTokenFn,
    teamId: number
  ): Promise<TeamRemoveResponse> {
    return fetchJson<TeamRemoveResponse>(`${TEAMS_API}/remove?team_id=${teamId}`, {
      getToken,
      method: "DELETE",
      raw: true,
    });
  }

  // League settings (provider-detected scoring format) for an owned team
  async getTeamLeague(
    getToken: GetTokenFn,
    teamId: number
  ): Promise<LeagueDetail | null> {
    const env = await fetchJson<LeagueGetResponse>(`${TEAMS_API}/${teamId}/league`, {
      getToken,
    });
    return unwrap(env, null);
  }

  /** Re-fetch league settings from the provider. Returns the raw envelope:
   *  `status` may be `error` with `data` still populated (provider unreachable → defaults). */
  async syncTeamLeague(
    getToken: GetTokenFn,
    teamId: number
  ): Promise<LeagueSyncResponse> {
    return fetchJson<LeagueSyncResponse>(`${TEAMS_API}/${teamId}/league/sync`, {
      getToken,
      method: "POST",
      raw: true,
    });
  }

  // An ESPN lineup: today's, or a later day's when `scoringPeriodId` (ESPN's day
  // number, 1 = opening night) is given. Yahoo teams answer 200 with `data: null`.
  async getTeamLineup(
    getToken: GetTokenFn,
    teamId: number,
    opts?: RequestOptions,
    scoringPeriodId?: number
  ): Promise<LineupState | null> {
    const query = scoringPeriodId != null ? `?scoring_period_id=${scoringPeriodId}` : "";
    const env = await fetchJson<LineupStateResponse>(`${TEAMS_API}/${teamId}/lineup${query}`, {
      ...opts,
      getToken,
    });
    return unwrap(env, null);
  }

  /** The fill-only moves Court Vision would make today. Never writes. */
  async getTeamLineupPlan(
    getToken: GetTokenFn,
    teamId: number,
    opts?: RequestOptions
  ): Promise<LineupPlanData> {
    const env = await fetchJson<LineupPlanResponse>(`${TEAMS_API}/${teamId}/lineup/plan`, {
      ...opts,
      getToken,
    });
    return unwrap(env);
  }

  /**
   * Send slot moves to ESPN as one transaction. Deliberately NOT `raw`: the
   * route answers 403/409/422/503 for real (ROSTER_STALE hands back the fresh
   * board in `data.lineup`) and the mutation reads those as rejections. The
   * write proxies to ESPN and re-reads the roster, hence the long timeout.
   */
  async applyLineupMoves(
    getToken: GetTokenFn,
    teamId: number,
    body: ApplyLineupMovesRequest
  ): Promise<ApplyLineupMovesData> {
    const env = await fetchJson<ApplyLineupMovesResponse>(
      `${TEAMS_API}/${teamId}/lineup/moves`,
      { getToken, method: "POST", body, timeoutMs: LINEUP_WRITE_TIMEOUT_MS }
    );
    return unwrap(env);
  }

  /** Today's recommended moves for an ESPN team, and the board they were computed against. */
  /**
   * Every team in the account at a glance (the Home desk): each one's state, the day's
   * actions behind it, tonight's seats, the matchup and its week. One team that can't be
   * read never fails the others. The server keeps an answer for 20 seconds.
   */
  async getTeamsOverview(getToken: GetTokenFn, opts?: RequestOptions): Promise<TeamsOverviewData> {
    const env = await fetchJson<TeamsOverviewResponse>(`${TEAMS_API}/overview`, { ...opts, getToken });
    return unwrap(env);
  }

  /**
   * One team's activity log: what was done on it over the last week and by what, newest first
   * (the Home desk's team page). The server reads rows it already keeps and, asked here, ESPN's
   * own list of the team's moves, so a move made on ESPN itself is in the log too. `espn_read`
   * says whether ESPN could be read; the log comes back either way.
   */
  async getTeamActivity(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<TeamActivityData> {
    const env = await fetchJson<TeamActivityResponse>(`${TEAMS_API}/${teamId}/activity?espn=true`, { ...opts, getToken });
    return unwrap(env);
  }

  /** Every roster in the team's league projected the same way, the league's benchmarks, playoff odds (the Team desk). */
  async getLeagueProjections(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<LeagueProjectionData> {
    const env = await fetchJson<LeagueProjectionResponse>(`${TEAMS_API}/${teamId}/league/projections`, {
      ...opts,
      getToken,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  /** Every rostered player in the league priced over a window, and the team's tiers against the league's. */
  async getLeagueValues(getToken: GetTokenFn, teamId: number, window: ValueWindowKey, opts?: RequestOptions): Promise<LeagueValuesData> {
    const env = await fetchJson<LeagueValuesResponse>(`${TEAMS_API}/${teamId}/league/values?window=${window}`, {
      ...opts,
      getToken,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  /** The streaming line over a window of up to four matchups, and each of the team's players against it. */
  async getStreamingLine(getToken: GetTokenFn, teamId: number, window: ValueWindowKey, opts?: RequestOptions): Promise<StreamingLineData> {
    const env = await fetchJson<StreamingLineResponse>(`${TEAMS_API}/${teamId}/league/streaming-line?window=${window}`, {
      ...opts,
      getToken,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  /**
   * The trades both teams gain from over a window, best for you first (the Team desk). `partner`
   * (a league team id) searches that team only. Nothing here sends a trade.
   */
  async getLeagueTrades(getToken: GetTokenFn, teamId: number, window: ValueWindowKey, partner: number | null, opts?: RequestOptions): Promise<LeagueTradesData> {
    const q = new URLSearchParams({ window });
    if (partner != null) q.set("partner", String(partner));
    const env = await fetchJson<LeagueTradesResponse>(`${TEAMS_API}/${teamId}/league/trades?${q}`, {
      ...opts,
      getToken,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  async getTeamDailyActions(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<DailyActionsData> {
    const env = await fetchJson<DailyActionsResponse>(`${TEAMS_API}/${teamId}/actions`, { ...opts, getToken });
    return unwrap(env);
  }

  /**
   * Our availability verdicts on these players (NBA ids: the matchup's two
   * rosters) from `start` to `end`, one per player per game date.
   */
  async getTeamAvailability(
    getToken: GetTokenFn,
    teamId: number,
    ask: { nbaIds: readonly number[]; start: string; end: string },
    opts?: RequestOptions
  ): Promise<TeamAvailabilityData> {
    const q = new URLSearchParams({ start: ask.start, end: ask.end });
    ask.nbaIds.forEach((id) => q.append("nba_ids", String(id)));
    const env = await fetchJson<TeamAvailabilityResponse>(`${TEAMS_API}/${teamId}/availability?${q.toString()}`, {
      ...opts,
      getToken,
    });
    return unwrap(env);
  }

  /** Players' averages over a stat window ("season", or "lN" for each one's last N games), on the team's league's scoring. */
  async getPlayerLines(
    getToken: GetTokenFn,
    teamId: number,
    ask: { nbaIds: readonly number[]; window: string },
    opts?: RequestOptions
  ): Promise<PlayerLinesData> {
    const q = new URLSearchParams({ window: ask.window });
    ask.nbaIds.forEach((id) => q.append("nba_ids", String(id)));
    return unwrap(await fetchJson<PlayerLinesResponse>(`${TEAMS_API}/${teamId}/player-lines?${q.toString()}`, { ...opts, getToken }));
  }

  /**
   * Pick up and/or release one player as a single ESPN transaction. Same
   * contract as `applyLineupMoves` — deliberately NOT `raw`, so the real
   * 403/409/422/503 statuses reject (ROSTER_STALE hands back the fresh board
   * in `data.lineup`, ROSTER_TRANSACTION_INVALID a `data.reason`), and the
   * same long timeout: the write proxies to ESPN and re-reads the roster.
   */
  async applyRosterTransaction(
    getToken: GetTokenFn,
    teamId: number,
    body: RosterTransactionRequest
  ): Promise<RosterTransactionData> {
    const env = await fetchJson<RosterTransactionResponse>(
      `${TEAMS_API}/${teamId}/roster/transactions`,
      { getToken, method: "POST", body, timeoutMs: LINEUP_WRITE_TIMEOUT_MS }
    );
    return unwrap(env);
  }

  /**
   * A team's scheduled pickups: pending (soonest day first) and those settled
   * in the last week (newest first).
   */
  async getScheduledPickups(
    getToken: GetTokenFn,
    teamId: number,
    opts?: RequestOptions
  ): Promise<ScheduledPickupList> {
    const env = await fetchJson<ScheduledPickupListResponse>(`${TEAMS_API}/${teamId}/pickups`, {
      ...opts,
      getToken,
    });
    return unwrap(env, { pending: [], recent: [] });
  }

  /**
   * Schedule a free-agent add (optionally with a drop) for a later ESPN day.
   * Deliberately NOT `raw`: 422 SCHEDULED_PICKUP_INVALID (with `data.reason`)
   * and 409 SCHEDULED_PICKUP_DUPLICATE reject, and their `message` is already
   * a user sentence. The server reads the board and ESPN's pool first.
   */
  async schedulePickup(
    getToken: GetTokenFn,
    teamId: number,
    body: SchedulePickupRequest
  ): Promise<{ pickup: ScheduledPickup; message: string }> {
    const env = await fetchJson<ScheduledPickupResponse>(`${TEAMS_API}/${teamId}/pickups`, {
      getToken,
      method: "POST",
      body,
      timeoutMs: LINEUP_WRITE_TIMEOUT_MS,
    });
    return { pickup: unwrap(env), message: env.message };
  }

  /** Cancel a pending pickup; 409 SCHEDULED_PICKUP_NOT_PENDING once it has run. */
  async cancelPickup(getToken: GetTokenFn, teamId: number, pickupId: number, proposalId?: number): Promise<ScheduledPickup> {
    // `proposalId`: Dime's cancel_pickup chip being applied (the server checks it is this pickup's, and marks it sent)
    const q = proposalId != null ? `?proposal_id=${proposalId}` : "";
    const env = await fetchJson<ScheduledPickupResponse>(`${TEAMS_API}/${teamId}/pickups/${pickupId}${q}`, {
      getToken,
      method: "DELETE",
    });
    return unwrap(env);
  }

  /**
   * What a stream lane started now on `playerId`'s spot would do: the
   * projection, a dry run (nothing is stored). 422 STREAM_LANE_INVALID carries
   * `data.reason` and a user sentence. Reads ESPN's board and pool, so it gets
   * the write timeout.
   */
  async planStreamLane(
    getToken: GetTokenFn,
    teamId: number,
    playerId: number,
    opts?: RequestOptions
  ): Promise<StreamLanePlan> {
    const env = await fetchJson<StreamLanePlanResponse>(`${TEAMS_API}/${teamId}/stream-lanes/plan`, {
      ...opts,
      getToken,
      method: "POST",
      body: { player_id: playerId },
      timeoutMs: LINEUP_WRITE_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  /**
   * Start a lane: 409 STREAM_LANE_EXISTS (that spot is streamed already) or
   * STREAM_LANE_LIMIT (the team has four open), 422 STREAM_LANE_INVALID.
   */
  async startStreamLane(
    getToken: GetTokenFn,
    teamId: number,
    body: StreamLaneStartRequest
  ): Promise<{ lane: StreamLane; message: string }> {
    const env = await fetchJson<StreamLaneResponse>(`${TEAMS_API}/${teamId}/stream-lanes`, {
      getToken,
      method: "POST",
      body,
      timeoutMs: LINEUP_WRITE_TIMEOUT_MS,
    });
    return { lane: unwrap(env), message: env.message };
  }

  /** The open lane (active or paused) and lanes that ended in the last week, each with its events. */
  async getStreamLanes(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<StreamLaneList> {
    const env = await fetchJson<StreamLaneListResponse>(`${TEAMS_API}/${teamId}/stream-lanes`, {
      ...opts,
      getToken,
    });
    return unwrap(env, { open: [], recent: [] });
  }

  /** Pause, resume (needs the spot's player still on the roster) or change how the lane tells you. */
  async updateStreamLane(
    getToken: GetTokenFn,
    teamId: number,
    laneId: number,
    body: StreamLaneUpdateRequest
  ): Promise<{ lane: StreamLane; message: string }> {
    const env = await fetchJson<StreamLaneResponse>(`${TEAMS_API}/${teamId}/stream-lanes/${laneId}`, {
      getToken,
      method: "PATCH",
      body,
      timeoutMs: LINEUP_WRITE_TIMEOUT_MS,
    });
    return { lane: unwrap(env), message: env.message };
  }

  /** Stop a lane (its pending pickup goes too); 409 STREAM_LANE_BUSY while that pickup is being made. */
  async stopStreamLane(
    getToken: GetTokenFn,
    teamId: number,
    laneId: number,
    proposalId?: number
  ): Promise<{ lane: StreamLane; message: string }> {
    // `proposalId`: Dime's stop chip for this lane (start and pause / resume carry it in their bodies)
    const q = proposalId != null ? `?proposal_id=${proposalId}` : "";
    const env = await fetchJson<StreamLaneResponse>(`${TEAMS_API}/${teamId}/stream-lanes/${laneId}${q}`, {
      getToken,
      method: "DELETE",
    });
    return { lane: unwrap(env), message: env.message };
  }

  /** Dime's live holds on the team, by first day, and whether Dime can set more for this account. */
  async getTeamHolds(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<TeamHolds> {
    const env = await fetchJson<TeamHoldsResponse>(`${TEAMS_API}/${teamId}/holds`, { ...opts, getToken });
    return unwrap(env, { enabled: false, holds: [] });
  }

  /**
   * Apply Dime's steer chip: its holds are set and its clears done, and the chip is
   * marked sent. 409 AI_PROPOSAL_NOT_PENDING once applied (or dismissed, expired).
   * Returns the holds then.
   */
  async applyHolds(getToken: GetTokenFn, teamId: number, proposalId: number): Promise<TeamHolds> {
    const env = await fetchJson<TeamHoldsResponse>(`${TEAMS_API}/${teamId}/holds`, {
      getToken,
      method: "POST",
      body: { proposal_id: proposalId },
    });
    return unwrap(env, { enabled: true, holds: [] });
  }

  /** The team's protected players (the roster lock), by name. */
  async getProtections(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<RosterProtections> {
    const env = await fetchJson<RosterProtectionsResponse>(`${TEAMS_API}/${teamId}/protections`, { ...opts, getToken });
    return unwrap(env, { players: [], cancelled: [], not_cancelled: [] });
  }

  /**
   * Protect (`on`) or unprotect a player (ESPN id). Protecting cancels the pending pickups
   * that drop him and stops the stream lanes on his spot, each named in the answer; 422
   * PROTECTION_NOT_ON_ROSTER, 404 PROTECTION_NOT_FOUND. Returns the list then, with the message.
   */
  async setProtection(
    getToken: GetTokenFn,
    teamId: number,
    playerId: number,
    on: boolean
  ): Promise<{ protections: RosterProtections; message: string }> {
    const env = await fetchJson<RosterProtectionsResponse>(`${TEAMS_API}/${teamId}/protections/${playerId}`, {
      getToken,
      method: on ? "PUT" : "DELETE",
    });
    return { protections: unwrap(env, { players: [], cancelled: [], not_cancelled: [] }), message: env.message };
  }

  /** Clear one of Dime's holds: nothing reads it from now on. Returns the holds then. */
  async clearHold(getToken: GetTokenFn, teamId: number, holdId: number): Promise<TeamHolds> {
    const env = await fetchJson<TeamHoldsResponse>(`${TEAMS_API}/${teamId}/holds/${holdId}`, { getToken, method: "DELETE" });
    return unwrap(env, { enabled: true, holds: [] });
  }

  // Matchups API
  async getMatchup(
    getToken: GetTokenFn,
    teamId: number,
    avgWindow: AvgWindow = "season",
    opts?: RequestOptions
  ): Promise<MatchupData> {
    const env = await fetchJson<MatchupResponse>(
      `${MATCHUPS_API}/current/${teamId}?avg_window=${avgWindow}`,
      { ...opts, getToken }
    );
    return unwrap(env);
  }

  /**
   * The current matchup with tonight's box scores on top. `reuseFrom` is the
   * `provider_read_ms` of the answer the desk holds: with it the server may put
   * the box scores over the provider read it already made (`readLiveMatchup`).
   */
  async getLiveMatchup(
    getToken: GetTokenFn,
    teamId: number,
    opts?: RequestOptions & { reuseFrom?: number }
  ): Promise<LiveMatchupData> {
    const { reuseFrom, ...rest } = opts ?? {};
    const query = reuseFrom != null ? `?reuse_from=${reuseFrom}` : "";
    const env = await fetchJson<LiveMatchupResponse>(`${MATCHUPS_API}/live/${teamId}${query}`, {
      ...rest,
      getToken,
    });
    return unwrap(env);
  }

  /**
   * Every day of the current matchup period, or (`matchupPeriod`) of a finished
   * one, built from the stored lineups with its `final`.
   */
  async getWeeklyMatchup(
    getToken: GetTokenFn,
    teamId: number,
    matchupPeriod?: number | null,
    opts?: RequestOptions
  ): Promise<WeeklyMatchupData> {
    const query = matchupPeriod != null ? `?matchup_period=${matchupPeriod}` : "";
    const env = await fetchJson<WeeklyMatchupResponse>(`${MATCHUPS_API}/week/${teamId}${query}`, {
      ...opts,
      getToken,
    });
    return unwrap(env);
  }

  /** The team's finished weeks, oldest first: dates, opponent and final (ESPN teams). */
  async getPastWeeks(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<PastWeeksData> {
    const env = await fetchJson<PastWeeksResponse>(`${MATCHUPS_API}/past-weeks/${teamId}`, { ...opts, getToken });
    return unwrap(env);
  }

  /**
   * Both teams' running totals at each night's snapshot of a matchup period
   * (the snapshot dated day k holds the totals through day k − 1). Null until
   * the first snapshot of the period exists.
   */
  async getMatchupScoreHistory(
    getToken: GetTokenFn,
    teamId: number,
    matchupPeriod: number,
    opts?: RequestOptions
  ): Promise<MatchupScoreHistory | null> {
    const env = await nullOn404(
      fetchJson<MatchupScoreHistoryResponse>(`${MATCHUPS_API}/history/${teamId}?matchup_period=${matchupPeriod}`, {
        ...opts,
        getToken,
      })
    );
    return env?.data ?? null;
  }

  /**
   * The Week desk: a press and everything the desk draws after it (`fantasy::desk` on the features
   * service). Null while the team has no matchup. Reading the whole week asks ESPN for each day.
   */
  async getWeekDesk(getToken: GetTokenFn, teamId: number, body: WeekDeskRequest, opts?: RequestOptions): Promise<WeekDeskData | null> {
    const env = await fetchJson<BaseApiResponse<WeekDeskData>>(`${TEAMS_API}/${teamId}/desk`, {
      ...opts,
      getToken,
      method: "POST",
      body,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return env.data ?? null;
  }

  /** The Week desk's market: the free agents weighed against the week as it is staged. */
  async getWeekMarket(getToken: GetTokenFn, teamId: number, body: WeekMarketRequest, opts?: RequestOptions): Promise<WeekMarketData | null> {
    const env = await fetchJson<BaseApiResponse<WeekMarketData>>(`${TEAMS_API}/${teamId}/desk/market`, {
      ...opts,
      getToken,
      method: "POST",
      body,
      timeoutMs: LEAGUE_READ_TIMEOUT_MS,
    });
    return env.data ?? null;
  }

  // ---- the terminal's week, macros and writes (the shell's own types: lib/terminal-data.ts) ----

  /**
   * A team's week as the terminal lays it out, as ESPN holds it; with `market`, the free agents the
   * market lists are among its players. Null when the team has no matchup now: `message` says why.
   */
  async getTerminalWeek(getToken: GetTokenFn, teamId: number, ask: { tz: string; market: boolean }, opts?: RequestOptions): Promise<Said<TeamWeek>> {
    const q = new URLSearchParams({ tz: ask.tz, ...(ask.market ? { market: "true" } : {}) });
    return said(await fetchJson<BaseApiResponse<TeamWeek>>(`${TERMINAL_INTERNAL_API}/${teamId}/week?${q}`, { ...opts, getToken, timeoutMs: LEAGUE_READ_TIMEOUT_MS }));
  }

  /** Who one of the terminal's macros names on the team's week (`fa`, `worst`, …), or why nobody. */
  async getTerminalMacro(getToken: GetTokenFn, teamId: number, name: string, ask: TerminalMacroAsk, opts?: RequestOptions): Promise<Said<MacroAnswer>> {
    const q = new URLSearchParams({ tz: ask.tz });
    if (ask.day != null) q.set("day", String(ask.day));
    if (ask.n != null) q.set("n", String(ask.n));
    const at = `${TERMINAL_INTERNAL_API}/${teamId}/macros/${encodeURIComponent(name)}?${q}`;
    return said(await fetchJson<BaseApiResponse<MacroAnswer>>(at, { ...opts, getToken, timeoutMs: LEAGUE_READ_TIMEOUT_MS }));
  }

  /** What one of the terminal's writes would do, kept by the server for its send under the plan's id. */
  async planTerminalWrite(getToken: GetTokenFn, teamId: number, body: TerminalPlanAsk, opts?: RequestOptions): Promise<Said<{ plan: Plan }>> {
    return said(await fetchJson<BaseApiResponse<{ plan: Plan }>>(`${TERMINAL_INTERNAL_API}/${teamId}/plans`, { ...opts, method: "POST", body, getToken, timeoutMs: LEAGUE_READ_TIMEOUT_MS }));
  }

  /** Sends a kept plan to ESPN, once: whether it was made, in the shell's words. */
  async sendTerminalPlan(getToken: GetTokenFn, teamId: number, planId: number, opts?: RequestOptions): Promise<Sent> {
    return unwrap(await fetchJson<BaseApiResponse<Sent>>(`${TERMINAL_INTERNAL_API}/${teamId}/plans/${planId}/send`, { ...opts, method: "POST", getToken, timeoutMs: TERMINAL_SEND_TIMEOUT_MS }));
  }

  /** Lets go of a plan that won't be sent. */
  async forgetTerminalPlan(getToken: GetTokenFn, teamId: number, planId: number, opts?: RequestOptions): Promise<void> {
    await fetchJson<BaseApiResponse<null>>(`${TERMINAL_INTERNAL_API}/${teamId}/plans/${planId}`, { ...opts, method: "DELETE", getToken });
  }

  /** The demo team's week, as the terminal lays it out, after `sent`. */
  async getSampleTerminalWeek(sent: SampleSent[], ask: { tz: string; market: boolean }, opts?: RequestOptions): Promise<TeamWeek> {
    return unwrap(await fetchJson<BaseApiResponse<TeamWeek>>(`${SAMPLE_WEEK_API}/terminal/week`, { ...opts, method: "POST", body: { ...ask, sent } }));
  }

  async getSampleTerminalMacro(sent: SampleSent[], name: string, ask: TerminalMacroAsk, opts?: RequestOptions): Promise<MacroAnswer> {
    const at = `${SAMPLE_WEEK_API}/terminal/macros/${encodeURIComponent(name)}`;
    return unwrap(await fetchJson<BaseApiResponse<MacroAnswer>>(at, { ...opts, method: "POST", body: { ...ask, sent } }));
  }

  /** What a write would do on the demo team's week after `sent`, and the send that makes it (the demo keeps no plans). */
  async planSampleTerminalWrite(sent: SampleSent[], body: TerminalPlanAsk<PlanOp>, opts?: RequestOptions): Promise<{ plan: Omit<Plan, "id">; sent: SampleSent }> {
    const env = await fetchJson<BaseApiResponse<{ plan: Omit<Plan, "id">; sent: SampleSent }>>(`${SAMPLE_WEEK_API}/terminal/plans`, {
      ...opts,
      method: "POST",
      body: { ...body, sent },
    });
    return unwrap(env);
  }

  /** What the demo's Week desk is about: its team, its finished weeks, the breakouts, who plays whom. */
  async getSampleWeek(opts?: RequestOptions): Promise<SampleWeek> {
    return unwrap(await fetchJson<BaseApiResponse<SampleWeek>>(SAMPLE_WEEK_API, opts));
  }

  /** The demo's Week desk after `sent`, which the browser keeps: the demo has no ESPN to send to. */
  async getSampleDesk(body: WeekDeskRequest & { sent: SampleSent[] }, opts?: RequestOptions): Promise<SampleDeskData | null> {
    const env = await fetchJson<BaseApiResponse<SampleDeskData>>(`${SAMPLE_WEEK_API}/desk`, { ...opts, method: "POST", body });
    return env.data ?? null;
  }

  async getSampleMarket(body: WeekMarketRequest & { sent: SampleSent[] }, opts?: RequestOptions): Promise<WeekMarketData | null> {
    const env = await fetchJson<BaseApiResponse<WeekMarketData>>(`${SAMPLE_WEEK_API}/desk/market`, { ...opts, method: "POST", body });
    return env.data ?? null;
  }

  /** Every player of the demo's, over a stat window: their own real games. */
  async getSamplePlayerLines(window: string, opts?: RequestOptions): Promise<PlayerLinesData> {
    return unwrap(await fetchJson<PlayerLinesResponse>(`${SAMPLE_WEEK_API}/player-lines?${new URLSearchParams({ window })}`, opts));
  }

  async getSampleActions(sent: SampleSent[], opts?: RequestOptions): Promise<DailyActionsData> {
    return unwrap(await fetchJson<DailyActionsResponse>(`${SAMPLE_WEEK_API}/actions`, { ...opts, method: "POST", body: { sent } }));
  }

  async planSampleLane(sent: SampleSent[], playerId: number, opts?: RequestOptions): Promise<StreamLanePlan> {
    const env = await fetchJson<StreamLanePlanResponse>(`${SAMPLE_WEEK_API}/lane-plan`, {
      ...opts,
      method: "POST",
      body: { player_id: playerId, sent },
    });
    return unwrap(env);
  }

  /**
   * One read of the terminal's, laid out by the server for the shell (its types are the shell's own,
   * features/terminal/src/shell/data.rs): `what` names it (`matchup`, `fa`), for a team of yours, or
   * with no team for anyone (`games`, `news`).
   */
  async getTerminalRead(getToken: GetTokenFn, teamId: number | null, what: string, query: URLSearchParams, opts?: RequestOptions): Promise<unknown> {
    const at = teamId == null ? TERMINAL_API : `${TERMINAL_INTERNAL_API}/${teamId}`;
    const env = await fetchJson<BaseApiResponse<unknown>>(`${at}/${what}?${query}`, teamId == null ? opts : { ...opts, getToken });
    return unwrap(env);
  }

  /** The same of the demo's team, after `sent`. */
  async getSampleTerminalRead(sent: SampleSent[], what: string, query: Record<string, unknown>, opts?: RequestOptions): Promise<unknown> {
    const env = await fetchJson<BaseApiResponse<unknown>>(`${SAMPLE_WEEK_API}/terminal/${what}`, {
      ...opts,
      method: "POST",
      body: { ...query, sent },
    });
    return unwrap(env);
  }

  // Breakout Streamers API (internal, Clerk auth)
  async getBreakoutStreamers(
    getToken: GetTokenFn,
    limit: number = 30,
    team?: string
  ): Promise<BreakoutData | null> {
    const params = new URLSearchParams({ limit: limit.toString() });
    if (team) params.set("team", team);
    return nullOn404(
      fetchJson<BreakoutResponse>(`${STREAMERS_API}/breakout?${params}`, { getToken }).then(
        (env) => unwrap(env, null)
      )
    );
  }

  /**
   * Streamer candidates for a saved team. The league and its credentials
   * come from the team on the server, so the body is only the search options.
   */
  async findStreamers(
    getToken: GetTokenFn,
    teamId: number,
    body: StreamerFindRequest,
    opts?: RequestOptions
  ): Promise<StreamerData> {
    const env = await fetchJson<StreamerResponse>(`${TEAMS_API}/${teamId}/streamers/find`, {
      ...opts,
      getToken,
      method: "POST",
      body,
      timeoutMs: STREAMERS_TIMEOUT_MS,
    });
    return unwrap(env);
  }

  // Yahoo API
  /**
   * The Yahoo authorize URL. `returnTo` is the path on this app the callback
   * sends the browser back to afterwards (with `?yahoo_connected=true&
   * yahoo_connection=<id>` or `?yahoo_error=<code>` appended); the backend
   * falls back to Manage Teams when it is not a plain path of our own.
   */
  async getYahooAuthUrl(getToken: GetTokenFn, returnTo?: string): Promise<string> {
    const query = returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : "";
    const env = await fetchJson<YahooAuthUrlResponse>(`${YAHOO_API}/authorize${query}`, { getToken });
    if (!env.auth_url) throw ApiError.empty(env);
    return env.auth_url;
  }

  async getYahooLeagues(
    getToken: GetTokenFn,
    connectionId: number
  ): Promise<YahooLeague[]> {
    const env = await fetchJson<YahooLeaguesResponse>(
      `${YAHOO_API}/leagues?connection_id=${encodeURIComponent(connectionId)}`,
      { getToken }
    );
    return env.leagues ?? [];
  }

  async getYahooTeams(
    getToken: GetTokenFn,
    connectionId: number,
    leagueKey: string
  ): Promise<YahooTeam[]> {
    const env = await fetchJson<YahooTeamsResponse>(
      `${YAHOO_API}/teams?connection_id=${encodeURIComponent(connectionId)}&league_key=${encodeURIComponent(leagueKey)}`,
      { getToken }
    );
    return env.teams ?? [];
  }

  // Provider connections: an ESPN account's cookies, stored once for every team on it
  async getConnections(getToken: GetTokenFn): Promise<ProviderConnection[]> {
    const env = await fetchJson<ProviderConnectionListResponse>(`${CONNECTIONS_API}/`, { getToken });
    return unwrap(env, []);
  }

  async connectEspn(
    getToken: GetTokenFn,
    body: EspnConnectRequest
  ): Promise<ProviderConnectionResponse> {
    return fetchJson<ProviderConnectionResponse>(`${CONNECTIONS_API}/espn`, {
      getToken,
      method: "POST",
      body,
      timeoutMs: ESPN_CHECK_TIMEOUT_MS,
    });
  }

  async verifyConnection(
    getToken: GetTokenFn,
    connectionId: number
  ): Promise<ProviderConnectionResponse> {
    return fetchJson<ProviderConnectionResponse>(`${CONNECTIONS_API}/${connectionId}/verify`, {
      getToken,
      method: "POST",
      timeoutMs: ESPN_CHECK_TIMEOUT_MS,
    });
  }

  async getEspnAccountTeams(
    getToken: GetTokenFn,
    connectionId: number
  ): Promise<EspnAccountTeam[]> {
    const env = await fetchJson<EspnAccountTeamsResponse>(
      `${CONNECTIONS_API}/${connectionId}/espn/teams`,
      { getToken }
    );
    return unwrap(env, []);
  }

  async deleteConnection(
    getToken: GetTokenFn,
    connectionId: number
  ): Promise<ProviderConnectionDeleteResponse> {
    return fetchJson<ProviderConnectionDeleteResponse>(`${CONNECTIONS_API}/${connectionId}`, {
      getToken,
      method: "DELETE",
    });
  }

  // cv, the terminal as a program of its own

  /** The terminal that shows this code and asks to sign in. */
  async getCvLogin(getToken: GetTokenFn, code: string): Promise<CvLogin> {
    const env = await fetchJson<CvLoginResponse>(`${CV_API}/logins/${encodeURIComponent(code)}`, { getToken });
    return unwrap(env);
  }

  /** Sign that terminal in to this account, or turn it away. */
  async answerCvLogin(getToken: GetTokenFn, code: string, approve: boolean): Promise<CvLogin> {
    const env = await fetchJson<CvLoginResponse>(`${CV_API}/logins/${encodeURIComponent(code)}/${approve ? "approve" : "deny"}`, {
      getToken,
      method: "POST",
    });
    return unwrap(env);
  }

  /** The terminals signed in to the account, the newest first. */
  async getCvTerminals(getToken: GetTokenFn): Promise<CvTerminal[]> {
    const env = await fetchJson<CvTerminalsResponse>(`${CV_API}/terminals`, { getToken });
    return unwrap(env, []);
  }

  /** Sign one of them out. */
  async revokeCvTerminal(getToken: GetTokenFn, terminalId: number): Promise<void> {
    await fetchJson<BaseApiResponse>(`${CV_API}/terminals/${terminalId}`, { getToken, method: "DELETE" });
  }

  // Notifications API
  async getNotificationPreferences(
    getToken: GetTokenFn
  ): Promise<NotificationPreference> {
    const env = await fetchJson<NotificationPreferenceResponse>(
      `${NOTIFICATIONS_API}/preferences`,
      { getToken }
    );
    return unwrap(env);
  }

  async updateNotificationPreferences(
    getToken: GetTokenFn,
    data: NotificationPreferenceRequest
  ): Promise<NotificationPreference> {
    const env = await fetchJson<NotificationPreferenceResponse>(
      `${NOTIFICATIONS_API}/preferences`,
      { getToken, method: "PUT", body: data }
    );
    return unwrap(env);
  }

  async getTeamNotificationPreferences(
    getToken: GetTokenFn
  ): Promise<NotificationTeamPreference[]> {
    const env = await fetchJson<NotificationTeamPreferenceListResponse>(
      `${NOTIFICATIONS_API}/team-preferences`,
      { getToken }
    );
    return unwrap(env, []);
  }

  async upsertTeamNotificationPreference(
    getToken: GetTokenFn,
    teamId: number,
    data: NotificationTeamPreferenceRequest
  ): Promise<NotificationTeamPreference> {
    const env = await fetchJson<NotificationTeamPreferenceSingleResponse>(
      `${NOTIFICATIONS_API}/team-preferences/${teamId}`,
      { getToken, method: "PUT", body: data }
    );
    return unwrap(env);
  }

  async deleteTeamNotificationPreference(
    getToken: GetTokenFn,
    teamId: number
  ): Promise<void> {
    await fetchJson<BaseApiResponse>(`${NOTIFICATIONS_API}/team-preferences/${teamId}`, {
      getToken,
      method: "DELETE",
    });
  }

  /** The account's push: the server's switch and key, how alerts go out, its devices. */
  async getPushState(getToken: GetTokenFn): Promise<PushState> {
    const env = await fetchJson<PushStateResponse>(`${NOTIFICATIONS_API}/push`, { getToken });
    return unwrap(env);
  }

  /** Store this browser's push subscription (turning push alerts on here). */
  async addPushDevice(getToken: GetTokenFn, data: PushDeviceRequest): Promise<PushState> {
    const env = await fetchJson<PushStateResponse>(`${NOTIFICATIONS_API}/push/devices`, {
      getToken,
      method: "POST",
      body: data,
    });
    return unwrap(env);
  }

  /** Turn push alerts off for one of the account's devices, by its endpoint. */
  async removePushDevice(getToken: GetTokenFn, endpoint: string): Promise<PushState> {
    const env = await fetchJson<PushStateResponse>(`${NOTIFICATIONS_API}/push/devices/remove`, {
      getToken,
      method: "POST",
      body: { endpoint },
    });
    return unwrap(env);
  }

  /** A test push to one device (its endpoint), or with null to every device; the server's line with it. */
  async testPush(
    getToken: GetTokenFn,
    endpoint: string | null
  ): Promise<{ data: PushTestResult; message: string }> {
    const env = await fetchJson<PushTestResponse>(`${NOTIFICATIONS_API}/push/test`, {
      getToken,
      method: "POST",
      body: { endpoint },
    });
    return unwrapWithMessage(env);
  }

  // Live API (public - no auth required)
  async getLivePlayersToday(opts?: RequestOptions): Promise<LivePlayersData> {
    const env = await fetchJson<LivePlayersResponse>(`${LIVE_API}/players/today`, opts);
    return unwrap(env);
  }

  // Rankings API (public - no auth required)
  async getRankings(): Promise<RankingsPlayer[]> {
    const env = await fetchJson<BaseApiResponse<RankingsPlayer[]>>(`${RANKINGS_API}/`);
    return unwrap(env, []);
  }

  /**
   * Rankings with the response `meta` block, in either format. Points-season
   * (the default) matches `getRankings()` row for row. Empty states (offseason)
   * come back as an empty list with the backend's `message`.
   */
  async getRankingsWithMeta(
    params?: Partial<RankingsParams> | null,
    opts?: RequestOptions
  ): Promise<RankingsResult> {
    const qs = toApiQuery(normalizeParams(params));
    const env = await fetchJson<BaseApiResponse<RankingsPlayer[]> & { meta?: RankingsMeta | null }>(
      `${RANKINGS_API}/${qs ? `?${qs}` : ""}`,
      opts
    );
    const { data, message } = unwrapWithMessage(env, []);
    return { players: data, meta: env.meta ?? null, message };
  }

  /**
   * Rankings scored by a team's league settings rather than the platform
   * default. `format` and `categories` are not sent: the league decides those,
   * and the response reports which in `meta.scoring`.
   */
  async getLeagueRankingsWithMeta(
    getToken: GetTokenFn,
    teamId: number,
    params?: Partial<RankingsParams> | null,
    opts?: RequestOptions
  ): Promise<RankingsResult> {
    const p = normalizeParams(params);
    const q = new URLSearchParams();
    if (p.window !== null) q.set("window", String(p.window));
    if (p.minGames !== null) q.set("min_games", String(p.minGames));
    const qs = q.toString();
    const env = await fetchJson<BaseApiResponse<RankingsPlayer[]> & { meta?: RankingsMeta | null }>(
      `${RANKINGS_INTERNAL_API}/${teamId}${qs ? `?${qs}` : ""}`,
      { ...opts, getToken }
    );
    const { data, message } = unwrapWithMessage(env, []);
    return { players: data, meta: env.meta ?? null, message };
  }

  // Players API (public - no auth required)
  async getPlayerStats(
    id: number,
    idType: "espn" | "nba" = "espn",
    window: string = "season"
  ): Promise<PlayerStats | null> {
    const param = idType === "espn" ? "espn_id" : "player_id";
    const searchParams = new URLSearchParams({ [param]: id.toString() });
    if (window !== "season") {
      searchParams.append("window", window);
    }
    return nullOn404(this.getData<PlayerStats>(`${PLAYERS_API}/stats?${searchParams.toString()}`));
  }

  async getPlayerPercentiles(
    playerId: number,
    minGames: number = 20
  ): Promise<PercentileData | null> {
    const params = new URLSearchParams();
    if (minGames !== 20) {
      params.append("min_games", minGames.toString());
    }
    const queryString = params.toString();
    const url = `${PLAYERS_API}/${playerId}/percentiles${queryString ? `?${queryString}` : ""}`;
    return nullOn404(this.getData<PercentileData>(url));
  }

  async getPlayerStatus(playerId: number): Promise<PlayerStatusData | null> {
    return nullOn404(this.getData<PlayerStatusData>(`${PLAYERS_API}/${playerId}/status`));
  }

  async getPlayerOwnership(playerId: number, days: number = 14): Promise<PlayerOwnershipData | null> {
    const params = days !== 14 ? `?days=${days}` : "";
    return nullOn404(
      this.getData<PlayerOwnershipData>(`${PLAYERS_API}/${playerId}/ownership${params}`)
    );
  }

  // The player directory and the per-player extras the Scout desk reads (public)

  /** Search the player dimension by name or id: rookies and players without games included. */
  async searchPlayers(q: string, limit: number = 10, opts?: RequestOptions): Promise<PlayerSearchData | null> {
    const params = new URLSearchParams({ q, limit: limit.toString() });
    return this.getData<PlayerSearchData>(`${PLAYERS_API}/search?${params.toString()}`, opts);
  }

  /** Identity plus the biographical snapshot; `profile` is null until the pipeline has one. */
  async getPlayerProfile(playerId: number, opts?: RequestOptions): Promise<PlayerProfileData | null> {
    return nullOn404(this.getData<PlayerProfileData>(`${PLAYERS_API}/${playerId}/profile`, opts));
  }

  /** Rolling 7/14/30-day fantasy averages and the ownership change. */
  async getPlayerTrends(playerId: number, opts?: RequestOptions): Promise<PlayerTrendsData | null> {
    return nullOn404(this.getData<PlayerTrendsData>(`${PLAYERS_API}/${playerId}/trends`, opts));
  }

  /** ESPN's preseason per-game projection; null for a player without one. */
  async getPlayerProjection(playerId: number, opts?: RequestOptions): Promise<PlayerProjectionData | null> {
    return nullOn404(this.getData<PlayerProjectionData>(`${PLAYERS_API}/${playerId}/projection`, opts));
  }

  /** The news items about a player, newest first, blurbs included (ESPN, Rotowire, RealGM). */
  async getPlayerNews(playerId: number, params: { days?: number; limit?: number } = {}, opts?: RequestOptions): Promise<NewsListData | null> {
    const q = new URLSearchParams();
    if (params.days !== undefined) q.set("days", params.days.toString());
    if (params.limit !== undefined) q.set("limit", params.limit.toString());
    const qs = q.toString();
    return nullOn404(this.getData<NewsListData>(`${PLAYERS_API}/${playerId}/news${qs ? `?${qs}` : ""}`, opts));
  }

  /** ESPN's draft market (editorial rank, ADP, auction values), newest snapshot, optionally by name. */
  async getEspnMarket(
    params: { name?: string; sortBy?: MarketSort; limit?: number; offset?: number } = {},
    opts?: RequestOptions
  ): Promise<ESPNMarketData | null> {
    const q = new URLSearchParams();
    if (params.name) q.set("name", params.name);
    if (params.sortBy) q.set("sort_by", params.sortBy);
    if (params.limit !== undefined) q.set("limit", params.limit.toString());
    if (params.offset !== undefined) q.set("offset", params.offset.toString());
    const qs = q.toString();
    return this.getData<ESPNMarketData>(`${RANKINGS_API}/espn${qs ? `?${qs}` : ""}`, opts);
  }

  /** How the ESPN market moved between the snapshots on or before two dates. */
  async getEspnMarketMovement(
    params: { fromAsOf: string; toAsOf: string; metric?: MarketSort; direction?: MarketDirection; limit?: number },
    opts?: RequestOptions
  ): Promise<ESPNMarketMovementData | null> {
    const q = new URLSearchParams({ from_as_of: params.fromAsOf, to_as_of: params.toAsOf });
    if (params.metric) q.set("metric", params.metric);
    if (params.direction) q.set("direction", params.direction);
    if (params.limit !== undefined) q.set("limit", params.limit.toString());
    return this.getData<ESPNMarketMovementData>(`${RANKINGS_API}/espn/movement?${q.toString()}`, opts);
  }

  /** Court Vision's two rest-of-season boards as stored this morning, with each player's moves and ESPN's rank. */
  async getLiveRankings(opts?: RequestOptions): Promise<LiveRankingsData | null> {
    return this.getData<LiveRankingsData>(`${RANKINGS_API}/live`, opts);
  }

  /** One player's place on this morning's boards and his rank on every stored day. */
  async getLivePlayerRanking(playerId: number, opts?: RequestOptions): Promise<LivePlayerRankData | null> {
    return nullOn404(this.getData<LivePlayerRankData>(`${RANKINGS_API}/live/players/${playerId}`, opts));
  }

  async getTeamSchedule(teamAbbrev: string, upcoming: boolean = false, limit: number = 12): Promise<TeamScheduleData | null> {
    const params = new URLSearchParams();
    if (upcoming) params.append("upcoming", "true");
    if (limit !== 20) params.append("limit", limit.toString());
    const queryString = params.toString();
    const url = `${API_BASE}/v1/teams/${teamAbbrev}/schedule${queryString ? `?${queryString}` : ""}`;
    return nullOn404(this.getData<TeamScheduleData>(url));
  }

  async getNBATeamStats(abbrev: string): Promise<NBATeamStatsData | null> {
    return nullOn404(this.getData<NBATeamStatsData>(`${API_BASE}/v1/teams/${abbrev}/stats`));
  }

  async getNBATeamRoster(abbrev: string): Promise<NBATeamRosterData | null> {
    return nullOn404(this.getData<NBATeamRosterData>(`${API_BASE}/v1/teams/${abbrev}/roster`));
  }

  async getNBATeamLiveGame(abbrev: string, opts?: RequestOptions): Promise<NBATeamLiveGameData | null> {
    return nullOn404(
      this.getData<NBATeamLiveGameData>(`${API_BASE}/v1/teams/${abbrev}/live-game`, opts)
    );
  }

  // Games API (public - no auth required)
  async getGamesOnDate(date: string, opts?: RequestOptions): Promise<GamesOnDateData | null> {
    return nullOn404(this.getData<GamesOnDateData>(`${GAMES_API}/${date}`, opts));
  }

  /** One game of a night; a finished one as it stood at the final buzzer. Null when the night has no such game. */
  async getGameDetail(date: string, gameId: string, opts?: RequestOptions): Promise<GameDetailData | null> {
    return nullOn404(this.getData<GameDetailData>(`${GAMES_API}/${date}/${encodeURIComponent(gameId)}`, opts));
  }

  /** Every play of a game so far, oldest first; `rev` 0 and none before the first is read. Null when the night has no such game. */
  async getGamePlays(date: string, gameId: string, opts?: RequestOptions): Promise<GamePlaysData | null> {
    return nullOn404(this.getData<GamePlaysData>(`${GAMES_API}/${date}/${encodeURIComponent(gameId)}/plays`, opts));
  }

  // Schedule API (public - no auth required)
  async getScheduleWeeks(): Promise<ScheduleWeeksData | null> {
    return nullOn404(this.getData<ScheduleWeeksData>(`${SCHEDULE_API}/weeks`));
  }

  // Ownership API (public - no auth required)
  async getOwnershipTrending(
    params: OwnershipTrendingParams = {}
  ): Promise<OwnershipTrendingData | null> {
    const searchParams = new URLSearchParams();
    if (params.days !== undefined)
      searchParams.append("days", params.days.toString());
    if (params.min_change !== undefined)
      searchParams.append("min_change", params.min_change.toString());
    if (params.min_ownership !== undefined)
      searchParams.append("min_ownership", params.min_ownership.toString());
    if (params.sort_by !== undefined)
      searchParams.append("sort_by", params.sort_by);
    if (params.direction !== undefined)
      searchParams.append("direction", params.direction);
    if (params.limit !== undefined)
      searchParams.append("limit", params.limit.toString());

    const queryString = searchParams.toString();
    const url = `${OWNERSHIP_API}/trending${queryString ? `?${queryString}` : ""}`;
    return nullOn404(this.getData<OwnershipTrendingData>(url));
  }

  // API Keys API
  async listApiKeys(getToken: GetTokenFn): Promise<ApiKeyListItem[]> {
    const env = await fetchJson<ApiKeyListResponse>(`${API_KEYS_API}/`, { getToken });
    return unwrap(env, []);
  }

  async createApiKey(
    getToken: GetTokenFn,
    body: CreateApiKeyRequest
  ): Promise<CreateApiKeyResponse> {
    return fetchJson<CreateApiKeyResponse>(`${API_KEYS_API}/`, {
      getToken,
      method: "POST",
      body,
    });
  }

  async revokeApiKey(
    getToken: GetTokenFn,
    keyId: string
  ): Promise<BaseApiResponse> {
    return fetchJson<BaseApiResponse>(`${API_KEYS_API}/${keyId}`, {
      getToken,
      method: "DELETE",
    });
  }

  // Drafts API (internal - Clerk auth required)

  async getDraftSessions(getToken: GetTokenFn): Promise<DraftSession[]> {
    const env = await fetchJson<BaseApiResponse<DraftSession[]>>(DRAFTS_API, { getToken });
    return unwrap(env, []);
  }

  async getDraftSession(getToken: GetTokenFn, sessionId: number): Promise<DraftSession> {
    const env = await fetchJson<BaseApiResponse<DraftSession>>(`${DRAFTS_API}/${sessionId}`, {
      getToken,
    });
    return unwrap(env);
  }

  async createDraftSession(getToken: GetTokenFn, body: DraftSessionCreate): Promise<DraftSession> {
    const env = await fetchJson<BaseApiResponse<DraftSession>>(DRAFTS_API, {
      getToken,
      method: "POST",
      body,
    });
    return unwrap(env);
  }

  async updateDraftSession(
    getToken: GetTokenFn,
    sessionId: number,
    body: DraftSessionUpdate
  ): Promise<DraftSession> {
    const env = await fetchJson<BaseApiResponse<DraftSession>>(`${DRAFTS_API}/${sessionId}`, {
      getToken,
      method: "PATCH",
      body,
    });
    return unwrap(env);
  }

  /**
   * The room's board. `meta` and `recommendations` ride beside `data` on the
   * envelope, so this composes them rather than unwrapping and losing them
   * (the `getRankingsWithMeta` pattern).
   */
  /** Delete a session and every pick in it; resolves to the deleted id. */
  async deleteDraftSession(getToken: GetTokenFn, sessionId: number): Promise<number> {
    const env = await fetchJson<BaseApiResponse<number>>(`${DRAFTS_API}/${sessionId}`, {
      getToken,
      method: "DELETE",
    });
    return unwrap(env);
  }

  async getDraftBoard(
    getToken: GetTokenFn,
    sessionId: number,
    boardSource: BoardSource = "espn",
    playoffWeight: number | null = null,
    opts?: RequestOptions
  ): Promise<DraftBoardResult> {
    const q = new URLSearchParams({ board: boardSource });
    // Omitted, the server uses its default; sent, it is snapped to an offered step.
    if (playoffWeight !== null) q.set("playoff_weight", String(playoffWeight));
    const env = await fetchJson<
      BaseApiResponse<DraftBoardRow[]> & {
        meta?: DraftBoardMeta | null;
        recommendations?: DraftRecommendation[] | null;
        roster?: DraftRosterEntry[] | null;
      }
    >(`${DRAFTS_API}/${sessionId}/board?${q.toString()}`, { ...opts, getToken });
    const { data, message } = unwrapWithMessage(env, []);
    return {
      rows: data,
      recommendations: env.recommendations ?? [],
      roster: env.roster ?? [],
      meta: env.meta ?? null,
      message,
    };
  }

  /**
   * Record a pick. Deliberately NOT `raw: true`: the route answers 400/404/409/422
   * for real, and the pick mutation needs those to reject so its optimistic
   * update rolls back.
   */
  async addDraftPick(
    getToken: GetTokenFn,
    sessionId: number,
    body: DraftPickCreate
  ): Promise<DraftPick> {
    const env = await fetchJson<BaseApiResponse<DraftPick>>(`${DRAFTS_API}/${sessionId}/picks`, {
      getToken,
      method: "POST",
      body,
    });
    return unwrap(env);
  }

  /** Undo a pick; resolves to the overall pick number that was removed. */
  async deleteDraftPick(
    getToken: GetTokenFn,
    sessionId: number,
    overallPick: number
  ): Promise<number> {
    const env = await fetchJson<BaseApiResponse<number>>(
      `${DRAFTS_API}/${sessionId}/picks/${overallPick}`,
      { getToken, method: "DELETE" }
    );
    return unwrap(env);
  }

  /**
   * Reconcile a session with the ESPN draft room's INIT snapshot. A large
   * payload (a 30-team late join) and a per-pick round trip inside one request
   * both argue for a longer timeout than the default 15 s.
   */
  async syncDraftInit(getToken: GetTokenFn, sessionId: number, payload: string): Promise<DraftInitSync> {
    const env = await fetchJson<BaseApiResponse<DraftInitSync>>(`${DRAFTS_API}/${sessionId}/sync/init`, {
      getToken,
      method: "POST",
      body: { payload },
      timeoutMs: 30_000,
    });
    return unwrap(env);
  }

  /**
   * Run the mock autopicker forward. Deliberately not `raw`: the route refuses
   * for real (not a mock, already following an ESPN draft, not active, no
   * pick order, no slot) and the room turns those into the reason the button
   * could not run. The longer timeout is for `until: "end"`, which writes
   * every remaining pick inside the one request.
   */
  async advanceMockDraft(
    getToken: GetTokenFn,
    sessionId: number,
    until: MockUntil
  ): Promise<MockAdvance> {
    const env = await fetchJson<BaseApiResponse<MockAdvance>>(
      `${DRAFTS_API}/${sessionId}/mock/advance`,
      { getToken, method: "POST", body: { until }, timeoutMs: 30_000 }
    );
    return unwrap(env);
  }

  /**
   * The finished draft read back: every pick priced, every seat graded, the
   * standings projected. Like the board, `seats`, `standings` and `meta` ride
   * beside `data`, so the envelope is composed rather than unwrapped.
   */
  async getDraftRecap(
    getToken: GetTokenFn,
    sessionId: number,
    opts?: RequestOptions
  ): Promise<DraftRecapResult> {
    const env = await fetchJson<
      BaseApiResponse<RecapPick[]> & {
        seats?: RecapSeat[] | null;
        standings?: RecapStanding[] | null;
        meta?: RecapMeta | null;
      }
    >(`${DRAFTS_API}/${sessionId}/recap`, { ...opts, getToken, timeoutMs: 30_000 });
    const { data, message } = unwrapWithMessage(env, []);
    return {
      picks: data,
      seats: env.seats ?? [],
      standings: env.standings ?? [],
      meta: env.meta ?? null,
      message,
    };
  }

  /**
   * Fold a completed ESPN draft into a session. Deliberately not `raw`: the
   * route refuses for real (409 before the draft finishes, 400 for a team that
   * is not ESPN's, 409 when another room already follows that draft) and the
   * import dialog turns those into the reason it could not run. The longer
   * timeout covers the provider round trip.
   */
  async importDraft(getToken: GetTokenFn, sessionId: number): Promise<DraftImport> {
    const env = await fetchJson<BaseApiResponse<DraftImport>>(
      `${DRAFTS_API}/${sessionId}/import`,
      { getToken, method: "POST", timeoutMs: 30_000 }
    );
    return unwrap(env);
  }

  // ---- Dime in a draft room (the Dime autopilot plan, step 7): its notes (its
  // pick on the board, a recap), the room's chat, and the user's seat in a mock.

  /** What Dime wrote in the room and its switches. Never refuses for a server or user without Dime: `available` says. */
  async getDimeDraft(getToken: GetTokenFn, sessionId: number, opts?: RequestOptions): Promise<DimeDraftRoom> {
    return unwrap(await fetchJson<DimeDraftRoomResponse>(`${DRAFTS_API}/${sessionId}/dime`, { ...opts, getToken }));
  }

  /** Ask for Dime's pick for the coming pick, or a recap. It comes back running (or the pick Dime already chose). */
  async askDimeDraft(getToken: GetTokenFn, sessionId: number, kind: DimeDraftNoteKind): Promise<DimeDraftNote> {
    return unwrap(
      await fetchJson<DimeDraftNoteResponse>(`${DRAFTS_API}/${sessionId}/dime/notes`, { getToken, method: "POST", body: { kind } })
    );
  }

  /**
   * The room's Dime chat, started if the room has none (`fresh` starts a new one in its place).
   * Its messages are sent like any of the AI desk's, each a turn on the desk's budget.
   */
  async openDimeDraftChat(getToken: GetTokenFn, sessionId: number, fresh = false): Promise<AiConversation> {
    return unwrap(
      await fetchJson<AiConversationResponse>(`${DRAFTS_API}/${sessionId}/dime/chat`, { getToken, method: "POST", body: { fresh } })
    );
  }

  /** Hand Dime the user's seat in a mock (it drafts to the end), or take it back after the pick it is making. */
  async setDimeDraftSeat(getToken: GetTokenFn, sessionId: number, on: boolean): Promise<DimeDraftRoom> {
    return unwrap(
      await fetchJson<DimeDraftRoomResponse>(`${DRAFTS_API}/${sessionId}/dime/seat`, { getToken, method: "POST", body: { on } })
    );
  }

  // ---- The AI desk (/v1/internal/ai): conversations with the agent. A turn
  // itself streams, so it goes through `streamTurn` (lib/ai-stream), not here.

  /** Whether the caller may use the agent (invite-only) and this month's spend. */
  async getAiUsage(getToken: GetTokenFn, opts?: RequestOptions): Promise<AiUsage> {
    return unwrap(await fetchJson<AiUsageResponse>(`${AI_API}/usage`, { ...opts, getToken }));
  }

  async listAiConversations(getToken: GetTokenFn, opts?: RequestOptions): Promise<AiConversationSummary[]> {
    return unwrap(await fetchJson<AiConversationListResponse>(`${AI_API}/conversations`, { ...opts, getToken }), []);
  }

  async getAiConversation(getToken: GetTokenFn, id: number, opts?: RequestOptions): Promise<AiConversation> {
    return unwrap(await fetchJson<AiConversationResponse>(`${AI_API}/conversations/${id}`, { ...opts, getToken }));
  }

  /** A new conversation; `teamId` is what "my team" means in it. */
  async createAiConversation(getToken: GetTokenFn, teamId: number | null): Promise<AiConversation> {
    const env = await fetchJson<AiConversationResponse>(`${AI_API}/conversations`, {
      getToken,
      method: "POST",
      body: teamId != null ? { team_id: teamId } : {},
    });
    return unwrap(env);
  }

  async deleteAiConversation(getToken: GetTokenFn, id: number): Promise<void> {
    await fetchJson(`${AI_API}/conversations/${id}`, { getToken, method: "DELETE" });
  }

  /**
   * One of the agent's proposed moves as it stands, checked again against the
   * board and the player pool: what the desk reads before staging the chip.
   * `problems` says why it can't be staged (empty when it can).
   */
  async getAiProposal(getToken: GetTokenFn, proposalId: number, opts?: RequestOptions): Promise<AiProposalCheck> {
    return unwrap(await fetchJson<AiProposalResponse>(`${AI_API}/proposals/${proposalId}`, { ...opts, getToken }));
  }

  /** Let a proposed move go; 409 AI_PROPOSAL_SENT once it was sent. Returns the chip as it stands. */
  async dismissAiProposal(getToken: GetTokenFn, proposalId: number): Promise<AiProposalChip> {
    return unwrap(
      await fetchJson<AiProposalDismissResponse>(`${AI_API}/proposals/${proposalId}/dismiss`, { getToken, method: "POST" })
    );
  }

  /** Thumbs up or down on one answer; null clears it. */
  async sendAiFeedback(getToken: GetTokenFn, turnId: number, feedback: AiFeedback | null): Promise<void> {
    await fetchJson<AiTurnFeedbackResponse>(`${AI_API}/turns/${turnId}/feedback`, {
      getToken,
      method: "POST",
      body: { feedback },
    });
  }

  /** A free-text note on one answer; null or blank clears it. Returns what was stored. */
  async sendAiComment(getToken: GetTokenFn, turnId: number, comment: string | null): Promise<string | null> {
    const env = await fetchJson<AiTurnCommentResponse>(`${AI_API}/turns/${turnId}/comment`, {
      getToken,
      method: "POST",
      body: { comment },
    });
    const stored = env.data?.comment ?? null;
    // A note that was sent must come back: a null here would read as "cleared" and drop it from the page
    if (comment?.trim() && stored == null) throw ApiError.empty({ message: "The note wasn't saved" });
    return stored;
  }

  // ---- Dime's notes: what the agent keeps between conversations (the AI desk's
  // "What Dime knows"). The user's notes outrank Dime's; an edit replaces a note.

  /** Every note: about the user and on each of their teams. */
  async listAiNotes(getToken: GetTokenFn, includeRetired: boolean, opts?: RequestOptions): Promise<AiNote[]> {
    const q = includeRetired ? "?include_retired=true" : "";
    return unwrap(await fetchJson<AiNoteListResponse>(`${AI_API}/notes${q}`, { ...opts, getToken }), []);
  }

  async createAiNote(getToken: GetTokenFn, note: AiNoteCreateRequest): Promise<AiNote> {
    return unwrap(await fetchJson<AiNoteResponse>(`${AI_API}/notes`, { getToken, method: "POST", body: note }));
  }

  /** The note is retired and replaced by this version, which is the user's from now on. */
  async editAiNote(getToken: GetTokenFn, noteId: number, edit: AiNoteEditRequest): Promise<AiNote> {
    return unwrap(await fetchJson<AiNoteResponse>(`${AI_API}/notes/${noteId}`, { getToken, method: "PATCH", body: edit }));
  }

  async deleteAiNote(getToken: GetTokenFn, noteId: number): Promise<void> {
    await fetchJson(`${AI_API}/notes/${noteId}`, { getToken, method: "DELETE" });
  }

  // ---- Dime's check-ins: the teams it runs on, what it ran, and the
  // user's verdict on each call it logged.

  /** The caller's autopilot teams (switch, next check-in) and their check-ins, newest first. */
  async getAiCheckins(getToken: GetTokenFn, opts?: RequestOptions): Promise<AiCheckins> {
    return unwrap(await fetchJson<AiCheckinsResponse>(`${AI_API}/checkins`, { ...opts, getToken }));
  }

  /** Run a check-in now; without `kind` the clock picks. It comes back running. */
  async runAiCheckin(getToken: GetTokenFn, teamId: number, kind?: AiCheckinRunKind): Promise<AiCheckin> {
    const body = kind ? { team_id: teamId, kind } : { team_id: teamId };
    return unwrap(await fetchJson<AiCheckinResponse>(`${AI_API}/checkins`, { getToken, method: "POST", body }));
  }

  /**
   * A team's autopilot: its check-ins on (or resumed) or paused, the autopilot switch, or some
   * automations' levels. A level the row doesn't offer is a 409 with the reason.
   */
  async setAiAutopilot(getToken: GetTokenFn, teamId: number, change: AiAutopilotChange): Promise<AiAutopilotTeam> {
    return unwrap(
      await fetchJson<AiAutopilotResponse>(`${AI_API}/autopilot/${teamId}`, { getToken, method: "PUT", body: change })
    );
  }

  /** One team's fantasy day on the timeline; `day` null for today's. */
  async getAiTimeline(getToken: GetTokenFn, teamId: number, day: string | null, opts?: RequestOptions): Promise<AiTimeline> {
    const q = new URLSearchParams({ team_id: String(teamId) });
    if (day) q.set("date", day);
    return unwrap(await fetchJson<AiTimelineResponse>(`${AI_API}/timeline?${q}`, { ...opts, getToken }));
  }

  /** A team's asks: the ones still to run, and the others due in the last day. */
  async getAiAsks(getToken: GetTokenFn, teamId: number, opts?: RequestOptions): Promise<AiAsks> {
    const q = new URLSearchParams({ team_id: String(teamId) });
    return unwrap(await fetchJson<AiAsksResponse>(`${AI_API}/asks?${q}`, { ...opts, getToken }));
  }

  /** Cancel an ask that hasn't run; returns it as it now stands. */
  async cancelAiAsk(getToken: GetTokenFn, askId: number): Promise<AiAsk> {
    return unwrap(await fetchJson<AiAskResponse>(`${AI_API}/asks/${askId}`, { getToken, method: "DELETE" }));
  }

  /** Turn the account's AI features on or off; returns them as they now stand. */
  async setAiFeatures(getToken: GetTokenFn, change: Partial<AiFeatures>): Promise<AiFeatures> {
    return unwrap(await fetchJson<AiSettingsResponse>(`${AI_API}/settings`, { getToken, method: "PUT", body: change }));
  }

  /** Agree or disagree with one call a check-in logged; null clears it. */
  async setAiDecisionVerdict(getToken: GetTokenFn, decisionId: number, verdict: AiVerdict | null): Promise<void> {
    await fetchJson<AiDecisionVerdictResponse>(`${AI_API}/decisions/${decisionId}/verdict`, {
      getToken,
      method: "PUT",
      body: { verdict },
    });
  }

  /** The move ledger: a team's adds and drops (or its whole league's) and what each earned. */
  async getMoveOutcomes(
    getToken: GetTokenFn,
    teamId: number,
    scope: MoveScope,
    opts?: RequestOptions
  ): Promise<MoveOutcomeList> {
    const q = new URLSearchParams({ scope, limit: "200" });
    return unwrap(await fetchJson<MoveOutcomeListResponse>(`${TEAMS_API}/${teamId}/move-outcomes?${q}`, { ...opts, getToken }));
  }

  /** The URL a turn streams from (see `streamTurn`). */
  aiTurnUrl(conversationId: number): string {
    return `${AI_API}/conversations/${conversationId}/turns`;
  }
}

// Create API client instance
export const apiClient = new ApiClient(API_BASE);
