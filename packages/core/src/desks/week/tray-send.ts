/**
 * Sending the Week desk's tray: today's drops first, one ESPN call each, then the add with the drop
 * it rides on, then the lineups in day order (`sendLineupDays`).
 *
 * Each call after a roster change is pinned to today's board read again: a drop moves the roster
 * version the next request must match. A refused drop holds back only what needs it: the add riding
 * on it (sent together, they fail together) and a day whose moves need his spot, which the server
 * refuses while he is on the roster. A refused add stops the send, as a refused day does: the lineups
 * confirmed with it stay in the tray for a retry.
 *
 * Everything goes as the desk's last answer had it. What was made is the outcome, for the desk to let
 * go of in one press (`sent`): the tray stays locked from the first write to the last, so nothing is
 * sent twice or discarded under a send.
 */
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@cv/core/lib/api-error";
import { movesLeft } from "@cv/core/lib/week-desk";
import type { LineupState, MoveError } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { WeekDeskData } from "@cv/core/types/week-desk";
import { sendLineupDays } from "@cv/core/desks/week/lineup-send";
import type { LineupWrites, RosterWrites } from "@cv/core/desks/week/useTeamWrites";
import { monthDay, shortName } from "@cv/core/desks/week/format";

/** The tray column of a drop or an add made now when ESPN's today isn't on the week. */
export const NOW_DAY = -1;

/** A part of the tray that is made: the rest is still going. */
export type Made = { day: number } | { drop: number } | { add: true };

export interface TraySendIo {
  lineup: Pick<LineupWrites, "apply" | "refresh" | "settle">;
  roster: Pick<RosterWrites, "transact" | "schedulePickup">;
  freeAgent: (id: number) => StreamerPlayer | undefined;
  /** The column going out now. */
  onSending?: (day: number) => void;
  onMade?: (made: Made) => void;
}

export interface TraySent {
  /** Made, for the desk to let go of. A held day ESPN already had as planned isn't among them. */
  days: number[];
  /** The one the add rode on among them. */
  drops: number[];
  add: boolean;
  /** The add's roster had moved on ESPN, so nothing it was measured on holds: let it go. */
  staleAdd: boolean;
  /** Every write this set out to make was made. */
  clean: boolean;
  /** The lineups ESPN has now, by name ("Thu 11/12"). */
  lineups: string[];
  /** The day whose lineup was refused, by name; the days after it weren't sent. */
  refused: string | null;
  /** Why a column's lineup, a drop or the add wasn't made. */
  dayErrors: Record<number, string>;
  dropErrors: Record<number, string>;
  addError: string | null;
}

const STALE_DROP = "Your roster changed on ESPN: check it, then send again.";

/** Why ESPN's rules refuse a day's moves, when that is why they were refused. */
function refusals(error: unknown): MoveError[] {
  const e = toApiError(error);
  return e.code === ROSTER_MOVE_INVALID ? (e.data as { errors?: MoveError[] } | null)?.errors ?? [] : [];
}

/** The first move's reason, when the server gives one. */
const dayError = (error: unknown): string => refusals(error)[0]?.message ?? userMessage(error);

/** Refused only for want of a place, which a player still to be dropped may be holding. */
function wantsRoom(error: unknown): boolean {
  const why = refusals(error);
  return why.length > 0 && why.every((e) => e.code === "CAPACITY" || e.code === "ROSTER_FULL");
}

function waitsOn(names: string[]): string {
  const who = names.map(shortName);
  return who.length === 1 ? `Waits on ${who[0]}'s drop` : `Waits on the drops of ${who.join(" and ")}`;
}

