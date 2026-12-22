/**
 * Draft Lab types.
 *
 * Wire types are generated from the backend's OpenAPI schema (shim over
 * `src/types/generated/api.ts`; regenerate with `bun run generate:api`).
 *
 * Note the nullable value columns on a board row: a player ESPN ranks that
 * neither a projection nor last season's baseline can value (a rookie, before
 * projections are published) is on the board as a *market-only* row, with
 * `value`, `cv_rank` and `fpts_avg` all null and `value_source: "market"`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type DraftSession = S["DraftSessionResp"];
export type DraftPick = S["DraftPickResp"];
export type DraftBoardRow = S["DraftBoardRow"];
export type DraftBoardMeta = S["DraftBoardMeta"];
export type DraftRecommendation = S["DraftRecommendation"];
export type RecommendationComponent = S["RecommendationComponent"];
/** A player the caller has drafted, with what the roster zone needs to place him. */
export type DraftRosterEntry = S["DraftRosterEntry"];
/** A keeper as the session reports it: identity, round, and the pick that round costs. */
export type DraftKeeperOut = S["DraftKeeper-Output"];
export type PickSource = DraftPick["source"];

/**
 * Whose board the room drafts off: ESPN's own ranking for the league's format,
 * or Court Vision's composite value. Sent to the API — it changes what comes
 * back, not just how it is displayed.
 */
export type RankSource = NonNullable<DraftBoardMeta["rank_source"]>;

/**
 * Whose rankings the drafter asked to order the board: ESPN's published rank
 * (the default), Court Vision's, or Court Vision's re-ordered for the
 * drafter's own roster (`my_team`). Sent to the API as `board`;
 * `meta.rank_basis` says what actually ran.
 */
export type BoardSource = NonNullable<DraftBoardMeta["rank_basis_requested"]>;

/** The league's fantasy-playoff weeks, and how much Court Vision's value weighs them. */
export type DraftPlayoffs = NonNullable<DraftBoardMeta["playoffs"]>;

/**
 * In season: the stored daily boards a row's moves and ESPN rank are read
 * from, with the days they compare. Absent before opening night.
 */
export type DraftLiveRanks = NonNullable<DraftBoardMeta["live_ranks"]>;

/** Where the caller's roster stands in one category, and what fit does about it. */
export type CategoryNeed = S["CategoryNeedResp"];
/** Whether a player is likely to survive to the caller's next pick. */
export type Availability = NonNullable<DraftBoardRow["availability"]>;
/** Lineup congestion on the caller's roster, as the board measured it on the calendar. */
export type DraftCongestion = NonNullable<DraftBoardMeta["congestion"]>;
/** The caller's drafted players in the league's lineup, and its caps. */
export type DraftLineup = NonNullable<DraftBoardMeta["lineup"]>;
/** Roster players sharing one NBA team's schedule, counted by the board. */
export type DraftStack = DraftCongestion["stacks"][number];

/** The result of reconciling a session with an ESPN INIT snapshot. */
export type DraftInitSync = S["DraftInitSyncResp"];
export type DraftInitSyncRequest = S["DraftInitSyncRequest"];
export type DraftSyncConflict = S["DraftSyncConflict"];

/** The finished draft, read back: every pick priced, every seat graded. */
export type RecapPick = S["RecapPickResp"];
/** One seat's draft, graded against the other seats in the same room. */
export type RecapSeat = S["RecapSeatResp"];
/** Where a seat's drafted roster projects to finish. */
export type RecapStanding = S["RecapStandingResp"];
export type RecapCategoryLine = S["RecapCategoryLine"];
export type RecapH2HCell = S["RecapH2HCell"];
export type RecapMeta = S["RecapMeta"];
/** What the grades rank on. An auction has no value ladder to price picks against. */
export type RecapGradedBy = RecapMeta["graded_by"];

/** What importing a completed ESPN draft recorded. */
export type DraftImport = S["DraftImportResp"];

/** What the mock autopicker did, and the room it left behind. */
export type MockAdvance = S["MockAdvanceResp"];
/** How far to play a mock forward. `end` drafts your own seat too. */
export type MockUntil = S["MockAdvanceRequest"]["until"];
export type MockStopReason = MockAdvance["stopped_reason"];

/** Request bodies. The `-Input` variant is the one a client sends. */
export type DraftSessionCreate = S["DraftSessionCreate"];
export type DraftSessionUpdate = S["DraftSessionUpdate"];
export type DraftPickCreate = S["DraftPickCreate"];
export type DraftKeeper = S["DraftKeeper-Input"];

