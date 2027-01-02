/** What the Week desk says of its lineups and its matchup, in words: the website and the app both print these. Pure. */
import { gainText, lineOf } from "@cv/core/desks/week/categories";
import { oppShort, pts, shortName, whenTime } from "@cv/core/desks/week/format";
import { laneReason } from "@cv/core/lib/lanes";
import type { PickupView } from "@cv/core/lib/pickups";
import { ADJUSTED, isNamed, ownValue, startSay } from "@cv/core/lib/week-grid";
import type { BoxScore, Sport } from "@cv/core/lib/sports";
import type { StreamLane } from "@cv/core/types/stream-lane";
import type { DeskSource, DuelDay, Fighter, GridCell, LaneCell, StatBar, WeekGrid, WeekScorer, WeekSide, WeekSummary } from "@cv/core/types/week-desk";

const joined = (parts: ReadonlyArray<string | null | false | undefined>, by: string) => parts.filter(Boolean).join(by);

/** How a game's start prints (`useGameTime`). */
export type GameTime = (hhmm: string | null | undefined, date?: string | null) => string;

// ---- a day's lineup ----

const IDLE = new Set<GameState>(["none", "out", "dnp", "rests"]);
/** He sits there, and nobody counts on him that day: no game, out, or a pitcher between two starts. */
export const isIdle = ({ state }: { state: GameState }): boolean => IDLE.has(state);

/** The starters of a day: "8 playing · 2 idle", or "9 played" once it is over. */
export function playingText({ days, lineups }: Pick<WeekGrid, "days" | "lineups">, day: number): string {
  const starters = lineups.slots.flatMap((slot, i) => (slot.group === "active" ? [lineups.seats[day]?.[i] ?? null] : []));
  const playing = starters.filter((seat) => seat && !isIdle(seat.cell)).length;
  const idle = starters.length - playing;
  return days[day]?.kind === "past" ? `${playing} played` : `${playing} playing${idle ? ` · ${idle} idle` : ""}`;
}

/** What the slots under the starters are, and what sitting in one means. */
export const GROUP_SAY = {
  bench: { label: "Bench", note: "games here don't count" },
  ir: { label: "IR", note: "doesn't score" },
  drop: { label: "Dropping", note: "leaves the roster: his games stop counting" },
} as const;

/**
 * A seat's number where there is room for one: his points (or the projection) and what stands under them, or why there
 * are none. In a category league, `byStats`, his line in short instead of points.
 */
export type SeatSay = { points: string; under: string; live: boolean } | { points: null; why: string };

export function seatSay(cell: GridCell, box: BoxScore, byStats: boolean = false): SeatSay {
  if (cell.state === "none") return { points: null, why: "no game" };
  if (cell.state === "out") return { points: null, why: "out" };
  if (cell.state === "dnp") return { points: null, why: "didn't play" };
  if (cell.state === "rests") return { points: null, why: "rests" };
  const ahead = cell.state === "upcoming";
  const live = cell.state === "live";
  const brief = cell.line ? box.brief(cell.line) : null;
  if (byStats) {
    const line = lineOf(cell);
    if (!line || !box.short) return { points: null, why: ahead ? "" : live ? "live" : "played" };
    return { points: box.short.get(line), under: ahead ? "proj" : brief ?? box.short.label, live };
  }
  return { points: pts(ownValue(cell)), under: ahead ? "proj" : brief ?? "fpts", live };
}

/** His line in words, for a sport whose box score has no columns: it goes under his name, where whom he played was. */
export function lineSay(cell: GridCell, box: BoxScore): string | null {
  const inWords = box.grid.find((c) => c.words);
  return cell.line && inWords ? inWords.get(cell.line) : null;
}

/** What of the lineup is on today: games live, those still to start, and the next of them. */
export interface Tonight {
  live: number;
  toTip: number;
  /** An ET wall time on `date`. */
  nextTip: string | null;
  date: string | null;
}

export function tonightOf(grid: WeekGrid | null, todayIndex: number | null): Tonight {
  if (!grid || todayIndex == null) return { live: 0, toTip: 0, nextTip: null, date: null };
  const cells = grid.rows.filter((r) => r.player && r.kind !== "incoming").map((r) => r.cells[todayIndex]);
  const on = (c: GridCell) => c.date ?? grid.days[todayIndex]?.date ?? null;
  const ahead = cells.filter((c) => c.state === "upcoming" && c.counts);
  // Soonest first: a lineup's games can be on more than one date.
  const next = ahead.filter((c) => c.note).sort((a, b) => `${on(a)} ${a.note}`.localeCompare(`${on(b)} ${b.note}`))[0];
  return {
    live: cells.filter((c) => c.state === "live" && c.counts).length,
    toTip: ahead.length,
    nextTip: next?.note ?? null,
    date: next ? on(next) : null,
  };
}

// ---- what is made by itself ----

export const PICKUP_TAG: Record<PickupView["status"], string> = {
  pending: "SCHEDULED",
  executed: "ADDED",
  skipped: "SKIPPED",
  failed: "FAILED",
  expired: "EXPIRED",
  cancelled: "CANCELLED",
};

