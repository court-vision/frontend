/** What is staged, as the app's tray holds it: a stop for each change, which the slide that sends them passes one by one. Pure. */
import { listNames, type PrintedName } from "@cv/core/lib/names";
import { CLAIM_LINE, askFirst, startLine, startNote, type TrayDay, type TrayMove } from "@cv/core/desks/week/tray";
import type { MoveRole } from "@cv/core/types/week-desk";

/** More changes than this, and each day is one stop. */
const MOST = 4;

/** With his name as the cards print it, beside the others of them. */
export interface StopLine extends PrintedName {
  player: number;
  nbaId: number | null;
  /** He comes in, he goes out, or he only sits somewhere else. */
  tone: "in" | "out" | "slot";
  name: string;
  /** Under his name: "vs CLE 6:30P". */
  say: string | null;
  /** What he brings that day, so far or as expected: his points, or in a category league his line in short. */
  worth: string | null;
  /** Where he ends up: "UT", "Add", "Drop". */
  to: string;
}

export interface TrayStop {
  key: string;
  day: number;
  /** All of its day in one: with a stop for each change there would be too many. */
  whole: boolean;
  /** "Tonight", "Thu 11/12". */
  when: string;
  /** What it adds to the week, where that is known of it alone. */
  gain: number | null;
  /** What that is counted in, where it isn't points: "value". */
  unit: string | null;
  /** Who comes in stands first. */
  lines: StopLine[];
  /** What to know before it goes: that a drop can't be undone, when a pickup is made. */
  notes: string[];
  /** Why it can't go, or didn't. */
  wrong: string | null;
}

/** What a stop says of a player on a day, which the tray itself doesn't hold. */
export type AboutPlayer = (player: number, day: number) => Pick<StopLine, "nbaId" | "say" | "worth"> | null;

interface StopWords {
  slotName: (id: number) => string;
  when: (day: TrayDay) => string;
  about: AboutPlayer;
  unit?: string;
}

const TONE = { start: "in", bench: "out", shift: "slot" } as const satisfies Record<MoveRole, string>;
const ORDER = { in: 0, slot: 1, out: 2 };

/** A day's lineup moves, those that hang together in one: each goes where the next one leaves, until a spot is empty or the first one's is filled. */
export function tradesIn(moves: readonly TrayMove[]): TrayMove[][] {
  const left = [...moves];
  const take = (from: number) => {
    const i = left.findIndex((m) => m.from === from);
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  const out: TrayMove[][] = [];
  // Whoever comes in leads: the others move for him
  for (let first = left.find((m) => m.role === "start") ?? left[0]; first; first = left.find((m) => m.role === "start") ?? left[0]) {
    left.splice(left.indexOf(first), 1);
    const chain = [first];
    for (let last = first; last.to !== first.from; ) {
      const next = take(last.to);
      if (!next) break;
      chain.push(next);
      last = next;
    }
    out.push(chain);
  }
  return out;
}

/** The tray's days as the slide passes them: each change by itself, or each day where that would be too many. */
export function trayStops(days: readonly TrayDay[], { slotName, when, about, unit }: StopWords): TrayStop[] {
  type Part = Pick<TrayDay, "moves" | "drops" | "swap">;
  const none: Part = { moves: [], drops: [], swap: null };
  const parts = days.map((d): Part[] => [...tradesIn(d.moves).map((moves) => ({ ...none, moves })), ...d.drops.map((x) => ({ ...none, drops: [x] })), ...(d.swap ? [{ ...none, swap: d.swap }] : [])]);
  const whole = parts.flat().length > MOST;

  const stops = days.flatMap((d, i) =>
    (whole ? [d] : parts[i]!).map(({ moves, drops, swap }, n, all) => {
      const line = (tone: StopLine["tone"], id: number, name: string, to: string, say?: string): Omit<StopLine, keyof PrintedName> => {
        const his = about(id, d.day);
        return { player: id, nbaId: his?.nbaId ?? null, tone, name, say: say ?? his?.say ?? null, worth: say == null ? (his?.worth ?? null) : null, to };
      };
      const lines = [
        ...moves.map((m) => line(TONE[m.role], m.playerId, m.name, slotName(m.to))),
        ...(swap ? [line("in", swap.add.id, swap.add.name, "Add", swap.add.games)] : []),
        ...[...drops, ...(swap?.drop ? [swap.drop] : [])].map((x) => line("out", x.id, x.name, "Drop")),
      ].sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
      const start = swap?.start && !swap.start.bench ? [startLine(swap.start), startNote(swap.start)].filter(Boolean).join(". ") : null;
      return {
        key: whole ? `day-${d.day}` : `${d.day}:${lines.map((l) => l.player).join("-")}`,
        day: d.day,
        whole,
        when: when(d),
        gain: all.length === 1 ? d.delta : null,
        unit: unit ?? null,
        lines,
        notes: [start, swap?.claim?.on ? CLAIM_LINE : null, swap && swap.from == null ? swap.timing : drops.length ? d.dropsTiming : null, askFirst([{ ...d, moves: [], drops, swap }])?.say].filter((x): x is string => !!x),
        wrong: d.error ?? d.problems[0] ?? null,
      };
    })
  );
  // One player can be in several of them
  const names = new Map(stops.flatMap((s) => s.lines.map((l) => [l.player, l.name])));
  const printed = listNames([...names.values()]);
  const byId = new Map([...names.keys()].map((id, i) => [id, printed[i]!]));
  return stops.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, ...byId.get(l.player)! })) }));
}
