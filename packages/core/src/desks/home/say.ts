/** What Home says of a team, in words: the website's rows and the app's cards both print these. Pure. */
import { ordinal } from "@cv/core/lib/draft-recap";
import { pts, shortName } from "@cv/core/desks/week/format";
import { COVER_WORD, benchPlaying, coveredWords, leadItem, rowHead, untilText, type DuelCell, type LastCheckin, type Tier, type TierCount } from "@cv/core/lib/home";
import { moveDiff, type MoveDiff, type MoveGame, type MoveTone } from "@cv/core/lib/home-moves";
import { localClock, localClockAhead, localizeEtClocks, localizeProseClocks, localWeekdayTime } from "@cv/core/lib/local-time";
import type { SportWords } from "@cv/core/lib/sports";
import type { AutomationLevel, OverviewItem, TeamOverview } from "@cv/core/types/team-overview";

const HOUR = 3_600_000;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** 1339.4 → "1,339": a projection, which is not known to the decimal. */
export const whole = (n: number) => Math.round(n).toLocaleString("en-US");

export interface RowSay {
  say: string;
  detail: string | null;
  /** "before 5:30 PM", and "in 48 min" until then, for a move with a deadline. */
  before: string | null;
  until: string | null;
  /** The quiet words for a team that needs nothing: "nothing to do", "Dime is driving". */
  quiet: string | null;
  /** The team has a move the user could make (the row offers its Week desk). */
  open: boolean;
  /** The move the row leads with, as player rows; null when it leads with words (no move, or a team that can't be read). */
  diff: MoveDiff | null;
}

/** What a team's row says of it, and its card on a phone. */
export function rowSay(team: TeamOverview, last: LastCheckin | undefined, now: number, tz: string, games: Map<string, MoveGame> | null): RowSay {
  const head = rowHead(team);
  const lead = leadItem(team);
  const open = lead != null && lead.standing !== "covered";
  const made = lead && team.state !== "cant_read" ? moveDiff(lead.action, team, games) : null;
  const diff = made?.rows.length ? made : null;
  let say = head.say;
  let detail = localizeEtClocks(head.detail, team.nba_date, { tz }) ?? null;
  // A team Dime drives with nothing open leads with Dime's own last word on it
  if (team.state === "autopilot" && !lead && last) {
    detail = say.replace(/^Dime is driving\. /, "");
    say = localizeProseClocks(last.title, team.nba_date, { tz });
  }
  const row: RowSay = { say, detail, before: null, until: null, quiet: null, open: false, diff: null };
  if (team.state === "cant_read") return row;
  if (!open) return { ...row, diff, quiet: team.state === "autopilot" ? "Dime is driving" : lead ? coveredWords(lead.covered_by) : "nothing to do" };
  // A move with no deadline says nothing about when: it can be made any time today
  if (head.deadlineAt == null) return { ...row, diff, open };
  // A cutoff that has gone by since the read stays named, as passed, until the next read
  return { ...row, diff, open, before: `before ${localClockAhead(head.deadlineAt, now, { tz })}`, until: untilText(head.deadlineAt - now) ?? "passed" };
}

/** The lead move's player rows in a team's row or card: two lines of it, the rest counted. */
export const ROW_LINES = 2;

/** "5:10 PM" for a check-in in the last day, "Wed 5:10 PM" for an older one. */
export function checkinWhen(last: LastCheckin, now: number, tz: string): string {
  const at = Date.parse(last.at);
  return now - at < 20 * HOUR ? localClock(at, { tz }) : localWeekdayTime(at, { tz });
}

/** "5–2 · 3rd of 10", and "71% to make the playoffs". */
export function seasonLines(team: TeamOverview): [string, string] {
  const se = team.season;
  if (!se) return [team.season_state === "pending" ? "reading the standings…" : "", ""];
  const record = `${se.wins}–${se.losses}${se.ties ? `–${se.ties}` : ""}`;
  const place = se.standing ? ` · ${ordinal(se.standing)} of ${se.teams}` : "";
  const odds =
    se.playoff_odds != null
      ? se.playoff_odds >= 0.995
        ? "all but in the playoffs"
        : `${Math.round(se.playoff_odds * 100)}% to make the playoffs`
      : team.season_state === "pending"
        ? "projecting the season…"
        : "";
  return [`${record}${place}`, odds];
}

export const TIER_LABEL: Record<Tier, string> = { lineup: "Lineup", cant_read: "Can't read", pickup: "Pickups", ir: "IR moves", covered: "Covered" };

