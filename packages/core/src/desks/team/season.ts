/**
 * The Team desk as the app has it: every roster of the league as one table over a window of the season, in points a week.
 * A week is a matchup's, and a playoff round played over two weeks is two of them. So a team's players add up to its total,
 * and its total is what its weeks to come average. The numbers are the server's (types/team-desk.ts). Pure.
 */
import { flagOf } from "@cv/core/lib/home-moves";
import { WINDOWS, dayLabel, ordinal, tradeMoves, type WindowDef } from "@cv/core/lib/team-desk";
import type { FoundTrade, FreeAgentMove, LeagueMoveTestData, LeagueProjectionData, LeagueTradesData, LeagueValuesData, MatchupBenchmark, PlayerWindowValue, TeamProjection } from "@cv/core/types/team-desk";

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const daysTo = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY) + 1;
const sum = (of: readonly number[]) => of.reduce((all, n) => all + n, 0);
const mean = (of: readonly number[]) => (of.length ? sum(of) / of.length : null);
const byWeek = (a: { matchup: number }, b: { matchup: number }) => a.matchup - b.matchup;

/** Points a week, always with a tenth: a column of them adds up. */
export const tenths = (n: number | null | undefined): string => (n == null ? "–" : n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace("-", "−"));
/** A whole team's. */
export const whole = (n: number | null | undefined): string => (n == null ? "–" : Math.round(n).toLocaleString("en-US"));
/** A change of either: "+14.8", "−8.4", and "0.0" where it comes to nothing. */
export const change = (n: number): string => (Math.abs(n) < 0.05 ? "0.0" : `${n > 0 ? "+" : "−"}${tenths(Math.abs(n))}`);

// ---- who is out ----

const OUT: Record<string, string> = { OUT: "out", DTD: "day to day", Q: "questionable", D: "doubtful", SUSP: "suspended" };

/** What an injured player's row says: the day he is expected back, or his status. */
export function hurtSay(p: Pick<PlayerWindowValue, "injury_status" | "expected_return">, today: string, seasonEnd: string | null): string | null {
  const flag = flagOf(p.injury_status);
  if (!flag) return null;
  const back = p.expected_return;
  if (!back || back <= today || flag !== "OUT") return OUT[flag] ?? flag.toLowerCase();
  return seasonEnd && back > seasonEnd ? "out for the season" : `back ${dayLabel(back)}`;
}

// ---- the league's teams ----

export interface SeasonPlayer {
  key: string;
  espnId: number | null;
  nbaId: number | null;
  name: string;
  /** "SAS C" */
  plays: string;
  hurt: string | null;
  games: number;
  perGame: number;
  /** Among everybody in the league and the best free agents. */
  rank: number;
  /** The points a week he adds to his team's lineup. */
  week: number;
}

export interface SeasonTeam {
  id: number;
  name: string;
  mine: boolean;
  place: number | null;
  /** "5–5" */
  record: string;
  week: number;
  playoffs: number | null;
  title: number | null;
  /** Best first. */
  players: SeasonPlayer[];
}

/** The league's players of one place: the average team's best, its second best. */
export interface Nth {
  average: number;
  /** Yours against it, where you have one. */
  by: number | null;
  rank: number | null;
  teams: number;
}

export interface Season {
  /** What the numbers are: points "a week", or what is "to come" of the week under way. */
  unit: "a week" | "to come";
  /** So many weeks the points of its stretch are spread over. */
  over: number;
  teams: SeasonTeam[];
  you: SeasonTeam | null;
  /** What the league's teams average. */
  average: number;
  nth: Nth[];
  /** So many make the playoffs. */
  cut: number;
}

/** A stretch of the season that numbers are over, as the values and the trades each say it. */
type Stretch = Pick<LeagueValuesData, "today"> & { window: Pick<LeagueValuesData["window"], "key" | "start" | "first_matchup" | "last_matchup" | "days"> };

/** How many weeks the points of a stretch are spread over, the one under way by its days left. Of this week alone they are what is to come. */
export function weeksIn(p: LeagueProjectionData, { window, today }: Stretch): number {
  if (window.key === "this_week") return 1;
  const from = window.start && window.start > today ? window.start : today;
  const each = p.matchups
    .filter((m) => m.matchup >= window.first_matchup && m.matchup <= window.last_matchup && m.start && m.end && m.end >= from)
    .map((m) => Math.max(1, m.weeks.length) * (m.start! >= from ? 1 : daysTo(from, m.end!) / daysTo(m.start!, m.end!)));
  return sum(each) || Math.max(1, window.days / 7);
}

const recordOf = ({ wins, losses, ties }: TeamProjection) => [wins, losses, ...(ties ? [ties] : [])].join("–");

