/**
 * One spot of a day's lineup as a phone's table has it: who sits there, how his game stands and what he did. Yours comes
 * from the week's grid and the opponent's from the matchup, and both are drawn by the same rows. Pure.
 */
import { pts } from "@cv/core/desks/week/format";
import { gameState, type GameState, type GameTime } from "@cv/core/desks/week/say";
import { listNames, type PrintedName } from "@cv/core/lib/names";
import type { BoxScore } from "@cv/core/lib/sports";
import { placesOf, type Place } from "@cv/core/desks/week/options";
import { movesOf, spotsOf } from "@cv/core/lib/week-desk";
import { ADJUSTED, chanceOf, healthOf, isNamed, ownValue, playSay, startSay } from "@cv/core/lib/week-grid";
import type { DeskView, DuelDay, DuelSideDay, Fighter, MoveTarget, Seat, SlotRowDef, StatLine, WeekGrid } from "@cv/core/types/week-desk";

/** With his name as the table prints it, beside the others of it. */
export interface SpotPlayer extends PrintedName {
  id: number;
  nbaId: number | null;
  name: string;
  team: string;
}

export interface Spot {
  key: string;
  slot: string;
  group: SlotRowDef["group"];
  player: SpotPlayer | null;
  state: GameState;
  /** "vs CLE", "@LAL". */
  opp: string | null;
  /** The clock of a game that is on; the ET wall time, on `date`, of one to come. */
  at: string | null;
  date: string | null;
  /** Of who starts one game in several: how likely he is to start this one. */
  starts: number | null;
  line: StatLine | null;
  /** His points, or before his game what he scores if he plays. */
  points: number | null;
  /** The same as a sum counts it: before his game, at the chance that he plays. */
  counted: number | null;
  /** What he is expected to have once his game is over, until it is. */
  finish: number | null;
  /** The same in a category league, where it is a line. */
  expected: StatLine | null;
  /** He is on the court, as of the last read of his game. */
  onCourt: boolean;
  /** "DTD", on a day still to play. */
  doubt: string | null;
  /** How likely he is to play a game to come, in percent, where that has to be said (`chanceOf`). */
  chance: number | null;
  /** He sits there by a change that isn't sent yet. */
  staged: boolean;
  /** A drop is staged for him. */
  leaving: boolean;
}

const EMPTY = { player: null, state: "none", opp: null, at: null, date: null, starts: null, line: null, points: null, counted: null, finish: null, expected: null, onCourt: false, doubt: null, chance: null, staged: false, leaving: false } as const;

/** "@ LAL" → "@LAL"; "vs CLE" stays: with no room for a column of its own, a home game has to say so. */
const against = (opp: string | null | undefined) => opp?.replace(/^@\s+/, "@") ?? null;
const doubtOf = (injury: string | null, past: boolean) => (!past && healthOf(injury) === "dtd" ? "DTD" : null);

type Bare = Omit<Spot, "player"> & { player: Omit<SpotPlayer, keyof PrintedName> | null };

/** Each with his name as it is printed, all of them together. */
function named(spots: Bare[]): Spot[] {
  const printed = listNames(spots.flatMap((s) => (s.player ? [s.player.name] : [])));
  let i = 0;
  return spots.map((s) => ({ ...s, player: s.player && { ...s.player, ...printed[i++]! } }));
}

function ofSeat({ key, slot, group }: SlotRowDef, seat: Seat | null, past: boolean, date: string | null): Bare {
  if (!seat) return { key, slot, group, ...EMPTY };
  const { player: p, cell, staged, incoming, shifted, outgoing, dropped } = seat;
  return {
    key,
    slot,
    group,
    player: { id: p.id, nbaId: p.nbaId, name: p.name, team: p.team },
    state: cell.state,
    opp: against(cell.opp),
    at: cell.note,
    date: cell.date ?? date,
    starts: cell.starts ?? null,
    line: cell.line ?? null,
    points: ownValue(cell),
    counted: cell.value,
    finish: cell.state === "upcoming" ? ownValue(cell) : null,
    expected: cell.expected ?? null,
    onCourt: cell.onCourt ?? false,
    doubt: doubtOf(p.injury, past),
    chance: cell.state === "upcoming" ? chanceOf(cell, p.injury) : null,
    staged: staged || incoming || !!shifted,
    leaving: !!outgoing || !!dropped,
  };
}

