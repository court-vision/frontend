/**
 * The Week desk's asks and answers (`POST /teams/{id}/desk`, and the demo's `POST /week/sample/desk`).
 *
 * The browser holds what the user has chosen (`WeekChoices`) and sends it with every ask, with the
 * press that changes it (`WeekAct`) and what is on screen (`WeekLook`). The answer is everything the
 * desk draws. The asks are typed from the API's schema; the answer's shape is the Rust crate's
 * (`fantasy::desk::view::DeskView` and `fantasy::desk::pool::PoolAnswer` in the features repo), which
 * the backend passes on as it comes, so it is written out here.
 */
import type { MatchupAdds } from "@/lib/matchup-adds";
import type {
  DailyLineups,
  DayGame,
  DayKind,
  GridRow,
  LineupMode,
  Seat,
  SeatGroup,
  SourcePlayer,
  StatLine,
  WeekDay,
  WeekGrid,
  WeekSource,
} from "@/lib/week-grid";
import type { components } from "@/types/generated/api";
import type { LanePlayer } from "@/types/stream-lane";

type S = components["schemas"];

export type {
  DailyLineups,
  DayGame,
  DayKind,
  GridCell,
  GridRow,
  LineupMode,
  MatchupCategory,
  Seat,
  SeatGroup,
  SlotRowDef,
  SourceOpponent,
  SourcePlayer,
  StatLine,
  WeekDay,
  WeekGrid,
  WeekSource,
} from "@/lib/week-grid";
export type { MatchupAdds } from "@/lib/matchup-adds";

// ---------------------------------------------------------------------------
// Asks
// ---------------------------------------------------------------------------

/** A day's staged moves: player id to slot id. */
export type Staged = Record<number, number>;

/** A free agent picked up. `drop` null: into an open spot; `from` null: made now; `took`: the staged drop he took over. */
export interface WeekAdd {
  player: number;
  drop: number | null;
  from: number | null;
  took: number | null;
}

/** Everything staged on the desk, none of it on ESPN yet. The server says what each press leaves. */
export interface WeekChoices {
  staged: Record<number, Staged>;
  held: number[];
  drops: number[];
  add: WeekAdd | null;
  mode: LineupMode;
  view_day: number | null;
}

export type WeekAct = NonNullable<S["WeekDeskReq"]["act"]>;
export type WeekLook = S["WeekLook"];
export type WeekRow = S["WeekRow"];
export type WeekFreeAgent = S["WeekFreeAgent"];
export type WeekRead = NonNullable<S["WeekDeskReq"]["read"]>;
export type WeekDeskRequest = Omit<S["WeekDeskReq"], "choices"> & { choices: WeekChoices };
export type WeekMarketRequest = Omit<S["WeekDeskMarketReq"], "choices"> & { choices: WeekChoices };
export type WeekMarketAsk = Pick<S["WeekDeskMarketReq"], "ask" | "day" | "player" | "from">;

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

/** One place a player can go on a day: the moves it makes, and what they do to the week. */
export interface MoveTarget {
  slot: number;
  /** Who he trades places with; null into a spare spot. */
  with: number | null;
  moves: Array<[playerId: number, slotId: number]>;
  gain: number;
}

export interface Named {
  id: number;
  name: string;
}

/** What can be done with a roster player as a whole. */
export interface RosterMove {
  id: number;
  /** Why he can't be dropped now; null when he can, or is staged to. */
  dropRefusal: string | null;
  dropGain: number | null;
  /** Why his spot can't be streamed. */
  streamRefusal: string | null;
}

export type MoveRole = "start" | "bench" | "shift";

/** One column of the tray as the server lays it out: what is staged for a day, sent together. */
export interface DeskTrayDay {
  /** null: made now, with today not on the board. */
  day: number | null;
  moves: Array<{ player: Named; from: number; to: number; role: MoveRole }>;
  drops: Named[];
  add: {
    player: Named;
    drop: Named | null;
    /** The drop is a staged one the add rides on. */
    rides: boolean;
    from: number | null;
    /** The day he joins, when that isn't today, and the games of his left from then. */
    lands: number | null;
    games: number;
    timing: string | null;
    gain: number;
    timings: Array<{ day: number | null; gain: number }>;
    /** Why it can't be made as it stands: one of the day's `problems`. */
    refusal: string | null;
  } | null;
  gain: number;
  problems: string[];
}

