/** What a day comes to for the two sides, as the app's table says it under the starters: in points, or stat by stat and in categories. Pure. */
import { scoreOf } from "@cv/core/desks/week/categories";
import { pts } from "@cv/core/desks/week/format";
import { daySide } from "@cv/core/desks/week/say";
import { sideSay } from "@cv/core/desks/week/spots";
import type { BoxScore } from "@cv/core/lib/sports";
import { ADJUSTED } from "@cv/core/lib/week-grid";
import type { DayTotal, DuelDay, StatLine } from "@cv/core/types/week-desk";

/** A line read out: "PTS 28, REB 7, ...". */
export const lineSaid = (line: StatLine, { phone, grid }: BoxScore): string | undefined =>
  phone.length ? phone.map((col) => `${col.label} ${col.get(line)}${col.under ? `, ${col.under.label} ${col.under.get(line)}` : ""}`).join(", ") : grid.find((col) => col.words)?.get(line);

export interface Totals {
  /** Each side's number: its points, or in a category league the categories it leads. */
  numbers: readonly [string, string];
  /** Each side's stats, under the players'. */
  lines: readonly [StatLine | null, StatLine | null];
  /** Those have in them what is only expected of games still to finish. */
  soon: readonly [boolean, boolean];
  /** Under a side's "Total", on its roster. */
  under: readonly [string, string];
  /** Between the two sides' numbers. */
  name: string;
  /** Read out in each of the three views. */
  read: readonly [string, string, string];
}

/** The words of a total as a screen reader says them. */
const heard = (words: string): string => words.replace(ADJUSTED, "adjusted projection");

/** `mine`: your side's day, for while the matchup isn't read. */
export function pointTotals(duel: DuelDay | null, mine: DayTotal | null, kind: DuelDay["kind"]): Totals {
  const ahead = kind === "future";
  const numbers = [pts(duel ? daySide(duel.you, kind).points : ((ahead ? mine?.projected : mine?.actual) ?? null)), pts(duel ? daySide(duel.opp, kind).points : null)] as const;
  const under = [duel ? sideSay(duel.you, kind, pts) : "", duel ? sideSay(duel.opp, kind, pts) : ""] as const;
  const one = (i: 0 | 1) => heard(`Total, ${numbers[i]} ${ahead ? ADJUSTED : "points"}${under[i] ? `, ${under[i]}` : ""}`);
  const line = (side: DuelDay["you"] | undefined) => (side?.hasLine && !ahead ? side.line : null);
  return { numbers, lines: [line(duel?.you), line(duel?.opp)], soon: [false, false], under, name: ahead ? "Adj proj" : "Total", read: [one(0), heard(`Total, ${numbers[0]} to ${numbers[1]}${ahead ? `, ${ADJUSTED}` : ""}`), one(1)] };
}

/** Under a roster, its stats added up, with what is expected of the games still to finish. In the matchup, the categories each side leads as its stats stand. */
export function statTotals(duel: DuelDay | null, days: readonly [DayTotal | null, DayTotal | null], kind: DuelDay["kind"], box: BoxScore): Totals {
  const ahead = kind === "future";
  const lead = duel?.bars.length ? scoreOf(duel.bars) : null;
  const numbers = lead ? ([String(lead.you), String(lead.opp)] as const) : (["—", "—"] as const);
  const lines = [days[0]?.line ?? null, days[1]?.line ?? null] as const;
  // Until the matchup is read, nobody has said that today's games are over
  const left = (side: DuelDay["you"] | undefined) => ahead || (kind === "today" && (!side || side.live + side.toPlay > 0));
  const soon = [left(duel?.you), left(duel?.opp)] as const;
  const say = (side: DuelDay["you"] | undefined) => [side && sideSay({ ...side, projected: null }, kind, pts), left(side) && ADJUSTED].filter(Boolean).join(" · ");
  const under = [say(duel?.you), say(duel?.opp)] as const;
  const one = (i: 0 | 1) => {
    const line = lines[i];
    return heard(["Total", line && lineSaid(line, box), under[i]].filter(Boolean).join(", "));
  };
  const name = ahead ? "Projected categories" : kind === "today" ? "Categories so far" : "Categories";
  return { numbers, lines, soon, under, name, read: [one(0), `${name}, ${numbers[0]} to ${numbers[1]}`, one(1)] };
}
