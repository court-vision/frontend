/**
 * Pure roster-zone logic: the caller's drafted players in the lineup the board
 * seated them in, what they leave on the bench in words, and which keepers are
 * still to be recorded. Who sits where, what is open and the position caps are
 * the server's answer (`meta.lineup`).
 */
import type { DraftBoardRow, DraftCongestion, DraftKeeperOut, DraftLineup, DraftPick, DraftRosterEntry } from "@cv/core/types/draft";

/**
 * Provider spellings of the same slot. The backend's own map emits `UT`, but
 * other surfaces in this app carry ESPN's `UTIL` and a Yahoo league may too;
 * an unrecognized label would silently drop those seats and understate the
 * roster, so it is normalized rather than trusted.
 */
const SLOT_ALIASES: Record<string, string> = { UTIL: "UT", BN: "BE", BENCH: "BE", IL: "IR", "IL+": "IR" };

export function canonicalSlot(slot: string): string {
  const name = String(slot).trim();
  return SLOT_ALIASES[name.toUpperCase()] ?? name;
}

export interface RosterPlayer {
  player_id: number;
  name: string;
  /** The pick that took him, when the session knows it. */
  overall_pick: number | null;
  keeper: boolean;
}

export interface SeatedRoster {
  slots: { slot: string; player: RosterPlayer | null }[];
  /** Players no slot is left for: the roster is over-full at their positions. */
  overflow: RosterPlayer[];
  /** Picks made since the board last answered, not seated yet. */
  waiting: RosterPlayer[];
}

/**
 * The caller's players (`myRoster`) in the slots the board seated them in. A
 * pick can be ahead of the board by the time it takes to answer: one just made
 * waits, and one just undone leaves its slot open.
 */
export function seatedRoster(lineup: DraftLineup | null | undefined, players: RosterPlayer[]): SeatedRoster {
  const waiting = new Map(players.map((p) => [p.player_id, p]));
  const take = (who: DraftLineup["overflow"][number] | null | undefined): RosterPlayer | null => {
    // A pick with no player behind it goes by its number, as `myRoster` names it
    const id = who?.player_id ?? (who?.pick != null ? -who.pick : null);
    const player = id != null ? (waiting.get(id) ?? null) : null;
    if (player) waiting.delete(player.player_id);
    return player;
  };
  const slots = (lineup?.seats ?? []).map((seat) => ({ slot: seat.slot, player: take(seat.holder) }));
  const overflow = (lineup?.overflow ?? []).flatMap((who) => take(who) ?? []);
  return { slots, overflow, waiting: [...waiting.values()] };
}

/**
 * Rounds a full draft of these slots takes — every seat but IR, which is filled
 * from the roster. Null when the league has not synced a roster, so the caller
 * can fall back to the sport's usual (`draft.rounds`) the way the backend does.
 */
export function draftableSpots(rosterSlots: Record<string, number> | null | undefined): number | null {
  let total = 0;
  for (const [raw, value] of Object.entries(rosterSlots ?? {})) {
    const name = canonicalSlot(raw);
    if (name === "" || name === "IR") continue;
    total += Math.max(0, Math.floor(Number(value) || 0));
  }
  return total > 0 ? total : null;
}

export interface KeeperStatus {
  keeper: DraftKeeperOut;
  /** A pick already holds this player (keeper or otherwise). */
  recorded: boolean;
  /** Why it cannot be recorded yet; null when it can. */
  blocker: string | null;
}

function normalized(name: string | null | undefined): string {
  return (name ?? "").toLowerCase().trim();
}

/** Same identity rule as the backend's duplicate check: strongest shared id wins. */
export function samePlayer(
  a: { player_id?: number | null; espn_player_id?: number | null; name?: string | null },
  pick: Pick<DraftPick, "player_id" | "espn_player_id" | "player_name">
): boolean {
  if (a.player_id != null && pick.player_id != null) return a.player_id === pick.player_id;
  if (a.espn_player_id != null && pick.espn_player_id != null) {
    return a.espn_player_id === pick.espn_player_id;
  }
  const name = normalized(a.name);
  return name !== "" && normalized(pick.player_name) === name;
}

/**
 * Each keeper against the session's picks: recorded already, recordable now
 * (it has a pick number — a round, and a slot to price it), or blocked.
 */
