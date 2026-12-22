/**
 * Adapters from the API's responses to the week grid's `WeekSource`.
 *
 *   GET /matchups/week/{team}  — every day of the period: box scores for past
 *                                days, the schedule (opponent, tip, injury) for
 *                                future ones, for both teams;
 *   GET /matchups/live/{team}  — both rosters with projected points per game
 *                                and today's slots, tonight's live points and
 *                                the official score;
 *   GET /matchups/current/{team} — the same rosters without the live overlay:
 *                                read only when live fails, as its stand-in;
 *   GET /teams/{team}/lineup   — today's ESPN board (names, eligibility, games).
 *
 * A finished day carries each side's lineup as it stood when the API has it
 * on record (`roster_source` snapshot or provider_history): only the players on
 * that day's roster, each in that day's slot, so a player dropped since keeps
 * his rows there (`gone`) and one added since has none. A finished day with
 * no record lists today's roster instead.
 *
 * Today and the later days read from ESPN carry that day's roster too (each
 * day's board): a move made after a day's first tip lands on the next day's,
 * so a player added then shows from tomorrow (`arriving`) and the player he
 * replaced plays out today.
 */
import type { LineupPlayer, LineupState } from "@/types/lineup-editor";
import type {
  DailyMatchupFuturePlayer,
  DailyMatchupPlayerStats,
  LiveMatchupData,
  LiveMatchupPlayer,
  MatchupData,
  MatchupPlayer,
  WeeklyMatchupData,
} from "@/types/matchup";
import type { StreamerPlayer } from "@/types/streamer";
import type { ScheduleGame } from "@/types/games";
import {
  isOutStatus,
  liveClock,
  slotsFromPositions,
  type DayGame,
  type StatLine,
  type SourceOpponent,
  type SourcePlayer,
  type WeekDay,
  type WeekSource,
} from "./week-grid";
import { isEmptyResult } from "./api-error";
import { BENCH_SLOT_ID, IR_SLOT_ID, isActiveSlot } from "./lineup-editor";
import { faValue, nightly } from "./live-prices";

const INACTIVE_SLOT_NAMES = new Set(["BE", "BN", "IR", "IL", "IL+"]);

type DayEntry = DailyMatchupPlayerStats | DailyMatchupFuturePlayer;

function isPast(p: DayEntry): p is DailyMatchupPlayerStats {
  return "had_game" in p;
}

/** One side's roster for a day (past days carry box scores, future days the schedule). */
function rosterOf(day: WeeklyMatchupData["days"][number], side: "your_team" | "opponent_team"): DayEntry[] {
  return day[side].roster as DayEntry[];
}

/**
 * A finished day's lineup as it stood (player id → slot id), or null when the
 * day's roster is today's standing in. ESPN's slots past IR (14/15) count no
 * more than the bench does, and sit there.
 */
function stoodLineup(day: WeeklyMatchupData["days"][number], side: "your_team" | "opponent_team"): Map<number, number> | null {
  const from = day[side].roster_source;
  if (!from || from === "current") return null;
  const slots = new Map<number, number>();
  for (const p of rosterOf(day, side)) {
    if (!isPast(p) || p.lineup_slot_id == null) continue;
    const slot = p.lineup_slot_id;
    slots.set(p.player_id, isActiveSlot(slot) || slot === IR_SLOT_ID ? slot : BENCH_SLOT_ID);
  }
  return slots;
}

/** A past day's box score, when the player has one. */
function pastLine(p: DailyMatchupPlayerStats): StatLine | null {
  if (p.fpts == null) return null;
  return {
    min: p.min ?? null,
    pts: p.pts ?? 0,
    reb: p.reb ?? 0,
    ast: p.ast ?? 0,
    stl: p.stl ?? 0,
    blk: p.blk ?? 0,
    tov: p.tov ?? 0,
    fgm: p.fgm ?? 0,
    fga: p.fga ?? 0,
    ftm: p.ftm ?? 0,
    fta: p.fta ?? 0,
    fg3m: p.fg3m ?? 0,
  };
}

