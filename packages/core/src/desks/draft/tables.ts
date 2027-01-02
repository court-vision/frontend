/**
 * What the app's draft room has in its two tables, as rows: the board, in the order that helps now, and your roster
 * by slot. The server's numbers and order throughout; this only picks which of them go first.
 */
import { keeperStatuses, myRoster, samePlayer, seatedRoster, type RosterPlayer } from "@cv/core/lib/draft-roster";
import { snakeSeat } from "@cv/core/lib/draft-tape";
import { gradedPickValue } from "@cv/core/lib/draft-recap";
import { gamesOf, positionsAt, worthOf } from "@cv/core/lib/draft-board";
import { SPORTS, sportOf, type Sport } from "@cv/core/lib/sports";
import type { DraftBoardMeta, DraftBoardResult, DraftBoardRow, DraftRecapResult, DraftRosterEntry, DraftSession, RecapGradedBy } from "@cv/core/types/draft";
import { catValue, worthSay } from "./format";

export { gamesOf, worthOf };

/** So many of the players who are likely gone before your pick stay in view above the line. */
const LAST_GONE = 4;

export type BoardItem =
  | { kind: "more"; n: number }
  /** From here on they should still be there at your pick. */
  | { kind: "line"; pick: number }
  | { kind: "row"; row: DraftBoardRow; gone: boolean; top: boolean };

export interface BoardAsk {
  position: string | null;
  search: string;
  /** Everybody who is likely gone, not only the last few. */
  all: boolean;
}

export const isMyTurn = (session: Pick<DraftSession, "status" | "picks_until_my_turn">): boolean =>
  session.status === "active" && session.picks_until_my_turn === 0;

/** The last pick made on the clock: keepers were spent before the draft. */
export const lastMade = (picks: DraftSession["picks"]): number =>
  picks.reduce((most, p) => (p.source === "keeper" ? most : Math.max(most, p.overall_pick)), 0);

/**
 * The other seats pick next: until your turn, and to the end after your last pick. That end is counted from the last pick
 * made, not from `next_overall_pick`: a pick taken back in the middle leaves a number that no seat comes back to.
 */
export const othersNext = (session: Pick<DraftSession, "status" | "picks_until_my_turn" | "total_picks" | "picks">): boolean =>
  session.status === "active" && (session.picks_until_my_turn ?? (session.total_picks ?? 0) - lastMade(session.picks)) > 0;

/**
 * A mock as it goes on here: the next pick is the one after the last made. The website can take an earlier pick of yours back
 * and keep the later ones, which leaves its number open behind the draft. No other seat comes back to it, and the draft can't
 * end without it, so it is yours to make once the others are through.
 */
export function inOrder(session: DraftSession): DraftSession {
  const { league_size: size, total_picks: total, my_slot: seat, next_overall_pick: open } = session;
  if (session.kind !== "mock" || session.draft_type !== "snake" || session.status !== "active" || !size || !total) return session;
  const used = new Set(session.picks.map((p) => p.overall_pick));
  let next = lastMade(session.picks) + 1;
  while (used.has(next)) next++;
  if (next <= total) return next === open ? session : { ...session, next_overall_pick: next };
  return open <= total && snakeSeat(open, size).seat === seat ? { ...session, my_next_pick: open, picks_until_my_turn: 0 } : session;
}

/** The pick a player drafted now goes to. It is sent with him, so that the server refuses one that is made already. */
export const pickToMake = (session: Pick<DraftSession, "status" | "picks_until_my_turn" | "my_next_pick" | "next_overall_pick">): number =>
  (isMyTurn(session) ? session.my_next_pick : null) ?? session.next_overall_pick;

const blank = Number.POSITIVE_INFINITY;

/** Players still to be had: nobody drafted since the board was read, and none of your keepers. */
export function undrafted(rows: readonly DraftBoardRow[], session: Pick<DraftSession, "picks" | "keepers">): DraftBoardRow[] {
  const taken = new Set(session.picks.flatMap((p) => p.player_id ?? []));
  const kept = keeperStatuses(session.keepers, session.picks).filter((k) => !k.recorded).map((k) => k.keeper);
  return rows.filter(
    (r) => !taken.has(r.player_id) && !kept.some((k) => samePlayer(k, { player_id: r.player_id, espn_player_id: r.espn_id, player_name: r.name }))
  );
}

