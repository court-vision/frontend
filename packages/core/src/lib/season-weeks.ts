/**
 * The weeks of a team's season, as the Week desk's picker lists them: the finished ones and how they
 * ended, the one under way, and those still to come. Any of them is read like the one under way, with
 * its period (`packages/core/src/types/week-desk.ts`).
 */
import type { PastWeek, UpcomingWeek, WeekFinal } from "@cv/core/types/matchup";
import type { DeskSource } from "@cv/core/types/week-desk";

/** The week under way, as the picker's row for it: its number, first and last day, opponent. */
export interface CurrentWeek {
  period: number;
  start: string;
  end: string;
  opp: string | null;
}

/** The week under way as the picker lists it; null before it has days. */
export function currentWeek(week: Pick<DeskSource, "period" | "days" | "opp">): CurrentWeek | null {
  const { days } = week;
  if (days.length === 0) return null;
  return { period: week.period, start: days[0].date, end: days[days.length - 1].date, opp: week.opp.name || null };
}

/** A finished week, the one under way, or one still to come. */
export type WeekKind = "past" | "current" | "ahead";

/** A week picked in place of the one under way. */
export interface WeekPick {
  period: number;
  kind: Exclude<WeekKind, "current">;
}

/** One row of the week picker. */
export interface WeekChoice {
  period: number;
  kind: WeekKind;
  start: string;
  end: string;
  opp: string | null;
  /** How a finished week ended. */
  result: WeekResult | null;
  /** "5 of 7 days on record": a finished week with days whose lineups were never stored. */
  partial: string | null;
  /** A later week that is a playoff round. ESPN names its opponent when it seeds the round. */
  playoffs: boolean;
}

export interface WeekResult {
  kind: WeekFinal["result"];
  /** "W" / "L" / "T". */
  letter: string;
  /** "1,040.0–1,072.0" (points), "5–3–1" (categories: won, lost, tied; "5–3" when ties aren't known). */
  score: string;
  /** Each side's part of it. */
  you: number;
  opp: number;
}

const LETTER: Record<WeekFinal["result"], string> = { win: "W", loss: "L", tie: "T" };

const points = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** How a finished week ended, as the picker and the tape say it. */
export function weekResult(final: WeekFinal | null | undefined): WeekResult | null {
  if (!final) return null;
  const score =
    final.scoring_format === "categories"
      ? [final.your_score, final.opponent_score, ...(final.category_comparison ? [final.category_comparison.ties] : [])]
          .map((n) => Math.round(n))
          .join("–")
      : `${points(final.your_score)}–${points(final.opponent_score)}`;
  return { kind: final.result, letter: LETTER[final.result], score, you: final.your_score, opp: final.opponent_score };
}

/**
 * The picker's rows, in the season's order: each finished week the server lists, the week under way
 * (when known), then the weeks after it. A listed week on the wrong side of the current one (a list
 * read before ESPN's rollover) is left out. When the finished list already holds the current week, the
 * week read is the stale one (from before the rollover): the finished week is listed and the current
 * row waits for the week's next read.
 */
export function weekChoices(
  current: CurrentWeek | null,
  past: readonly PastWeek[],
  ahead: readonly UpcomingWeek[] = []
): WeekChoice[] {
  const live = current != null && past.some((w) => w.matchup_period === current.period) ? null : current;
  const done = past
    .filter((w) => current == null || w.matchup_period <= current.period)
    .map<WeekChoice>((w) => ({
      period: w.matchup_period,
      kind: "past",
      start: w.start_date,
      end: w.end_date,
      opp: w.opponent_team_name ?? w.final?.opponent_team_name ?? null,
      result: weekResult(w.final),
      partial: w.stored_days < w.days ? `${w.stored_days} of ${w.days} days on record` : null,
      playoffs: false,
    }));
  const coming = ahead
    .filter((w) => current == null || w.matchup_period > current.period)
    .map<WeekChoice>((w) => ({
      period: w.matchup_period,
      kind: "ahead",
      start: w.start_date,
      end: w.end_date,
      opp: w.opponent_team_name ?? null,
      result: null,
      partial: null,
      playoffs: w.playoffs,
    }));
  const now: WeekChoice[] = live ? [{ ...live, kind: "current", result: null, partial: null, playoffs: false }] : [];
  return [...done, ...now, ...coming].sort((a, b) => a.period - b.period);
}

/** Whether a row can be opened: a later week with no opponent yet has nothing to show. */
export const opens = (week: WeekChoice): boolean => week.kind !== "ahead" || week.opp != null;

/** Whom a week is against, or why nobody is named. */
export const weekOpp = ({ opp, kind, playoffs }: WeekChoice): string =>
  opp ? `vs ${opp}` : kind !== "ahead" ? "Opponent not on record" : playoffs ? "Opponent known once ESPN seeds the playoffs" : "No opponent yet";

/** What of a pick still stands: a later week that has become the one under way is no longer a week apart. */
export function standing(pick: WeekPick | null, current: CurrentWeek | null): WeekPick | null {
  return pick?.kind === "ahead" && current != null && pick.period <= current.period ? null : pick;
}

/** Of the later weeks with moves staged on them, those that have become the one under way, or passed. */
export function begun(staged: ReadonlySet<number>, current: CurrentWeek | null): number[] {
  return current == null ? [] : [...staged].filter((period) => period <= current.period).sort((a, b) => a - b);
}

/**
 * The weeks before the current one that have no lineups on record (a league
 * added mid-season), as the picker's footnote says them: "Weeks 1–2", "Week 3",
 * "Weeks 1, 4". Null when every one is there.
 */
export function unrecordedWeeks(currentPeriod: number | null, past: readonly PastWeek[]): string | null {
  if (currentPeriod == null || currentPeriod <= 1) return null;
  const have = new Set(past.map((w) => w.matchup_period));
  const missing: number[] = [];
  for (let p = 1; p < currentPeriod; p++) if (!have.has(p)) missing.push(p);
  if (missing.length === 0) return null;
  if (missing.length === 1) return `Week ${missing[0]}`;
  const run = missing.every((p, i) => i === 0 || p === missing[i - 1] + 1);
  return run ? `Weeks ${missing[0]}–${missing[missing.length - 1]}` : `Weeks ${missing.join(", ")}`;
}