/** Live overlay for today, when the player's game has a live row. */
function liveGame(p: LiveMatchupPlayer | undefined, opp: string | null, time: string | null, out: boolean): DayGame | null {
  const live = p?.live;
  if (!live) return null;
  const status = live.game_status >= 3 ? "final" : live.game_status === 2 ? "live" : "scheduled";
  const clock = status === "live" ? liveClock(live.period, live.game_clock) : null;
  return {
    opp,
    time,
    status,
    fpts: status === "scheduled" ? null : live.live_fpts,
    clock: clock?.label ?? null,
    remaining: status === "final" ? 0 : status === "live" ? clock!.remaining : 1,
    out: status === "scheduled" && out,
    line:
      status === "scheduled"
        ? null
        : {
            min: live.live_min,
            pts: live.live_pts,
            reb: live.live_reb,
            ast: live.live_ast,
            stl: live.live_stl,
            blk: live.live_blk,
            tov: live.live_tov,
            fgm: live.live_fgm,
            fga: live.live_fga,
            ftm: live.live_ftm,
            fta: live.live_fta,
            fg3m: live.live_fg3m,
          },
  };
}

export interface SourceInputs {
  week: WeeklyMatchupData;
  live: LiveMatchupData | null | undefined;
  /** /matchups/current: only read when live fails; live's rows win whenever live has answered. */
  matchup: MatchupData | null | undefined;
  board: LineupState | null | undefined;
  /**
   * Each day's ESPN lineup by day index, as read (today's and the later days'):
   * who is on the roster that day. Omitted (Yahoo, the demo): today's roster
   * stands for every day.
   */
  boards?: ReadonlyArray<LineupState | null | undefined>;
}

/**
 * Whether the desk reads /matchups/current as live's stand-in. /matchups/live
 * is /matchups/current plus tonight's overlay (the server builds it from the
 * same provider read), so current is read only when live can't be: live
 * failed, the failure isn't an empty week (a success with no matchup is an
 * answer, and current would answer the same), and live has nothing of its own
 * to show (a failed poll keeps its last answer, which stays on screen).
 */
export function currentFallback(live: { isError: boolean; data: unknown; error: unknown }): boolean {
  return live.isError && live.data === undefined && !isEmptyResult(live.error);
}

/**
 * The matchup period whose nightly score snapshots the edge's race can use, or
 * null while there can be none. A snapshot is written the night after a day's
 * games and the race reads one only for a finished day, so a period with no day
 * played yet (the whole preseason) has nothing to ask for: the history route
 * answers 404 there.
 */
export function racePeriod(week: WeeklyMatchupData | null | undefined): number | null {
  if (!week || !week.days.some((d) => d.day_type === "past")) return null;
  return week.matchup_period;
}

/**
 * The week was read before ESPN's day reached the one the board is on: ESPN
 * rolled at 3 AM ET since, or a new matchup period started. The day the week
 * calls today (the day after its last played one, when none) is before the
 * board's. Never before the season, when the board names opening night.
 */
export function weekBehindBoard(week: WeeklyMatchupData | null | undefined, boardDate: string | null | undefined): boolean {
  if (!week || !boardDate || week.days.length === 0) return false;
  const today = week.days.find((d) => d.day_type === "today")?.date;
  if (today) return boardDate > today;
  const played = week.days.filter((d) => d.day_type === "past").map((d) => d.date).sort();
  return played.length === week.days.length && boardDate > played[played.length - 1];
}

/** The period's days, in order. */
export function weekDaysFromApi(week: WeeklyMatchupData): WeekDay[] {
  return [...week.days]
    .sort((a, b) => a.day_index - b.day_index)
    .map((d, i) => ({
      index: i,
      date: d.date,
      dow: d.day_of_week,
      kind: d.day_type === "past" || d.day_type === "today" ? d.day_type : "future",
    }));
}

/** A day's game as that day's board lists it, for a player on that day's roster. */
function boardGame(p: LineupPlayer | undefined): DayGame | null {
  if (!p?.has_game_today) return null;
  return {
    opp: p.opponent ?? null,
    time: p.game_time_et ?? null,
    status: "scheduled",
    fpts: null,
    clock: null,
    remaining: 1,
    out: isOutStatus(p.injury_status ?? null),
  };
}

