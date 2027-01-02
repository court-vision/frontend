/** The Week desk's tray: everything staged, a column a day, and what is said of it. Pure. */
import { isReadOnly, sendBlock, type SendBlock } from "@cv/core/lib/send-block";
import { sportOf } from "@cv/core/lib/sports";
import { addCopy, madeNow } from "@cv/core/lib/week-desk";
import { monthDay, shortName } from "@cv/core/desks/week/format";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { DeskView, MoveRole, WeekDeskData } from "@cv/core/types/week-desk";

/** The tray column of a drop or an add made now when ESPN's today isn't on the week. */
export const NOW_DAY = -1;

export interface TrayMove {
  playerId: number;
  name: string;
  from: number;
  to: number;
  role: MoveRole;
}

export interface SwapTiming {
  /** null: made now. */
  day: number | null;
  label: string;
  delta: number;
}

/** The add / drop staged in a day's column: made now (today's column) or scheduled for that day. */
export interface TraySwap {
  add: { id: number; name: string; team: string; games: string };
  /**
   * Who is dropped; null for an add into an open roster spot. `staged`: a drop
   * staged on its own that the add rides on (it fills the spot he frees), which
   * its × takes back.
   */
  drop: { id: number; name: string; staged?: boolean } | null;
  /** The day it is scheduled for; null: made now. */
  from: number | null;
  /** When it could be made: now, or before one of his later game days, with what each does to the week. */
  timings: SwapTiming[];
  /** When the server makes a scheduled one, in words. */
  timing: string | null;
  /** The box that starts a scheduled one on a full lineup; none when there is nothing to choose. */
  start?: PickupStart | null;
  /** The box that claims him; none when he is free to add. */
  claim?: PickupClaim | null;
}

/** On his day's full lineup he can start over a starter with no game. */
export interface PickupStart {
  /** Who would sit; null: the others only shift to make room. */
  over: string | null;
  /** He joins the bench instead: the box is unticked. */
  bench: boolean;
}

export const startLine = (start: PickupStart): string =>
  start.over ? `Start him over ${shortName(start.over)}, who has no game` : "Start him: the others shift to make room";

/** What ticking it means after his day: ESPN carries a day's lineup into the next ones. Nothing to say when
 *  nobody sits. */
export const startNote = (start: PickupStart): string | null =>
  start.over && !start.bench ? `${shortName(start.over)} then sits until you or auto-lineup start him again` : null;

/** He is on waivers, and the pickup can put in a claim for him. */
export interface PickupClaim {
  /** The day his waivers end. ESPN runs the claims as it begins, so a claim brings him for that day and no other. */
  day: number;
  /** "Thu" */
  dow: string;
  /** The box is ticked: the pickup is for that day, and claims him on the evening before. */
  on: boolean;
}

/**
 * The claim a staged add can put in. Null for a player who isn't on waivers, for one whose waivers end on a day no pickup
 * can be scheduled for, and unless the API says that the league doesn't bid for its claims: a bid is an amount, which nobody
 * was asked for, and an API that doesn't say can't claim yet.
 * `claiming`: the player whose box was ticked.
 */
export function pickupClaim(
  { desk, periods, boards, today_day: today }: Pick<WeekDeskData, "desk" | "periods" | "boards" | "today_day">,
  fa: StreamerPlayer | undefined,
  from: number | null,
  claiming: number | null
): PickupClaim | null {
  const adds = today == null ? null : boards?.[today]?.acquisitions;
  if (fa?.acquisition_status !== "waivers" || adds?.bids !== false) return null;
  const day = desk.source.days.findIndex((d) => d.date === fa.waivers_until);
  const d = desk.source.days[day];
  if (d?.kind !== "future" || periods[day] == null) return null;
  return { day, dow: d.dow, on: claiming === fa.player_id && from === day };
}

export const CLAIM_LINE = "Claim him off waivers";

/** What the box means, ticked or not. */
export const claimNote = ({ dow, on }: PickupClaim): string =>
  on ? "Win him and your team goes to the back of the waiver order" : `He's on waivers until ${dow}: a team that claims him gets him first`;

