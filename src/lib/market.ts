/**
 * The week desk's market in the browser: narrowing the list, matching breakout candidates to it, and
 * the day the one-day search asks for. What a free agent adds to the week, and who to give up for him, come
 * from the server (`fantasy::desk::pool` in the features repo).
 */
import type { BreakoutCandidateResp } from "@/types/breakout";
import type { StreamerPlayer } from "@/types/streamer";
import type { WeekDay } from "./week-grid";

/**
 * The day the one-day market searches: the day asked for, but never a day already
 * played or one an add made now no longer reaches. Null once no day of the week is
 * left: after the last day's first tip an add counts from next week, and the search
 * only knows this week's days (the API refuses an index past the last one).
 */
export function oneDayTarget(days: ReadonlyArray<Pick<WeekDay, "index" | "kind">>, asked: number, addFrom: number | null): number | null {
  const first = addFrom ?? days.find((d) => d.kind !== "past")?.index ?? 0;
  const day = Math.max(asked, first);
  return day < days.length ? day : null;
}

export type PositionFilter = "all" | "PG" | "SG" | "SF" | "PF" | "C";

export interface MarketFilters {
  position: PositionFilter;
  b2bOnly: boolean;
  hideInjured: boolean;
  hideWaivers: boolean;
  query: string;
}

export const DEFAULT_FILTERS: MarketFilters = { position: "all", b2bOnly: false, hideInjured: false, hideWaivers: false, query: "" };

export function isInjured(fa: Pick<StreamerPlayer, "injured" | "injury_status">): boolean {
  const s = (fa.injury_status ?? "").toUpperCase();
  return fa.injured || (s !== "" && s !== "ACTIVE" && s !== "HEALTHY");
}

export function matchesFilters(fa: StreamerPlayer, f: MarketFilters): boolean {
  if (f.position !== "all" && !fa.valid_positions.includes(f.position)) return false;
  if (f.b2bOnly && !fa.has_b2b) return false;
  if (f.hideInjured && isInjured(fa)) return false;
  if (f.hideWaivers && fa.acquisition_status === "waivers") return false;
  const q = f.query.trim().toLowerCase();
  if (q && !fa.name.toLowerCase().includes(q) && fa.team.toLowerCase() !== q) return false;
  return true;
}

/** "PG/SG": the primary spots, without the G/F/UT catch-alls. */
export function positionLabel(fa: Pick<StreamerPlayer, "valid_positions">): string {
  const core = fa.valid_positions.filter((p) => ["PG", "SG", "SF", "PF", "C"].includes(p));
  return (core.length ? core : fa.valid_positions.slice(0, 2)).join("/");
}

export interface BreakoutRow {
  candidate: BreakoutCandidateResp;
  /** The beneficiary in your league's free-agent pool, when he is in it. */
  fa: StreamerPlayer | null;
}

/**
 * Breakout candidates against your league's pool. The breakout list is
 * league-blind, so a beneficiary already rostered elsewhere (or beyond the
 * pool searched) comes back with no free agent beside him.
 */
export function joinBreakouts(candidates: BreakoutCandidateResp[], pool: StreamerPlayer[]): BreakoutRow[] {
  const byEspn = new Map(pool.map((f) => [f.player_id, f]));
  const byNba = new Map(pool.filter((f) => f.nba_player_id != null).map((f) => [f.nba_player_id!, f]));
  return candidates.map((candidate) => {
    const b = candidate.beneficiary;
    const fa = byEspn.get(b.player_id) ?? (b.nba_player_id != null ? byNba.get(b.nba_player_id) : undefined) ?? null;
    return { candidate, fa };
  });
}
