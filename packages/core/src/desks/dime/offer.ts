import { changeLabel, chipState, startWords } from "@cv/core/lib/ai-proposals";
import { shortDay } from "@cv/core/lib/ai-timeline";
import { localizeProseClocks } from "@cv/core/lib/local-time";
import { getTodayDate } from "@cv/core/lib/nba-date";
import { lastNames, shortName } from "@cv/core/lib/scout";
import { applyLabel, daySpan, doneLabel, holdVerb, isSteering } from "@cv/core/lib/steering";
import type { AiProposalChip, AiProposalMove, AiProposalState } from "@cv/core/types/ai";

export interface OfferPlayer {
  espnId: number;
  nbaId: number | null;
  name: string;
}

/** One player of a move and what becomes of him. */
export interface OfferLine extends OfferPlayer {
  /** ADD, DROP, or the slot he goes to. */
  to: string;
  say: string | null;
  tone: "in" | "out" | "slot";
}

/** A move of Dime's as one bar shows it. */
export interface Offer {
  /** "D. Daniels for J. Hart", and "Daniels for Hart" where that doesn't fit. */
  title: string;
  brief: string;
  /** What its button does: "Add Daniels". */
  door: string;
  /** Whose portrait stands beside it. */
  face: OfferPlayer | null;
  /** "+37.5"; null when the server had none. */
  gain: string | null;
  tone: "up" | "down" | "flat";
  /** When it counts: "today", "Fri 11/20". */
  when: string;
  lines: OfferLine[];
  /** Dime's reason, its clock times in the viewer's zone. */
  why: string;
  state: AiProposalState;
}

const who = (p: NonNullable<AiProposalChip["add"]> | AiProposalMove): OfferPlayer => ({ espnId: p.espn_id, nbaId: p.nba_player_id ?? null, name: p.name });
const ROLE_TONE = { start: "in", bench: "out", shift: "slot" } as const;

const lastName = (name: string) => lastNames([name])[0]!;

/** A lineup's first change: who comes in, or else moves, and for whom. */
function leadOf(chip: AiProposalChip) {
  const [up, down] = (["start", "bench"] as const).map((role) => chip.moves.filter((m) => m.role === role));
  const first = up![0] ?? chip.moves[0];
  const over = up!.length ? down![0] : undefined;
  return first ? { first, over, more: chip.moves.length - (over ? 2 : 1), starts: up!.length } : null;
}

/** Who comes in for whom, and how many more moves there are. */
function titleOf(chip: AiProposalChip, name: (name: string) => string): string {
  if (chip.kind === "lineup") {
    const lead = leadOf(chip);
    if (!lead) return chip.summary;
    const { first, over, more } = lead;
    return `${name(first.name)}${over ? ` for ${name(over.name)}` : ` to ${first.to_slot}`}${more > 0 ? `, ${more} more` : ""}`;
  }
  if (chip.add) return chip.drop ? `${name(chip.add.name)} for ${name(chip.drop.name)}` : `Add ${name(chip.add.name)}`;
  return chip.drop ? `Drop ${name(chip.drop.name)}` : chip.summary;
}

function doorOf(chip: AiProposalChip): string {
  if (chip.add) return `Add ${lastName(chip.add.name)}`;
  if (chip.drop) return `Drop ${lastName(chip.drop.name)}`;
  const lead = leadOf(chip);
  return lead?.starts === 1 ? `Start ${lastName(lead.first.name)}` : "Set lineup";
}

function linesOf(chip: AiProposalChip, tz?: string): OfferLine[] {
  const starts = startWords(chip);
  return [
    ...chip.moves.map((m): OfferLine => ({ ...who(m), to: m.to_slot, say: m.note ? localizeProseClocks(m.note, chip.date, { tz }) : `from ${m.from_slot}`, tone: ROLE_TONE[m.role] })),
    ...(chip.add ? [{ ...who(chip.add), to: "ADD", say: starts ?? chip.add.team ?? null, tone: "in" as const }] : []),
    ...(chip.drop ? [{ ...who(chip.drop), to: "DROP", say: chip.drop.team ?? null, tone: "out" as const }] : []),
  ];
}

export function offerOf(chip: AiProposalChip, now: number = Date.now(), tz?: string): Offer {
  const lines = linesOf(chip, tz);
  const face = lines.find((l) => l.tone === "in") ?? lines[0] ?? null;
  return {
    title: titleOf(chip, shortName),
    brief: titleOf(chip, lastName),
    door: doorOf(chip),
    face: face && { espnId: face.espnId, nbaId: face.nbaId, name: face.name },
    gain: changeLabel(chip),
    tone: chip.change == null || Math.abs(chip.change) < 0.05 ? "flat" : chip.change > 0 ? "up" : "down",
    when: chip.kind === "transaction" || chip.date === getTodayDate(new Date(now)) ? "today" : shortDay(chip.date),
    lines,
    why: localizeProseClocks(chip.reason, chip.date, { tz }),
    state: chipState(chip, now),
  };
}

/** How a move that can't be sent any more, or was never to be, ended. */
export const OFFER_STATE: Record<Exclude<AiProposalState, "proposed">, string> = { sent: "Sent", dismissed: "Dismissed", expired: "Too late", shadow: "Not sent" };

/** A change to what Dime and the automations do, which a button makes at once: it changes nothing on ESPN. */
export interface Steer {
  lines: string[];
  why: string;
  door: string;
  state: AiProposalState;
  done: string;
}

export function steerOf(chip: AiProposalChip, now: number = Date.now()): Steer | null {
  if (!isSteering(chip)) return null;
  const { steer, lane } = chip;
  const lines = [
    ...(steer?.holds ?? []).map((h) => `${holdVerb(h.kind, h.share)} ${shortName(h.player.name)}, ${daySpan(h.starts_on, h.ends_on)}`),
    ...(steer?.clear ?? []).map((h) => `Clear: ${holdVerb(h.kind, h.share)} ${shortName(h.player.name)}`),
    ...(lane ? [`${shortName(lane.holder.name)}'s spot, through ${shortDay(lane.end_date)}`] : []),
  ];
  const state = chipState(chip, now);
  return { lines: lines.length ? lines : [chip.summary], why: localizeProseClocks(chip.reason, chip.date), door: applyLabel(chip), state, done: state === "sent" ? doneLabel(chip) : state === "proposed" ? "" : OFFER_STATE[state] };
}
