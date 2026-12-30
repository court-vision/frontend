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
 * The server counts them (`fantasy::desk` in features), what is left included;
 * the desk's tick words the count here.
 */
import type { MatchupAdds } from "@cv/core/types/week-desk";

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