export function seasonOf(p: LeagueProjectionData, v: LeagueValuesData): Season {
  const now = v.window.key === "this_week";
  const weeks = weeksIn(p, v);
  const player = (x: PlayerWindowValue): SeasonPlayer => ({
    key: String(x.espn_id ?? x.name),
    espnId: x.espn_id,
    nbaId: x.player_id,
    name: x.name,
    plays: [x.nba_team, x.positions.join("/")].filter(Boolean).join(" "),
    hurt: hurtSay(x, v.today, v.season_end),
    games: Math.round(x.games),
    perGame: x.per_game,
    rank: x.window_rank,
    week: (x.started ?? 0) / weeks,
  });
  const teams = p.teams
    .map((t): SeasonTeam => {
      const players = v.players
        .filter((x) => x.league_team_id === t.league_team_id)
        .map(player)
        .sort((a, b) => b.week - a.week || a.rank - b.rank);
      return { id: t.league_team_id, name: t.team_name, mine: t.mine, place: t.standing, record: recordOf(t), week: sum(players.map((x) => x.week)), playoffs: t.playoff_odds, title: t.title_odds, players };
    })
    .sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || b.week - a.week);
  return {
    unit: now ? "to come" : "a week",
    over: weeks,
    teams,
    you: teams.find((t) => t.mine) ?? null,
    average: mean(teams.map((t) => t.week)) ?? 0,
    nth: v.lineup_tiers.map((t) => ({ average: (t.average ?? 0) / weeks, by: t.vs_average == null ? null : t.vs_average / weeks, rank: t.rank, teams: t.teams })),
    cut: p.playoff_teams,
  };
}

/** "5–5, 4th of 8" */
export const standSay = ({ you, teams }: Pick<Season, "you" | "teams">): string => (you ? [you.record, you.place && `${ordinal(you.place)} of ${teams.length}`].filter(Boolean).join(", ") : "");

/** Who can stand across from your team, for a list to pick from: the average one (no id), then the others as they stand. */
export const acrossOf = ({ teams, average, unit }: Pick<Season, "teams" | "average" | "unit">): { id: number | null; name: string; say: string }[] => [
  { id: null, name: "League average", say: `${whole(average)} ${unit}` },
  ...teams.filter((t) => !t.mine).map((t) => ({ id: t.id, name: t.name, say: [t.place && ordinal(t.place), t.record, `${whole(t.week)} ${unit}`].filter(Boolean).join(" · ") })),
];

// ---- its matchups to come ----

export interface SeasonWeek {
  matchup: number;
  now: boolean;
  playoffs: boolean;
  /** In the window the table is over. */
  within: boolean;
  /** Not all of its games are on the calendar yet, so everybody has less in it. */
  short: boolean;
}

/** One side of a matchup's bar: what it is heading for, and what of it is there. */
export interface WeekScore {
  all: number | null;
  had: number;
}

export interface SeasonWeeks {
  weeks: SeasonWeek[];
  you: WeekScore[];
  them: WeekScore[];
}

/** The matchups that aren't over: yours beside a team's, or beside the league's average where `them` is null. */
export function weeksOf(p: LeagueProjectionData, window: Pick<LeagueValuesData["window"], "first_matchup" | "last_matchup"> | null, them: number | null): SeasonWeeks {
  const left = p.matchups.filter((m) => m.status !== "final").sort(byWeek);
  const mine = p.teams.find((t) => t.mine)?.league_team_id;
  const team = (m: MatchupBenchmark, id: number | undefined): WeekScore => {
    const it = m.scores.find((x) => x.league_team_id === id);
    return { all: it?.score ?? null, had: it?.so_far ?? 0 };
  };
  return {
    weeks: left.map((m) => ({
      matchup: m.matchup,
      now: m.status === "current",
      playoffs: m.playoffs,
      within: !window || (m.matchup >= window.first_matchup && m.matchup <= window.last_matchup),
      short: m.schedule_incomplete || m.weeks.some((w) => p.incomplete_weeks.includes(w)),
    })),
    you: left.map((m) => team(m, mine)),
    them: left.map((m) => (them != null ? team(m, them) : { all: m.average, had: mean(m.scores.map((x) => x.so_far)) ?? 0 })),
  };
}

/** Why some of the bars are low. */
export function shortSay(weeks: readonly SeasonWeek[]): string | null {
  const low = weeks.filter((w) => w.short).map((w) => String(w.matchup));
  if (!low.length) return null;
  const last = low.pop();
  return low.length ? `Weeks ${low.join(", ")} and ${last} are low: not all of their games are on the calendar yet.` : `Week ${last} is low: not all of its games are on the calendar yet.`;
}

// ---- free agents and trades ----