/** Whom Court Vision has first for this roster: the one its Draft button names. */
export const topCall = (rows: readonly DraftBoardRow[]): DraftBoardRow | null =>
  rows.reduce<DraftBoardRow | null>((best, r) => (!r.cap_blocked && r.room_rank != null && r.room_rank < (best?.room_rank ?? blank) ? r : best), null) ??
  rows.find((r) => !r.cap_blocked) ??
  null;

/**
 * The board's rows. On your pick it goes by Court Vision's order for your roster, and the first is the one to draft.
 * While you wait it is ESPN's order, which the others draft by: as many as pick before you are likely gone, and the line
 * stands after them. Whoever you look for by name is found in one plain list.
 */
export function boardItems(rows: readonly DraftBoardRow[], session: DraftSession, { position, search, all }: BoardAsk): BoardItem[] {
  const needle = search.trim().toLowerCase();
  const sport = sportOf(session.sport);
  const fits = (r: DraftBoardRow) => (position == null || positionsAt(r, sport).includes(position)) && (!needle || r.name.toLowerCase().includes(needle));
  const plain = (list: readonly DraftBoardRow[], top: DraftBoardRow | null = null): BoardItem[] =>
    list.filter(fits).map((row) => ({ kind: "row", row, gone: false, top: row === top }));
  if (isMyTurn(session)) {
    const ours = [...rows].sort((a, b) => (a.room_rank ?? blank) - (b.room_rank ?? blank) || Number(a.cap_blocked) - Number(b.cap_blocked));
    const shown = ours.filter(fits);
    return plain(shown, needle ? null : topCall(shown));
  }
  const wait = session.status === "active" ? session.picks_until_my_turn : null;
  const pick = session.my_next_pick;
  if (needle || !wait || pick == null || rows.length <= wait) return plain(rows);
  const gone = rows.slice(0, wait).filter(fits);
  const folded = all ? 0 : Math.max(0, gone.length - LAST_GONE);
  return [
    ...(folded ? [{ kind: "more", n: folded } as const] : []),
    ...gone.slice(folded).map((row) => ({ kind: "row", row, gone: true, top: false }) as const),
    { kind: "line", pick },
    ...plain(rows.slice(wait)),
  ];
}

/** The positions a board can be cut to, in the order a lineup has them: those somebody on it plays. */
export function positionsOf(rows: readonly DraftBoardRow[], sport: Sport = SPORTS.nba): string[] {
  const found = new Set(rows.flatMap((r) => positionsAt(r, sport)));
  return sport.draft.positions.filter((p) => found.has(p));
}

// ---- the numbers of a category league ----------------------------------------------------------

export interface CatColumn {
  key: string;
  label: string;
  /** A player's number in it, as it is written. */
  say: (n: number) => string;
  /** You concede it in this draft. */
  punted: boolean;
}

/** The league's own categories, which stand in the tables where a points league has its points. Empty in a points league. */
export function catColumns(meta: Pick<DraftBoardMeta, "value_kind" | "categories" | "punts"> | null, sport: Sport = SPORTS.nba): CatColumn[] {
  if (meta?.value_kind !== "cat_value") return [];
  return meta.categories.map((c) => ({ key: c.key, label: c.label, say: (n) => catValue(n, c, sport), punted: meta.punts.includes(c.key) }));
}

export const catSay = (line: DraftRosterEntry["categories"] | undefined, col: Pick<CatColumn, "key" | "say">): string => {
  const v = line?.[col.key];
  // Nothing there says nothing: a dash in each of nine columns would shout
  return v == null ? "" : col.say(v);
};

// ---- your roster -------------------------------------------------------------------------------

export interface RosterMan {
  id: number | null;
  name: string;
  team: string | null;
  position: string | null;
  pick: number | null;
  games: number | null;
  value: number | null;
  categories: DraftRosterEntry["categories"];
  keeper: boolean;
  /** What the pick was worth over the one that was due there; only in the recap. */
  gain: number | null;
}

export interface RosterSpot {
  key: string;
  slot: string;
  bench: boolean;
  man: RosterMan | null;
  /** He isn't drafted: this is where he would go. */
  trying: boolean;
}

const BENCH = new Set(["BE", "BN", "IR", "IL"]);

/**
 * Your players by slot, as the board seated them. One it hasn't seated yet takes the first open slot he can play, and so
 * does one you only want to see there (`trying`).
 */
