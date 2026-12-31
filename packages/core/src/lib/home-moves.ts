/**
 * A move on the Home desk as a diff: who comes in, who goes out, and who only changes slot.
 * Built from the move's own fields (its players, its lineup moves, its pickup) and tonight's
 * seats, never from its sentence, which stays for a screen reader and the status line. Pure.
 */
import { localGameTime } from "@cv/core/lib/local-time";
import { gameState, type GameState } from "@cv/core/lib/scout";
import { sportOf, type SportWords } from "@cv/core/lib/sports";
import type { DailyAction } from "@cv/core/types/daily-actions";
import type { GamesOnDateData } from "@cv/core/types/games";
import type { OverviewSeat, TeamOverview } from "@cv/core/types/team-overview";

/** In: joins the roster or the starting lineup. Out: leaves it. Slot: only where he sits changes. */
export type MoveTone = "in" | "out" | "slot";

export interface MoveGame {
  /** "vs MEM", "@ LAL"; null when only the tip is known. */
  opp: string | null;
  /** The tip, ET ("19:30"), and its date where the lineup's doesn't say it. */
  tipEt: string | null;
  tipDate?: string | null;
  state: GameState;
}

export interface MoveRow {
  key: string;
  tone: MoveTone;
  playerId: number;
  /** The NBA id his portrait and his Scout sheet go by; null when it isn't known. */
  nbaId: number | null;
  name: string;
  /** His NBA team. */
  team: string | null;
  /** Tonight's game. Null: he has none. Undefined: not known here. */
  game: MoveGame | null | undefined;
  /** "OUT", "Q", "ruled out". */
  flag: string | null;
  /** "72.5 avg", "24.1 tonight". */
  value: string | null;
  /** The slot he leaves and the one he takes ("BE", "UT", "IR"); null off the roster. */
  from: string | null;
  to: string | null;
}

export interface MoveDiff {
  rows: MoveRow[];
  /** What no row says: the add takes an open seat, the move can't be made as it stands. */
  note: string | null;
}

const TONE_ORDER: Record<MoveTone, number> = { in: 0, out: 1, slot: 2 };

/** An injury status as a row flags it: "OUT", "Q", "DTD". Null for a healthy player. */
export function flagOf(status: string | null | undefined): string | null {
  const raw = (status ?? "").toUpperCase().trim();
  if (!raw || raw === "ACTIVE" || raw === "HEALTHY" || raw === "NORMAL") return null;
  if (raw.startsWith("OUT")) return "OUT";
  if (raw.startsWith("QUES") || raw === "Q") return "Q";
  if (raw.startsWith("DOUBT")) return "D";
  if (raw === "DAY_TO_DAY" || raw === "DTD") return "DTD";
  if (raw.includes("SUSP")) return "SUSP";
  return raw.slice(0, 4);
}

/** Every player on the roster tonight, by his fantasy id: starting seats, the bench and IR. */
export function rosterOf(team: TeamOverview): Map<number, OverviewSeat> {
  const out = new Map<number, OverviewSeat>();
  const t = team.tonight;
  for (const seat of [...(t?.seats ?? []), ...(t?.bench ?? []), ...(t?.ir ?? [])]) {
    if (seat.player_id != null) out.set(seat.player_id, seat);
  }
  return out;
}

/** NBA team → its game on the slate's day, as a row words it. */
export function gamesOf(slate: GamesOnDateData | null | undefined): Map<string, MoveGame> {
  const out = new Map<string, MoveGame>();
  for (const g of slate?.games ?? []) {
    const state = gameState(g.status);
    const tipEt = g.start_time_et ?? null;
    out.set(g.home_team, { opp: `vs ${g.away_team}`, tipEt, state });
    out.set(g.away_team, { opp: `@ ${g.home_team}`, tipEt, state });
  }
  return out;
}

function seatGame(seat: OverviewSeat): MoveGame | null {
  if (seat.mark === "idle" || seat.mark === "empty") return null;
  if (!seat.opponent && !seat.game_time_et && seat.mark !== "live" && seat.mark !== "final") return null;
  return { opp: seat.opponent ?? null, tipEt: seat.game_time_et ?? null, tipDate: seat.game_date, state: seat.mark === "live" || seat.mark === "final" ? seat.mark : "scheduled" };
}

const avgOf = (n: number | null | undefined): string | null => (n != null && Number.isFinite(n) ? `${n.toFixed(1)} avg` : null);

/**
 * The move as rows: who comes in first, then who goes out, then who only changes slot.
 * `games` (the day's slate) places a free agent's game; without it his row has only his tip.
 */