/** What a pickup does to the roster: "for J. Hart", or "into an open spot". A lane without a row of its own is named. */
export const pickupFor = ({ drop, lane }: Pick<PickupView, "drop" | "lane">): string =>
  `${drop ? `for ${shortName(drop.name)}` : "into an open spot"}${lane ? " · stream lane" : ""}`;

/** What became of a lane's day; a projected one says its points instead. */
export const LANE_TAG: Record<LaneCell["state"], string> = {
  made: "ADDED",
  scheduled: "PICKING UP",
  failed: "NOT MADE",
  kept: "KEPT",
  missed: "MISSED",
  projected: "",
};

/** Where a lane stands: "+18.4 projected · 3 adds planned of 4 left · as of Tue 3:05 PM", or why it is paused. A category league's (`byStats`) is "+18.4 value projected". */
export function laneSummary(lane: StreamLane, tz: string, byStats: boolean = false): string {
  if (lane.status === "paused") return `paused: ${laneReason(lane.reason) ?? "paused"}`;
  const proj = lane.projection;
  if (!proj) return "waiting for its first decision";
  // Lanes planned together share the adds left.
  const others = (proj.lanes ?? 1) - 1;
  const shared = others > 0 ? `, shared with ${others} other lane${others === 1 ? "" : "s"}` : "";
  const adds = `${proj.adds} add${proj.adds === 1 ? "" : "s"} planned${proj.adds_left != null ? ` of ${proj.adds_left} left${shared}` : ""}`;
  // One zone label for the line, on its last clock.
  const next = lane.next_decision_at ? ` · next decision ${whenTime(lane.next_decision_at, undefined, { tz, label: true })}` : "";
  return `${gainText(proj.gain, byStats)} projected · ${adds} · as of ${whenTime(proj.as_of, undefined, { tz, label: !next })}${next} · re-planned before each day`;
}

// ---- a day's matchup ----

/** How a player's game stands on a day of the matchup. */
export type GameState = GridCell["state"];

export function gameState(game: Fighter["game"]): GameState {
  if (!game) return "none";
  if (game.out) return "out";
  if (game.status === "live") return "live";
  if (game.status === "final") return game.fpts == null ? "dnp" : "final";
  return game.rests ? "rests" : "upcoming";
}

/**
 * His game in a few words: "Q3 4:12", "final LAL", "@LAL · 6:30P", or its day too where a lineup covers a week of them.
 * Of who may start it, how likely that is until he is named.
 */
export function gameNote(game: Fighter["game"], { weekly }: Pick<Sport, "weekly">, gameTime: GameTime, date?: string): string {
  if (!game) return "no game";
  if (game.status === "live") return game.clock ?? "live";
  if (game.status === "final") return `final ${oppShort(game.opp)}`.trim();
  if (game.rests) return joined([oppShort(game.opp), "not starting"], " · ");
  if (game.starts != null && !isNamed(game.starts)) return joined([oppShort(game.opp), startSay(game.starts)], " · ");
  const dated = weekly && gameState(game) === "upcoming";
  return `${oppShort(game.opp)}${game.time ? `${dated ? " " : " · "}${gameTime(game.time, game.date ?? date)}` : ""}`;
}

/**
 * A side's day: its points (projected for a day ahead), and "adj proj 212.4 · 2 live · 5 to play". A category league's,
 * `byStats`, has no points to project.
 */
export function daySide(side: DuelDay["you"], kind: DuelDay["kind"], byStats: boolean = false): { points: number | null; projected: boolean; facts: string } {
  const facts = joined(
    [
      kind === "today" && !byStats && side.projected != null && `${ADJUSTED} ${pts(side.projected)}`,
      side.live > 0 && `${side.live} live`,
      side.done > 0 && kind === "today" && `${side.done} final`,
      side.toPlay > 0 && `${side.toPlay} to play`,
    ],
    " · "
  );
  return { points: kind === "future" ? side.projected : side.actual, projected: kind === "future", facts: facts || (kind === "past" ? "final" : "") };
}

/** Whose lineup of the day isn't the one that was set, and what that means for its numbers; null when both are. */
export function spotsNote({ spotsAsToday: { you, opp }, kind }: Pick<DuelDay, "spotsAsToday" | "kind">): string | null {
  if (!you && !opp) return null;
  if (kind !== "past") return "The opponent's spots are today's, carried forward as ESPN does unless they set this day themselves.";
  if (you && opp) return "No lineup is on record for this day: both sides sit in today's spots, so stat totals are approximate. Point totals are ESPN's.";
  return `No lineup is on record for ${you ? "your side" : "their side"} this day: it sits in today's spots, so its stat totals are approximate. Point totals are ESPN's.`;
}

// ---- the whole week ----

/** How much of a stat each side has or is headed for, where the league counts only so much of it or asks for a least. */
export interface Quota {
  key: string;
  label: string;
  you: string;
  opp: string;
  /** "of 12", "min 30.0". */
  bound: string;
  /** You are headed past what counts, or short of what is asked. */
  off: boolean;
  title: string;
}

