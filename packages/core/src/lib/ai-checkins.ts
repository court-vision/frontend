/**
 * Dime's check-ins, in words (backend services/ai/checkins.py; the Dime
 * autopilot plan, step 3). A check-in is a turn Dime starts itself on a team it
 * runs on: it reads what the automations will do and logs every call it makes
 * (holds included). On an automation at AI it sends its changes itself within the
 * limits (step 5); anywhere else a change is a review, logged and never sent. The
 * AI desk puts them on the team's timeline (ai-timeline.ts); the user marks each call agree or disagree.
 */
import type {
  AiCheckin,
  AiCheckinEvent,
  AiCheckinKind,
  AiCheckinState,
  AiConversation,
  AiDecisionBlock,
  AiVerdict,
} from "@cv/core/types/ai";

export const KIND_LABEL: Record<AiCheckinKind, string> = {
  morning: "Morning",
  weekly: "Weekly",
  pre_lock: "Pre-lock",
  night: "Night follow-up",
  event: "Event",
  ask: "Your ask",
};

export const STATE_LABEL: Record<AiCheckinState, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
  missed: "Missed",
  skipped: "Skipped",
};

/** Why a check-in didn't run (or didn't finish), in a few words. */
/**
 * Why Dime sat a check-in out: its board held nothing Dime hadn't weighed that day (the backend's QUIET,
 * services/ai/checkins.py). About half of them, so it is said as the ordinary thing it is, not as a "Skipped".
 */
export const QUIET = "nothing_new";

const REASONS: Record<string, string> = {
  [QUIET]: "nothing new to decide",
  window_closed: "its window closed before it could run",
  budget: "this month's check-in budget is used up",
  daily_cap: "the team had its check-ins for the day",
  stale: "it stopped partway (a restart)",
  start_failed: "it couldn't start",
  no_events: "the news it was for went to another check-in",
  // An ask's (backend services/ai/asks.py)
  user: "you cancelled it",
  late: "it was still waiting an hour after its time",
  not_allowed: "Dime no longer runs on this team",
  off: "Dime was switched off",
  AI_TIMEOUT: "it took too long",
  AI_INCOMPLETE: "the answer was cut off",
  AI_BUSY: "the model was busy",
};

export function reasonWords(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return REASONS[reason] ?? reason.replace(/_/g, " ").toLowerCase();
}

/** At most `max` of what a check-in took (oldest first, as it came in), and how many more there are. */
export function eventsShown(c: Pick<AiCheckin, "events">, max = 3): { shown: AiCheckinEvent[]; more: number } {
  const all = c.events ?? [];
  return { shown: all.slice(0, max), more: Math.max(0, all.length - max) };
}

export const AREA_LABEL: Record<AiDecisionBlock["area"], string> = {
  lineup: "Lineup",
  streaming: "Streaming",
  adds_drops: "Adds and drops",
  other: "Other",
};

export const AUTOMATION_LABEL: Record<AiDecisionBlock["automation"], string | null> = {
  auto_lineup: "auto-lineup's fill",
  stream_lane: "a stream lane",
  scheduled_pickup: "a scheduled pickup",
  none: null,
};

/** The decision's kicker: "Lineup · auto-lineup's fill", or just the area for a move no automation makes. */
export function decisionKicker(d: Pick<AiDecisionBlock, "area" | "automation">): string {
  const whose = AUTOMATION_LABEL[d.automation];
  return whose ? `${AREA_LABEL[d.area]} · ${whose}` : AREA_LABEL[d.area];
}

type Part = AiConversation["history"][number]["parts"][number];

function isDecision(p: Part, decisionId: number): p is Extract<Part, { kind: "block" }> {
  return p.kind === "block" && p.block.type === "decision" && (p.block as AiDecisionBlock).decision_id === decisionId;
}

/** One decision's verdict in a conversation: null unrated, undefined when the call isn't there. */
export function verdictOf(c: AiConversation, decisionId: number): AiVerdict | null | undefined {
  for (const t of c.history) {
    for (const p of t.parts) {
      if (isDecision(p, decisionId)) return (p.block as AiDecisionBlock).verdict ?? null;
    }
  }
  return undefined;
}

/**
 * The verdict saves in flight. A save that fails puts its call back only while it is still the
 * newest save on that call, so Agree then Disagree, with Agree failing last, keeps Disagree. When
 * the last save ends, the stored conversation is read again to settle what was kept.
 */
export class VerdictSaves {
  private newest = new Map<number, number>();
  private count = 0;
  private inFlight = 0;

  /** A save on `decisionId` starts: its number, for `isNewest`. */
  start(decisionId: number): number {
    this.count += 1;
    this.inFlight += 1;
    this.newest.set(decisionId, this.count);
    return this.count;
  }

  isNewest(decisionId: number, save: number): boolean {
    return this.newest.get(decisionId) === save;
  }

  /** A save ended, saved or not: true once none is left in flight. */
  settle(): boolean {
    this.inFlight = Math.max(0, this.inFlight - 1);
    if (this.inFlight === 0) this.newest.clear();
    return this.inFlight === 0;
  }
}

/** The conversation with one decision's verdict set, every other part as it was. */
export function withVerdict(c: AiConversation, decisionId: number, verdict: AiVerdict | null): AiConversation {
  return {
    ...c,
    history: c.history.map((t) => ({
      ...t,
      parts: t.parts.map((p) => (isDecision(p, decisionId) ? { ...p, block: { ...p.block, verdict } } : p)),
    })),
  };
}
