/**
 * The Home desk's reading of the teams overview (`GET /teams/overview`): what a team's row says,
 * the strip above the rows, tonight's matchup seat against seat, and when to read again. The
 * server decides each team's state and writes each move's copy; this file only arranges them.
 * Pure: no React, no fetching, and the clock is always passed in.
 */
import { etInstant } from "@cv/core/lib/local-time";
import { gameState, type GameState } from "@cv/core/lib/scout";
import { isOpen, sportOf, wordsOf, type SportWords } from "@cv/core/lib/sports";
import type { AiCheckin } from "@cv/core/types/ai";
import type { GamesOnDateData } from "@cv/core/types/games";
import type { LiveMatchupData, LiveMatchupPlayer } from "@cv/core/types/matchup";
import type {
  CoveredBy,
  OverviewDay,
  OverviewItem,
  OverviewNext,
  OverviewSeat,
  SeatMark,
  TeamOverview,
  TeamState,
  TeamsOverviewData,
} from "@cv/core/types/team-overview";

const MINUTE = 60_000;

export const STATE_WORD: Record<TeamState, string> = {
  needs_you: "Needs you",
  your_call: "Your call",
  set: "Set",
  autopilot: "Autopilot",
  cant_read: "Can't read",
};

/** The automation set to make a move, as the row names it. */
export const COVER_WORD: Record<CoveredBy, string> = {
  auto_lineup: "Auto-lineup",
  late_scratch: "The late-scratch swap",
  daily_actions: "Daily actions",
  dime: "Dime",
};

const NEXT_WORD: Record<OverviewNext["kind"], string> = {
  auto_lineup: "auto-lineup",
  pickup: "pickup",
  lane: "lane switch",
  checkin: "check-in",
};

/** "in 48 min", "in 2 h 5 min", "in 3 days", "now" once it is under a minute away, null once it has passed. */
export function untilText(ms: number): string | null {
  if (ms < 0) return null;
  const min = Math.floor(ms / MINUTE);
  if (min < 1) return "now";
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  if (h >= 48) return `in ${Math.round(h / 24)} days`;
  const m = min % 60;
  return m ? `in ${h} h ${m} min` : `in ${h} h`;
}

/** The item a row leads with: the first that needs the user, else the first that is their call, else the first covered. */
export function leadItem(team: TeamOverview): OverviewItem | null {
  const by = (standing: OverviewItem["standing"]) => team.items.find((i) => i.standing === standing) ?? null;
  return by("needs_you") ?? by("your_call") ?? by("covered");
}

/** Items the user could act on, beyond the one the row shows. */
export function moreItems(team: TeamOverview): number {
  const open = team.items.filter((i) => i.standing !== "covered").length;
  return Math.max(0, open - (leadItem(team)?.standing === "covered" ? 0 : 1));
}

/**
 * A move the Home desk can hand to the Week desk's tray: one still the user's to make (nothing
 * is set to make it for them) that the Week desk could stage as it stands, on a team whose sport's
 * moves it deals in.
 */
export function stageable(team: TeamOverview, item: OverviewItem): boolean {
  return sportOf(team.sport).does.market && item.standing !== "covered" && item.action.blocked_reason == null;
}

/** The move a team's row offers to stage: the one it leads with, when it can be staged. */
export function leadMove(team: TeamOverview): OverviewItem | null {
  const lead = leadItem(team);
  return lead && stageable(team, lead) ? lead : null;
}

/** How many of the starting seats have a game today (on, over or still to come). */
export function seatsPlaying(counts: Record<string, number> | null | undefined): number {
  if (!counts) return 0;
  return (counts.live ?? 0) + (counts.final ?? 0) + (counts.later ?? 0) + (counts.questionable ?? 0);
}

export function seatsTotal(counts: Record<string, number> | null | undefined): number {
  if (!counts) return 0;
  return Object.values(counts).reduce((a, n) => a + n, 0);
}

export interface CountPart {
  n: number;
  word: string;
  tone?: "down" | "warn";
}

