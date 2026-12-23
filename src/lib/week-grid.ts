/**
 * The week grid's shapes: one row per rostered player, one column per day of the
 * matchup period, and the totals that fall out of it. The server works the grid
 * out (`fantasy::week` and `fantasy::desk` in features, from
 * `services/week_desk.py`); the Week desk draws it from these types
 * (`src/types/week-desk.ts`), with the few status words below.
 */
// ---------------------------------------------------------------------------
// Source
// ---------------------------------------------------------------------------

export type DayKind = "past" | "today" | "future";

export interface WeekDay {
  index: number;
  /** YYYY-MM-DD */
  date: string;
  /** "Tue" */
  dow: string;
  kind: DayKind;
}

export type GameStatus = "scheduled" | "live" | "final";

/** One game's box score (final or so far). */
export interface StatLine {
  min: number | null;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  ftm: number;
  fta: number;
  fg3m: number;
}

export interface DayGame {
  /** "@ LAL" / "vs HOU", when known. */
  opp: string | null;
  /** "19:30" ET, when known. */
  time: string | null;
  status: GameStatus;
  /** Final or in-progress fantasy points; null before tip (or no box score). */
  fpts: number | null;
  /** In progress: "Q3 4:12". */
  clock: string | null;
  /** Share of the game still to play: 1 before tip, 0 at the final. */
  remaining: number;
  /** Ruled out for this game: our verdict when we hold one, else ESPN's status. */
  out: boolean;
  /** The box score so far, when the game has one. */
  line?: StatLine | null;
  /** Our verdict on this game, when we hold one (`withVerdicts`, lib/availability.ts). */
  ruling?: Ruling;
}

/** Our verdict on a player's game (the availability pipeline's), with what decided it. */
export interface Ruling {
  verdict: "out" | "doubtful" | "questionable" | "day_to_day" | "probable" | "available";
  /** The source that decided it: nba_report, nba_boxscore, espn_injuries, espn_fantasy or news. */
  decidedBy: string | null;
  /** "Left Ankle; Sprain". */
  reason: string | null;
  /** The date the source expects him back (ISO), when it gives one. */
  expectedReturn: string | null;
  /** When the verdict last changed (ISO instant). */
  changedAt: string | null;
}

export interface SourcePlayer {
  id: number;
  name: string;
  team: string;
  nbaId: number | null;
  /** Projected points per game. */
  avg: number;
  /**
   * His price on each day index where the live projection has one: what he is expected to score
   * that night, his role and his chance of playing counted. A free agent's (lib/live-prices.ts),
   * or a roster player's off each day's board (`live_night`); a day without one reads `avg`.
   */
  dayAvg?: Array<number | null>;
  /**
   * His rest-of-season price: expected points a game on his team's schedule, the games he is
   * expected to miss counted against him. What giving him up costs; null when he is not priced.
   */
  season?: number | null;
  injury: string | null;
  /** Active slot ids he may fill. Used when there is no ESPN board. */
  eligible: number[];
  /** One entry per day index; null = no game. */
  games: Array<DayGame | null>;
}

export interface SourceOpponent {
  id: number;
  name: string;
  avg: number;
  /** In an active slot on the opponent's board today. */
  active: boolean;
  games: Array<DayGame | null>;
  team?: string;
  nbaId?: number | null;
  /** Today's lineup slot ("PG", "UT", "BE", "IR"); the API keeps no other day's. */
  slot?: string;
  injury?: string | null;
}

/** A scoring category, as the matchup reports it. */
export interface MatchupCategory {
  key: string;
  label: string;
  higherIsBetter: boolean;
  isRate: boolean;
}

export interface WeekSource {
  period: number;
  days: WeekDay[];
  /** Index of today in `days`, or null outside the period. */
  todayIndex: number | null;
  you: { name: string; current: number | null };
  opp: { name: string; current: number | null };
  mine: SourcePlayer[];
  opponents: SourceOpponent[];
  /**
   * The API's day totals for finished days: the active spots' points on a day
   * whose lineup is on record, every rostered player's points on one without.
   */
  pastTotals: { you: Array<number | null>; opp: Array<number | null> };
  /**
   * Each finished day's lineup as it stood, per side (player id → ESPN slot
   * id), by day index: the nightly snapshot or ESPN's own history. Null for a
   * day with no record (today's roster stands in) and for today and later.
   */
  pastLineups?: { you: Array<ReadonlyMap<number, number> | null>; opp: Array<ReadonlyMap<number, number> | null> };
  /**
   * Players on a finished day's lineup who have left the roster since, per
   * side: they show on that day and nowhere else. Never in `mine` or
   * `opponents`, which are the rosters as they stand now.
   */
  gone?: { mine: SourcePlayer[]; opp: SourceOpponent[] };
  /**
   * Players on a later day's ESPN roster who aren't on today's: an add made
   * after today's first tip (ESPN puts it on tomorrow), or a scheduled pickup
   * already made for a later day. They show from the day they join. Never in
   * `mine`, which other consumers (drop candidates, today's moves, lanes) read
   * as the roster today.
   */
  arriving?: SourcePlayer[];
  /**
   * Who is on the roster each day as ESPN holds it, by day index: today's and
   * each later day's board (null: a day already played, or not read yet, which
   * keeps the day before's). A player dropped after a day's first tip is on it
   * until the next day. Omitted: today's roster stands for every day.
   */
  onRoster?: Array<ReadonlySet<number> | null>;
  /** Active lineup spots, for teams with no ESPN board. */
  activeSlotCount: number;
  /** How the league scores; points when unknown. */
  format?: "points" | "categories";
  /** The league's categories (category leagues). */
  categories?: MatchupCategory[];
  /** The week so far per category, as the API scores it (live-adjusted when it can be). */
  weekCategories?: Array<{ key: string; you: number; opp: number }> | null;
}

