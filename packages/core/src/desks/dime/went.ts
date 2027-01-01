import { addDays, monthDay } from "@cv/core/lib/calendar-day";
import { signed, toneOf, windowOf, type Tone } from "@cv/core/lib/dime";
import { shortDay } from "@cv/core/lib/ai-timeline";
import type { MoveOutcome, MoveOutcomeList, MoveOutcomePlayer, MoveSide } from "@cv/core/types/ai";

/** How far back: seven bars either way, a day each or a week each. */
export type Span = "days" | "weeks";
export const SPANS: ReadonlyArray<{ key: Span; title: string }> = [
  { key: "days", title: "Last 7 days" },
  { key: "weeks", title: "Last 7 weeks" },
];
const BARS = 7;

export interface WentSide {
  name: string;
  nbaId: number | null;
  sub: string;
  /** What he scored since; categories won, in a category league. Null before his first game. */
  value: number | null;
}
export interface WentRow {
  key: number;
  /** "Wed", "Dec 20". */
  day: string;
  came: WentSide | null;
  left: WentSide | null;
}
export interface Went {
  points: boolean;
  /** `net`: null where nothing was moved, or nothing of it has been played. */
  bars: { label: string; net: number | null; text: string; now: boolean }[];
  rows: WentRow[];
  came: number;
  left: number;
  net: number;
  tone: Tone;
  /** "3 of the last 5 adds paid off." */
  say: string | null;
}

const played = (side: MoveSide | null): string => (!side || side.games === 0 ? "no game yet" : `${side.games} ${side.games === 1 ? "game" : "games"}`);
const sideOf = (p: MoveOutcomePlayer | null, side: MoveSide | null, value: number | null): WentSide | null => p && { name: p.name ?? "Unknown player", nbaId: p.player_id ?? null, sub: played(side), value: side && side.games > 0 ? value : null };

/** Both sides of a move and what lies between them, over the rest of the matchup it was made in. */
function weigh(m: MoveOutcome, points: boolean) {
  const w = windowOf(m, "matchup") ?? windowOf(m, "day");
  const [add, drop] = [w?.add ?? null, w?.drop ?? null];
  const came = sideOf(m.add, add, points ? (add?.points ?? null) : (w?.edge?.won.length ?? null));
  const left = sideOf(m.drop, drop, points ? (drop?.points ?? null) : (w?.edge?.lost.length ?? null));
  const net = came?.value == null && left?.value == null ? null : (came?.value ?? 0) - (left?.value ?? 0);
  return { came, left, net };
}

/**
 * How the moves Dime made went: who came in against who went out, counted from the day of the move to the end of its
 * matchup, in points or in categories won. `today` is the last night the ledger can have.
 */
export function wentOf(list: Pick<MoveOutcomeList, "format" | "moves">, span: Span, today: string): Went {
  const points = list.format === "points";
  const digits = points ? 1 : 0;
  const step = span === "days" ? 1 : 7;
  const ends = Array.from({ length: BARS }, (_, i) => addDays(today, (i - BARS + 1) * step));
  const since = addDays(ends[0]!, 1 - step);
  const moves = list.moves
    .filter((m) => m.source === "dime" && m.date >= since && m.date <= today)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.move_id - a.move_id))
    .map((m) => ({ m, ...weigh(m, points) }));
  const total = (of: "came" | "left") => moves.reduce((n, x) => n + (x[of]?.value ?? 0), 0);
  const [came, left] = [total("came"), total("left")];
  const net = came - left;
  const told = moves.filter((x) => x.net != null);
  const good = told.filter((x) => x.net! > 0).length;
  return {
    points,
    bars: ends.map((end, i) => {
      const mine = moves.filter((x) => x.m.date <= end && x.m.date > addDays(end, -step));
      const nets = mine.filter((x) => x.net != null).map((x) => x.net!);
      const sum = nets.length ? nets.reduce((a, b) => a + b, 0) : null;
      const now = i === BARS - 1;
      return { label: span === "weeks" ? monthDay(addDays(end, 1 - step)) : now ? "Today" : shortDay(end).split(" ")[0]!, net: sum, text: sum == null ? "–" : signed(sum, digits), now };
    }),
    rows: moves.map(({ m, came: c, left: l }) => ({ key: m.move_id, day: span === "days" ? shortDay(m.date).split(" ")[0]! : monthDay(m.date), came: c, left: l })),
    came,
    left,
    net,
    tone: toneOf(Math.abs(net) < 0.05 ? 0 : net),
    say: told.length ? `${good} of ${told.length} ${told.length === 1 ? "move" : "moves"} paid off so far.` : null,
  };
}

export const WENT_NOTE = "Counted from the day of the move to the end of its matchup. A night's games come in the morning after.";