/** Tonight's starting seats in words: 3 live · 2 final · 4 to come · 1 Q · 1 out. Empty when nobody plays. */
export function seatParts(counts: Record<string, number> | null | undefined): CountPart[] {
  if (!counts) return [];
  const parts: CountPart[] = [];
  const add = (n: number | undefined, word: string, tone?: CountPart["tone"]) => {
    if (n) parts.push({ n, word, tone });
  };
  add(counts.live, "live");
  add(counts.final, "final");
  add(counts.later, "to come");
  add(counts.questionable, "Q", "warn");
  add(counts.out, "out", "down");
  add(counts.empty, "empty", "down");
  return parts;
}

/** What the row says under its state. `say` is the sentence; `detail` the line under it. */
export interface RowHead {
  say: string;
  detail: string | null;
  /** The deadline of the move the row leads with, when it has one. */
  deadlineAt: number | null;
}

export function rowHead(team: TeamOverview): RowHead {
  const none: RowHead = { say: "", detail: null, deadlineAt: null };
  if (team.state === "cant_read") {
    return { ...none, say: team.error?.message ?? "This team's board could not be read.", detail: cantReadHint(team.error?.code) };
  }
  const lead = leadItem(team);
  if (lead) {
    const deadlineAt = lead.deadline_at ? Date.parse(lead.deadline_at) : null;
    if (lead.standing === "covered" && lead.covered_by) {
      return { say: lead.action.title, detail: `${COVER_WORD[lead.covered_by]} is set to make this move.`, deadlineAt };
    }
    return { say: lead.action.title, detail: lead.action.detail ?? null, deadlineAt };
  }
  const counts = team.tonight?.counts;
  const total = seatsTotal(counts);
  const playing = seatsPlaying(counts);
  const { during } = sportOf(team.sport).words;
  const lineup = !team.tonight ? "Nothing to do." : playing === 0 ? `No games ${during}.` : `Lineup is set. ${playing} of ${total} starters play ${during}.`;
  return { ...none, say: team.state === "autopilot" ? `Dime is driving. ${lineup}` : lineup };
}

function cantReadHint(code: string | null | undefined): string | null {
  if (code === "PROVIDER_AUTH_EXPIRED") return "Its account's sign-in has expired: reconnect it in Account.";
  if (code === "PROVIDER_TIMEOUT") return "The provider did not answer in time. It is read again on the next refresh.";
  if (code === "LINEUP_NOT_SUPPORTED") return "This provider's teams can't be read here yet.";
  return null;
}

/** "auto-lineup", "check-in": the next thing scheduled on the team. */
export function nextWord(next: OverviewNext): string {
  return NEXT_WORD[next.kind];
}

// ---- the week

export interface WeekCell {
  date: string;
  kind: OverviewDay["kind"];
  /** A points margin for a day played ("+12", "−34"), else the games each side has ("5v8"). */
  text: string;
  tone: "up" | "down" | "hi" | "lo" | null;
  title: string;
}

const round = (n: number) => Math.round(n);

/** The matchup's days as the row's strip: a day played shows its margin, a day ahead the games each side has. */
export function weekCells(week: readonly OverviewDay[] | null | undefined): WeekCell[] {
  return (week ?? []).map((d) => {
    const games = `${d.your_games}v${d.opponent_games}`;
    const scored = d.kind !== "future" && d.your_points != null && d.opponent_points != null;
    if (scored) {
      const m = round(d.your_points! - d.opponent_points!);
      return {
        date: d.date,
        kind: d.kind,
        text: m === 0 ? "0" : `${m > 0 ? "+" : "−"}${Math.abs(m)}`,
        tone: m > 0 ? "up" : m < 0 ? "down" : null,
        title: `${d.your_points!.toFixed(1)} – ${d.opponent_points!.toFixed(1)}${d.estimated ? " (counted on today's roster)" : ""}`,
      };
    }
    const diff = d.your_games - d.opponent_games;
    return {
      date: d.date,
      kind: d.kind,
      text: games,
      tone: d.kind === "past" ? null : diff >= 1 ? "hi" : diff <= -2 ? "lo" : null,
      title: `${d.your_games} of yours play, ${d.opponent_games} of theirs`,
    };
  });
}

/** Today's row of the week, for "today 41.5 – 38.0". */
export function todayOf(week: readonly OverviewDay[] | null | undefined): OverviewDay | null {
  return (week ?? []).find((d) => d.kind === "today") ?? null;
}

