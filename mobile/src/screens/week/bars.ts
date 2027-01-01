/** The week's bars, a day each: what either side has of it, and between the two of them what one is ahead by. Pure. */
import { pts } from "@cv/core/desks/week/format";
import type { DayTotal, WeekGrid } from "@cv/core/types/week-desk";

/** A bar in the three views: your points, the difference, their points. */
export type Three = readonly [number, number, number];

export interface DayBar {
  /** Where the bar starts and ends, from the top of the box. */
  top: Three;
  foot: Three;
  /** The top of what is still expected of a day that is on; the bar's own where there is none. */
  rest: Three;
  /** Where its number stands. */
  say: Three;
  /** What the number says. */
  text: readonly [string, string, string];
  /** They have more of the day. */
  behind: boolean;
  /** Still to be played: all of it is only expected. */
  soon: boolean;
}

export interface WeekBars {
  days: DayBar[];
  /** Where the difference is nothing. */
  even: number;
}

type Side = ReadonlyArray<Partial<Pick<DayTotal, "actual" | "projected" | "led">>>;
/** What it reads of a week. Whatever else has two sides and goes on for a while can be drawn the same way. */
export interface Drawn {
  days: ReadonlyArray<Pick<WeekGrid["days"][number], "kind">>;
  you: Side;
  opp: Side;
}

interface Box {
  top: number;
  bottom: number;
  /** How high a number is. */
  text: number;
  /** Room for a tenth. */
  tenths: boolean;
  /** On the screen a line starts on a whole pixel, so that bars side by side stand on the same one. */
  snap: (y: number) => number;
}

/** A difference smaller than this doesn't fill the box: of points, and of categories. */
const FLOOR = [24, 4] as const;

/** `byCategory`: a category league, where a day is the categories each side leads on it, a day under way with what is expected of the rest. */
export function barsOf({ days, you, opp }: Drawn, { top, bottom, text, tenths, snap }: Box, byCategory = false): WeekBars {
  const print = (n: number | null) => (n == null ? "—" : tenths && !byCategory ? pts(n) : String(Math.round(n)));
  // What prints as nothing has no sign
  const signed = (n: number | null) => (n == null ? "—" : Number(print(Math.abs(n))) === 0 ? "0" : `${n > 0 ? "+" : "−"}${print(Math.abs(n))}`);
  const each = days.map(({ kind }, i) => {
    const side = (t: Side[number] | undefined) => {
      const had = (byCategory ? t?.led : kind === "future" ? t?.projected : t?.actual) ?? null;
      // A day can come to less than nothing: it says so, and has no bar
      const high = Math.max(0, had ?? 0);
      return { had, high, all: kind === "today" && !byCategory ? Math.max(high, t?.projected ?? 0) : high };
    };
    const [a, b] = [side(you[i]), side(opp[i])];
    const by = a.had == null || b.had == null ? null : a.had - b.had;
    return { a, b, by: by ?? 0, says: [print(a.had), signed(by), print(b.had)] as const, soon: kind === "future" || (byCategory && kind === "today") };
  });
  // Your points and theirs are drawn to one measure, the difference to its own
  const tall = (bottom - top - text) / Math.max(1, ...each.flatMap(({ a, b }) => [a.all, b.all]));
  const [up, down] = [Math.max(0, ...each.map((d) => d.by)), Math.max(0, ...each.map((d) => -d.by))];
  // An even day's number stands over the line too
  const [over, under] = [each.some((d) => d.by >= 0) ? text : 0, down > 0 ? text : 0];
  const room = bottom - top - over - under;
  const wide = room / Math.max(FLOOR[byCategory ? 1 : 0], up + down);
  const even = snap(top + over + up * wide + (room - (up + down) * wide) / 2);
  return {
    even,
    days: each.map(({ a, b, by, says, soon }) => {
      const [yours, theirs] = [snap(bottom - a.high * tall), snap(bottom - b.high * tall)];
      const end = snap(even - by * wide);
      const [from, to] = by >= 0 ? [end, even] : [even, end];
      const rest: Three = [snap(bottom - a.all * tall), from, snap(bottom - b.all * tall)];
      return {
        top: [yours, from, theirs],
        foot: [bottom, to, bottom],
        rest,
        say: [yours - text, by >= 0 ? from - text : to, theirs - text],
        text: says,
        behind: by < 0,
        soon,
      };
    }),
  };
}