/** One day of a stream lane in the week. */
export interface LaneCell {
  /** Who holds the spot that day. */
  player: LanePlayer;
  /**
   * made: a switch that went through; scheduled: a switch whose pickup is pending;
   * failed: a switch that didn't go through (the spot's player stayed); kept: the
   * lane decided to keep him; missed: no decision was made in time; projected: the
   * plan ahead, which can change.
   */
  state: "made" | "scheduled" | "failed" | "kept" | "missed" | "projected";
  /** A new player takes the spot this day. */
  switch: boolean;
  /** What he adds to the day's lineup, as projected. */
  value: number | null;
  /** For a failed switch: who it would have brought in, how his pickup ended, and why. */
  failed: { add: string | null; status: string | null; reason: string | null } | null;
  detail: string | null;
}

export type Leader = "you" | "opp" | "tie";

/** Where a race's point stands: before the week, a finished day's end, now, or a day ahead. */
export type RaceKind = "start" | "final" | "now" | "projected";

export interface RacePoint {
  /** On the week's axis: 0 = before the first day, i + 1 = the end of day i; now sits halfway through today. */
  x: number;
  you: number;
  opp: number;
  margin: number;
  kind: RaceKind;
  /** Where a finished day's totals came from: ESPN's nightly snapshot, or the week's own day totals. */
  from: "espn" | "week" | null;
}

export interface RaceDay {
  index: number;
  dow: string;
  date: string;
  kind: DayKind;
  /** The day's own points: the final, or (today and ahead) what it is expected to finish at. */
  you: number;
  opp: number;
  margin: number;
  projected: boolean;
}

export interface LeadChange {
  x: number;
  day: number;
  to: Leader;
  projected: boolean;
}

export interface CategoryColumn {
  day: number;
  x: number;
  kind: RaceKind;
  cells: Record<string, { you: number | null; opp: number | null; leader: Leader | null }>;
  won: number;
  lost: number;
  tied: number;
}

export interface Race {
  points: RacePoint[];
  days: RaceDay[];
  changes: LeadChange[];
  /** The widest either side has led, so far. */
  best: { you: RacePoint | null; opp: RacePoint | null };
  /** Where the race ends: the projected finish (points), or where it stands now (categories). */
  end: RacePoint;
  /** Finished days whose totals are ESPN's own. */
  fromEspn: number;
  /** Category leagues: each day's standing in every category. */
  columns: CategoryColumn[];
}

/** One side of a spot in the matchup. */
export interface Fighter {
  id: number;
  name: string;
  team: string;
  nbaId: number | null;
  injury: string | null;
  game: DayGame | null;
  /** He is in an active spot: his points are the team's. */
  counts: boolean;
  fpts: number | null;
  projected: boolean;
  staged: boolean;
  incoming: boolean;
  shifted: boolean;
  outgoing: boolean;
}

export interface DuelRow {
  key: string;
  slot: string;
  group: SeatGroup;
  you: Fighter | null;
  opp: Fighter | null;
  edge: Leader | null;
}

export interface SideDay {
  actual: number | null;
  projected: number | null;
  line: StatLine;
  hasLine: boolean;
  live: number;
  done: number;
  toPlay: number;
}

export interface StatBar {
  key: string;
  label: string;
  you: number;
  opp: number;
  lowerIsBetter: boolean;
  isRate: boolean;
  leader: Leader | null;
  headline: boolean;
  projected: boolean;
}

export interface DuelDay {
  day: number;
  kind: DayKind;
  rows: DuelRow[];
  you: SideDay;
  opp: SideDay;
  /** A past day with no lineup on record shows today's spots. */
  spotsAsToday: { you: boolean; opp: boolean };
  bars: StatBar[];
}

export interface WeekScorer {
  id: number;
  name: string;
  team: string;
  nbaId: number | null;
  counted: number;
  games: number;
  benched: number;
  benchGames: number;
  live: boolean;
  gone: boolean;
}

export interface WeekSide {
  players: WeekScorer[];
  counted: number;
  benched: number;
}

export interface WeekSummary {
  you: WeekSide;
  opp: WeekSide;
  started: boolean;
  /** Finished days whose lineup isn't on record: those count every rostered player's points. */
  approximate: number[];
}