/** A seat's game starts at the read's next lock: at its clock, and on its date where the lineup covers more than one. */
function atNextLock(seat: OverviewSeat, tonight: NonNullable<TeamOverview["tonight"]>): boolean {
  if (seat.game_date && tonight.next_lock_at) return etInstant(seat.game_date, seat.game_time_et) === Date.parse(tonight.next_lock_at);
  return seat.game_time_et === tonight.next_lock_et;
}

/**
 * Starters are still to tip and the read holds no lock ahead for them: its next lock has passed and
 * they tip at another time, or their game has no tip time yet (a seat like that sets no lock at
 * all). Until the next read the lock is not known, and "every game has tipped" would be wrong.
 */
export function tipsAfterLock(tonight: TeamOverview["tonight"], now: number): boolean {
  if (!tonight) return false;
  const lock = tonight.next_lock_at ? Date.parse(tonight.next_lock_at) : null;
  if (lock != null && lock > now) return false;
  const toCome = tonight.seats.filter((s) => s.mark === "later" || s.mark === "questionable");
  // With no lock in the read, a starter still to come can only be one whose tip time is not set
  if (lock == null) return toCome.length > 0;
  return toCome.some((s) => !atNextLock(s, tonight));
}

// ---- how the week is going, for a row's edge

/** A chance this far from a coin flip, either way, is the full green or the full red. */
const EDGE_FULL = 0.3;

export interface Edge {
  /** Which way the week leans. */
  tone: "up" | "down";
  /** How far it leans: 0 at a coin flip (the edge is yellow), 100 once it is one-sided. */
  lean: number;
}

/** A row's edge from its chance to win the week: red, through yellow at a coin flip, to green. Null with no chance to go on. */
export function edgeOf(chance: number | null | undefined): Edge | null {
  if (chance == null || !Number.isFinite(chance)) return null;
  const p = Math.min(Math.max(chance, 0), 1);
  return { tone: p >= 0.5 ? "up" : "down", lean: Math.round(Math.min(Math.abs(p - 0.5) / EDGE_FULL, 1) * 100) };
}

/** The edge as a colour of the theme's own: its yellow mixed toward its green or its red. */
export function edgeColor(edge: Edge | null): string | undefined {
  if (!edge) return undefined;
  return `color-mix(in oklab, var(--${edge.tone}) ${edge.lean}%, var(--warn))`;
}

/** "54% to win" for a row read aloud; "" with no chance. */
export function chanceText(chance: number | null | undefined): string {
  return chance == null || !Number.isFinite(chance) ? "" : `${Math.round(chance * 100)}% to win the week`;
}

// ---- the strip above the rows

export interface Tape {
  needs: number;
  calls: number;
  quiet: number;
  cantRead: number;
  /** The soonest deadline among what needs the user. */
  deadlineAt: number | null;
  /** The next tip that locks one of any team's players. */
  nextLockAt: number | null;
  /** Starters that tip at that lock, across the teams. */
  lockSeats: number;
  /** A team's lock has passed since the read, and starters of its still tip later: the next lock is not known yet. */
  lockPending: boolean;
  seats: { total: number; playing: number; live: number; toCome: number; final: number };
  ahead: number;
  behind: number;
  level: number;
  wins: number;
  losses: number;
  ties: number;
  firsts: number;
  leagues: number;
  /** A league's standings are on their way: the next read may have them. */
  seasonPending: boolean;
  /** No team here is in a points league, the only kind whose season is read. */
  noPointsLeague: boolean;
  /** What to call the lineup day under way and a game's start: the teams' sport's own words, while they share one. */
  words: SportWords;
}

