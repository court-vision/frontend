/**
 * The terminal's writes, with no React in them: how a write command's line splits into players,
 * flags and macros, and what a lineup command (`swap`, `start`, `bench`) moves on a day's board.
 * Sending, and the y/N before it, are the pane's; the rules an add or a drop must pass are the
 * Week desk's own (`drops.ts`).
 */
import {
  BENCH_SLOT_ID,
  IR_SLOT_ID,
  diff,
  eligibleTargets,
  isActiveSlot,
  isInjured,
  occupants,
  playerIndex,
  slotCapacity,
  slotName,
  stage,
  validateStaged,
  type Staged,
} from "@/lib/lineup-editor";
import type { LineupMove, LineupState } from "@/types/lineup-editor";
import { fold, matchPlayers, parseMacro, type Macro, type ShellPlayer } from "@/lib/terminal";

// ---------------------------------------------------------------------------
// A write command's line
// ---------------------------------------------------------------------------

export interface WriteFlags {
  /** `-y` / `--yes`: send without asking. */
  yes: boolean;
  /** `--dry`: say what it would do, send nothing. */
  dry: boolean;
}

/** One thing named on the line: a macro, a quoted name, or a run of words a name (or two) is in. */
export type Segment = { kind: "macro"; macro: Macro } | { kind: "words"; words: string[] };

export interface WriteLine {
  flags: WriteFlags;
  /** Unknown flags and macros, for an error. */
  unknown: string[];
  /** What it names before `drop` (all of it, for a command with no `drop`). */
  main: Segment[];
  /** `add X drop Y`: what it names after `drop`; null when there is no `drop`. */
  drop: Segment[] | null;
}

/**
 * A write command's words (the shell's, quotes already taken off): flags out, macros apart, a
 * quoted name kept whole, and the rest in runs. `dropWord` splits `add X drop Y`.
 */
export function parseWriteLine(words: readonly string[], dropWord = false): WriteLine {
  const flags: WriteFlags = { yes: false, dry: false };
  const unknown: string[] = [];
  const main: Segment[] = [];
  let drop: Segment[] | null = null;
  let into = main;
  const push = (word: string) => {
    const last = into[into.length - 1];
    if (last && last.kind === "words" && !/\s/.test(word) && !last.words.some((w) => /\s/.test(w))) last.words.push(word);
    else into.push({ kind: "words", words: [word] });
  };
  for (const w of words) {
    if (w === "-y" || w === "--yes") flags.yes = true;
    else if (w === "--dry") flags.dry = true;
    else if (w.startsWith("-") && w.length > 1) unknown.push(w);
    else if (dropWord && drop == null && fold(w) === "drop") {
      drop = [];
      into = drop;
    } else if (w.startsWith("@")) {
      const macro = parseMacro(w);
      if (macro) into.push({ kind: "macro", macro });
      else unknown.push(w);
    } else push(w);
  }
  return { flags, unknown, main, drop };
}

/** One player a name (or a macro) named, or why it named none. */
export type Named = { player: ShellPlayer } | { error: string; many?: ShellPlayer[] };

/** The player a name names in `pool`: the same name, or the only match. */
export function nameOne(pool: readonly ShellPlayer[], q: string, whose: string): Named {
  const hits = matchPlayers(pool, q);
  if (!hits.length) return { error: `no ${whose} named "${q}"` };
  if (hits.length === 1 || fold(hits[0].name) === fold(q.trim())) return { player: hits[0] };
  return { error: `"${q}" could be ${hits.length} players: ⇥ picks one`, many: hits };
}

/**
 * A run of words as `count` players of `pool`. One player is the run's words as one name; two are
 * the one way to split the run so each side names one player ("josh giddey cade cunningham",
 * "maxey white"), the split where both are whole names winning a tie.
 */
export function splitNames(words: readonly string[], pool: readonly ShellPlayer[], count: 1 | 2, whose: string): { players: ShellPlayer[] } | { error: string; many?: ShellPlayer[] } {
  if (count === 1) {
    const one = nameOne(pool, words.join(" "), whose);
    return "player" in one ? { players: [one.player] } : one;
  }
  if (words.length < 2) return { error: "name two players" };
  const fits: Array<{ players: ShellPlayer[]; whole: number }> = [];
  // A split where one side names one player and the other could be several says which name to finish.
  let unsure: { error: string; many?: ShellPlayer[] } | null = null;
  for (let k = 1; k < words.length; k++) {
    const left = words.slice(0, k).join(" ");
    const right = words.slice(k).join(" ");
    const a = nameOne(pool, left, whose);
    const b = nameOne(pool, right, whose);
    if ("player" in a !== "player" in b) {
      const miss = "player" in a ? b : a;
      if ("many" in miss && miss.many && !unsure) unsure = miss;
    }
    if (!("player" in a) || !("player" in b) || a.player === b.player) continue;
    const whole = (fold(a.player.name) === fold(left) ? 1 : 0) + (fold(b.player.name) === fold(right) ? 1 : 0);
    fits.push({ players: [a.player, b.player], whole });
  }
  if (!fits.length) return unsure ?? { error: `couldn't find two players in "${words.join(" ")}"` };
  const best = Math.max(...fits.map((f) => f.whole));
  const top = fits.filter((f) => f.whole === best);
  if (top.length > 1) return { error: `"${words.join(" ")}" splits more than one way: put each name in quotes` };
  return { players: top[0].players };
}

