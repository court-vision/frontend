/**
 * What the Week desk says in a category league, where nothing is counted in fantasy points: a game is its stats, a day
 * the categories each side leads, and the week the categories each side wins. The website and the app both print these. Pure.
 */
import { marginText, pts, signed } from "@cv/core/desks/week/format";
import type { BoxScore, StatColumn } from "@cv/core/lib/sports";
import type { DayTotal, GridCell, MatchupCategory, Race, StatBar, StatLine, WeekGrid } from "@cv/core/types/week-desk";

/** The categories each side has, and those level. */
export interface CategoryScore {
  you: number;
  opp: number;
  tied: number;
  /** Those nobody can project, which the score leaves out. */
  unprojected?: number;
}

/**
 * The week so far, or null in a points league. Before anything is scored no category is anybody's, which isn't a tie.
 * Nor is one that a side has no number in, an ERA before the first out: the `race` says which.
 */
export function scoreNow({ categories, now }: Pick<WeekGrid, "categories" | "now">, race?: Pick<Race, "columns"> | null): CategoryScore | null {
  if (!categories) return null;
  const [you, opp] = [Math.round(now.you), Math.round(now.opp)];
  const standing = Object.values(race?.columns.find((c) => c.kind === "now")?.cells ?? {});
  const without = standing.filter((c) => c.you == null || c.opp == null).length;
  return { you, opp, tied: you + opp > 0 ? Math.max(0, categories.length - you - opp - without) : 0 };
}

/** Where the week ends, with every game still to play as projected. */
export function scoreAtEnd({ categories, finish }: Pick<WeekGrid, "categories" | "finish">): CategoryScore | null {
  if (!finish) return null;
  const { wins: you, losses: opp, ties: tied } = finish.record;
  return { you, opp, tied, unprojected: Math.max(0, (categories?.length ?? 0) - you - opp - tied) };
}

/** A day's, from the bars of its stats. A tie takes a number on both sides. */
export function scoreOf(bars: readonly StatBar[]): CategoryScore {
  const won = (side: StatBar["leader"]) => bars.filter((b) => !b.headline && b.leader === side).length;
  const [you, opp] = [won("you"), won("opp")];
  return { you, opp, tied: bars.filter((b) => !b.headline && !b.without).length - you - opp };
}

/** "categories", with those level and those nobody can project: "categories · 1 tied · 1 not projected". */
export const scoreNote = ({ tied, unprojected }: CategoryScore): string =>
  ["categories", tied > 0 && `${tied} tied`, unprojected && `${unprojected} not projected`].filter(Boolean).join(" · ");

/** The categories a side leads on a day: "5"; "—" where its games can't be projected. */
export const ledText = ({ led }: Pick<DayTotal, "led">): string => (led == null ? "—" : String(led));

/** A lead in categories: "+2", "−1", "even"; "—" where a side's are unknown. */
export const ledMargin = (you: Pick<DayTotal, "led">, opp: Pick<DayTotal, "led">): { margin: number; text: string } =>
  you.led == null || opp.led == null ? { margin: 0, text: "—" } : { margin: you.led - opp.led, text: marginText(you.led - opp.led, 0) };

/** What a game's stats are: his box score, or what is expected of him before it starts. */
export const lineOf = (cell: Pick<GridCell, "state" | "line" | "expected">): StatLine | null =>
  (cell.state === "upcoming" ? cell.expected : cell.line) ?? null;

/** The same in little room, "28/7/5"; "—" where there is none. */
export function shortLine(cell: Pick<GridCell, "state" | "line" | "expected">, { short }: BoxScore): string {
  const line = lineOf(cell);
  return (line && short?.get(line)) ?? "—";
}

/** A move's change to the week: "+8.4 wk". A category league's is what it adds over all the categories at once, "+8.4 value". */
export const gainText = (delta: number, byStats: boolean, unit?: string): string => [signed(delta), byStats ? "value" : unit].filter(Boolean).join(" ");

/** What a player is worth a game: his projected points, or in a category league his value over all of its categories. */
export const priceText = (price: number, byStats: boolean): string => `${pts(price)} ${byStats ? "value" : "proj"}`;

/** Every stat of a game on one line, for where only the short one is drawn: "28 P · 7 R · 5 A". */
export function lineTitle(cell: GridCell, box: BoxScore): string | null {
  const line = lineOf(cell);
  if (!line) return null;
  const stats = box.grid.map((c) => (c.words ? c.get(line) : `${c.get(line)} ${c.label}`)).join(" · ");
  return cell.state === "upcoming" ? `Projected: ${stats}` : stats;
}

const rateText = (rate: number): string => rate.toFixed(3).replace(/^0/, "");

/** A day's total in one column: shots as the rate a league scores, ".482", where a player's are "9/18". */
export function columnTotal({ category, get }: Pick<StatColumn, "category" | "get">, line: StatLine): string {
  const total = category?.key.endsWith("_pct") ? category.of(line) : null;
  return total == null ? get(line) : rateText(total);
}

/**
 * You minus them in one column, and who that puts ahead: null where the league doesn't score it, or neither has it.
 * The one ahead by less than a digit shows is still ahead ("+.000"), as he is in the day's count of categories.
 */
export function columnEdge(
  { category }: Pick<StatColumn, "category">,
  you: StatLine,
  opp: StatLine,
  categories: readonly MatchupCategory[]
): { text: string; leader: "you" | "opp" | null } | null {
  const scored = category && categories.find((c) => c.key === category.key);
  const [a, b] = category ? [category.of(you), category.of(opp)] : [null, null];
  if (!scored || a == null || b == null) return null;
  if (a === b) return { text: "even", leader: null };
  const size = Number(Math.abs(a - b).toFixed(scored.isRate ? 3 : 1));
  const whole = size > 0 && (Number.isInteger(size) || size >= 100);
  const text = category?.text ? category.text(Math.abs(a - b)) : scored.isRate ? rateText(size) : whole ? String(Math.round(size)) : size.toFixed(1);
  return { text: `${a > b ? "+" : "−"}${text}`, leader: a > b === scored.higherIsBetter ? "you" : "opp" };
}