/** When a pickup's claim goes in, from when the pickup would be made. */
const claimTiming = (timing: string | null, { day, dow }: PickupClaim): string =>
  `${day > 0 && timing?.startsWith("Made ") ? timing.replace("Made ", "Claimed ") : "Claimed the evening before"}; ESPN runs claims early ${dow}`;

/** A day's column in the tray. */
export interface TrayDay {
  day: number;
  /** "Thu" */
  dow: string;
  /** "11/12" */
  date: string;
  moves: TrayMove[];
  /** Players dropped on their own, made now (today's column). */
  drops: Array<{ id: number; name: string }>;
  /** When those drops count, in words, once today's first tip has passed (they play out today). */
  dropsTiming?: string | null;
  swap: TraySwap | null;
  /** What this day's moves add to the week; null: nobody worked it out as they stand. */
  delta: number | null;
  /** Why ESPN would refuse them as they stand: the day can't be confirmed. */
  problems: string[];
  /** Why the last send of this day failed. */
  error: string | null;
}

// ---- from the desk's answer ----

/** A part of the tray that is made: the rest is still going. */
export type Made = { day: number } | { drop: number } | { add: true };
export const madeKey = (m: Made): string => ("day" in m ? `day:${m.day}` : "drop" in m ? `drop:${m.drop}` : "add");

/** What the last send left: the parts of the tray it made, and why the others weren't. */
export interface TrayLeft {
  made: ReadonlySet<string>;
  /** By column, and by the player dropped. */
  dayErrors: Readonly<Record<number, string>>;
  dropErrors: Readonly<Record<number, string>>;
  /** Of an add made now, and of one scheduled. */
  addError: string | null;
  scheduleError: string | null;
}

/** The columns still in the tray. */
export function trayColumns({ tray, source, addsFrom }: DeskView, agents: ReadonlyMap<number, StreamerPlayer>, left: TrayLeft, claim: PickupClaim | null = null): TrayDay[] {
  const { weekly } = sportOf(source.sport);
  return tray.flatMap((c) => {
    const day = c.day ?? NOW_DAY;
    const d = source.days[day];
    // What a send has made is out of the tray.
    const add = c.add && !left.made.has(madeKey({ add: true })) ? c.add : null;
    const moves = left.made.has(madeKey({ day })) ? [] : c.moves;
    const drops = c.drops.filter((x) => !left.made.has(madeKey({ drop: x.id })));
    const swap = add ? addCopy(add, source.days, addsFrom, agents.get(add.player.id)) : null;
    if (!add && !moves.length && !drops.length) return [];
    const failed = drops.map((x) => left.dropErrors[x.id]).find(Boolean) ?? null;
    return [
      {
        day,
        dow: d?.dow ?? "Now",
        date: d && !weekly ? monthDay(d.date) : "",
        moves: moves.map((m) => ({ playerId: m.player.id, name: m.player.name, from: m.from, to: m.to, role: m.role })),
        drops,
        dropsTiming: drops.length ? madeNow(source.days, addsFrom) : null,
        swap: swap && { ...swap, claim, timing: claim?.on ? claimTiming(swap.timing, claim) : swap.timing },
        delta: c.gain,
        problems: c.problems,
        // Why a drop failed says more than the days waiting on it.
        error: failed ?? left.dayErrors[day] ?? (add ? (add.from != null ? left.scheduleError : left.addError) : null),
      },
    ];
  });
}

/** The columns ESPN would take as they stand. */
export const sendableDays = (days: readonly TrayDay[]): number[] => days.filter((d) => d.problems.length === 0).map((d) => d.day);

/** Why nothing on this team can be sent, whatever is staged, until its user does something about it. */
export const readOnlyBlock = (today: LineupState | null, teamId: number | null): SendBlock | null =>
  today && !today.can_write && isReadOnly(today.write_blocked_reason) ? sendBlock(today.write_blocked_reason, teamId) : null;