export function tapeOf(data: TeamsOverviewData, now: number): Tape {
  const t: Tape = {
    needs: 0, calls: 0, quiet: 0, cantRead: 0, deadlineAt: data.next_deadline_at ? Date.parse(data.next_deadline_at) : null,
    nextLockAt: null, lockSeats: 0, lockPending: false, seats: { total: 0, playing: 0, live: 0, toCome: 0, final: 0 },
    ahead: 0, behind: 0, level: 0, wins: 0, losses: 0, ties: 0, firsts: 0, leagues: 0,
    seasonPending: data.teams.some((team) => team.season_state === "pending"),
    noPointsLeague: data.teams.length > 0 && data.teams.every((team) => team.scoring_format === "categories"),
    words: wordsOf(data.teams.map((team) => team.sport)),
  };
  for (const team of data.teams) {
    t.needs += team.items.filter((i) => i.standing === "needs_you").length;
    t.calls += team.items.filter((i) => i.standing === "your_call").length;
    if (team.state === "cant_read") t.cantRead += 1;
    else if (team.state === "set" || team.state === "autopilot") t.quiet += 1;
    const c = team.tonight?.counts;
    if (c) {
      t.seats.total += seatsTotal(c);
      t.seats.playing += seatsPlaying(c);
      t.seats.live += c.live ?? 0;
      t.seats.final += c.final ?? 0;
      t.seats.toCome += (c.later ?? 0) + (c.questionable ?? 0);
    }
    const lock = team.tonight?.next_lock_at ? Date.parse(team.tonight.next_lock_at) : null;
    if (lock != null && lock > now && (t.nextLockAt == null || lock < t.nextLockAt)) t.nextLockAt = lock;
    if (tipsAfterLock(team.tonight, now)) t.lockPending = true;
    if (team.matchup) {
      const d = team.matchup.your_score - team.matchup.opponent_score;
      if (d > 0) t.ahead += 1;
      else if (d < 0) t.behind += 1;
      else t.level += 1;
    }
    if (team.season) {
      t.leagues += 1;
      t.wins += team.season.wins;
      t.losses += team.season.losses;
      t.ties += team.season.ties;
      if (team.season.standing === 1) t.firsts += 1;
    }
  }
  if (t.nextLockAt != null) {
    for (const team of data.teams) {
      const { tonight } = team;
      if (!tonight?.next_lock_at || !tonight.next_lock_et || Date.parse(tonight.next_lock_at) !== t.nextLockAt) continue;
      t.lockSeats += tonight.seats.filter((s) => (s.mark === "later" || s.mark === "questionable") && atNextLock(s, tonight)).length;
    }
  }
  return t;
}

/** Under the Season tile. "Being read" only while a read is on its way: a category league has none coming. */
export function seasonSay(tape: Tape): string {
  if (tape.leagues) return tape.firsts ? `${tape.firsts} ${tape.firsts === 1 ? "team" : "teams"} in first place` : "no team in first place";
  if (tape.seasonPending) return "standings are being read";
  return tape.noPointsLeague ? "points leagues only for now" : "no standings just now";
}

// ---- what stands across the teams, most severe first

/**
 * The kinds of thing a team can have open, in the order they matter: a lineup fix nothing is set
 * to make (a starter who sits tonight, a bench player who plays, a healthy player still on IR who
 * plays), a team that can't be read, a pickup worth making, an IR move, and last what an
 * automation is set to do without the user.
 */
export const TIERS = ["lineup", "cant_read", "pickup", "ir", "covered"] as const;
export type Tier = (typeof TIERS)[number];

export interface TierCount {
  tier: Tier;
  /** Moves of this kind across the teams; for `cant_read`, teams. */
  n: number;
  /** The teams they are on, in the board's order. */
  teamIds: number[];
  /** The soonest deadline among them that is still ahead (a lineup fix has one). */
  deadlineAt: number | null;
}

/**
 * A healthy player on IR whose game is tonight (the move's tip is his). Until he comes off IR he
 * sits it out, the same as a bench player who plays: a lineup fix, not IR housekeeping.
 */
export function sitsOnIr(item: OverviewItem): boolean {
  return item.action.kind === "ir_out" && !!item.action.game_time_et;
}

/** When a move is lost: the server's deadline for a lineup move; for a player to bring off IR, his own tip. */
function lostAt(item: OverviewItem, date: string | null | undefined): number | null {
  if (item.deadline_at) return Date.parse(item.deadline_at);
  return sitsOnIr(item) && date ? etInstant(item.action.game_date ?? date, item.action.game_time_et!) : null;
}