export function rosterSpots(session: Pick<DraftSession, "picks" | "sport">, board: Pick<DraftBoardResult, "roster" | "meta"> | null, recap: DraftRecapResult | null = null, trying: DraftBoardRow | null = null): RosterSpot[] {
  const entries = new Map((board?.roster ?? []).map((e) => [e.player_id, e]));
  const picks = new Map(session.picks.filter((p) => p.by_me).map((p) => [p.overall_pick, p]));
  const read = new Map((recap?.picks ?? []).map((p) => [p.overall_pick, p]));
  const by = recap?.meta?.graded_by ?? null;
  const { bySeason } = sportOf(session.sport).draft;
  const manOf = (p: RosterPlayer): RosterMan => {
    const entry = entries.get(p.player_id);
    const made = p.overall_pick != null ? picks.get(p.overall_pick) : undefined;
    const priced = p.overall_pick != null ? read.get(p.overall_pick) : undefined;
    return {
      id: p.player_id > 0 ? p.player_id : null,
      name: p.name,
      team: entry?.team ?? priced?.team ?? null,
      position: entry?.primary_position ?? made?.position ?? null,
      pick: p.overall_pick,
      games: entry ? gamesOf(entry) : null,
      // The recap has a season as what it is over the last starter at his position, which doesn't add up with whole ones
      value: (bySeason ? entry?.season_value : (priced?.value ?? entry?.value)) ?? null,
      categories: entry?.categories ?? null,
      keeper: p.keeper,
      gain: priced ? gradedPickValue(priced, by) : null,
    };
  };
  const seated = seatedRoster(board?.meta?.lineup, myRoster(board?.roster ?? [], session.picks));
  const spots: RosterSpot[] = seated.slots.map(({ slot, player }, i) => ({ key: `${slot}-${i}`, slot, bench: BENCH.has(slot), man: player ? manOf(player) : null, trying: false }));
  const seat = (man: RosterMan, plays: readonly string[], only = false) => {
    const open = spots.find((s) => !s.man && !s.bench && plays.includes(s.slot)) ?? spots.find((s) => !s.man && s.bench);
    if (open) Object.assign(open, { man, trying: only });
    else spots.push({ key: `over-${man.name}`, slot: spots.find((s) => s.bench)?.slot ?? "BE", bench: true, man, trying: only });
  };
  for (const player of [...seated.waiting, ...seated.overflow]) {
    const man = manOf(player);
    seat(man, entries.get(player.player_id)?.positions ?? (man.position ? [man.position] : []));
  }
  if (trying) {
    const { player_id: id, name, team, primary_position: position, categories } = trying;
    seat({ id, name, team, position, pick: null, games: gamesOf(trying), value: worthOf(trying), categories, keeper: false, gain: null }, trying.positions ?? (position ? [position] : []), true);
  }
  return spots;
}

/** What your starters are worth together, in a points league. */
export function startersTotal(spots: readonly RosterSpot[]): number | null {
  const men = spots.flatMap((s) => (!s.bench && s.man?.value != null ? s.man.value : []));
  return men.length ? men.reduce((a, b) => a + b, 0) : null;
}

// ---- the recap ---------------------------------------------------------------------------------

/** What each pick gained, by its number, in what the seats were graded on. */
export const gainsOf = (recap: Pick<DraftRecapResult, "picks" | "meta">): Map<number, number | null> =>
  new Map(recap.picks.map((p) => [p.overall_pick, gradedPickValue(p, recap.meta?.graded_by as RecapGradedBy | null | undefined)]));

/** Good and bad picks stand out against this draft's own spread, whatever it was graded in. */
export function gainTone(gains: ReadonlyMap<number, number | null>): (overall: number) => "up" | "down" | null {
  const all = [...gains.values()].flatMap((v) => v ?? []);
  const spread = Math.sqrt(all.reduce((sum, v) => sum + v * v, 0) / Math.max(1, all.length));
  return (overall) => {
    const v = gains.get(overall);
    if (v == null || Math.abs(v) < spread * 0.5 || v === 0) return null;
    return v > 0 ? "up" : "down";
  };
}

/** What a player is worth in a points league, as `worthOf` has it. */
export const valueSay = (v: number | null | undefined, sport: Sport = SPORTS.nba): string => (v == null ? "-" : worthSay(v, sport));
