/** The week's line, as shapes: where it runs, what is under it, and the dots of what is only expected. Pure. */
import type { RacePoint } from "@cv/core/types/week-desk";

export interface Line {
  /** Under the line, as far as it has been played; a little lower from there on, for the dots to run into. */
  area: string;
  dots: string;
  /** Halfway: nobody leads. */
  even: number;
  at: (x: number) => number;
}

interface Box {
  width: number;
  /** The line keeps between the two; under it all is filled down to `height`. */
  top: number;
  bottom: number;
  height: number;
  days: number;
  /** A lead smaller than this doesn't fill the box. */
  floor: number;
}

/** From the line down to the solid part ahead, and how that is filled in between. */
const DROP = 21;
const [ROWS, STEP] = [4, 6.5];

const dot = (x: number, y: number, r: number) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export function lineOf(points: readonly RacePoint[], { width, top, bottom, height, days, floor }: Box): Line {
  const even = (top + bottom) / 2;
  const most = Math.max(floor, ...points.map((p) => Math.abs(p.margin)));
  const line = points.map((p) => ({ x: (p.x / Math.max(1, days)) * width, y: even - (p.margin / most) * ((bottom - top) / 2), soon: p.kind === "projected" }));
  if (!line.length) line.push({ x: 0, y: even, soon: false });
  const last = line[line.length - 1]!;
  // A category league's line has no projection: it stands where it is for the rest of the week
  if (last.x < width) line.push({ x: width, y: last.y, soon: points.length > 0 });
  const at = (x: number) => {
    const i = line.findIndex((p) => p.x >= x);
    if (i <= 0) return line[Math.max(0, i)]!.y;
    const [a, b] = [line[i - 1]!, line[i]!];
    return b.x === a.x ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  };
  const now = line.findLastIndex((p) => !p.soon);
  const run = (part: typeof line, down = 0) => part.map((p) => `L${p.x.toFixed(1)} ${Math.min(height, p.y + down).toFixed(1)}`).join("");
  const done = line.slice(0, now + 1);
  const ahead = now < line.length - 1 ? line.slice(Math.max(0, now)) : [];
  let dots = "";
  if (ahead.length)
    for (let x = ahead[0]!.x + 4; x < width + 4; x += STEP)
      for (let k = 0; k < ROWS; k++) {
        const y = at(Math.min(width, x)) + 1.5 + k * 6;
        if (y < height) dots += dot(x + (k % 2 ? STEP / 2 : 0), y, +(0.8 + k * 0.75).toFixed(2));
      }
  return { area: `M0 ${height}${run(done)}${run(ahead, DROP)}L${width} ${height}Z`, dots, even, at };
}