/** Where a move stands among the tiers: what it is, unless something is set to make it. */
export function tierOf(item: OverviewItem): Exclude<Tier, "cant_read"> {
  if (item.standing === "covered") return "covered";
  const kind = item.action.kind;
  if (kind === "scratch" || kind === "start" || sitsOnIr(item)) return "lineup";
  if (kind === "add" || kind === "add_drop") return "pickup";
  return "ir";
}

/** Every tier with its count, most severe first. A team that can't be read has its own tier only when there is one. */
export function tiersOf(data: TeamsOverviewData, now: number): TierCount[] {
  const by = new Map<Tier, TierCount>(TIERS.map((tier) => [tier, { tier, n: 0, teamIds: [], deadlineAt: null }]));
  const count = (tier: Tier, teamId: number, at: number | null) => {
    const t = by.get(tier)!;
    t.n += 1;
    if (!t.teamIds.includes(teamId)) t.teamIds.push(teamId);
    if (at != null && at > now && (t.deadlineAt == null || at < t.deadlineAt)) t.deadlineAt = at;
  };
  for (const team of data.teams) {
    if (team.state === "cant_read") {
      // Its row shows only why it couldn't be read: a move it came with would be counted and never seen
      count("cant_read", team.team_id, null);
      continue;
    }
    for (const item of team.items) count(tierOf(item), team.team_id, lostAt(item, team.nba_date));
  }
  return TIERS.map((tier) => by.get(tier)!).filter((t) => t.tier !== "cant_read" || t.n > 0);
}

/** The team a press on a tier's box picks: the next one after `picked` that has it, round and round. Null when no team does. */
export function nextInTier(tier: TierCount, teams: readonly TeamOverview[], picked: number | null): number | null {
  if (!tier.teamIds.length) return null;
  const order = teams.map((t) => t.team_id).filter((id) => tier.teamIds.includes(id));
  if (!order.length) return null;
  const at = picked != null ? teams.findIndex((t) => t.team_id === picked) : -1;
  const after = teams.slice(at + 1).find((t) => order.includes(t.team_id));
  return after?.team_id ?? order[0];
}

/** "covered by Auto-lineup", "covered by the late-scratch swap": which automation is set to make a move. */
export function coveredWords(by: CoveredBy | null | undefined): string {
  return by ? `covered by ${COVER_WORD[by].replace(/^The /, "the ")}` : "covered for you";
}

// ---- the sports that are open

/** The overview without the teams of a sport that isn't open: they are on no desk (`lib/sports`). */
export function ofOpenSports(data: TeamsOverviewData): TeamsOverviewData {
  const teams = data.teams.filter((t) => isOpen(t.sport));
  if (teams.length === data.teams.length) return data;
  return { ...data, teams, counts: Object.fromEntries(Object.keys(data.counts).map((state) => [state, teams.filter((t) => t.state === state).length])) };
}

// ---- when to read again

/**
 * The overview costs three provider reads per team, so it is read at speed only around what it
 * is for: every 90 seconds while any starter's game is on, a lock is within the hour or a
 * deadline is, and every 5 minutes otherwise. A league still being projected is asked for again
 * after 30 seconds (the server keeps an answer for 20). Coming back to the tab reads it again.
 */
export function overviewPollMs(data: TeamsOverviewData | null | undefined, now: number): number {
  if (!data) return 5 * MINUTE;
  if (data.teams.some((t) => t.season_state === "pending")) return 30_000;
  const within = (iso: string | null | undefined, ahead: number) => {
    if (!iso) return false;
    const d = Date.parse(iso) - now;
    return d > -5 * MINUTE && d < ahead;
  };
  const busy =
    within(data.next_deadline_at, 60 * MINUTE) ||
    data.teams.some((t) => (t.tonight?.counts.live ?? 0) > 0 || within(t.tonight?.next_lock_at, 60 * MINUTE));
  return busy ? 90_000 : 5 * MINUTE;
}

// ---- tonight's matchup, seat against seat

export interface DuelCell {
  name: string;
  /** His NBA id, which opens him on the Scout desk; null when the read has none. */
  nbaId: number | null;
  mark: SeatMark;
  /** Tonight's fantasy points, once his game is on (points leagues). */
  points: number | null;
  /** His tip, ET ("19:30"), while it is still to come, and its date where the lineup's doesn't say it. */
  tipEt: string | null;
  tipDate?: string | null;
}

