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
  return {
    zero,
    bars: columns.map((c, i) => {
      const left = snap(each * i);
      const v = c.at ?? 0;
      const tall = c.at == null ? 0 : Math.max(v ? 1.5 : 0, Math.abs(v) * unit);
      const soonTall = Math.max(0, (c.soon ?? 0) * unit);
      const reach = Math.max(v > 0 ? tall : 0, soonTall);
      return { left, wide: snap(each * (i + 1)) - left, top: v < 0 ? zero : zero - tall, tall, soonTop: zero - soonTall, soonTall, say: v < 0 ? zero + tall : zero - reach - text };
    }),
  };
}