/** Send the columns ticked in `chosen` (day indexes, `NOW_DAY` for one that isn't on the week). */
export async function sendTray({ desk, boards, today_day: todayDay }: WeekDeskData, chosen: readonly number[], io: TraySendIo): Promise<TraySent> {
  const { choices, source, tray } = desk;
  const columns = tray.map((c) => ({ ...c, day: c.day ?? NOW_DAY })).filter((c) => chosen.includes(c.day));
  const drops = columns.flatMap((c) => c.drops.map((d) => ({ ...d, day: c.day })));
  const adding = columns.find((c) => c.add && !c.add.refusal);
  const out: TraySent = {
    days: [],
    drops: [],
    add: false,
    staleAdd: false,
    clean: false,
    lineups: [],
    refused: null,
    dayErrors: {},
    dropErrors: {},
    addError: null,
  };

  let today = todayDay != null ? boards?.[todayDay] ?? null : null;
  let moved = false;
  const readToday = async () => {
    if (moved && todayDay != null) today = (await io.lineup.refresh(todayDay).catch(() => null)) ?? today;
    moved = false;
  };
  let rosterChanged = false;
  // The drops still to be made: a day that needs one of their spots waits.
  const waiting = new Map(tray.flatMap((c) => [...c.drops, ...(c.add?.rides && c.add.drop ? [c.add.drop] : [])]).map((d) => [d.id, d.name]));

  for (const drop of drops) {
    io.onSending?.(drop.day);
    await readToday();
    if (!today) break;
    const r = await io.roster.transact(null, drop.id, today);
    moved = r.status !== "refused";
    if (r.status !== "ok") {
      out.dropErrors[drop.id] = r.status === "stale" ? STALE_DROP : r.message;
      continue;
    }
    rosterChanged = true;
    waiting.delete(drop.id);
    out.drops.push(drop.id);
    io.onMade?.({ drop: drop.id });
  }
  let made = out.drops.length === drops.length;

  if (adding?.add) {
    const { player, drop, from, rides } = adding.add;
    io.onSending?.(adding.day);
    await readToday();
    const fa = io.freeAgent(player.id);
    const r =
      from != null
        ? { status: fa ? await io.roster.schedulePickup(fa, drop?.id ?? null, from) : ("refused" as const) }
        : today
          ? await io.roster.transact(player.id, drop?.id ?? null, today)
          : ({ status: "refused" } as const);
    if (r.status === "refused") {
      out.addError = "message" in r ? r.message : null;
      return out;
    }
    if (from == null) rosterChanged = true;
    if (r.status === "stale") {
      out.staleAdd = true;
      made = false;
    } else {
      out.add = true;
      if (rides && drop) out.drops.push(drop.id);
      io.onMade?.({ add: true });
      // Only an add that counts today frees the spot today. Scheduled (or made after today's first
      // tip) the drop lands with the add on its day, and he stays on today's roster until then.
      if (rides && drop && from == null && desk.addsFrom == null) waiting.delete(drop.id);
    }
  }

  const steps = columns
    .filter((c) => c.moves.length > 0)
    .map(({ day }) => ({ day, label: `${source.days[day].dow} ${monthDay(source.days[day].date)}` }));
  // After a roster change the boards the desk holds are behind the roster: each day is read again.
  const fresh = new Map<number, LineupState | null>();
  if (rosterChanged) await Promise.all(steps.map(async ({ day }) => fresh.set(day, await io.lineup.refresh(day).catch(() => null))));
  const wrote = new Set<number>();
  const { done, skipped, failed } = await sendLineupDays(steps, {
    board: (day) => fresh.get(day) ?? boards?.[day],
    moves: (day, board) => movesLeft(board, choices.staged[day] ?? {}),
    apply: async (day, board, moves) => {
      const sent = await io.lineup.apply(day, board, moves);
      wrote.add(day);
      return sent;
    },
    refresh: io.lineup.refresh,
    settle: io.lineup.settle,
    // The desk checked the day with every staged drop made: short of a place now, it is one of those it needs.
    skip: (_, error) => waiting.size > 0 && wantsRoom(error),
    onSending: (day) => day != null && io.onSending?.(day),
    onDone: (day) => io.onMade?.({ day }),
  });
  for (const { day } of skipped) out.dayErrors[day] = waitsOn([...waiting.values()]);
  if (failed) out.dayErrors[failed.step.day] = dayError(failed.error);
  // A held day ESPN already had as planned keeps its plan: a day before it still to be sent would
  // carry over it.
  out.days = done.map((s) => s.day).filter((day) => wrote.has(day) || !choices.held.includes(day));
  out.lineups = done.map((s) => s.label);
  out.refused = failed?.step.label ?? null;
  out.clean = made && !failed && skipped.length === 0;
  return out;
}