export interface DuelRow {
  key: string;
  slot: string;
  you: DuelCell | null;
  opp: DuelCell | null;
}

export interface DuelSideSum {
  points: number;
  parts: CountPart[];
}

export interface Duel {
  rows: DuelRow[];
  you: DuelSideSum;
  opp: DuelSideSum | null;
  bench: { you: DuelCell[]; opp: DuelCell[] };
}

const BENCH = new Set(["BE", "BN", "BENCH"]);
const IR = new Set(["IR", "IL", "IR+", "IL+"]);

export interface Tip {
  /** Tonight's tip, ET. */
  tipEt: string | null;
  state: GameState;
}

/** NBA team → tonight's tip (ET) and where its game stands, from the day's slate. */
export function tipsOf(slate: GamesOnDateData | null | undefined): Map<string, Tip> {
  const tips = new Map<string, Tip>();
  for (const g of slate?.games ?? []) {
    const tip: Tip = { tipEt: g.start_time_et ?? null, state: gameState(g.status) };
    tips.set(g.home_team, tip);
    tips.set(g.away_team, tip);
  }
  return tips;
}

/** `line`: his box-score line off the live matchup, which is read far more often than the board his seat is from. */
function youCell(seat: OverviewSeat, line: LiveMatchupPlayer["live"] | undefined): DuelCell | null {
  if (seat.player_id == null) return { name: "Empty", nbaId: null, mark: "empty", points: null, tipEt: null };
  const who = { name: seat.name ?? "—", nbaId: seat.nba_player_id ?? null };
  // A game over on the board is not on again in a line written before it ended
  if (line && line.game_status >= 2 && seat.mark !== "final") return { ...who, mark: line.game_status >= 3 ? "final" : "live", points: line.live_fpts, tipEt: null };
  return { ...who, mark: seat.mark, points: seat.points ?? null, tipEt: seat.game_time_et ?? null, tipDate: seat.game_date };
}

/**
 * `line`: his box-score line for this lineup day, null when he has none (or the read is another day's).
 * `tips`: null in a sport with no slate to read, where the read says whom he plays and when.
 */
function oppCell(p: LiveMatchupPlayer, line: LiveMatchupPlayer["live"], tips: Map<string, Tip> | null): DuelCell {
  const out = /^(out|o)$/i.test(p.injury_status ?? "") || (p.injured && /out/i.test(p.injury_status ?? ""));
  const status = line?.game_status ?? 0;
  const who = { name: p.name, nbaId: p.nba_player_id ?? null };
  if (line && status >= 2) return { ...who, mark: status >= 3 ? "final" : "live", points: line.live_fpts, tipEt: null };
  const tip = tips ? tips.get(p.team) : p.opponent ? ({ tipEt: p.game_time_et ?? null, state: "scheduled" } satisfies Tip) : undefined;
  if (!tip) return { ...who, mark: "idle", points: null, tipEt: null };
  if (out) return { ...who, mark: "out", points: null, tipEt: null };
  // No line of his own in a game that is on or over (he has not played in it): not one still to come
  if (tip.state !== "scheduled") return { ...who, mark: tip.state, points: null, tipEt: null };
  return { ...who, mark: "later", points: null, tipEt: tip.tipEt, tipDate: p.game_date };
}

function sumSide(cells: Array<DuelCell | null>): DuelSideSum {
  const counts: Record<string, number> = {};
  let points = 0;
  for (const c of cells) {
    if (!c) continue;
    counts[c.mark] = (counts[c.mark] ?? 0) + 1;
    points += c.points ?? 0;
  }
  return { points, parts: seatParts(counts) };
}

/**
 * Tonight's two lineups as the Week desk's matchup view pairs them: your starting seats in the
 * board's order, each against the opponent's player in the same slot (the first not yet paired).
 * Without the opponent's roster (`live` not read yet) the rows carry your side alone.
 * `behind`: the last read of `live` failed. The board has gone on without it, so your side is the board's.
 */