/** What the league limits over the matchup and what it asks for, where it does: a baseball league's starts and innings. */
export function quotasOf({ limit, minimum }: Pick<WeekGrid, "limit" | "minimum">, { figures, quotas, statLabel }: Pick<Sport, "figures" | "quotas" | "statLabel">): Quota[] {
  const write = (stat: string) => figures?.[stat]?.text ?? ((n: number) => String(Math.round(n)));
  const named = (stat: string) => quotas?.[stat] ?? statLabel(stat);
  const out: Quota[] = [];
  if (limit) {
    const { stat, most, used, toCome } = limit;
    const [print, label] = [write(stat), named(stat)];
    const [you, opp] = [used.you + toCome.you, used.opp + toCome.opp];
    out.push({
      key: "limit",
      label,
      you: print(you),
      opp: print(opp),
      bound: `of ${print(most)}`,
      off: Math.round(you) > most,
      title: `${label}: you have ${print(used.you)} and your lineups are headed for ${print(you)}, they have ${print(used.opp)} and are headed for ${print(opp)}. The league counts ${print(most)}: once a day begins with that many, no more of them count.`,
    });
  }
  if (minimum) {
    const { stat, least, soFar, toCome } = minimum;
    const [print, label] = [write(stat), named(stat)];
    const [you, opp] = [soFar.you + toCome.you, soFar.opp + toCome.opp];
    out.push({
      key: "minimum",
      label,
      you: print(you),
      opp: print(opp),
      bound: `min ${print(least)}`,
      off: you < least,
      title: `${label}: you have ${print(soFar.you)} and your lineups are headed for ${print(you)}, they have ${print(soFar.opp)} and are headed for ${print(opp)}. With fewer than ${print(least)}, a side loses the categories that go by them.`,
    });
  }
  return out;
}

/** Under a side's score for the week: "adj proj 1,537.9 · 3 live"; `projected` null once it is over, and in words where it isn't points. */
export function weekSide(side: WeekSide, projected: number | string | null): string {
  const live = side.players.filter((p) => p.live).length;
  const ends = projected == null ? "final" : projected === "" ? null : typeof projected === "string" ? `proj ${projected}` : `${ADJUSTED} ${pts(projected)}`;
  return joined([ends, live > 0 && `${live} live`], " · ");
}

/** What a player had of the week: "3 games · 1 on bench". */
export function scorerFacts(p: WeekScorer): string {
  return (
    joined([p.games > 0 && `${p.games} ${p.games === 1 ? "game" : "games"}`, p.benchGames > 0 && `${p.benchGames} on bench`], " · ") || "no games"
  );
}

/** The matchup's whole week, the choice beside its days. */
export const weekScopeTitle = (byStats: boolean): string =>
  `The week so far: each side's players ${byStats ? "and their stats in the games that counted" : "ranked by the points that counted"} (W)`;

/** What the week's list can't say exactly, and why; null when it can. */
export function weekNote(summary: WeekSummary, source: DeskSource, now: { you: number; opp: number }, dayName: Sport["dayName"]): string | null {
  const cats = source.format === "categories";
  // Points the players add up to that aren't ESPN's score: a day with no lineup on record, or a stat correction.
  const off = (side: WeekSide, espn: number) => !cats && Math.abs(side.counted - espn) >= 0.5;
  const unsure = summary.approximate.flatMap((i) => (source.days[i] ? [dayName(source.days[i])] : []));
  return (
    joined(
      [
        cats && "Your league scores categories, so each player shows his stats. The order goes by ESPN's standard points scoring.",
        unsure.length > 0 && `No lineup is on record for ${unsure.join(", ")}, so who counted ${unsure.length > 1 ? "those days" : "that day"} is approximate.`,
        (off(summary.you, now.you) || off(summary.opp, now.opp)) &&
          `Players' counted points add up to ${pts(summary.you.counted)} and ${pts(summary.opp.counted)}; ESPN's score is ${pts(now.you)} to ${pts(now.opp)}.`,
      ],
      " "
    ) || null
  );
}

// ---- stat by stat ----

/** One side's number in a stat: ".482", "1,040.0", "31"; "—" for a side with none, an ERA before the first out. */
export function barText(bar: StatBar, side: "you" | "opp", { figures }: Pick<Sport, "figures">): string {
  const value = bar[side];
  if (bar.without?.[side]) return "—";
  if (figures?.[bar.key]) return figures[bar.key].text(value);
  if (bar.isRate) return value.toFixed(3).replace(/^0/, "");
  if (bar.headline) return pts(value);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** What a stat is called beside its bar: as the league does, or as the sport writes it ("IP" for outs). */
export const barLabel = (bar: Pick<StatBar, "key" | "label">, { figures }: Pick<Sport, "figures">): string => figures?.[bar.key]?.label ?? bar.label;

/** Your share of a stat's bar, 0 to 1. Where lower is better, the share of the other side's count; half where a side has none. */
export function barShare({ you, opp, lowerIsBetter, without }: StatBar): number {
  const total = you + opp;
  return total <= 0 || without?.you || without?.opp ? 0.5 : (lowerIsBetter ? opp : you) / total;
}
