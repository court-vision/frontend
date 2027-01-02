import { followsEspnDraft } from "@cv/core/lib/draft-undo";
import { leagueTag, sportOf, type Sport } from "@cv/core/lib/sports";
import type { DraftSession } from "@cv/core/types/draft";

/** "Nikola Jokić" → "N. Jokić"; suffixes (Jr., III) dropped. */
export function shortName(name: string): string {
  const parts = name.split(" ").filter((p) => !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(p));
  if (parts.length < 2) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

export function num(v: number | null | undefined, places = 1): string {
  return v == null ? "—" : v.toFixed(places);
}

export function signed(v: number | null | undefined, places = 1): string {
  if (v == null) return "—";
  const r = Number(v.toFixed(places));
  return r > 0 ? `+${r.toFixed(places)}` : r.toFixed(places);
}

/** Thousands with a thin separator: 2,113. */
export function big(v: number | null | undefined): string {
  return v == null ? "—" : Math.round(v).toLocaleString("en-US");
}

export function seatName(seat: number | null | undefined, mySlot: number | null | undefined): string {
  if (seat == null) return "—";
  return seat === mySlot ? "You" : `Seat ${seat}`;
}

/** What a player is worth, in points or in categories: a season's in whole numbers, a game's to one place. */
export const worthSay = (v: number | null | undefined, { draft }: Sport): string => (draft.bySeason ? big(v) : num(v));
/** The same as a gain or a loss. */
export const signedWorth = (v: number | null | undefined, { draft }: Sport): string => {
  if (v == null || !draft.bySeason) return signed(v);
  const r = Math.round(v);
  return r > 0 ? `+${big(r)}` : big(r);
};

/**
 * A player's number in a category as the board shows it: a percentage as .xxx, a count to one place or, where it is
 * his season's, whole, and a stat the sport writes its own way ("3.16", an ERA) that way.
 */
export function catValue(v: number | null | undefined, { key, is_rate }: { key: string; is_rate: boolean }, { figures, draft }: Sport): string {
  if (v == null) return "—";
  const figure = figures?.[key];
  if (figure) return figure.text(v);
  if (is_rate) return v.toFixed(3).replace(/^0/, "");
  return draft.bySeason ? String(Math.round(v)) : v.toFixed(1);
}

/** API timestamps are ISO with an offset, or naive UTC. */
export function apiTime(value: string | null | undefined): number {
  if (!value) return 0;
  const zoned = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`;
  const ms = Date.parse(zoned);
  return Number.isNaN(ms) ? 0 : ms;
}

export const KIND_LABEL = { live: "ESPN draft", mock: "Mock", manual: "Manual", import: "Imported" } as const;

/** Where a room's picks come from, as the lobby and the room header say it. */
export function pickSource(room: Pick<DraftSession, "kind" | "league_pending">): string {
  return room.league_pending ? "ESPN draft · league on connect" : KIND_LABEL[room.kind];
}

/** Nobody has said which seat is yours yet, and ESPN will once its draft room connects. */
export const seatToCome = (room: DraftSession): boolean =>
  room.my_slot == null && room.status === "active" && (room.kind === "live" || followsEspnDraft(room));

/** What a room is called: its own name, or what it is. */
export function roomTitle(session: Pick<DraftSession, "id" | "name" | "kind">): string {
  if (session.name) return session.name;
  if (session.kind === "mock") return "Mock draft";
  if (session.kind === "live") return "Live draft";
  if (session.kind === "import") return "Imported draft";
  return `Draft #${session.id}`;
}

/** How a room is scored, in a line about it: "9-cat", "points". Null while the league hasn't said. */
export const scoringSay = ({ scoring_format: format, sport }: Pick<DraftSession, "scoring_format" | "sport">): string | null =>
  format === "categories" ? sportOf(sport).draft.categories : (format ?? null);

export function roomFacts(session: DraftSession): string {
  const parts = [
    leagueTag(session.sport),
    pickSource(session),
    session.league_size ? `${session.league_size} teams` : null,
    scoringSay(session),
    session.draft_type,
  ];
  return parts.filter(Boolean).join(" · ");
}

/** Drafts under way first, then the last one touched. */
export const roomsInOrder = (rooms: readonly DraftSession[]): DraftSession[] =>
  [...rooms].sort((a, b) => {
    if (a.status !== b.status) return a.status === "active" ? -1 : b.status === "active" ? 1 : 0;
    return apiTime(b.updated_at ?? b.created_at) - apiTime(a.updated_at ?? a.created_at);
  });

/** An ESPN draft counts as going on for so long after its last pick: some are left standing halfway. */
const QUIET = 20 * 60_000;

/** ESPN is drafting right now in one of these rooms: a mock waits for its owner, a draft doesn't. */
export const draftingNow = (rooms: readonly DraftSession[], now: number): boolean =>
  rooms.some((r) => r.kind === "live" && r.status === "active" && r.pick_count > 0 && now - apiTime(r.updated_at ?? r.created_at) < QUIET);