/** What a tier counts, for the status line. */
export const tierHint = (tier: Tier, words: SportWords): string => TIER_HINT[tier].replace("{during}", words.during);
const TIER_HINT: Record<Tier, string> = {
  lineup: "Lineup fixes nothing is set to make: a starter who sits {during}, a bench player who plays, or a healthy player on IR who plays.",
  cant_read: "Teams whose board could not be read, so nothing is known about them.",
  pickup: "Free agents worth picking up today. Yours to make or skip.",
  ir: "Players to move onto IR, or off it on a night they don't play. Yours to make or skip.",
  covered: "Moves an automation is set to make today without you.",
};

/** The line under a box's number. Short: the boxes share one tile's width. */
export function tierSub(t: TierCount, now: number, tz: string): string {
  if (!t.n) return "none";
  if (t.tier === "cant_read") return t.n === 1 ? "team" : "teams";
  if (t.tier === "lineup" && t.deadlineAt != null) return `by ${localClockAhead(t.deadlineAt, now, { tz })}`;
  if (t.tier === "covered") return "automatic";
  return `on ${plural(t.teamIds.length, "team", "teams")}`;
}

/** What a seat of tonight's matchup shows beside its player: his points once he plays, his tip before. */
export function cellValue(c: DuelCell | null, date: string | null, gameTime: (hhmm: string, date: string | null) => string): string {
  if (!c) return "";
  if (c.mark === "live" || c.mark === "final") return c.points != null ? c.points.toFixed(1) : c.mark;
  if (c.mark === "out") return "OUT";
  if (c.mark === "later" || c.mark === "questionable") return c.tipEt ? gameTime(c.tipEt, c.tipDate ?? date) : "plays";
  return "–";
}

export const LEVEL_WORD: Record<AutomationLevel, string> = { off: "Off", notify: "Notify", act: "Act", ai: "AI" };

/** A diff's own marks: in, out, and a slot that only changed. */
export const SIGN: Record<MoveTone, string> = { in: "+", out: "−", slot: "~" };
/** The marks in words, for a screen reader. */
export const SAID: Record<MoveTone, string> = { in: "In", out: "Out", slot: "Moves" };

/** The matchup's score as both sides read it: points, or the categories won and lost (and tied). */
export function scoreParts(team: TeamOverview): { you: string; opp: string; ties: string | null } | null {
  const m = team.matchup;
  if (!m) return null;
  if (team.scoring_format === "categories") return { you: `${m.categories?.wins ?? 0}`, opp: `${m.categories?.losses ?? 0}`, ties: m.categories?.ties ? `${m.categories.ties}` : null };
  return { you: pts(m.your_score), opp: pts(m.opponent_score), ties: null };
}

/** The line under the score on a team's page: "63% · proj 812–790 · vs Splash Dept." */
export function matchupLine(team: TeamOverview): string {
  const m = team.matchup;
  if (!m) return "no matchup";
  const kind = team.scoring_format === "categories" ? "categories" : m.your_projected != null && m.opponent_projected != null ? `proj ${whole(m.your_projected)}–${whole(m.opponent_projected)}` : null;
  return [m.win_chance != null ? `${Math.round(m.win_chance * 100)}%` : null, kind, `vs ${m.opponent_name}`].filter(Boolean).join(" · ");
}

/** A team's automations by name, in the order its page lists them. */
export const levelsOf = (a: NonNullable<TeamOverview["automation"]>): Array<[string, AutomationLevel]> => [
  ["Lineup", a.lineup],
  ["Late scratches", a.late_scratch],
  ["Lanes", a.lanes],
  ["Daily actions", a.daily_actions],
];

/** What stands over one of today's moves: what is set to make it, or when it has to be made. Null for one that can be made any time today. */
export function itemWhen(item: OverviewItem, now: number, tz: string): { lead: string; rest: string | null } | null {
  if (item.standing === "covered" && item.covered_by) return { lead: `${COVER_WORD[item.covered_by]} is set to make it`, rest: null };
  if (!item.deadline_at) return null;
  const at = Date.parse(item.deadline_at);
  return { lead: `before ${localClockAhead(at, now, { tz })}`, rest: untilText(at - now) ?? "passed" };
}

/** Who on a bench plays: "Clingan plays 7:00 PM, +1", or that none does. Null for an empty bench. */
export function benchSay(cells: readonly DuelCell[], date: string | null, during: string, gameTime: (hhmm: string, date: string | null) => string): { playing: boolean; say: string } | null {
  const playing = benchPlaying(cells);
  const first = playing[0];
  if (!first) return cells.length ? { playing: false, say: "none play" } : null;
  const at = first.mark === "live" || first.mark === "final" ? first.mark : `plays ${first.tipEt ? gameTime(first.tipEt, first.tipDate ?? date) : during}`;
  return { playing: true, say: `${shortName(first.name).replace(/^.\. /, "")} ${at}${playing.length > 1 ? `, +${playing.length - 1}` : ""}` };
}
