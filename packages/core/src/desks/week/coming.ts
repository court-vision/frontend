/**
 * What a press stages, for the tray to show before the server's answer is in. The answer has the last word: this only says
 * who goes where, and what the week's last answer already said that brings. Pure.
 */
import { madeNow, yourPlayers } from "@cv/core/lib/week-desk";
import { monthDay } from "@cv/core/desks/week/format";
import { NOW_DAY, type TrayDay, type TrayMove } from "@cv/core/desks/week/tray";
import { sportOf } from "@cv/core/lib/sports";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { MoveRole, WeekAct, WeekDeskData } from "@cv/core/types/week-desk";

type Week = Pick<WeekDeskData, "desk" | "boards" | "today_day">;
type Agents = ReadonlyMap<number, StreamerPlayer>;

export interface WithComing {
  days: readonly TrayDay[];
  /** What the presses on their way add to the week; null where that is for the server to say. */
  gain: number | null;
}

const RANK: Record<MoveRole, number> = { start: 0, shift: 1, bench: 2 };
/** A day's moves as the server lists them: by what they do, then as the lineup has the players. So nothing changes places when the answer is in. */
function inOrder(moves: TrayMove[], day: number, { boards }: Week): TrayMove[] {
  const at = new Map(boards?.[day]?.players.map((p, i) => [p.player_id, i]));
  return moves.sort((a, b) => RANK[a.role] - RANK[b.role] || (at.get(a.playerId) ?? 0) - (at.get(b.playerId) ?? 0));
}

/** The column a press opens, where all of it is known: lineup moves, a drop, or an add. Null for any other press. */
function columnOf(act: WeekAct, week: Week, agents: Agents): TrayDay | null {
  const { desk, today_day } = week;
  const { source, grid, addsFrom } = desk;
  const names = new Map(yourPlayers(source).map((p) => [p.id, p.name]));
  const column = (day: number, over: Partial<TrayDay>): TrayDay => {
    const d = source.days[day];
    return { day, dow: d?.dow ?? "Now", date: d && !sportOf(source.sport).weekly ? monthDay(d.date) : "", moves: [], drops: [], swap: null, delta: null, problems: [], error: null, ...over };
  };
  const made = madeNow(source.days, addsFrom);

  if (act.do === "move") {
    const { slots, seats } = grid.lineups;
    const group = new Map(slots.map((s) => [s.slotId, s.group]));
    const role = (from: number, to: number): MoveRole => (group.get(to) === "bench" ? "bench" : group.get(from) === "bench" && group.get(to) === "active" ? "start" : "shift");
    const moves = act.moves.flatMap(([playerId, to]) => {
      const from = slots[(seats[act.day] ?? []).findIndex((s) => s?.playerId === playerId)]?.slotId;
      const name = names.get(playerId);
      return from == null || from === to || !name ? [] : [{ playerId, name, from, to, role: role(from, to) }];
    });
    if (!moves.length || moves.length < act.moves.length) return null;
    const same = Object.values(desk.moves[act.day] ?? {}).flat().find((t) => JSON.stringify(t.moves) === JSON.stringify(act.moves));
    return column(act.day, { moves: inOrder(moves, act.day, week), delta: same?.gain ?? null });
  }
  if (act.do === "drop") {
    const name = names.get(act.player);
    return name ? column(today_day ?? NOW_DAY, { drops: [{ id: act.player, name }], dropsTiming: made, delta: desk.roster.find((m) => m.id === act.player)?.dropGain ?? null }) : null;
  }
  if (act.do === "add" && act.pick) {
    const { player, drop = null, from = null } = act.pick;
    const fa = agents.get(player);
    const leaves = drop != null ? names.get(drop) : undefined;
    if (!fa || (drop != null && !leaves)) return null;
    const swap = { add: { id: player, name: fa.name, team: fa.team, games: "" }, drop: drop != null && leaves ? { id: drop, name: leaves } : null, from, timings: [], timing: from == null ? made : null };
    return column(from ?? today_day ?? NOW_DAY, { swap });
  }
  return null;
}

const playersIn = ({ moves, drops, swap }: TrayDay): number[] => [...moves.map((m) => m.playerId), ...drops.map((d) => d.id), ...(swap ? [swap.add.id, ...(swap.drop ? [swap.drop.id] : [])] : [])];

/**
 * The tray's columns with the presses in them that aren't answered yet. One on somebody who is in that day's column
 * already is left out: either the answer is here, or it changes what was staged, and how is for the server to say.
 */
export function withComing(days: readonly TrayDay[], acts: readonly WeekAct[], week: Week | null, agents: Agents): WithComing {
  let out = days;
  let gain: number | null = 0;
  for (const act of week ? acts : []) {
    const col = columnOf(act, week!, agents);
    if (!col || (col.swap && out.some((d) => d.swap))) continue;
    const there = out.find((d) => d.day === col.day);
    const known = new Set((act.do === "move" ? (there ? [there] : []) : out).flatMap(playersIn));
    if (playersIn(col).some((id) => known.has(id))) continue;
    gain = gain == null || col.delta == null ? null : gain + col.delta;
    out = there
      ? out.map((d) => (d === there ? { ...d, moves: inOrder([...d.moves, ...col.moves], d.day, week!), drops: [...d.drops, ...col.drops], dropsTiming: d.dropsTiming ?? col.dropsTiming, swap: d.swap ?? col.swap, delta: null } : d))
      : [...out, col].sort((a, b) => a.day - b.day);
  }
  return { days: out, gain };
}
