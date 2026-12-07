/**
 * A finished week in the Week desk: the week picker's rows, and a finished week
 * (`GET /matchups/week/{team}?matchup_period=N`) as the grid's source.
 *
 * A finished week is read from the stored lineups: every day is past, each side
 * on the lineup that counted that day, and `final` says how it ended. Nothing in
 * it can be changed, so the desk shows it read-only.
 */
import type { PastWeek, WeekFinal, WeeklyMatchupData } from "@/types/matchup";
import type { WeekSource } from "./week-grid";
import { sourceFromApi } from "./week-source";

/** A finished week as the grid's source: its days as they stood, its final as the score. */
export function pastSourceFromApi(week: WeeklyMatchupData): WeekSource {
  const base = sourceFromApi({ week, live: null, matchup: null, board: null });
  const final = week.final ?? null;
  if (!final) return base;
  const cmp = final.scoring_format === "categories" ? final.category_comparison ?? null : null;
  return {
    ...base,
    you: { name: final.your_team_name, current: final.your_score },
    opp: { name: final.opponent_team_name, current: final.opponent_score },
    format: final.scoring_format === "categories" ? "categories" : "points",
    categories: (cmp?.items ?? []).map((c) => ({ key: c.key, label: c.label, higherIsBetter: c.higher_is_better, isRate: c.is_rate })),
    weekCategories: cmp ? cmp.items.map((c) => ({ key: c.key, you: c.you, opp: c.opp })) : null,
  };
}

/** The week under way, as the picker's first row: its number, first and last day, opponent. */
export interface CurrentWeek {
  period: number;
  start: string;
  end: string;
  opp: string | null;
}

/** The week under way as the picker lists it, from the week's own read; null before it has days. */
export function currentWeek(week: WeeklyMatchupData | null | undefined): CurrentWeek | null {
  if (!week || week.days.length === 0) return null;
  const days = [...week.days].sort((a, b) => a.day_index - b.day_index);
  const last = days[days.length - 1];
  return { period: week.matchup_period, start: days[0].date, end: last.date, opp: last.opponent_team.team_name || null };
}

/** One row of the week picker. */
export interface WeekChoice {
  period: number;
  start: string;
  end: string;
  opp: string | null;
  /** The week under way (read live), not a finished one. */
  current: boolean;
  result: WeekResult | null;
  /** "5 of 7 days on record": a finished week with days whose lineups were never stored. */
  partial: string | null;
}

export interface WeekResult {
  kind: WeekFinal["result"];
  /** "W" / "L" / "T". */
  letter: string;
  /** "1,040.0–1,072.0" (points), "5–3–1" (categories: won, lost, tied; "5–3" when ties aren't known). */
  score: string;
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
  return { kind: final.result, letter: LETTER[final.result], score };
}

/**
 * The picker's rows, newest first: the week under way (when known), then each
 * finished week the server lists. A listed week past the current one (a list
 * read before ESPN's rollover) is left out. When the list already holds the
 * current week, the week read is the stale one (from before the rollover): the
 * finished week is listed and the current row waits for the week's next read.
 */
export function weekChoices(
  current: CurrentWeek | null,
  past: readonly PastWeek[]
): WeekChoice[] {
  const live = current != null && past.some((w) => w.matchup_period === current.period) ? null : current;
  const done = past
    .filter((w) => current == null || w.matchup_period <= current.period)
    .map<WeekChoice>((w) => ({
      period: w.matchup_period,
      start: w.start_date,
      end: w.end_date,
      opp: w.opponent_team_name ?? w.final?.opponent_team_name ?? null,
      current: false,
      result: weekResult(w.final),
      partial: w.stored_days < w.days ? `${w.stored_days} of ${w.days} days on record` : null,
    }))
    .sort((a, b) => b.period - a.period);
  return live ? [{ ...live, current: true, result: null, partial: null }, ...done] : done;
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
