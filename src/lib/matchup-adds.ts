/**
 * The matchup's adds on the Week desk: how many the league allows this matchup
 * and how many the team has made, counted the way Dime reads them (backend
 * `services/ai/adds.py`, `get_add_limits`).
 *
 * Both come off the lineup board (`LineupState.acquisitions`, backend
 * `services/acquisitions.py`). ESPN's counter counts every add the team made
 * this matchup, wherever it was made: ESPN's own app or site, this desk, a
 * stream lane, a scheduled pickup or Dime. A per-game-day limit is still a
 * matchup total, usable on any day: that many for each of the matchup's days
 * with games on ESPN's own schedule, and unknown (null) until that schedule
 * can be read. Pickups still waiting to be made, and an add staged in the
 * tray, take adds the counter doesn't show yet, so they are counted beside it.
 */
import type { AcquisitionState } from "@/types/lineup-editor";

export interface MatchupAdds {
  /** ESPN's count of the team's adds this matchup. */
  used: number;
  /**
   * How the league sets the matchup's adds: a known total; one per game day
   * whose total isn't counted yet (ESPN's schedule unread); or no limit.
   */
  kind: "total" | "uncounted" | "none";
  /** The matchup's total; null unless `kind` is "total". */
  total: number | null;
  /** "game_day" leagues: adds for each of the matchup's days with games. */
  perGameDay: number | null;
  /** "game_day" leagues: the matchup's days with games, once known. */
  gameDays: number | null;
  /** The matchup's first and last days (ISO dates), when known. */
  start: string | null;
  end: string | null;
  /** Pending pickups on this matchup's days; null when its dates are unknown. */
  scheduled: number | null;
  /** Adds staged in the tray that count this matchup. */
  staged: number;
  /** The total less what is used, scheduled and staged, never below 0; null without a total. */
  left: number | null;
  /** A season cap's room after every pickup waiting and the tray's adds (a later matchup's too); null with no cap. */
  seasonLeft: number | null;
  seasonUsed: number;
  seasonLimit: number | null;
}

const inside = (day: string, start: string | null, end: string | null) =>
  start != null && end != null && start <= day && day <= end;

/**
 * The matchup's adds, from today's board. `pending` are the days (ISO) of the
 * team's pickups still to be made, whoever scheduled them; `staged` the days
 * the tray's adds count from (null: a later matchup's, e.g. one made after the
 * last day's first tip). Null when the league sends no acquisition settings.
 */
export function matchupAdds(
  acq: AcquisitionState | null | undefined,
  pending: ReadonlyArray<string>,
  staged: ReadonlyArray<string | null> = []
): MatchupAdds | null {
  if (!acq) return null;
  const start = acq.matchup_start ?? null;
  const end = acq.matchup_end ?? null;
  const dated = start != null && end != null;
  const kind: MatchupAdds["kind"] =
    acq.limit != null ? "total" : acq.per === "game_day" && acq.per_game_day != null ? "uncounted" : "none";
  const scheduled = dated ? pending.filter((d) => inside(d, start, end)).length : null;
  // Without the matchup's dates a staged add can't be placed in it: one made now still counts in it.
  const stagedHere = staged.filter((d) => d != null && (!dated || inside(d, start, end))).length;
  const left = acq.limit != null ? Math.max(0, acq.limit - acq.matchup_used - (scheduled ?? 0) - stagedHere) : null;
  const seasonLeft =
    acq.season_limit != null
      ? Math.max(0, acq.season_limit - acq.season_used - pending.length - staged.length)
      : null;
  return {
    used: acq.matchup_used,
    kind,
    total: acq.limit ?? null,
    perGameDay: acq.per === "game_day" ? acq.per_game_day ?? null : null,
    gameDays: acq.per === "game_day" ? acq.game_days ?? null : null,
    start,
    end,
    scheduled,
    staged: stagedHere,
    left,
    seasonLeft,
    seasonUsed: acq.season_used,
    seasonLimit: acq.season_limit ?? null,
  };
}

/**
 * What can still be added this matchup: the tighter of the matchup's room and the season's; null
 * when neither caps it, or when the matchup's total isn't counted yet (the season's room alone
 * could promise more than the matchup allows; the title still gives it).
 */
export function addsRoom(a: MatchupAdds): number | null {
  if (a.kind === "uncounted") return null;
  if (a.left == null) return a.seasonLeft;
  if (a.seasonLeft == null) return a.left;
  return Math.min(a.left, a.seasonLeft);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The count in sentences, for the tick's title. `range` prints the matchup's
 * days ("Nov 23 – 29").
 */
export function addsSummary(a: MatchupAdds, range: (start: string, end: string) => string): string {
  const when = a.start && a.end ? ` (${range(a.start, a.end)})` : "";
  const out = [
    `ESPN counts ${plural(a.used, "add")} this matchup${when}, wherever they were made: here, on ESPN, by a lane, a scheduled pickup or Dime.`,
  ];
  if (a.kind === "total" && a.perGameDay != null && a.gameDays != null) {
    out.push(`The league allows ${a.total}: ${a.perGameDay} for each of the matchup's ${plural(a.gameDays, "day")} with games, usable on any day.`);
  } else if (a.kind === "total") {
    out.push(`The league allows ${a.total} this matchup, usable on any day.`);
  } else if (a.kind === "uncounted") {
    out.push(`The league allows ${a.perGameDay} for each of the matchup's days with games; ESPN's schedule can't be read just now, so the total isn't counted yet.`);
  } else {
    out.push("The league sets no limit on adds per matchup.");
  }
  const waiting = [
    a.scheduled ? `${plural(a.scheduled, "scheduled pickup")} this matchup` : "",
    a.staged ? `${plural(a.staged, "add")} in the tray` : "",
  ].filter(Boolean);
  if (waiting.length) out.push(`Waiting to be made: ${waiting.join(" and ")}, each taking one.`);
  if (a.left != null) out.push(`That leaves ${a.left}.`);
  if (a.seasonLimit != null && a.seasonLeft != null) {
    out.push(`Season: ${a.seasonUsed} of ${a.seasonLimit} used, ${a.seasonLeft} left after every pickup waiting.`);
  }
  return out.join(" ");
}
