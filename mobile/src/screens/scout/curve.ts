/** A game's course as one line with the ground under it filled, in the three views of it: a team's points, the lead, the other's points. Pure. */
import { leadsOf, type Course } from "@cv/core/desks/scout/course";

/** In the three views: the visitors by themselves, both, the home team by itself. */
type Three<T> = readonly [T, T, T];

/** A stretch of the line in which one side is ahead, from one of its points to another. */
export interface Run {
  from: number;
  to: number;
  side: 0 | 1;
}
/** A number beside the line. */
export interface Mark {
  key: string;
  x: number;
  y: number;
  say: string;
}
export interface Curve {
  /** The line's points: where each is from the left, and from the top in each view. */
  x: number[];
  y: Three<number[]>;
  /** Where the ground is that it stands on. */
  base: Three<number>;
  runs: Run[];
  /** Which point each moment of the course is. */
  stops: number[];
  /** Where each period ends. */
  ends: number[];
  marks: Three<Mark[]>;
}
interface Box {
  width: number;
  top: number;
  bottom: number;
  /** How high a number is. */
  text: number;
  /** On the screen a line starts on a whole pixel: where one side's part ends the other's begins, with no light between. */
  snap: (at: number) => number;
}

/** Less than this doesn't fill the box: points, and the two leads together. */
const [POINTS, LEADS] = [40, 16];

export function curveOf(course: Course, { width, top, bottom, text, snap }: Box): Curve {
  const { moments, ends } = course;
  const long = ends[ends.length - 1]!;
  const at = (seconds: number) => snap((Math.min(seconds, long) / long) * width);
  const leads = moments.map(({ score }) => score[0] - score[1]);
  // Both teams are drawn to one measure, the lead to its own
  const tall = (bottom - top - text) / Math.max(POINTS, ...moments.flatMap((m) => m.score));
  const [up, down] = [Math.max(0, ...leads), Math.max(0, ...leads.map((l) => -l))];
  const [over, under] = [up ? text : 0, down ? text : 0];
  const room = bottom - top - over - under;
  const wide = room / Math.max(LEADS, up + down);
  const even = snap(top + over + up * wide + (room - (up + down) * wide) / 2);

  const line: { x: number; away: number; home: number; lead: number }[] = [];
  const stops = moments.map((m, i) => {
    const [away, home] = m.score;
    const p = moments[i - 1];
    const before = p ? p.score[0] - p.score[1] : 0;
    if (p && before * (away - home) < 0) {
      // From behind to ahead at once: in between the two were even
      const part = before / (before - (away - home));
      line.push({ x: at(p.at + (m.at - p.at) * part), away: p.score[0] + (away - p.score[0]) * part, home: p.score[1] + (home - p.score[1]) * part, lead: 0 });
    }
    return line.push({ x: at(m.at), away, home, lead: away - home }) - 1;
  });
  const runs: Run[] = [];
  for (let i = 1, from = 0; i < line.length; i++) {
    if (line[i]!.lead !== 0 && i < line.length - 1) continue;
    runs.push({ from, to: i, side: (line[i - 1]!.lead || line[i]!.lead) < 0 ? 1 : 0 });
    from = i;
  }

  const last = moments[moments.length - 1]!;
  const points = (s: 0 | 1): Mark[] =>
    ends.flatMap((end, i) => {
      if (end > last.at || i === ends.length - 1) return [];
      const then = moments.findLast((m) => m.at <= end)!;
      return [{ key: String(i), x: at(end), y: bottom - then.score[s] * tall - text, say: String(then.score[s]) }];
    });
  const [a, h] = leadsOf(course);
  const most = (m: typeof a, s: 0 | 1): Mark[] => (m ? [{ key: String(s), x: at(m.at), y: s ? even + down * wide : even - up * wide - text, say: `+${Math.abs(m.score[0] - m.score[1])}` }] : []);
  return {
    x: line.map((p) => p.x),
    y: [line.map((p) => bottom - p.away * tall), line.map((p) => even - p.lead * wide), line.map((p) => bottom - p.home * tall)],
    base: [bottom, even, bottom],
    runs,
    stops,
    ends: ends.map(at),
    marks: [points(0), [...most(a, 0), ...most(h, 1)], points(1)],
  };
}
