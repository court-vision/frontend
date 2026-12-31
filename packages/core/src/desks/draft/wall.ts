/**
 * The draft as a wall: a column for each seat, a row for each round. Pure, so the app's room, its recap and
 * the small walls of its lobby show the same draft.
 */
import { buildTape, snakeSeat } from "@cv/core/lib/draft-tape";
import type { DraftSession } from "@cv/core/types/draft";

/** So many rounds are on the wall at a time. */
export const WALL_ROUNDS = 3;

export interface WallPlayer {
  /** His NBA id; null for one `nba.players` doesn't know yet. */
  id: number | null;
  name: string;
  position: string | null;
}

export interface WallCell {
  overall: number;
  round: number;
  seat: number;
  mine: boolean;
  state: "made" | "now" | "next";
  player: WallPlayer | null;
}

export interface Wall {
  size: number;
  rounds: number;
  /** The round being drafted; the last one once the draft is over. */
  now: number;
  mySeat: number | null;
  /** By round, and in it by seat. */
  rows: WallCell[][];
}

type WallSession = Pick<
  DraftSession,
  "picks" | "next_overall_pick" | "total_picks" | "league_size" | "my_slot" | "my_next_pick" | "draft_type" | "status" | "rounds"
>;

/** Null for a draft that has no such shape: an auction, or a room that doesn't know its order or its rounds. */
export function wallOf(session: WallSession): Wall | null {
  const { league_size: size, rounds } = session;
  if (session.draft_type !== "snake" || !size || !rounds) return null;
  const tape = new Map(buildTape(session).map((c) => [c.overall, c]));
  const rows: WallCell[][] = Array.from({ length: rounds }, () => []);
  for (let overall = 1; overall <= size * rounds; overall++) {
    const { round, seat } = snakeSeat(overall, size);
    const cell = tape.get(overall);
    const pick = cell?.pick ?? null;
    rows[round - 1]![seat - 1] = {
      overall,
      round,
      seat,
      mine: cell?.mine ?? seat === session.my_slot,
      state: cell?.state ?? "next",
      player: pick ? { id: pick.player_id, name: pick.player_name ?? `Pick ${overall}`, position: pick.position } : null,
    };
  }
  const next = Math.min(session.next_overall_pick, size * rounds);
  return { size, rounds, now: session.status === "active" ? snakeSeat(next, size).round : rounds, mySeat: session.my_slot, rows };
}

/** How many of its rounds the wall has to scroll through: up to the one after the round being drafted, so the newest are its end. */
export const roundsOpen = ({ now, rounds }: Pick<Wall, "now" | "rounds">, whole = false): number =>
  Math.min(rounds, whole ? rounds : Math.max(WALL_ROUNDS, now + 1));

/** The rounds in view from `first`: "Rounds 2 to 4". */
export const roundsSay = (first: number, rounds: number): string => {
  const last = Math.min(rounds, first + WALL_ROUNDS - 1);
  return last > first ? `Rounds ${first} to ${last}` : `Round ${first}`;
};

/** A cell to a screen reader: "Pick 22, seat 2, T. Haliburton, PG". */
export function cellSay(cell: WallCell): string {
  const whose = cell.mine ? "yours" : `seat ${cell.seat}`;
  const what = cell.player ? [cell.player.name, cell.player.position].filter(Boolean).join(", ") : cell.state === "now" ? "being picked" : "open";
  return `Pick ${cell.overall}, ${whose}, ${what}`;
}

/**
 * The draft as it stood once pick `upTo` was in: the picks after it are still to come, whatever is known of them by now.
 * The app shows the other seats' picks one by one with it. Keepers were spent before the draft and stay.
 */
export function sessionAt(session: DraftSession, upTo: number): DraftSession {
  const { league_size: size, total_picks: total, my_slot: seat } = session;
  if (session.draft_type !== "snake" || !size || !total) return session;
  const picks = session.picks.filter((p) => p.overall_pick <= upTo || p.source === "keeper");
  const used = new Set(picks.map((p) => p.overall_pick));
  let next = upTo + 1;
  while (used.has(next)) next++;
  let [mine, until]: [number | null, number] = [null, 0];
  for (let n = next; seat != null && n <= total; n++) {
    if (used.has(n)) continue;
    if (snakeSeat(n, size).seat === seat) {
      mine = n;
      break;
    }
    until++;
  }
  return {
    ...session,
    status: next > total ? session.status : "active",
    picks,
    pick_count: picks.length,
    next_overall_pick: next,
    my_next_pick: mine,
    picks_until_my_turn: mine != null ? until : null,
  };
}