// ---------------------------------------------------------------------------
// Lineup commands on one day's board
// ---------------------------------------------------------------------------

/** What a lineup command moves on the day: the staging and the moves it sends, or why it can't. */
export type LineupPlan = { staged: Staged; moves: LineupMove[] } | { error: string };

function checked(board: LineupState, staged: Staged): LineupPlan {
  const errors = validateStaged(board, staged);
  if (errors.length) return { error: errors[0].message };
  const moves = diff(board, staged);
  return moves.length ? { staged, moves } : { error: "nothing to change" };
}

const moveKey = (m: LineupMove) => `${m.player_id}:${m.from_slot_id}:${m.to_slot_id}`;

/** The same moves, in any order: a send checks the board still gives what the plan printed. */
export function sameMoves(a: LineupMove[], b: LineupMove[]): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(moveKey));
  return b.every((m) => keys.has(moveKey(m)));
}

const notOn = (name: string) => ({ error: `${name} isn't on that day's roster` });

/** `swap a b`: each takes the other's spot. */
export function planSwap(board: LineupState, a: Pick<ShellPlayer, "name" | "espnId">, b: Pick<ShellPlayer, "name" | "espnId">): LineupPlan {
  const byId = playerIndex(board);
  const pa = a.espnId != null ? byId.get(a.espnId) : undefined;
  const pb = b.espnId != null ? byId.get(b.espnId) : undefined;
  if (!pa) return notOn(a.name);
  if (!pb) return notOn(b.name);
  if (pa.player_id === pb.player_id) return { error: "name two different players" };
  if (pa.lineup_slot_id === pb.lineup_slot_id) {
    return { error: `${pa.name} and ${pb.name} are both at ${slotName(pa.lineup_slot_id)}: nothing to swap` };
  }
  return checked(board, { [pa.player_id]: pb.lineup_slot_id, [pb.player_id]: pa.lineup_slot_id });
}

/** `bench p`: to the bench. */
export function planBench(board: LineupState, p: Pick<ShellPlayer, "name" | "espnId">): LineupPlan {
  const lp = p.espnId != null ? playerIndex(board).get(p.espnId) : undefined;
  if (!lp) return notOn(p.name);
  if (lp.lineup_slot_id === BENCH_SLOT_ID) return { error: `${lp.name} is on the bench already` };
  return checked(board, { [lp.player_id]: BENCH_SLOT_ID });
}

/**
 * `start p`: into the first open spot he can play (PG before G before UT), or else in place of a
 * starter with no game that day. A starter who plays stays: that's a `swap` to choose.
 */
export function planStart(board: LineupState, p: Pick<ShellPlayer, "name" | "espnId">): LineupPlan {
  const lp = p.espnId != null ? playerIndex(board).get(p.espnId) : undefined;
  if (!lp) return notOn(p.name);
  if (isActiveSlot(lp.lineup_slot_id)) return { error: `${lp.name} starts at ${slotName(lp.lineup_slot_id)} already` };
  if (lp.locked) return { error: `${lp.name} is locked${lp.game_started ? " (game started)" : ""}` };
  const targets = eligibleTargets(board, {}, lp.player_id).filter(isActiveSlot);
  // Each candidate is checked as ESPN would (a full roster can't take an IR player into an open
  // spot, say); one that fails gives way to the next, and the first reason is kept for the end.
  const refusals: string[] = [];
  const tryPlan = (staged: Staged): LineupPlan | null => {
    const plan = checked(board, staged);
    if ("error" in plan) {
      refusals.push(plan.error);
      return null;
    }
    return plan;
  };
  for (const slot of targets) {
    if (occupants(board, {}, slot).length >= slotCapacity(board, slot)) continue;
    const plan = tryPlan(stage(board, {}, lp.player_id, slot));
    if (plan) return plan;
  }
  // A full slot: a starter there with no game, or ruled out of it, makes way (and takes his spot).
  for (const slot of targets) {
    for (const o of occupants(board, {}, slot)) {
      const idle = !o.locked && (!o.has_game_today || (o.injury_status ?? "").toUpperCase() === "OUT");
      if (!idle || (lp.lineup_slot_id === IR_SLOT_ID && !isInjured(o))) continue;
      const plan = tryPlan({ [lp.player_id]: slot, [o.player_id]: lp.lineup_slot_id });
      if (plan) return plan;
    }
  }
  if (refusals.length) return { error: refusals[0] };
  const last = lp.name.split(" ").slice(-1)[0]?.toLowerCase() ?? "";
  return { error: `no open spot ${lp.name} can play, and every starter there plays tonight: swap ${last} <starter>` };
}