export function moveDiff(action: DailyAction, team: TeamOverview, games?: Map<string, MoveGame> | null): MoveDiff {
  const roster = rosterOf(team);
  const { during } = sportOf(team.sport).words;
  const known = new Map([action.player, action.counterpart].flatMap((p) => (p ? [[p.player_id, p] as const] : [])));

  /** A roster player's row: his seat tonight says his game, the move's own players his team and value. */
  const onRoster = (playerId: number, name: string, tone: MoveTone, from: string | null, to: string | null, flag?: string | null): MoveRow => {
    const seat = roster.get(playerId);
    const p = known.get(playerId);
    return {
      key: `${tone}:${playerId}`,
      tone,
      playerId,
      nbaId: p?.nba_player_id ?? seat?.nba_player_id ?? null,
      name: p?.name ?? seat?.name ?? name,
      team: p?.team ?? seat?.team ?? null,
      game: seat ? seatGame(seat) : undefined,
      flag: flag ?? flagOf(seat?.injury_status ?? p?.injury_status),
      value: avgOf(p?.avg_points),
      from,
      to,
    };
  };

  const rows: MoveRow[] = [];
  let note: string | null = null;
  const pickup = action.transaction?.pickup ?? null;

  if (action.kind === "add" || action.kind === "add_drop") {
    const p = action.player;
    const slated = games?.get(p.team);
    rows.push({
      key: `in:${p.player_id}`,
      tone: "in",
      playerId: p.player_id,
      nbaId: p.nba_player_id ?? pickup?.nba_player_id ?? null,
      name: p.name,
      team: p.team || null,
      // The pickup is one who plays tonight: the slate says against whom, the move itself when
      game: slated ? { ...slated, tipEt: slated.tipEt ?? action.game_time_et ?? null } : action.game_time_et ? { opp: null, tipEt: action.game_time_et, tipDate: action.game_date, state: "scheduled" } : undefined,
      flag: flagOf(p.injury_status),
      value: pickup?.live_day != null ? `${pickup.live_day.toFixed(1)} ${during}` : avgOf(pickup?.avg_points_last_n ?? p.avg_points),
      from: null,
      to: null,
    });
    const drop = action.counterpart;
    if (drop) rows.push(onRoster(drop.player_id, drop.name, "out", drop.lineup_slot ?? roster.get(drop.player_id)?.slot ?? null, null));
    else if (action.kind === "add") note = "into an open roster seat";
  } else if (action.moves?.length) {
    // A scratch is our own ruling, which ESPN's status may not show yet: the title carries its word
    const ruled = action.kind === "scratch" ? `ruled ${/ ruled ([a-z-]+):/i.exec(action.title)?.[1]?.toLowerCase() ?? "out"}` : null;
    for (const m of action.moves) {
      const tone: MoveTone = m.role === "start" ? "in" : m.role === "bench" ? "out" : "slot";
      rows.push(onRoster(m.player_id, m.name, tone, m.from_slot, m.to_slot, ruled && m.player_id === action.counterpart?.player_id ? ruled : undefined));
    }
    if (!rows.some((r) => r.tone === "out") && rows.some((r) => r.tone === "in")) note = "into an empty seat";
  } else {
    // No lineup moves came with it: the move's two players are all there is to show
    const p = action.player;
    const subject: MoveTone = action.kind === "start" || action.kind === "scratch" ? "in" : "slot";
    // An IR move still says where he goes: onto IR, or off it to the bench, where a seat has to open first when the roster is full
    const onIr = action.kind === "ir_in";
    const offIr = action.kind === "ir_out";
    rows.push(onRoster(p.player_id, p.name, subject, p.lineup_slot ?? (offIr ? "IR" : null), onIr ? "IR" : offIr ? "BE" : null));
    const c = action.counterpart;
    if (c) rows.push(onRoster(c.player_id, c.name, "out", c.lineup_slot ?? null, null));
  }
  if (action.blocked_reason === "roster_full") note = "the roster is full, so a seat has to open first";

  // In the order a diff is read, each kind in the order the server gave it
  const ordered = rows.map((r, i) => [r, i] as const).sort((a, b) => TONE_ORDER[a[0].tone] - TONE_ORDER[b[0].tone] || a[1] - b[1]).map(([r]) => r);
  return { rows: ordered, note };
}

/** "BE → UT" for a slot change; "" where the row has no slot to name. */
export function slotChange(row: Pick<MoveRow, "from" | "to">): string {
  if (row.from && row.to) return `${row.from} → ${row.to}`;
  return "";
}

/** Tonight's game as a row says it: "vs MEM 4:00 PM" in the viewer's zone, "@ LAL · live", "no game today". Null when it isn't known. */
export function gameWords(game: MoveGame | null | undefined, words: SportWords, date?: string | null, tz?: string): string | null {
  if (game === undefined) return null;
  if (game === null) return `no game ${words.day.toLowerCase()}`;
  if (game.state !== "scheduled") return [game.opp, game.state].filter(Boolean).join(" · ");
  const tip = localGameTime(game.tipEt, game.tipDate ?? date, { tz, weekday: !!game.tipDate });
  return [game.opp ?? "plays", tip || (game.opp ? "" : words.during)].filter(Boolean).join(" ");
}

/** What stands beside a player's name: his team, his game tonight (unless he is out of it), his flag. */
export function rowFacts(row: MoveRow, words: SportWords, date?: string | null, tz?: string): string[] {
  const sits = row.flag === "OUT" || !!row.flag?.startsWith("ruled");
  return [row.team, sits ? null : gameWords(row.game, words, date, tz), row.flag].filter((x): x is string => !!x);
}

/** What ends a row: the slot change for a lineup move, else what the player is worth. */
export function rowEnd(row: MoveRow): string {
  return slotChange(row) || row.value || "";
}

/** The move in a sentence, for a screen reader: "in Isaiah Joe, out Fred VanVleet". */
export function diffWords(diff: MoveDiff): string {
  const word: Record<MoveTone, string> = { in: "in", out: "out", slot: "moves" };
  return diff.rows.map((r) => `${word[r.tone]} ${r.name}${slotChange(r) ? ` ${r.from} to ${r.to}` : ""}`).join(", ");
}
