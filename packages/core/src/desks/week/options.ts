/**
 * What can be done with one of your players on a day of the week: the website's move menu and the app's tray offer the
 * same things, under the same conditions and in the same words. What a move is worth, and why a drop or a lane is
 * refused, is the server's. Pure.
 */
import type { WeekKind } from "@cv/core/lib/season-weeks";
import type { Sport } from "@cv/core/lib/sports";
import { movesBySlot, movesOf } from "@cv/core/lib/week-desk";
import type { DeskView, LineupMode, MoveTarget, WeekDay, WeekDeskData } from "@cv/core/types/week-desk";
import type { TeamHold } from "@cv/core/types/team-hold";

/** What the desk does for the week on screen. */
export interface OptionsWeek {
  data: WeekDeskData;
  kind: WeekKind;
  /** The lineups on screen: as set on ESPN, or each day's best. */
  mode: LineupMode;
  sport: Sport;
  demo: boolean;
  /** Replacing him on a later day schedules the pickup for that day, rather than making it now. */
  schedules: boolean;
  protectedIds: ReadonlySet<number>;
  holds: readonly TeamHold[];
}

export interface PlayerOptions {
  /** Why nobody moves him that day. */
  blocked: string | null;
  /** One move into each slot he can take. */
  targets: readonly MoveTarget[];
  /** Protected: he can't be replaced, dropped or streamed over. */
  shielded: boolean;
  /** Take a free agent in his place; `from`, the later day it would be made for, or null for now. */
  replace: { from: number | null } | null;
  /** Dropping him now, or why he can't be (`note`). `staged`: he is on his way out, and can be kept. */
  drop: { staged: boolean; note: string | null; gain: number } | null;
  /** A stream lane on his spot, or why there can't be one (`note`). */
  stream: { note: string | null } | null;
  /** He is protected (`on`) or can be. Null where nobody can. */
  protect: { on: boolean } | null;
  /** Dime's pin on him that day. */
  pin: TeamHold | null;
}

/** Adds, drops and lanes are weighed from today on: the week under way's, in a sport whose free agents are known. */
export const dealsIn = (kind: WeekKind, { does }: Sport): boolean => kind === "current" && does.market;

/** Protecting is offered where it can be set: an ESPN team whose moves are sent (the server checks him on its roster). */
export const protectsIn = ({ data: { boards, today_day: today }, kind, sport, demo }: Pick<OptionsWeek, "data" | "kind" | "sport" | "demo">): boolean =>
  dealsIn(kind, sport) && sport.does.moves && (demo || (today != null && !!boards?.[today]));

/**
 * A day a pickup is scheduled for, rather than made now: after today, one ESPN has a number for,
 * and not the day an add made now already lands on (tomorrow, once today's first tip has passed).
 */
export const schedulable = ({ desk, periods }: Pick<WeekDeskData, "desk" | "periods">, day: number): boolean =>
  desk.source.days[day]?.kind === "future" && periods[day] != null && day !== desk.addsFrom;

/** Why nobody moves a player on `day`; null when he can be moved. */
function whyShut({ data: { desk, boards }, kind, mode, sport }: OptionsWeek, day: number, player: number): string | null {
  const span = sport.weekly ? "week" : "day";
  // Another week is an ESPN team's: without a board, that week's lineups couldn't be read.
  if (kind === "current" && !boards?.some((b) => !!b)) return "Lineup changes from here need an ESPN team.";
  if (!desk.grid.lineups.editable[day]) {
    return desk.source.days[day]?.kind === "past"
      ? `That ${span} has been played.`
      : mode === "best"
        ? `This ${span} shows its best lineup. Switch to “As set on ESPN” to move players.`
        : `This ${span}'s ESPN lineup hasn't loaded yet.`;
  }
  // His own game doesn't keep him off IR, a move that counts from tomorrow: the server offers it all the same.
  if (movesOf(desk, day, player).length > 0) return null;
  return boards?.[day]?.players.find((p) => p.player_id === player)?.locked ? "Locked: his game has started." : null;
}

/** What `player` can do on `day`. */
export function playerOptions(week: OptionsWeek, day: number, player: number): PlayerOptions {
  const { data, kind, sport, schedules, protectedIds, holds } = week;
  const { desk } = data;
  const targets = movesBySlot(movesOf(desk, day, player));
  const staged = desk.choices.drops.includes(player);
  // Staged to drop, he has no spot to move from once he's gone: the menu offers the drop back
  // instead. Dropped after today's first tip, he still plays today, so today's moves stay open.
  const blocked = staged && !targets.length ? null : whyShut(week, day, player);
  const deals = dealsIn(kind, sport);
  const facts = desk.roster.find((m) => m.id === player);
  const on = protectedIds.has(player);
  const date = desk.source.days[day]?.date;
  const protects = protectsIn(week);
  return {
    blocked,
    targets: blocked ? [] : targets,
    shielded: protects && on && !staged,
    replace: deals ? { from: schedules && schedulable(data, day) ? day : null } : null,
    drop: deals ? { staged, note: facts?.dropRefusal ?? null, gain: facts?.dropGain ?? 0 } : null,
    stream: deals ? { note: facts?.streamRefusal ?? null } : null,
    protect: protects ? { on } : null,
    pin: holds.find((h) => h.kind === "pin" && h.player.espn_id === player && date != null && h.starts_on <= date && date <= h.ends_on) ?? null,
  };
}

/** Somebody he can trade places with, or a spare spot (`with` null). */
export interface Place {
  /** Where he goes. */
  slot: number;
  with: number | null;
  /** Whose move it is to the server, and the move. */
  mover: number;
  target: MoveTarget;
}

/**
 * Everywhere he can go on `day`, what adds the most first. His own moves name a slot, and one with room to spare
 * names nobody: those who could take his spot are told by their moves.
 */
export function placesOf(desk: DeskView, day: number, player: number): Place[] {
  const own = movesOf(desk, day, player).map((target): Place => ({ slot: target.slot, with: target.with, mover: player, target }));
  const known = new Set(own.map((p) => p.with));
  const onto = Object.entries(desk.moves[day] ?? {}).flatMap(([id, targets]) => {
    const target = known.has(Number(id)) ? undefined : targets.find((t) => t.with === player);
    const goes = target?.moves.find(([who]) => who === player);
    return target && goes ? [{ slot: goes[1], with: Number(id), mover: Number(id), target }] : [];
  });
  return [...own, ...onto].sort((a, b) => b.target.gain - a.target.gain);
}

// ---- in words ----

const dow = (days: readonly WeekDay[], day: number | null) => (day == null ? null : (days[day]?.dow ?? null));

export const OPTION_SAY = {
  moveTo: "Move to · change to your week",
  nowhere: "No open or swappable slot fits him.",
  staged: "Staged to drop · leaves the roster when you send",
  shielded: "Protected: he can't be replaced, dropped or streamed over until you unprotect him.",
  replace: ({ from }: NonNullable<PlayerOptions["replace"]>, days: readonly WeekDay[]) => {
    const later = dow(days, from);
    return later ? `Replace him from ${later} with a free agent` : "Replace with a free agent";
  },
  stream: (days: readonly WeekDay[]) => {
    const last = dow(days, days.length - 1);
    return `Stream this spot${last ? ` through ${last}` : ""}`;
  },
  /** What it does, and what that means. */
  protect: ({ on }: NonNullable<PlayerOptions["protect"]>) => (on ? (["Unprotect him", "droppable again"] as const) : (["Protect him", "never dropped"] as const)),
  unpin: ["Unpin him", "auto-lineup can move him again"],
} as const;
