/**
 * Our availability verdicts on the Week desk (the news plan's step 6), in words.
 *
 * data-platform's availability pipeline keeps one verdict per player per game
 * date (nba.player_availability): out, doubtful, questionable, day-to-day (ESPN's
 * word for a player between out and playing, when the news names no status for
 * the game), probable or available, with the source that decided it. The server
 * lays them over the week's unplayed games (`fantasy::week`), each game it holds
 * one on carrying it as its `ruling`; the grid's tooltip spells that out with its
 * source and time (`gridCellTitle`).
 */
import type { VerdictWord } from "@cv/core/types/availability";
import { localClock, localDate, localWeekdayTime } from "@cv/core/lib/local-time";
import { ADJUSTED, chanceOf, isNamed, playSay, startSay } from "@cv/core/lib/week-grid";
import type { GridCell, Ruling } from "@cv/core/types/week-desk";

/** The source that decided a verdict, in words (the backend's `decided_by`). */
export const SOURCE_WORDS: Record<string, string> = {
  nba_report: "the NBA injury report",
  nba_boxscore: "the NBA box score",
  espn_injuries: "ESPN's injury list",
  espn_fantasy: "ESPN fantasy",
  news_claim: "a news report",
};

const VERDICT_WORDS: Record<string, string> = {
  out: "Out",
  doubtful: "Doubtful",
  questionable: "Questionable",
  day_to_day: "Day-to-day",
  probable: "Probable",
  available: "Available",
} satisfies Record<VerdictWord, string>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthDay(iso: string): string | null {
  const [, m, d] = iso.split("-").map(Number);
  return m && d && MONTHS[m - 1] ? `${MONTHS[m - 1]} ${d}` : null;
}

/**
 * A verdict in words: "Out: Left Ankle; Sprain, back Nov 20 (ESPN's injury
 * list, 4:30 PM)". The time is when it last changed, in the viewer's zone,
 * with its weekday when that was not today.
 */
export function rulingTitle(r: Ruling, opts: { tz?: string; now?: number } = {}): string {
  const back = r.expectedReturn && r.verdict !== "available" ? monthDay(r.expectedReturn) : null;
  const why = [r.reason, back ? `back ${back}` : null].filter(Boolean).join(", ");
  const verdict = VERDICT_WORDS[r.verdict] ?? r.verdict;
  const head = why ? `${verdict}: ${why}` : verdict;
  const by = r.decidedBy ? SOURCE_WORDS[r.decidedBy] ?? r.decidedBy : null;
  const ms = r.changedAt ? Date.parse(r.changedAt) : NaN;
  let at: string | null = null;
  if (Number.isFinite(ms)) {
    const now = opts.now ?? Date.now();
    at = localDate(ms, opts.tz) === localDate(now, opts.tz) ? localClock(ms, { tz: opts.tz }) : localWeekdayTime(ms, { tz: opts.tz });
  }
  const tail = [by, at].filter(Boolean).join(", ");
  return tail ? `${head} (${tail})` : head;
}

const TAG_TITLES: Record<string, string> = {
  BENCH: "On the bench: this game doesn't count",
  SITS: "No room in the best lineup that day",
  IR: "On IR",
  DROP: "Leaves the roster: this game doesn't count",
  LIMIT: "Over the league's limit by then: this start doesn't count",
};

/** Of a game to come that is in doubt: "7% to play · adj proj 2.7", or how likely he is to start it. Null of any other. */
function oddsTitle(cell: GridCell, injury: string | null | undefined, byStats: boolean): string | null {
  if (cell.state !== "upcoming") return null;
  if (isNamed(cell.starts)) return "Named to start";
  const odds = startSay(cell.starts) ?? playSay(chanceOf(cell, injury));
  if (!odds || cell.ifPlays == null) return odds && `${odds}: what he is expected to do is at that chance`;
  return byStats || cell.value == null ? odds : `${odds} · ${ADJUSTED} ${cell.value.toFixed(1)}`;
}

/**
 * What a grid cell's styling means, for its tooltip (the grid itself carries no status words), with how likely he is to
 * play a game to come and our verdict on it beside it. `injury`: his status; `byStats`: a category league, which has no points.
 */
export function gridCellTitle(cell: GridCell, { injury, byStats = false, ...opts }: { tz?: string; now?: number; injury?: string | null; byStats?: boolean } = {}): string | undefined {
  if (cell.state === "rests") return "His team plays, and he isn't expected to start";
  if (cell.state === "dnp") return cell.tag ? TAG_TITLES[cell.tag] : "Didn't play";
  const ruled = cell.ruling && (cell.state === "out" || cell.state === "upcoming") ? rulingTitle(cell.ruling, opts) : null;
  const said = [cell.tag ? TAG_TITLES[cell.tag] : null, cell.tag && isNamed(cell.starts) ? null : oddsTitle(cell, injury, byStats), ruled].filter(Boolean);
  return said.join(" · ") || (cell.state === "out" ? "Out for this game" : undefined);
}