export function keeperStatuses(keepers: DraftKeeperOut[], picks: DraftPick[]): KeeperStatus[] {
  return keepers.map((keeper) => {
    const recorded = picks.some((pick) => samePlayer(keeper, pick));
    let blocker: string | null = null;
    if (!recorded) {
      if (keeper.player_id == null && keeper.espn_player_id == null && !keeper.name) {
        blocker = "no player";
      } else if (keeper.round == null) {
        blocker = "no round";
      } else if (keeper.overall_pick == null) {
        blocker = "set your slot";
      }
    }
    return { keeper, recorded, blocker };
  });
}

/**
 * The caller's players in pick order, each pick joined to its board roster
 * entry. A pick the board has no entry for — a player not in nba.players yet —
 * still shows under the name it was made with, so the roster count is never short.
 */
export function myRoster(roster: DraftRosterEntry[], picks: DraftPick[]): RosterPlayer[] {
  const byId = new Map(roster.map((entry) => [entry.player_id, entry]));
  const mine = picks.filter((p) => p.by_me).sort((a, b) => a.overall_pick - b.overall_pick);
  const placed = new Set<number>();
  const out: RosterPlayer[] = [];
  for (const pick of mine) {
    const entry = pick.player_id != null ? byId.get(pick.player_id) : undefined;
    if (entry) placed.add(entry.player_id);
    out.push({
      player_id: pick.player_id ?? -pick.overall_pick,
      name: entry?.name ?? pick.player_name ?? `Pick ${pick.overall_pick}`,
      overall_pick: pick.overall_pick,
      keeper: pick.source === "keeper",
    });
  }
  // Roster entries with no pick behind them: `mine` ids on the stateless board.
  for (const entry of roster) {
    if (placed.has(entry.player_id)) continue;
    out.push({
      player_id: entry.player_id,
      name: entry.name,
      overall_pick: null,
      keeper: false,
    });
  }
  return out;
}

/** The pick "undo last" removes: the latest one made on the clock, else the latest of any. */
export function lastPick(picks: DraftPick[]): DraftPick | null {
  const latest = (list: DraftPick[]) =>
    list.reduce<DraftPick | null>((best, p) => (best === null || p.overall_pick > best.overall_pick ? p : best), null);
  return latest(picks.filter((p) => p.source !== "keeper")) ?? latest(picks);
}

export interface CongestionSummary {
  label: string;
  title: string;
  tone: "muted" | "normal";
}

/**
 * The roster zone's benched line, from the board's congestion summary. Null
 * when the board carries none (the stateless team board), so the zone simply
 * does not draw it rather than claim a zero it never measured. The two empty
 * states say why nothing could be benched instead of reading as "nothing is".
 */
export function congestionSummary(
  congestion: DraftCongestion | null | undefined
): CongestionSummary | null {
  if (!congestion) return null;
  if (congestion.slots === 0) {
    return {
      label: "no lineup slots known",
      title:
        "This league's starting slots are unknown, so nothing can be benched — sync its settings from Account",
      tone: "muted",
    };
  }
  if (congestion.sample_weeks.length === 0) {
    return {
      label: "no season calendar",
      title: "No season calendar could be read, so nothing was benched",
      tone: "muted",
    };
  }
  const perWeek = Math.round(congestion.benched_per_week);
  const season = Math.round(congestion.benched_season);
  return {
    label: `~${perWeek}/week benched`,
    title:
      `~${season} of starter value would ride the bench over ${congestion.season_weeks} weeks, ` +
      `from your lineup on the game nights of ${weekSpan(congestion.sample_weeks)}; ` +
      `every one of the ${congestion.evaluated} players you can still draft is charged for what he would add`,
    tone: perWeek > 0 ? "normal" : "muted",
  };
}

/**
 * The weeks a number was measured on, as a reader says them: a run is a range
 * ("weeks 1–23", the whole scored season) and anything else is a list.
 */
export function weekSpan(weeks: number[]): string {
  if (weeks.length === 0) return "no weeks";
  if (weeks.length === 1) return `week ${weeks[0]}`;
  const run = weeks.every((week, i) => i === 0 || week === weeks[i - 1] + 1);
  return run && weeks.length > 2
    ? `weeks ${weeks[0]}–${weeks[weeks.length - 1]}`
    : `weeks ${weeks.join(", ")}`;
}

/** The roster entry a board row becomes once drafted by the caller. */
export function rosterEntryOf(row: DraftBoardRow): DraftRosterEntry {
  return {
    player_id: row.player_id,
    name: row.name,
    team: row.team,
    primary_position: row.primary_position,
    positions: row.positions,
    value: row.value,
    value_source: row.value_source,
    injury_status: row.injury_status,
    projected_gp: row.projected_gp,
    categories: row.categories,
    season_value: row.season_value,
    season_games: row.season_value != null ? row.season_games : null,
  };
}