export function sourceFromApi({ week, live, matchup, board, boards }: SourceInputs): WeekSource {
  const sortedDays = [...week.days].sort((a, b) => a.day_index - b.day_index);
  const days = weekDaysFromApi(week);
  const todayIndex = days.find((d) => d.kind === "today")?.index ?? null;
  const n = days.length;

  const boardById = new Map((board?.players ?? []).map((p) => [p.player_id, p]));
  const liveMine = new Map((live?.your_team.roster ?? []).map((p) => [p.player_id, p]));
  const liveOpp = new Map((live?.opponent_team.roster ?? []).map((p) => [p.player_id, p]));
  // The matchup's rosters (projections, slots, positions): live's own rows, which
  // carry every field of /matchups/current's (the server builds live from the same
  // read), or /matchups/current's when live hasn't answered.
  const rows = live ?? matchup ?? null;
  const matchMine = new Map<number, MatchupPlayer>((rows?.your_team.roster ?? []).map((p) => [p.player_id, p]));
  const matchOpp = new Map<number, MatchupPlayer>((rows?.opponent_team.roster ?? []).map((p) => [p.player_id, p]));

  // The board is the lineup for the day it names. ESPN rolls its day at 3 AM
  // ET; a week read on the other side of that rollover calls another day today,
  // and the board's games must not stand in for that day's.
  const boardOnToday = !board?.nba_date || todayIndex == null || days[todayIndex].date === board.nba_date;
  // Live's box scores are one day's (`game_date`): from the rollover until the
  // post-game run that is still last night, which the week already has as played.
  const liveOnToday = !live?.game_date || todayIndex == null || days[todayIndex].date === live.game_date;

  // Today's schedule for a player, from the board or (opponents) the week's own today row.
  const todayGame = (
    id: number,
    entry: DailyMatchupPlayerStats | DailyMatchupFuturePlayer | undefined,
    liveRow: LiveMatchupPlayer | undefined,
    injury: string | null
  ): DayGame | null => {
    const b = boardOnToday ? boardById.get(id) : undefined;
    // My players' games come off the board; the opponent's off the week's own today row.
    const ahead = entry && !isPast(entry) ? entry : null;
    const opp = b?.opponent ?? ahead?.opponent ?? null;
    const time = b?.game_time_et ?? ahead?.game_time_et ?? null;
    const out = isOutStatus(injury);
    const fromLive = liveOnToday ? liveGame(liveRow, opp, time, out) : null;
    if (fromLive) return fromLive;
    const hasGame = b ? b.has_game_today : entry ? (isPast(entry) ? entry.had_game : entry.has_game) : false;
    if (!hasGame) return null;
    const fpts = entry && isPast(entry) ? entry.fpts : null;
    if (fpts != null) {
      const line = entry && isPast(entry) ? pastLine(entry) : null;
      return { opp, time, status: "final", fpts, clock: null, remaining: 0, out: false, line };
    }
    return { opp, time, status: "scheduled", fpts: null, clock: null, remaining: 1, out };
  };

  const gamesFor = (
    id: number,
    side: "your_team" | "opponent_team",
    liveRow: LiveMatchupPlayer | undefined,
    injury: string | null
  ): Array<DayGame | null> =>
    sortedDays.map((d, i) => {
      const entry = rosterOf(d, side).find((p) => p.player_id === id);
      const kind = days[i].kind;
      if (kind === "today") return todayGame(id, entry, liveRow, injury);
      if (!entry) return null;
      if (isPast(entry)) {
        if (!entry.had_game) return null;
        return {
          opp: null,
          time: null,
          status: "final",
          fpts: entry.fpts,
          clock: null,
          remaining: 0,
          out: false,
          line: pastLine(entry),
        };
      }
      if (!entry.has_game) return null;
      return {
        opp: entry.opponent,
        time: entry.game_time_et,
        status: "scheduled",
        fpts: null,
        clock: null,
        remaining: 1,
        out: isOutStatus(entry.injury_status),
      };
    });

  // A finished day on record lists that day's roster, so it can name a player
  // dropped since. Who is on a roster now: the board, the matchup's rows, and
  // the week's own today and later days.
  const pastLineups = {
    you: sortedDays.map((d, i) => (days[i].kind === "past" ? stoodLineup(d, "your_team") : null)),
    opp: sortedDays.map((d, i) => (days[i].kind === "past" ? stoodLineup(d, "opponent_team") : null)),
  };
  const rosteredNow = (side: "your_team" | "opponent_team", extra: Iterable<number>) => {
    const ids = new Set<number>(extra);
    rows?.[side].roster.forEach((p) => ids.add(p.player_id));
    sortedDays.forEach((d, i) => days[i].kind !== "past" && rosterOf(d, side).forEach((p) => ids.add(p.player_id)));
    // Nothing to tell by (a week of past days with no roster read): nobody is called gone.
    return (id: number) => ids.size === 0 || ids.has(id);
  };
  const mineNow = rosteredNow("your_team", (board?.players ?? []).map((p) => p.player_id));
  const oppNow = rosteredNow("opponent_team", []);

  // ---- your roster: the board first, then anyone the matchup or week lists ----
  const mineIds: number[] = [];
  const addId = (id: number) => {
    if (!mineIds.includes(id)) mineIds.push(id);
  };
  board?.players.forEach((p) => addId(p.player_id));
  rows?.your_team.roster.forEach((p) => addId(p.player_id));
  sortedDays.forEach((d) => rosterOf(d, "your_team").forEach((p) => addId(p.player_id)));

  // ---- each unplayed day's roster, from the day's own board ----
  const rosterBoards = days.map((d, i): LineupState | null => {
    if (d.kind === "past") return null;
    const b = boards?.[i] ?? (i === todayIndex && boardOnToday ? board : null);
    return b && (!b.nba_date || b.nba_date === d.date) ? b : null;
  });
  const onRoster = rosterBoards.map((b) => (b ? new Set(b.players.map((p) => p.player_id)) : null));
  // A roster player's price on each unplayed day, off that day's own board: what the pricing
  // engine expects him to score that night, his chance of playing counted. A day without a board
  // (or without a game for him) reads his per-game figure.
  /** The latest unplayed day's board that lists him (a pickup ESPN has from a later day). */
  const laterBoardEntry = (id: number) =>
    rosterBoards.reduce<LineupPlayer | undefined>((found, b) => b?.players.find((p) => p.player_id === id) ?? found, undefined);
  const nightsOf = (id: number): Pick<SourcePlayer, "dayAvg"> => {
    const nights = rosterBoards.map((b) => b?.players.find((p) => p.player_id === id)?.live_night ?? null);
    return nights.some((n) => n != null) ? { dayAvg: nights } : {};
  };

  const mine: SourcePlayer[] = mineIds.map((id) => {
    const b = boardById.get(id);
    const m = matchMine.get(id);
    const w = sortedDays.flatMap((d) => rosterOf(d, "your_team")).find((p) => p.player_id === id);
    const liveRow = liveMine.get(id);
    const injury = b?.injury_status ?? m?.injury_status ?? (w && !isPast(w) ? w.injury_status : null) ?? null;
    return {
      id,
      name: b?.name ?? m?.name ?? w?.name ?? `Player ${id}`,
      team: b?.team ?? m?.team ?? w?.team ?? "",
      nbaId: b?.nba_player_id ?? m?.nba_player_id ?? w?.nba_player_id ?? null,
      avg: b?.avg_points ?? m?.avg_points ?? laterBoardEntry(id)?.avg_points ?? 0,
      ...nightsOf(id),
      season: b?.live_season ?? null,
      injury,
      eligible: b ? b.eligible_slot_ids.filter(isActiveSlot) : slotsFromPositions((m?.position ?? w?.position ?? "").split(/[,/]/)),
      games: gamesFor(id, "your_team", liveRow, injury),
    };
  });

  // Players only a later day's board lists, not on the roster today: added after a first tip,
  // or a scheduled pickup already made for that day. Each day's own board has his game; the
  // latest names him. One dropped earlier this week and back keeps the days he played.
  const arrivals = new Map<number, LineupPlayer>();
  rosterBoards.forEach((b) => b?.players.forEach((p) => mineNow(p.player_id) || arrivals.set(p.player_id, p)));
  const mineById = new Map(mine.map((p) => [p.id, p]));
  const arriving: SourcePlayer[] = [...arrivals.values()].map((p) => ({
    id: p.player_id,
    name: p.name,
    team: p.team,
    nbaId: p.nba_player_id ?? null,
    avg: p.avg_points,
    ...nightsOf(p.player_id),
    season: p.live_season ?? null,
    injury: p.injury_status ?? null,
    eligible: p.eligible_slot_ids.filter(isActiveSlot),
    games: rosterBoards.map((b, i) =>
      days[i].kind === "past"
        ? mineById.get(p.player_id)?.games[i] ?? null
        : boardGame(b?.players.find((x) => x.player_id === p.player_id))
    ),
  }));

  // ---- the opponent ----
  const oppIds: number[] = [];
  rows?.opponent_team.roster.forEach((p) => oppIds.includes(p.player_id) || oppIds.push(p.player_id));
  sortedDays.forEach((d) =>
    rosterOf(d, "opponent_team").forEach((p) => oppIds.includes(p.player_id) || oppIds.push(p.player_id))
  );
  const opponents: SourceOpponent[] = oppIds.map((id) => {
    const m = matchOpp.get(id);
    const liveRow = liveOpp.get(id);
    const w = sortedDays.flatMap((d) => rosterOf(d, "opponent_team")).find((p) => p.player_id === id);
    const slot = liveRow?.lineup_slot ?? m?.lineup_slot ?? "BE";
    const injury = liveRow?.injury_status ?? m?.injury_status ?? (w && !isPast(w) ? w.injury_status : null) ?? null;
    return {
      id,
      name: m?.name ?? liveRow?.name ?? w?.name ?? `Player ${id}`,
      avg: m?.avg_points ?? liveRow?.avg_points ?? 0,
      active: !INACTIVE_SLOT_NAMES.has(slot.toUpperCase()),
      games: gamesFor(id, "opponent_team", liveRow, injury),
      team: m?.team ?? liveRow?.team ?? w?.team ?? "",
      nbaId: m?.nba_player_id ?? liveRow?.nba_player_id ?? w?.nba_player_id ?? null,
      slot,
      injury,
    };
  });

  // The week by category: live-adjusted when the live matchup has it.
  const comparison = live?.category_comparison ?? matchup?.category_comparison ?? null;

  const activeSlotCount = board
    ? board.slots.filter((s) => isActiveSlot(s.slot_id)).reduce((s, d) => s + d.count, 0)
    : 10;

  return {
    period: week.matchup_period,
    days,
    todayIndex,
    you: {
      name: live?.your_team.team_name ?? matchup?.your_team.team_name ?? sortedDays[0]?.your_team.team_name ?? "You",
      current: live?.your_team.current_score ?? matchup?.your_team.current_score ?? null,
    },
    opp: {
      name:
        live?.opponent_team.team_name ?? matchup?.opponent_team.team_name ?? sortedDays[0]?.opponent_team.team_name ?? "Opponent",
      current: live?.opponent_team.current_score ?? matchup?.opponent_team.current_score ?? null,
    },
    mine: mine.filter((p) => mineNow(p.id)),
    opponents: opponents.filter((o) => oppNow(o.id)),
    pastTotals: {
      you: sortedDays.map((d, i) => (days[i].kind === "past" ? d.your_team.total_fpts ?? null : null)),
      opp: sortedDays.map((d, i) => (days[i].kind === "past" ? d.opponent_team.total_fpts ?? null : null)),
    },
    pastLineups,
    gone: { mine: mine.filter((p) => !mineNow(p.id) && !arrivals.has(p.id)), opp: opponents.filter((o) => !oppNow(o.id)) },
    arriving,
    onRoster: boards ? onRoster : undefined,
    activeSlotCount: n > 0 ? activeSlotCount : 10,
    format: (live?.scoring_format ?? matchup?.scoring_format) === "categories" ? "categories" : "points",
    categories: (comparison?.items ?? []).map((c) => ({
      key: c.key,
      label: c.label,
      higherIsBetter: c.higher_is_better,
      isRate: c.is_rate,
    })),
    weekCategories: comparison ? comparison.items.map((c) => ({ key: c.key, you: c.you, opp: c.opp })) : null,
  };
}

