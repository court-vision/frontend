/** Where the bars of a row of games lie. Kept apart from what draws them, so it can be tested. */
export interface Column {
  key: string;
  /** Whom it was against. */
  label: string;
  /** Its height, and below the line for a lost margin; null for a game that hasn't started. */
  at: number | null;
  /** What is expected of it, drawn behind. */
  soon?: number | null;
  say: string;
}
export interface Placed {
  left: number;
  wide: number;
  top: number;
  tall: number;
  soonTop: number;
  soonTall: number;
  /** Where its number stands: over it, or under one that goes down. */
  say: number;
  /** The line between it and the bar before it: as high as they both are, none where one goes up and the other down. */
  seamTop: number;
  seamTall: number;
}

interface Box {
  width: number;
  /** The highest bar's top, and the lowest one's foot. */
  top: number;
  bottom: number;
  /** A number's height. */
  text: number;
  /** The least a full height stands for, so that small numbers aren't drawn as tall ones. */
  least: number;
  snap: (y: number) => number;
}

export function placeBars(columns: readonly Column[], { width, top, bottom, text, least, snap }: Box): { zero: number; bars: Placed[] } {
  const ups = columns.map((c) => Math.max(0, c.at ?? 0, c.soon ?? 0));
  const downs = columns.map((c) => Math.max(0, -(c.at ?? 0)));
  const [up, down] = [Math.max(0, ...ups), Math.max(0, ...downs)];
  // Room for a number under what goes down
  const foot = down > 0 ? bottom - text : bottom;
  const unit = (foot - top - text) / Math.max(least, up + down);
  const zero = snap(foot - down * unit);
  const each = width / Math.max(1, columns.length);
  // How far the bar before goes over the line of zero and under it. What is expected of it counts
  let last = { over: 0, under: 0 };
  return {
    zero,
    bars: columns.map((c, i) => {
      const left = snap(each * i);
      const v = c.at ?? 0;
      const tall = c.at == null ? 0 : Math.max(v ? 1.5 : 0, Math.abs(v) * unit);
      const soonTall = Math.max(0, (c.soon ?? 0) * unit);
      const [over, under] = [Math.max(v > 0 ? tall : 0, soonTall), v < 0 ? tall : 0];
      const seam = { over: Math.min(over, last.over), under: Math.min(under, last.under) };
      last = { over, under };
      return { left, wide: snap(each * (i + 1)) - left, top: v < 0 ? zero : zero - tall, tall, soonTop: zero - soonTall, soonTall, say: v < 0 ? zero + tall : zero - over - text, seamTop: zero - seam.over, seamTall: seam.over + seam.under };
    }),
  };
}