/** The matchup view: every day spot against spot, and the week so far. */
export interface DuelView {
  days: DuelDay[];
  /** The week so far as ESPN holds it (nothing staged), with where its score stands and is heading. */
  week: WeekSummary;
  now: { you: number; opp: number };
  projected: { you: number; opp: number };
  bars: StatBar[];
}

type WireRow = Omit<GridRow, "player"> & { playerId: number | null };
type WireSeat = Omit<Seat, "player"> & { playerId: number };

/** The grid as it is sent: its players are named by id, and laid out once in `source` and `previewed`. */
export type WireGrid = Omit<WeekGrid, "rows" | "lineups"> & {
  rows: WireRow[];
  lineups: Omit<DailyLineups, "seats"> & { seats: Array<Array<WireSeat | null>> };
};

/** The week behind the grid. The lineups finished days stood in and each day's roster stay on the server. */
export type DeskSource = Omit<WeekSource, "pastLineups" | "onRoster">;

export interface DeskView {
  /** The choices after the press, sent back with the next one. */
  choices: WeekChoices;
  /** The days autoslot changed: none, and there was nothing to change. */
  changed: number[];
  source: DeskSource;
  grid: WireGrid;
  /** The free agents the preview seats. */
  previewed: SourcePlayer[];
  /** The free agent whose stats are open (`look.stats`), over the week's days. */
  stats: SourcePlayer | null;
  /** What the desk's changes do to the week: everything staged, every day at its best, what is previewed. */
  gains: { staged: number; best: number; preview: number | null };
  /** The first day an add made now counts, once that is no longer today. */
  addsFrom: number | null;
  /** Today's first tip, Eastern wall time: past it, the desk asks again. */
  firstTip: string | null;
  /** Each day still open to moves, each player who can move, where to and what it does. */
  moves: Record<number, Record<number, MoveTarget[]>>;
  roster: RosterMove[];
  tray: DeskTrayDay[];
  /** Why nothing staged can be sent, when ESPN takes no changes for the team. */
  blocked: string | null;
  /** Today's moves: the rows staged, and those one press would stage together. */
  rows: { staged: string[]; together: string[] };
  lanes: Array<{ id: number; cells: Array<LaneCell | null> }>;
  adds: MatchupAdds | null;
  race: Race;
  /** The matchup view, when it is open (`look.matchup`). */
  matchup: DuelView | null;
}

export type WeekDeskData = Omit<S["WeekDeskData"], "desk" | "boards"> & {
  desk: DeskView;
  boards: Array<S["LineupState"] | null> | null;
};

// ---------------------------------------------------------------------------
// The market
// ---------------------------------------------------------------------------

/** What a move does to the projected week, and to each day. `drop` null: into an open spot. */
export interface Gain {
  drop: number | null;
  week: number;
  byDay: number[];
}

/** A free agent's day: no game, one too soon to count, one in an open spot, one that benches somebody. */
export type StripState = "none" | "past" | "open" | "busy";

export interface MarketRow {
  player: number;
  /** Points a game: `live` off the engine's prices (expected points), else his recent average. */
  worth: { value: number; live: boolean };
  strip: StripState[];
  best: Gain | null;
}

export interface MarketAnswer {
  /** The day searched: never one already played. */
  day: number | null;
  /** Open roster spots: an add needs no drop. */
  room: number;
  /** Each day's active spots no game fills. */
  open: number[];
  /** The roster is priced over the rest of the season: a row assumes the cheapest player to lose. */
  priced: boolean;
  /** Best first. */
  rows: MarketRow[];
  /** `ask: "drops"`: each player he could replace. */
  drops: Gain[];
}

export type WeekMarketData = Omit<S["WeekDeskMarketData"], "market" | "pool"> & {
  market: MarketAnswer;
  pool: S["StreamerPlayerResp"][] | null;
};

// ---------------------------------------------------------------------------
// The demo's sample week
// ---------------------------------------------------------------------------

/** One thing sent in the demo: the server works the sample week out after the whole list. */
export type SampleSent = NonNullable<S["SampleDeskReq"]["sent"]>[number];
export type SampleDeskData = Omit<S["SampleDeskData"], "desk" | "boards"> & Pick<WeekDeskData, "desk" | "boards">;
export type SampleWeek = S["SampleWeekData"];
