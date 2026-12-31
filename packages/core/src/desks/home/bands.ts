/** Home as the phone app draws it: a matchup a team, what there is to do under each, and the counts over them all. Pure. */
import { pts } from "@cv/core/desks/week/format";
import { TIER_LABEL, scoreParts } from "@cv/core/desks/home/say";
import { COVER_WORD, rowHead, stageable, tapeOf, tiersOf, todayOf, type Tier } from "@cv/core/lib/home";
import { moveDiff, rosterOf, type MoveGame, type MoveRow } from "@cv/core/lib/home-moves";
import { localClockAhead } from "@cv/core/lib/local-time";
import { lastNames, shortNames } from "@cv/core/lib/scout";
import { sportOf, type SportWords } from "@cv/core/lib/sports";
import type { OverviewItem, TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";

/** How a game's start prints (`useGameTime`). */
type GameTime = (hhmm: string | null | undefined, date?: string | null) => string;

// ---- a team's matchup

export interface BandSide {
  name: string;
  score: string;
  /** Beside the score: tonight's points ("+41.5"), or what a league of categories counts. */
  small: string | null;
}

export interface Band {
  you: BandSide;
  opp: BandSide;
  /** To win the week, 0 to 1; null where it isn't known. */
  chance: number | null;
  /** `small` is points of a night that is still being played. */
  live: boolean;
  /** Dime runs this team. */
  dime: boolean;
}

/** `on`: some game of the night is being played. Null for a team with no matchup, or one that can't be read. */
export function bandOf(team: TeamOverview, on: boolean): Band | null {
  const [m, score] = [team.matchup, scoreParts(team)];
  if (!m || !score || team.state === "cant_read") return null;
  const cats = team.scoring_format === "categories";
  const today = cats ? null : todayOf(team.week);
  const gain = (points: number | null | undefined) => (points && points > 0 ? `+${pts(points)}` : null);
  return {
    you: { name: team.team_name, score: score.you, small: cats ? ["categories", score.ties && `${score.ties} tied`].filter(Boolean).join(" · ") : gain(today?.your_points) },
    opp: { name: m.opponent_name, score: score.opp, small: cats ? "categories" : gain(today?.opponent_points) },
    chance: m.win_chance != null && Number.isFinite(m.win_chance) ? Math.min(1, Math.max(0, m.win_chance)) : null,
    live: on && !cats,
    dime: team.state === "autopilot",
  };
}

/** The band for a screen reader: "Paint Beasts 596.5, Splash Dept. 641.0, 54% to win". */
export function bandWords({ you, opp, chance }: Band): string {
  const side = (s: BandSide) => [s.name, s.score, s.small?.startsWith("+") ? `${s.small.slice(1)} of it tonight` : s.small].filter(Boolean).join(" ");
  return [side(you), side(opp), chance != null && `${Math.round(chance * 100)}% to win`].filter(Boolean).join(", ");
}

/** In place of a band: "No matchup this week", or why the team can't be read and what to do about it. */
export function noBandSay(team: TeamOverview): { say: string; detail: string | null; signIn: boolean } {
  if (team.state !== "cant_read") return { say: team.missing.includes("matchup") ? "The matchup could not be read" : "No matchup this week", detail: null, signIn: false };
  const { say, detail } = rowHead(team);
  return { say, detail, signIn: team.error?.code === "PROVIDER_AUTH_EXPIRED" };
}

// ---- what there is to do on a team

/** A player as a list of the app names him: "K. Irving", and where that has no room "Irving". */
export interface Named {
  name: string;
  last: string;
}

/** A move as one row: the spot, who is in it and why he shouldn't be, and what to do about it. */
export interface Need {
  key: string;
  item: OverviewItem;
  slot: string;
  /** The spot is off the starting lineup: the bench, IR. */
  soft: boolean;
  /** Who goes out, is dropped or changes place; null for a spot with nobody in it. */
  who: (Named & { nbaId: number | null }) | null;
  /** Said of him first, and louder: "Out", "Questionable". */
  flag: { say: string; bad: boolean } | null;
  /** Then his game: "vs PHI 10:00P", "No game today". */
  rest: string;
  /** "Start" and "D. Clingan"; "Move to IR", which needs no name. */
  act: { say: string; who: Named | null };
  /** All of it, for a screen reader. */
  words: string;
  /** Week can have it ready. One it can't is only looked at there. */
  ready: boolean;
  /** What is set to make it without the user: "Auto-lineup". */
  by: string | null;
}

const FLAGS: Record<string, string> = { OUT: "Out", SUSP: "Suspended", Q: "Questionable", D: "Doubtful", DTD: "Day to day" };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function flagSay(flag: string | null): Need["flag"] {
  if (!flag) return null;
  return { say: FLAGS[flag] ?? upper(flag.toLowerCase()), bad: flag === "OUT" || flag === "SUSP" || flag.startsWith("ruled") };
}

function gameSay(row: MoveRow, words: SportWords, date: string | null, gameTime: GameTime): string {
  const { game } = row;
  if (game === undefined) return "";
  if (game === null) return `No game ${words.day.toLowerCase()}`;
  return [game.opp?.replace(/^@\s+/, "@"), game.state === "scheduled" ? gameTime(game.tipEt, game.tipDate ?? date) : game.state].filter(Boolean).join(" ");
}

/** The row a move is told by: who goes out for somebody, else the player it moves. Null when he goes into a spot nobody is in. */
function subjectOf(rows: readonly MoveRow[], { kind, player }: OverviewItem["action"]): MoveRow | null {
  if (kind === "ir_in" || kind === "ir_out") return rows.find((r) => r.playerId === player.player_id) ?? null;
  return rows.find((r) => r.tone === "out") ?? null;
}

const VERB: Record<OverviewItem["action"]["kind"], string> = { start: "Start", scratch: "Start", add: "Add", add_drop: "Add", ir_in: "Move to IR", ir_out: "Take off IR" };
const SOFT = new Set(["BE", "IR"]);

/** Everybody the team's rows can name, each told from the others. */
function namesOf(team: TeamOverview): ReadonlyMap<number, Named> {
  const all = new Map<number, string>();
  for (const [id, seat] of rosterOf(team)) if (seat.name) all.set(id, seat.name);
  for (const { action } of team.items) for (const p of [action.player, action.counterpart]) if (p) all.set(p.player_id, p.name);
  const whole = [...all.values()];
  const [short, last] = [shortNames(whole), lastNames(whole)];
  return new Map([...all.keys()].map((id, i) => [id, { name: short[i]!, last: last[i]! }]));
}

function needOf(item: OverviewItem, team: TeamOverview, names: ReadonlyMap<number, Named>, games: Map<string, MoveGame> | null, gameTime: GameTime): Need {
  const { action, standing, covered_by } = item;
  const { rows } = moveDiff(action, team, games);
  const { words } = sportOf(team.sport);
  const nameOf = (id: number, whole: string) => names.get(id) ?? { name: whole, last: whole };
  const comes = rows.find((r) => r.tone === "in") ?? null;
  const row = subjectOf(rows, action);
  const who = nameOf(action.player.player_id, action.player.name);
  const verb = VERB[action.kind];
  const onIr = action.kind === "ir_in" || action.kind === "ir_out";
  const ready = stageable(team, item);
  const slot = row?.from ?? (row ? null : comes?.to) ?? (action.kind === "ir_out" ? "IR" : "BE");
  const flag = flagSay(row?.flag ?? null);
  const said = (r: MoveRow | null) => (r ? gameSay(r, words, team.nba_date, gameTime) : "");
  const rest = action.blocked_reason === "roster_full" ? "The roster is full" : row ? said(row) : [who.name, said(comes)].filter(Boolean).join(" ");
  const also = action.kind === "add_drop" && action.counterpart ? `, drop ${action.counterpart.name}` : "";
  return {
    key: action.id,
    item,
    slot,
    soft: SOFT.has(slot),
    who: row && { ...nameOf(row.playerId, row.name), nbaId: row.nbaId },
    flag,
    rest,
    act: { say: verb, who: onIr ? null : who },
    words: [row?.name ?? "Empty spot", flag?.say, rest, `${verb}${onIr ? "" : ` ${who.name}`}${also}`].filter(Boolean).join(", "),
    ready,
    by: standing === "covered" ? (covered_by ? COVER_WORD[covered_by].replace(/^The /, "") : "Automatic") : null,
  };
}

const FIRST: Record<OverviewItem["standing"], number> = { needs_you: 0, your_call: 1, covered: 2 };

/** A team's moves as rows: what needs its person, then what is their call. `covered` has what is set to run without them. */
export function needsOf(team: TeamOverview, games: Map<string, MoveGame> | null, gameTime: GameTime): { open: Need[]; covered: Need[] } {
  if (team.state === "cant_read" || !team.items.length) return { open: [], covered: [] };
  const names = namesOf(team);
  const all = [...team.items].sort((a, b) => FIRST[a.standing] - FIRST[b.standing]).map((item) => needOf(item, team, names, games, gameTime));
  return { open: all.filter((n) => !n.by), covered: all.filter((n) => n.by) };
}

// ---- over all the teams

export interface Count {
  tier: Tier;
  n: number;
  label: string;
  /** When the first of them is lost: "by 9:30 PM". */
  sub: string | null;
  teamIds: number[];
}

/** The kinds of thing there are, most severe first; none that there isn't any of. */
export function countsOf(data: TeamsOverviewData, now: number, tz: string): Count[] {
  return tiersOf(data, now)
    .filter((t) => t.n > 0)
    .map(({ tier, n, teamIds, deadlineAt }) => ({
      tier,
      n,
      label: n === 1 ? TIER_LABEL[tier].replace(/s$/, "") : TIER_LABEL[tier],
      sub: tier === "lineup" && deadlineAt != null ? `by ${localClockAhead(deadlineAt, now, { tz })}` : null,
      teamIds,
    }));
}

/** Beside "Nothing to do": "2 covered · next lock 9:30 PM". */
export function quietSay(data: TeamsOverviewData, now: number, tz: string): string {
  const covered = tiersOf(data, now).find((t) => t.tier === "covered")!.n;
  const { nextLockAt } = tapeOf(data, now);
  return [covered && `${covered} covered`, nextLockAt != null && `next lock ${localClockAhead(nextLockAt, now, { tz })}`].filter(Boolean).join(" · ");
}
