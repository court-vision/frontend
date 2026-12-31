/** The week's bars, a day each: what either side has of it, and between the two of them what one is ahead by. Pure. */
import { pts } from "@cv/core/desks/week/format";
import type { WeekGrid } from "@cv/core/types/week-desk";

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

/** A difference smaller than this doesn't fill the box. */
const FLOOR = 24;

const signed = (n: number, tenths: boolean) => (Math.round(n * 10) === 0 ? "0" : `${n > 0 ? "+" : "−"}${tenths ? pts(Math.abs(n)) : Math.round(Math.abs(n))}`);

export function barsOf({ days, you, opp }: Pick<WeekGrid, "days" | "you" | "opp">, { top, bottom, text, tenths, snap }: Box): WeekBars {
  const print = (n: number) => (tenths ? pts(n) : String(Math.round(n)));
  const each = days.map(({ kind }, i) => {
    const side = (t: (typeof you)[number] | undefined) => {
      const had = Math.max(0, (kind === "future" ? t?.projected : t?.actual) ?? 0);
      return { had, all: kind === "today" ? Math.max(had, t?.projected ?? 0) : had };
    };
    const [a, b] = [side(you[i]), side(opp[i])];
    return { a, b, by: a.had - b.had, soon: kind === "future" };
  });
  // Your points and theirs are drawn to one measure, the difference to its own
  const tall = (bottom - top - text) / Math.max(1, ...each.flatMap(({ a, b }) => [a.all, b.all]));
  const [up, down] = [Math.max(0, ...each.map((d) => d.by)), Math.max(0, ...each.map((d) => -d.by))];
  const [over, under] = [up > 0 ? text : 0, down > 0 ? text : 0];
  const room = bottom - top - over - under;
  const wide = room / Math.max(FLOOR, up + down);
  const even = snap(top + over + up * wide + (room - (up + down) * wide) / 2);
  return {
    even,
    days: each.map(({ a, b, by, soon }) => {
      const [yours, theirs] = [snap(bottom - a.had * tall), snap(bottom - b.had * tall)];
      const end = snap(even - by * wide);
      const [from, to] = by >= 0 ? [end, even] : [even, end];
      const rest: Three = [snap(bottom - a.all * tall), from, snap(bottom - b.all * tall)];
      return {
        top: [yours, from, theirs],
        foot: [bottom, to, bottom],
        rest,
        say: [yours - text, by >= 0 ? from - text : to, theirs - text],
        text: [print(a.had), signed(by, tenths), print(b.had)],
        behind: by < 0,
        soon,
      };
    }),
  };
}