/**
 * The weeks that the found trades and pickups are spread over: the table's own, so that what they gain adds to what stands
 * in it. While another stretch is on its way, the two can be of different ones, and then each goes by its own.
 */
export const foundOver = (p: LeagueProjectionData, v: LeagueValuesData, found: LeagueTradesData): number => weeksIn(p, found.window.key === v.window.key ? v : found);

/** The free agent to pick up for one of yours, by who would leave: nothing is sent from here. */
export interface Pickup {
  add: { espnId: number; name: string };
  drop: number;
  gain: number;
}

export function pickupsOf(moves: readonly FreeAgentMove[], over: number): Map<number, Pickup> {
  return new Map(moves.flatMap(({ add, drop, gain }) => (add.espn_id != null && drop?.espn_id != null && gain != null ? [[drop.espn_id, { add: { espnId: add.espn_id, name: add.name }, drop: drop.espn_id, gain: gain / over }] as const] : [])));
}

/** What is tried on: with whom, and who goes each way, by ESPN id. */
export interface Tried {
  partner: number;
  give: readonly number[];
  get: readonly number[];
}

/** The server tests so many players a side. */
export const MOST = 4;

const idsOf = (players: FoundTrade["give"]) => players.flatMap((p) => (p.espn_id != null ? [p.espn_id] : []));
export const triedOf = (t: FoundTrade): Tried => ({ partner: t.partner_league_team_id, give: idsOf(t.give), get: idsOf(t.get) });

/** One player more or less in what is tried; null once nobody is left in it. A side that is full stays as it is. */
export function toggled(tried: Tried | null, partner: number, side: "give" | "get", id: number): Tried | null {
  const now: Tried = tried?.partner === partner ? tried : { partner, give: [], get: [] };
  const had = now[side];
  const next = { ...now, [side]: had.includes(id) ? had.filter((x) => x !== id) : had.length < MOST ? [...had, id] : had };
  return next.give.length || next.get.length ? next : null;
}

const alike = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x) => b.includes(x));
/** The server's own answer for what is tried, where it is one of the trades it found. */
export const foundIn = (trades: readonly FoundTrade[], tried: Tried): FoundTrade | null => trades.find((t) => t.partner_league_team_id === tried.partner && alike(idsOf(t.give), tried.give) && alike(idsOf(t.get), tried.get)) ?? null;

export interface Gains {
  you: number;
  them: number;
}

/** What a gain is counted in: "+6.0 this week" reads on where "+6.0 to come" doesn't. */
export const gainUnit = (unit: Season["unit"]): string => (unit === "to come" ? "this week" : unit);

/** What a found trade does for both sides. */
export const foundGains = (t: FoundTrade, over: number): Gains => ({ you: (t.you_gain ?? 0) / over, them: (t.them_gain ?? 0) / over });

/** What any other trade does, off both teams' matchups with and without it: those of the table's stretch. Null where it isn't a trade. */
export function testedGains({ matchups }: LeagueMoveTestData, { window }: LeagueValuesData, over: number): Gains | null {
  const within = matchups.filter((m) => m.matchup >= window.first_matchup && m.matchup <= window.last_matchup);
  const gain = (who: "you" | "partner") => {
    const each = within.flatMap(({ before: { [who]: from }, after: { [who]: to } }) => (from == null || to == null ? [] : [to - from]));
    return each.length < within.length ? null : sum(each) / over;
  };
  const [you, them] = [gain("you"), gain("partner")];
  return you == null || them == null ? null : { you, them };
}

/** Who gains, as the trade's line opens. */
export function gainWords({ you, them }: Gains): string {
  const [a, b] = [you >= 0.05, them >= 0.05];
  return a && b ? "Both teams gain" : a ? "Only you gain" : b ? "Only they gain" : "Neither team gains";
}

/** What else a trade has either side do: "You add C. Spencer", "they drop J. Hart". */
export function besides(t: Pick<FoundTrade, "add" | "drop" | "partner_adds" | "partner_drops">, name: (whole: string) => string): string | null {
  const say = tradeMoves(t as FoundTrade).map((m, i) => `${m.side === "you" ? (i ? "you" : "You") : i ? "they" : "They"} ${m.verb} ${m.players.map((p) => name(p.name)).join(" and ")}`);
  return say.length ? `${say.join(", ")}.` : null;
}

/** The found trades, or those with one team. While a team's own search is out, the last answer may hold others' too. */
export const tradesWith = (d: LeagueTradesData | undefined, partner: number | null): FoundTrade[] => (d?.trades ?? []).filter((t) => partner == null || t.partner_league_team_id === partner);

export const windowsOf = (p: LeagueProjectionData | undefined): readonly WindowDef[] => (p?.in_playoffs ? WINDOWS.filter((w) => w.key !== "to_playoffs") : WINDOWS);