export type DraftKind = DraftSession["kind"];
export type DraftStatus = DraftSession["status"];
export type DraftType = DraftSession["draft_type"];
export type ValueSource = DraftBoardRow["value_source"];
/** What a league-less room drafts for; a room with a league takes its format. */
export type ScoringFormat = NonNullable<DraftSession["scoring_format"]>;

/**
 * The board endpoint carries `meta` and `recommendations` as siblings of
 * `data`, so it cannot be plainly unwrapped — mirrors `RankingsResult`.
 */
export interface DraftBoardResult {
  rows: DraftBoardRow[];
  recommendations: DraftRecommendation[];
  /** The caller's drafted players — lineup slots, caps and stacking are computed from these. */
  roster: DraftRosterEntry[];
  meta: DraftBoardMeta | null;
  /** Backend message; explains an empty board (e.g. before any season data). */
  message: string;
}

/**
 * Like the board, the recap carries `seats`, `standings` and `meta` as
 * siblings of `data`, so it cannot be plainly unwrapped either.
 */
export interface DraftRecapResult {
  picks: RecapPick[];
  seats: RecapSeat[];
  standings: RecapStanding[];
  meta: RecapMeta | null;
  /** Backend message; explains an empty recap (e.g. a room with no picks yet). */
  message: string;
}

/** Whose rank orders the rows: the server's call for the room, not a toggle. */
export type RankBasis = NonNullable<DraftBoardMeta["rank_basis"]>;

/**
 * Board sort columns. `board_rank` is the default: the board's own order, which
 * is ESPN's published rank in an ESPN room, CV's rank on Court Vision's board,
 * and CV's rank for this roster on `my_team` (`meta.rank_basis`).
 *
 * `cat:<key>` sorts by one of the league's own categories, so the set is only
 * known once `meta.categories` arrives — hence the template literal rather
 * than an enumeration. `fit_rank` and the category keys exist only in a
 * category league, and the move and ESPN-age columns only on a board read in
 * season; `columnsFor` is what decides, and `sortableKey` sends a persisted
 * key that this board has no column for back to `board_rank`.
 */
export type BoardSortKey =
  | "board_rank"
  | "cv_rank"
  | "name"
  | "value"
  | "fit_rank"
  | "market_rank"
  | "move_7d"
  | "move_1d"
  | "espn_rank_since"
  | "adp"
  | "market_delta"
  | "availability"
  | "projected_gp"
  | "playoff_games"
  | `cat:${string}`;

export type SortDirection = "asc" | "desc";

/**
 * Recap pick-table sort columns. Rank-like columns (`#`, round, seat, ranks,
 * ADP) open ascending; value-like ones descending — `pickNaturalDirection`.
 */
export type PickSortKey =
  | "overall_pick"
  | "round"
  | "slot"
  | "player_name"
  | "team"
  | "value"
  | "cv_rank"
  | "surplus_cv"
  | "market_rank"
  | "surplus_espn"
  | "adp"
  | "surplus_market"
  | "market_value"
  | "value_over_slot"
  | "market_value_over_slot"
  | "market_value_over_bid"
  | "bid";

/** Position filter over a row's ESPN primary position; `all` disables it. */
export type PositionFilter = "all" | "PG" | "SG" | "SF" | "PF" | "C";

export const POSITION_FILTERS: PositionFilter[] = ["all", "PG", "SG", "SF", "PF", "C"];

/**
 * Dime in a draft room (`/v1/internal/drafts/{id}/dime`; the Dime autopilot
 * plan, step 7): the notes it wrote there (a plan, a note at each of the
 * user's picks, a recap), the switch for a note whenever the user's pick is
 * near, and the user's seat in a mock, which Dime can draft to the end. Each
 * note is an AI desk turn with its own conversation (`kind` draft). `facts`
 * are the board's numbers the server read for a note, typed in
 * `lib/draft-dime.ts`.
 */
export type DimeDraftRoom = S["DimeDraftRoom"];
export type DimeDraftRoomResponse = S["DimeDraftRoomResp"];
export type DimeDraftNote = S["DimeDraftNote"];
export type DimeDraftNoteResponse = S["DimeDraftNoteResp"];
export type DimeDraftNoteKind = DimeDraftNote["kind"];
export type DimeDraftSeat = S["DimeDraftSeat"];