// ---------------------------------------------------------------------------
// Grid
// ---------------------------------------------------------------------------

export type CellState = "none" | "final" | "live" | "upcoming" | "out" | "dnp";

/** Why a game doesn't count: BENCH (on the ESPN bench), SITS (no room in the best lineup), IR, DROP (preview). */
export type CellTag = "BENCH" | "SITS" | "IR" | "DROP" | null;

export interface GridCell {
  state: CellState;
  /** The box score (final and live games). */
  line?: StatLine | null;
  /** Points (final / live) or the projection (upcoming). */
  value: number | null;
  opp: string | null;
  /** Tip time ("19:30" ET) or game clock. */
  note: string | null;
  /** The day's NBA date, which the tip is on (printed in the viewer's zone). */
  date?: string;
  counts: boolean;
  tag: CellTag;
  /** Our verdict on the game, for the tooltip (today and later days). */
  ruling?: Ruling;
}

export type RowKind = "player" | "open" | "incoming";

export interface GridRow {
  key: string;
  kind: RowKind;
  /** Slot on the selected day: "PG", "UT", "BE", "IR", or "IN" for a previewed player who sits. */
  slot: string;
  slotId: number | null;
  player: SourcePlayer | null;
  cells: GridCell[];
  total: number;
  /** Moved by the staging (today) — the slot label shows it. */
  staged: boolean;
  /** Leaving the roster: replaced in the preview, or staged to drop. */
  outgoing: boolean;
  /** Staged to drop (not a previewed add's drop). */
  dropped?: boolean;
  /** Not on the roster on the selected day: added since (a past day), or joining later. */
  later?: boolean;
}

export interface DayTotal {
  /** Points scored so far (today) or the final (past). */
  actual: number | null;
  /** Expected finish for today and future days; the final for past days. */
  projected: number | null;
  starts: number;
}

/** Lineup groups; "drop" holds the players leaving the roster (a previewed add's, staged drops), below everything else. */
export type SeatGroup = "active" | "bench" | "ir" | "drop";

/** One lineup spot: a slot instance (UT has three), a bench spot or an IR spot. */
export interface SlotRowDef {
  key: string;
  slotId: number;
  slot: string;
  group: SeatGroup;
}

export interface Seat {
  player: SourcePlayer;
  cell: GridCell;
  /** Moved by the staging. */
  staged: boolean;
  /** A previewed free agent. */
  incoming: boolean;
  /** Moved to another spot so a previewed free agent fits where he helps most. */
  shifted?: boolean;
  /** Leaving the roster: the player a previewed add drops, or one staged to drop. */
  outgoing?: boolean;
  /** Staged to drop (not a previewed add's drop). */
  dropped?: boolean;
}

/**
 * Every day's lineup, spot by spot: `seats[day][row]` is who sits in
 * `slots[row]` that day. A past day sits as it stood when its lineup is on
 * record, else in today's board's spots (or the first planned day's).
 */
export interface DailyLineups {
  slots: SlotRowDef[];
  seats: Array<Array<Seat | null>>;
  /** ESPN's today, when it falls in this week (day 1 of the season before it starts). */
  boardDay: number | null;
  /** Days whose lineup can be changed: the ones with an ESPN lineup read for them. */
  editable: boolean[];
  /** Past days whose spots are their own (on record), not today's standing in. */
  asItStood: boolean[];
}

/**
 * Each day's players whose name opens his menu (by ESPN id): he has a player row in the grid (a
 * seat a past day recorded for someone since dropped opens nothing), isn't a previewed free agent,
 * and isn't leaving the roster unless he is staged to drop. The Week desk's Dime pins live there.
 */
export function menuSeated(grid: Pick<WeekGrid, "rows" | "lineups">): ReadonlySet<number>[] {
  const rows = new Set(grid.rows.flatMap((r) => (r.kind === "player" && r.player ? [r.player.id] : [])));
  return grid.lineups.seats.map(
    (day) =>
      new Set(
        day.flatMap((s) => (s && rows.has(s.player.id) && !s.incoming && (!s.outgoing || s.dropped) ? [s.player.id] : []))
      )
  );
}

export interface WeekGrid {
  days: WeekDay[];
  viewDay: number;
  rows: GridRow[];
  lineups: DailyLineups;
  you: DayTotal[];
  opp: DayTotal[];
  now: { you: number; opp: number };
  projected: { you: number; opp: number };
  startsLeft: { you: number; opp: number };
}

/** How days ahead are lined up: as set on ESPN (carried forward) or the best fit for each day's games. */
export type LineupMode = "espn" | "best";

const OUT_STATUSES = new Set(["OUT", "O", "IL", "IL+", "SUSPENSION", "INJURY_RESERVE"]);
const ACTIVE_STATUSES = new Set(["", "ACTIVE", "HEALTHY", "NORMAL"]);

/** A player's status as a strip colour: active, day-to-day (or questionable), or out / suspended. */
export type Health = "ok" | "dtd" | "out";

export function healthOf(status: string | null | undefined): Health {
  const s = (status ?? "").toUpperCase().trim();
  if (ACTIVE_STATUSES.has(s)) return "ok";
  return OUT_STATUSES.has(s) ? "out" : "dtd";
}