export function duelOf(team: TeamOverview, live: LiveMatchupData | null | undefined, slate: GamesOnDateData | null | undefined, behind = false): Duel | null {
  const tonight = team.tonight;
  if (!tonight) return null;
  const tips = sportOf(team.sport).does.slate ? tipsOf(slate) : null;
  // The read's box scores are one NBA date's (`game_date`): from the 3 AM ET rollover until the
  // post-game run that is still last night. The roster holds; last night's lines are not tonight's
  const linesToday = !live?.game_date || live.game_date === team.nba_date;
  const cell = (p: LiveMatchupPlayer) => oppCell(p, linesToday ? p.live : null, tips);
  // A category league's seats carry no points, so there is nothing to bring up to date
  const lines = new Map(linesToday && !behind && team.scoring_format !== "categories" ? live?.your_team.roster.map((p) => [p.player_id, p.live]) : []);
  const mine = (seat: OverviewSeat) => youCell(seat, seat.player_id != null ? lines.get(seat.player_id) : null);
  const theirs = live ? [...live.opponent_team.roster] : [];
  const used = new Set<number>();
  const take = (slot: string): LiveMatchupPlayer | null => {
    const i = theirs.findIndex((p, k) => !used.has(k) && p.lineup_slot === slot);
    if (i < 0) return null;
    used.add(i);
    return theirs[i];
  };
  const rows: DuelRow[] = tonight.seats.map((seat, i) => {
    const o = take(seat.slot);
    return { key: `${seat.slot_id}-${i}`, slot: seat.slot, you: mine(seat), opp: o ? cell(o) : null };
  });
  // Starters of theirs in a slot yours has no seat left for: still counted, still shown
  theirs.forEach((p, k) => {
    if (used.has(k) || BENCH.has(p.lineup_slot.toUpperCase()) || IR.has(p.lineup_slot.toUpperCase())) return;
    used.add(k);
    rows.push({ key: `opp-${p.player_id}`, slot: p.lineup_slot, you: null, opp: cell(p) });
  });
  const you = sumSide(rows.map((r) => r.you));
  // The board's total, moved by what its starters have scored since it was read
  if (tonight.points != null) you.points = tonight.points + rows.reduce((sum, r, i) => sum + (r.you?.points ?? 0) - (tonight.seats[i]?.points ?? 0), 0);
  const benchOpp = theirs.filter((p) => BENCH.has(p.lineup_slot.toUpperCase())).map(cell);
  const benchYou = tonight.bench.map(mine).filter((c): c is DuelCell => c != null && c.mark !== "empty");
  return { rows, you, opp: live ? sumSide(rows.map((r) => r.opp)) : null, bench: { you: benchYou, opp: benchOpp } };
}

/** Bench players with a game today that is on or still to come. */
export function benchPlaying(cells: readonly DuelCell[]): DuelCell[] {
  return cells.filter((c) => c.mark === "later" || c.mark === "questionable" || c.mark === "live" || c.mark === "final");
}

// ---- moving between rows

/** The next team after `from` (wrapping) with something that needs the user; null when none does. */
export function nextNeeding(teams: readonly TeamOverview[], from: number): number | null {
  for (let step = 1; step <= teams.length; step++) {
    const i = (from + step) % teams.length;
    if (teams[i].state === "needs_you") return i;
  }
  return null;
}

// ---- Dime's last word on a team

export interface LastCheckin {
  title: string;
  /** The check-in's conversation in the AI desk; null when it left none. */
  conversationId: number | null;
  at: string;
}

/** Each team's most recent finished check-in: what a row Dime drives says, and where it leads. */
export function latestCheckins(checkins: readonly AiCheckin[] | null | undefined): Map<number, LastCheckin> {
  const out = new Map<number, LastCheckin>();
  for (const c of checkins ?? []) {
    if (c.state !== "done") continue;
    const at = c.finished_at ?? c.started_at;
    const have = out.get(c.team_id);
    // As instants: "22:00:00Z" sorts after "22:00:00.500Z" as text
    if (!have || Date.parse(at) > Date.parse(have.at)) out.set(c.team_id, { title: c.title, conversationId: c.conversation_id ?? null, at });
  }
  return out;
}

/** In a tab left alone, numbers older than this are worth saying so while they are read again. Home reads them every five minutes at the slowest. */
const OLD = 10 * 60_000;

export const isOld = (data: TeamsOverviewData, now: number): boolean => now - Date.parse(data.as_of) > OLD;