/** Your lineup of a day, spot by spot. Only the day's matchup, `duel`, knows what a game that is on is heading for. */
export function yourSpots({ days, lineups }: Pick<WeekGrid, "days" | "lineups">, day: number, duel?: DuelDay | null): Spot[] {
  const past = days[day]?.kind === "past";
  const heading = new Map(duel?.rows.map((r) => [r.you?.id, r.you]));
  const spots = lineups.slots.map((def, i) => ofSeat(def, lineups.seats[day]?.[i] ?? null, past, days[day]?.date ?? null));
  return named(
    spots.map((s) => {
      const his = heading.get(s.player?.id);
      return { ...s, finish: his?.finishFpts ?? s.finish, expected: his?.game?.expected ?? s.expected };
    })
  );
}

function ofFighter(row: DuelDay["rows"][number], p: Fighter | null, past: boolean, date: string | null): Bare {
  const { key, slot, group } = row;
  if (!p) return { key, slot, group, ...EMPTY };
  const state = gameState(p.game);
  const ahead = state === "upcoming";
  const points = (ahead ? p.game?.ifPlays : null) ?? p.fpts;
  return {
    key,
    slot,
    group,
    player: { id: p.id, nbaId: p.nbaId, name: p.name, team: p.team },
    state,
    opp: against(p.game?.opp),
    at: state === "live" ? (p.game?.clock ?? null) : (p.game?.time ?? null),
    date: p.game?.date ?? date,
    starts: ahead ? (p.game?.starts ?? null) : null,
    line: p.game?.line ?? null,
    points,
    counted: p.fpts,
    finish: ahead ? points : (p.finishFpts ?? null),
    expected: p.game?.expected ?? null,
    onCourt: p.game?.onCourt ?? false,
    doubt: doubtOf(p.injury, past),
    chance: ahead ? chanceOf(p.game, p.injury) : null,
    staged: p.staged || p.incoming || p.shifted,
    leaving: p.outgoing,
  };
}

/** One side of a day's matchup, spot by spot. */
export function sideSpots(day: DuelDay, side: "you" | "opp", date: string | null): Spot[] {
  return named(day.rows.map((r) => ofFighter(r, r[side], day.kind === "past", date)));
}

/** Under his name: "vs CLE", then how it stands ("Q3 5:40", "6:30P", "final"); one of the two alone where there is no more. */
export function spotSay(spot: Spot, gameTime: GameTime): { opp: string; at: string } {
  const { state, opp, at, date, starts } = spot;
  if (state === "none") return { opp: "", at: "No game" };
  if (state === "out") return { opp: opp ?? "", at: "Out" };
  if (state === "dnp") return { opp: opp ?? "", at: "didn't play" };
  if (state === "rests") return { opp: opp ?? "", at: "not starting" };
  if (state === "final") return { opp: opp ?? "", at: "final" };
  if (state === "live") return { opp: opp ?? "", at: at ?? "live" };
  // Who isn't named for it yet: how likely he is says more than its time
  if (starts != null && !isNamed(starts)) return { opp: opp ?? "", at: startSay(starts)! };
  return { opp: opp ?? "", at: at ? gameTime(at, date) : "" };
}

/** In front of his game where there is room for one word of it: "7%" to play it, or "DTD"; null where nothing is in doubt. */
export const doubtSay = ({ state, doubt, chance }: Pick<Spot, "state" | "doubt" | "chance">): string | null => (state !== "upcoming" ? null : chance != null ? `${chance}%` : doubt);

/** What a number ahead of his game is, beside it: "7% to play", or "projected" where he is as good as sure to. */
export const aheadSay = ({ chance }: Pick<Spot, "chance">): string => playSay(chance) ?? "projected";

/** What he has scored, for a column that is read down: "–" while his game is still to start, nothing where there is none. */
export function scoreSay({ player, state, points }: Pick<Spot, "player" | "state" | "points">, print: (n: number | null) => string): string {
  if (!player) return "";
  if (state === "upcoming") return "–";
  return state === "live" || state === "final" || points ? print(points) : "";
}

/** The same in a category league, which has no points to show: his line in short, "28/7/5". */
export function statSay({ player, state, line }: Pick<Spot, "player" | "state" | "line">, { short }: BoxScore): string {
  if (!player) return "";
  if (state === "upcoming") return "–";
  return (line && short?.get(line)) ?? "";
}

/** What he is heading for until his game is over, "proj 44.5", or in a category league (`byStats`) "proj 28/7/5"; null where nobody says. */
export function headingSay({ finish, expected }: Pick<Spot, "finish" | "expected">, { short }: BoxScore, byStats: boolean): string | null {
  if (byStats) return expected && short ? `proj ${short.get(expected)}` : null;
  return finish != null ? `proj ${pts(finish)}` : null;
}

/** What his game counts for in a move, so far or as it is expected, or in a category league his line in short; null where he has none. What the move adds is made of these. */
export function worthSay({ state, counted, line, expected }: Pick<Spot, "state" | "counted" | "line" | "expected">, { short }: BoxScore, byStats: boolean): string | null {
  if (!byStats) return counted != null ? pts(counted) : null;
  const his = state === "upcoming" ? expected : line;
  return (his && short?.get(his)) ?? null;
}

