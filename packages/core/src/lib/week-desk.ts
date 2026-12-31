/**
 * The Week desk's answer, opened for drawing (`packages/core/src/types/week-desk.ts`).
 *
 * Nothing here works out what a lineup, a move or an add is worth: the server did, for the choices it
 * was asked with. This puts the players back where the answer names them by id, finds the move a drag
 * or a menu names among those the answer lists, and says the tray and the lanes in words. Pure.
 */
import { laneReason } from "@cv/core/lib/lanes";
import { sportOf, type Sport } from "@cv/core/lib/sports";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { LineupMove, LineupPlayer, LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type {
  DailyLineups,
  DeskSource,
  DeskTrayDay,
  DeskView,
  GridCell,
  LaneCell,
  MoveTarget,
  Seat,
  SlotRowDef,
  SourcePlayer,
  Staged,
  WeekAdd,
  WeekDay,
  WeekGrid,
  WeekRow,
} from "@cv/core/types/week-desk";

/** Everyone the desk names as yours over the week: on the roster now, joining it later, or gone since. */
export function yourPlayers(source: DeskSource): SourcePlayer[] {
  return [...source.mine, ...(source.arriving ?? []), ...(source.gone?.mine ?? [])];
}

/** Everyone on your roster on a day still to play. */
export function weekRoster(source: DeskSource): SourcePlayer[] {
  return source.arriving?.length ? [...source.mine, ...source.arriving] : source.mine;
}

/** The grid with its players in it. */
export function openGrid(desk: DeskView): WeekGrid {
  const { source, grid, previewed } = desk;
  const yours = new Map(yourPlayers(source).reverse().map((p) => [p.id, p]));
  const coming = new Map(previewed.map((p) => [p.id, p]));
  const who = (id: number, incoming: boolean) => (incoming ? coming.get(id) ?? yours.get(id) : yours.get(id) ?? coming.get(id)) ?? null;
  return {
    ...grid,
    sport: sportOf(source.sport),
    categories: source.format === "categories" ? source.categories ?? [] : null,
    finish: desk.finish ?? null,
    rows: grid.rows.map(({ playerId, ...row }) => ({ ...row, player: playerId == null ? null : who(playerId, row.kind === "incoming") })),
    lineups: {
      ...grid.lineups,
      seats: grid.lineups.seats.map((day) =>
        day.map((seat) => {
          if (!seat) return null;
          const { playerId, ...rest } = seat;
          const player = who(playerId, seat.incoming);
          return player ? { ...rest, player } : null;
        })
      ),
    },
  };
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

const NO_TARGETS: readonly MoveTarget[] = [];

export function movesOf(desk: DeskView, day: number, player: number): readonly MoveTarget[] {
  return desk.moves[day]?.[player] ?? NO_TARGETS;
}

/** One move into each slot he can take: a menu names the slot, and the first player who can trade for it comes back. */
export function movesBySlot(targets: readonly MoveTarget[]): MoveTarget[] {
  const seen = new Set<number>();
  return targets.filter((t) => !seen.has(t.slot) && seen.add(t.slot));
}

/** The move that puts him in `slot`, dropped on `other` (who sits there, if anyone); undefined when ESPN wouldn't take it. */
export function moveOnto(targets: readonly MoveTarget[], slot: number, other: number | undefined): MoveTarget | undefined {
  return targets.find((t) => t.slot === slot && (t.with == null || t.with === other));
}

/** The bench takes anyone with a place to spare on the roster, more than it has rows drawn: the row after its last. */
function nextBenchRow(slots: readonly SlotRowDef[], { bench, slotName }: Sport): SlotRowDef {
  return { key: `${bench}-${slots.filter((s) => s.slotId === bench).length}`, slotId: bench, slot: slotName(bench), group: "bench" };
}

function withBenchRow(lineups: DailyLineups, sport: Sport): DailyLineups {
  const at = lineups.slots.findLastIndex((s) => s.group === "active" || s.group === "bench") + 1;
  const row = <T>(rows: readonly T[], added: T): T[] => [...rows.slice(0, at), added, ...rows.slice(at)];
  return { ...lineups, slots: row(lineups.slots, nextBenchRow(lineups.slots, sport)), seats: lineups.seats.map((day) => row<Seat | null>(day, null)) };
}

/** The two spots a move trades on a day's lineup; null when the lineup drawn has no such pair. */
export function spotsOf(grid: WeekGrid, day: number, player: number, target: MoveTarget): { from: string; to: string } | null {
  const { slots, seats } = grid.lineups;
  const sits = seats[day] ?? [];
  const from = sits.findIndex((seat) => seat?.player.id === player);
  const to = slots.findIndex((def, i) => def.slotId === target.slot && (target.with == null ? !sits[i] : sits[i]?.player.id === target.with));
  if (from < 0) return null;
  if (to < 0 && target.slot === grid.sport.bench && target.with == null) return { from: slots[from].key, to: nextBenchRow(slots, grid.sport).key };
  return to >= 0 ? { from: slots[from].key, to: slots[to].key } : null;
}

/**
 * The lineup with a day's two spots traded, as a phone's drag shows the move under the finger. Only
 * who sits where changes: what the move is worth is on the target, and the drop is asked about.
 * A move made stands the same way until its answer is in.
 */
export function withTrade(grid: WeekGrid, day: number, from: string, to: string): WeekGrid {
  const lineups = to === nextBenchRow(grid.lineups.slots, grid.sport).key ? withBenchRow(grid.lineups, grid.sport) : grid.lineups;
  const { slots, seats } = lineups;
  const a = slots.findIndex((d) => d.key === from);
  const b = slots.findIndex((d) => d.key === to);
  if (a < 0 || b < 0 || !seats[day]) return grid;
  const into = (seat: Seat | null, spot: number): Seat | null => {
    if (!seat) return null;
    const { group } = slots[spot];
    const counts = group === "active" && seat.cell.state !== "none" && seat.cell.state !== "out";
    const cell: GridCell = { ...seat.cell, counts, tag: group === "active" ? null : group === "ir" ? "IR" : seat.cell.state === "none" ? null : "BENCH" };
    return { ...seat, cell, staged: true };
  };
  const next = [...seats[day]];
  [next[a], next[b]] = [into(seats[day][b], a), into(seats[day][a], b)];
  return { ...grid, lineups: { ...lineups, seats: seats.map((d, i) => (i === day ? next : d)) } };
}

/** What is staged on a day, to tell by: once it is another, the answer has the move in it and nothing stands in for it any more. */
export const samePlace = (staged: Staged | undefined) => JSON.stringify(staged ?? {});

/** One of today's moves, as an ask carries it. */
export function rowOf(a: DailyAction): WeekRow {
  return {
    id: a.id,
    kind: a.kind,
    moves: (a.moves ?? []).map((m) => ({ player_id: m.player_id, to_slot_id: m.to_slot_id })),
    transaction: a.transaction ? { pickup: { player_id: a.transaction.pickup.player_id }, drop_player_id: a.transaction.drop_player_id ?? null } : null,
    blocked_reason: a.blocked_reason ?? null,
  };
}

/**
 * What a day's staging still has to change on `board`, for the write. ESPN can hold some of it
 * already: an earlier day's write carries into this one.
 */
export function movesLeft(board: LineupState, staged: Readonly<Staged>): LineupMove[] {
  return board.players.flatMap((p: LineupPlayer) => {
    const to = staged[p.player_id];
    return to == null || to === p.lineup_slot_id ? [] : [{ player_id: p.player_id, from_slot_id: p.lineup_slot_id, to_slot_id: to }];
  });
}

// ---------------------------------------------------------------------------
// Adds
// ---------------------------------------------------------------------------

/**
 * An add as the market or a menu picks it: `drop` null for an open spot, `from` null to make it now. `bench`
 * is the tray's box unticked: left out, he starts over a starter with no game.
 */
export type Pick = Omit<WeekAdd, "took" | "bench"> & { bench?: boolean };

/** The same free agent picked again, with somebody else to drop, keeps his day and his box; a new one is made now. */
export const pickAgain = (pick: Omit<Pick, "from">, last: WeekAdd | null): Pick =>
  last?.player === pick.player ? { ...pick, from: last.from, bench: last.bench } : { ...pick, from: null };

export const addOf = (pick: Pick): WeekAdd => ({ player: pick.player, drop: pick.drop, from: pick.from, bench: pick.bench ?? false, took: null });

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** When a pickup is made, and that nobody gives him a spot when nobody does. */
export const joinsBench = (timing: string | null, benched: boolean): string | null =>
  benched && timing ? `${timing} · he joins your bench` : timing;

/** When a move made now counts, once today's first tip has passed. */
export function madeNow(days: readonly WeekDay[], addsFrom: number | null): string | null {
  return addsFrom == null ? null : `Made now, counts from ${days[addsFrom]?.dow ?? "next week"}: today's games have started`;
}

/** The add in a tray day, as its card reads. */
export function addCopy(add: NonNullable<DeskTrayDay["add"]>, days: readonly WeekDay[], addsFrom: number | null, fa: StreamerPlayer | undefined) {
  const lands = add.lands == null ? null : days[add.lands]?.dow ?? null;
  return {
    add: {
      id: add.player.id,
      name: add.player.name,
      team: fa?.team ?? "",
      games: add.lands == null ? `${plural(add.games, "game")} left` : lands ? `${plural(add.games, "game")} from ${lands}` : "no games left this week",
    },
    drop: add.drop ? { ...add.drop, staged: add.rides || undefined } : null,
    from: add.from,
    timings: add.timings.map((t) => ({ day: t.day, label: t.day == null ? "Now" : days[t.day]?.dow ?? "", delta: t.gain })),
    timing: joinsBench(add.timing ?? (add.from == null ? madeNow(days, addsFrom) : null), add.benched),
    start: add.choice ? { over: add.over?.name ?? null, bench: add.benched } : null,
  };
}

// ---------------------------------------------------------------------------
// Stream lanes
// ---------------------------------------------------------------------------

/** Why a lane's day went the way it did; null for a day with nothing to explain. */
export function laneNote(cell: LaneCell): string | null {
  const { failed, detail } = cell;
  if (!failed) return detail;
  const why = failed.status ?? laneReason(failed.reason);
  return failed.add ? `${failed.add}: ${why ?? "not made"}` : why;
}
