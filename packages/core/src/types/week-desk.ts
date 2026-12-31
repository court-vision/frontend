/**
 * The Week desk's asks and answers (`POST /teams/{id}/desk`, and the demo's `POST /week/sample/desk`).
 *
 * The browser holds what the user has chosen (`WeekChoices`) and sends it with every ask, with the
 * press that changes it (`WeekAct`) and what is on screen (`WeekLook`). The answer is everything the
 * desk draws. The backend hands it on from the features service, whose contract its types are from
 * (typestry). What is written out here is only how the browser lays that out to draw it: with the
 * players in the grid, where the answer names them by id (`openGrid`, packages/core/src/lib/week-desk.ts).
 */
import type {
  CategoryFinish,
  Choices,
  DailyLineups as WireLineups,
  GridRow as WireRow,
  GridSeat as WireSeat,
  MatchupCategory,
  SourcePlayer,
  WeekGrid as WireGrid,
} from "typestry/features";
import type { Sport } from "@cv/core/lib/sports";
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

export type {
  AddPick as WeekAdd,
  BoxScore as StatLine,
  CategoryColumn,
  CategoryFinish,
  Choices as WeekChoices,
  DayGame,
  DayTotal,
  DeskMatchup as DuelView,
  DuelDay,
  DuelPlayer as Fighter,
  DuelRow,
  DuelSideDay,
  FreeAgentDay as StripState,
  Gain,
  GridCell,
  LaneCell,
  LineupMode,
  LineupMoveRole as MoveRole,
  MatchupAdds,
  MatchupCategory,
  MoveTarget,
  PoolRow as MarketRow,
  Race,
  RacePoint,
  Ruling,
  SlotRowDef,
  SourceOpponent,
  SourcePlayer,
  StatBar,
  TrayDay as DeskTrayDay,
  WeekDay,
  WeekScorer,
  WeekSide,
  WeekSource as DeskSource,
  WeekSummary,
} from "typestry/features";

// ---- asks ----

/** A day's staged moves: player id to slot id. */
export type Staged = Record<number, number>;

export type WeekAct = NonNullable<S["WeekDeskReq"]["act"]>;
export type WeekLook = S["WeekLook"];
export type WeekRow = S["WeekRow"];
export type WeekFreeAgent = S["WeekFreeAgent"];
export type WeekRead = NonNullable<S["WeekDeskReq"]["read"]>;
/** Every ask of the desk carries the choices, though the route would take one without. */
export type WeekDeskRequest = S["WeekDeskReq"] & { choices: Choices };
export type WeekMarketRequest = S["WeekDeskMarketReq"] & { choices: Choices };
export type WeekMarketAsk = Pick<WeekMarketRequest, "ask" | "day" | "player" | "from">;

// ---- answers ----

export type WeekDeskData = S["WeekDeskData"];
export type DeskView = WeekDeskData["desk"];
export type WeekMarketData = S["WeekDeskMarketData"];
export type MarketAnswer = WeekMarketData["market"];

/** One thing sent in the demo: the server works the sample week out after the whole list. */
export type SampleSent = NonNullable<S["SampleDeskReq"]["sent"]>[number];

// ---- the grid, its players in it ----

export type GridRow = Omit<WireRow, "playerId"> & { player: SourcePlayer | null };
export type Seat = Omit<WireSeat, "playerId"> & { player: SourcePlayer };
export type DailyLineups = Omit<WireLineups, "seats"> & { seats: Array<Array<Seat | null>> };
/**
 * `sport` says what the slot ids in it mean. `categories`: the league's, null in a points league. A league that has
 * them counts nothing in fantasy points: a game is its stats, a day the categories led, and the week ends on `finish`
 * (null while the server can't project it), never on `projected`, which only tells two lineups apart there.
 */
export type WeekGrid = Omit<WireGrid, "rows" | "lineups"> & {
  sport: Sport;
  categories: MatchupCategory[] | null;
  finish: CategoryFinish | null;
  rows: GridRow[];
  lineups: DailyLineups;
};