/** Why nothing staged can go out now. The server says so once a day's moves are staged; its boards say why. */
export function stagedBlock(data: Pick<WeekDeskData, "desk" | "boards"> | null, teamId: number | null): SendBlock | null {
  if (data?.desk.blocked == null) return null;
  return sendBlock(data.boards?.find((b) => b != null && !b.can_write)?.write_blocked_reason, teamId);
}

// ---- in words ----

const some = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");

const counted = (days: readonly TrayDay[]): string[] => {
  const swap = days.find((d) => d.swap)?.swap ?? null;
  return [
    some(days.reduce((n, d) => n + d.moves.length, 0), "move"),
    some(days.reduce((n, d) => n + d.drops.length, 0), "drop"),
    swap ? (swap.from != null ? "1 pickup" : swap.drop ? "1 add / drop" : "1 add") : "",
  ].filter(Boolean);
};

/** Everything in the tray, counted: "3 moves · 1 drop · 1 add / drop · 2 days". */
export const trayCount = (days: readonly TrayDay[]): string => [...counted(days), some(days.length, "day")].join(" · ");

/** What the tray does, by name where it is one thing: "D. Daniels in, J. Poeltl out". The count of it otherwise. */
export function trayTitle(days: readonly TrayDay[]): string {
  if (days.length !== 1) return trayCount(days);
  const [only] = days;
  const count = counted(days).join(" · ");
  const { moves, drops, swap } = only;
  const parts = (moves.length ? 1 : 0) + drops.length + (swap ? 1 : 0);
  if (parts !== 1) return count;
  if (swap) return `${swap.claim?.on ? "Claim" : "Add"} ${shortName(swap.add.name)}${swap.drop ? `, drop ${shortName(swap.drop.name)}` : ""}`;
  if (drops.length) return `Drop ${shortName(drops[0].name)}`;
  const named = (role: MoveRole) => moves.filter((m) => m.role === role).map((m) => shortName(m.name));
  const [inn, out] = [named("start"), named("bench")];
  if (inn.length > 1 || out.length > 1 || inn.length + out.length === 0) return count;
  return [inn[0] && `${inn[0]} in`, out[0] && `${out[0]} out`].filter(Boolean).join(", ");
}

/** What of the tray ESPN can't take back, as a question with what it means. Null when it is lineup moves alone. */
export function askFirst(days: readonly TrayDay[]): { title: string; say: string; yes: string; leaves: boolean } | null {
  const swap = days.find((d) => d.swap)?.swap ?? null;
  const out = [...days.flatMap((d) => d.drops), ...(swap?.drop ? [swap.drop] : [])].map((p) => shortName(p.name));
  if (!swap && !out.length) return null;
  const many = out.length > 1;
  const who = many ? `${out.slice(0, -1).join(", ")} and ${out[out.length - 1]}` : out[0];
  const claim = swap?.claim?.on ? swap.claim : null;
  const title = [swap && `${claim ? "Claim" : "Add"} ${shortName(swap.add.name)}`, who && `${swap ? "drop" : "Drop"} ${who}`].filter(Boolean).join(" and ");
  const them = many ? "them" : "him";
  // One made for a later day can be called off until then
  const later = swap?.from != null && out.length === (swap.drop ? 1 : 0);
  return {
    title: `${title}?`,
    say: claim
      ? `${swap!.timing}. You can take it back until then. ${swap!.drop ? `${shortName(swap!.drop.name)} goes only if you win him, and a` : "A"} won claim sends your team to the back of the waiver order.`
      : later
      ? `${swap.timing ?? "Made before that day's games"}. You can cancel it until then.`
      : `${who ? `${who} ${many ? "go" : "goes"} to waivers on ESPN, where another team can claim ${them}. ` : ""}This can't be undone.`,
    yes: claim && later ? "Claim him" : later ? "Schedule it" : swap ? (who ? "Add and drop" : "Add him") : `Drop ${them}`,
    leaves: out.length > 0 && !later,
  };
}