/** A row of the day's table: a spot, and who is in it on either side. */
export interface Versus {
  key: string;
  slot: string;
  group: SlotRowDef["group"];
  /** Null for a spot only they have. */
  you: Spot | null;
  opp: Spot | null;
}

const RANK: Record<SlotRowDef["group"], number> = { active: 0, bench: 1, ir: 1, drop: 1 };

/**
 * Your lineup with theirs beside it, spot against spot. A player of theirs in a spot you don't have comes after yours: at
 * the end of the starters if he starts, else at the end of the table.
 */
export function versus(yours: readonly Spot[], theirs: readonly Spot[]): Versus[] {
  const [opp, mine] = [new Map(theirs.map((s) => [s.key, s])), new Set(yours.map((s) => s.key))];
  const row = ({ key, slot, group }: Spot, you: Spot | null): Versus => ({ key, slot, group, you, opp: opp.get(key) ?? null });
  const rows = [...yours.map((s) => row(s, s)), ...theirs.filter((s) => !mine.has(s.key) && s.player).map((s) => row(s, null))];
  return rows.sort((a, b) => RANK[a.group] - RANK[b.group]);
}

/** How a side's day stands, under its total: "2 to play · adj proj 268.5"; nothing once it is over. */
export function sideSay({ live, toPlay, projected }: Pick<DuelSideDay, "live" | "toPlay" | "projected">, kind: DuelDay["kind"], print: (n: number) => string): string {
  if (kind !== "today") return "";
  const togo = toPlay ? `${toPlay} to play` : live ? `${live} live` : "";
  return [togo, togo && projected != null && `${ADJUSTED} ${print(projected)}`].filter(Boolean).join(" · ");
}

/** Where a player can be let go of on the table: the row, what that would add, and the lineup's two spots it trades. */
export interface Trade {
  place: Place;
  from: string;
  to: string;
}

/** Every row of a day's lineup that would take `player`, by its key. A spare spot that has no row is left out: his options have it. */
export function tradesOf(desk: DeskView, grid: WeekGrid, day: number, player: number): Map<string, Trade> {
  const { slots, seats } = grid.lineups;
  const own = slots[(seats[day] ?? []).findIndex((s) => s?.player.id === player)]?.key;
  const out = new Map<string, Trade>();
  for (const place of placesOf(desk, day, player)) {
    const spots = spotsOf(grid, day, place.mover, place.target);
    const row = spots && (spots.from === own ? spots.to : spots.from);
    if (spots && row && row !== own && !out.has(row) && slots.some((s) => s.key === row)) out.set(row, { place, ...spots });
  }
  return out;
}

/** A swap one tap makes: who comes in, and what it adds. */
export interface Fix {
  target: MoveTarget;
  comesIn: number;
}

const WORTH = 0.05;

/**
 * For each starter's spot that will score nothing (nobody in it, or a player who is out, has no game or doesn't start his), the bench player
 * still to play who would add the most there, by the spot's key. Each of the bench is offered once, where he adds the most:
 * for somebody who is out before one with no game. Nothing on a day that takes no more moves.
 */
export function fixesOf(desk: DeskView, day: number, spots: readonly Spot[], slots: readonly SlotRowDef[]): Map<string, Fix> {
  const bench = new Set(spots.flatMap((s) => (s.group === "bench" && s.player && s.state === "upcoming" ? [s.player.id] : [])));
  const found = spots.flatMap((spot, i) => {
    if (spot.group !== "active" || (spot.player && spot.state !== "out" && spot.state !== "none" && spot.state !== "rests")) return [];
    const into = spot.player
      ? placesOf(desk, day, spot.player.id).flatMap(({ with: other, target }) => (other != null && bench.has(other) ? [{ target, comesIn: other }] : []))
      : [...bench].flatMap((id) => movesOf(desk, day, id).flatMap((target) => (target.slot === slots[i]!.slotId && target.with == null ? [{ target, comesIn: id }] : [])));
    return into.filter(({ target }) => target.gain > WORTH).map((fix) => ({ key: spot.key, first: spot.state === "out" ? 0 : 1, fix }));
  });
  const out = new Map<string, Fix>();
  const taken = new Set<number>();
  // Gains a rounding apart are the same gain
  for (const { key, fix } of found.sort((a, b) => Math.round((b.fix.target.gain - a.fix.target.gain) * 10) || a.first - b.first)) {
    if (out.has(key) || taken.has(fix.comesIn)) continue;
    out.set(key, fix);
    taken.add(fix.comesIn);
  }
  return out;
}