/**
 * A free agent as a grid player. `game_days` are the remaining day indices of
 * the period; opponents and tip times come from his team's schedule when it
 * has loaded (keyed by date). `firstDay` is the first day an add made now
 * counts: ESPN puts a pickup made after the day's first tip on the next day.
 *
 * Where the live projection prices him, each game is worth that night's own
 * price (`dayAvg`) and his per-game figure is their average; otherwise every
 * game is worth his recent average.
 */
export function sourceFromStreamer(
  fa: StreamerPlayer,
  days: WeekDay[],
  schedule?: ScheduleGame[] | null,
  firstDay: number | null = null
): SourcePlayer {
  const byDate = new Map((schedule ?? []).map((g) => [g.date.slice(0, 10), g]));
  const playing = new Set(fa.game_days);
  const prices = nightly(fa);
  return {
    id: fa.player_id,
    name: fa.name,
    team: fa.team,
    nbaId: fa.nba_player_id ?? null,
    avg: faValue(fa).value,
    ...(prices ? { dayAvg: days.map((d) => prices.get(d.index) ?? null) } : {}),
    injury: fa.injury_status ?? null,
    eligible: slotsFromPositions(fa.valid_positions),
    games: days.map((d) => {
      if (!playing.has(d.index) || d.kind === "past") return null;
      if (firstDay != null && d.index < firstDay) return null;
      const g = byDate.get(d.date);
      // Today's game only counts if it hasn't tipped (the schedule says "scheduled").
      if (d.kind === "today" && g && g.status !== "scheduled") return null;
      return {
        opp: g ? `${g.home ? "vs" : "@"} ${g.opponent}` : null,
        time: null,
        status: "scheduled",
        fpts: null,
        clock: null,
        remaining: 1,
        out: isOutStatus(fa.injury_status),
      };
    }),
  };
}
