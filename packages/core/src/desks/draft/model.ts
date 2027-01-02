import { toApiError } from "@cv/core/lib/api-error";
import type { SportKey } from "@cv/core/lib/sports";
import type {
  DraftBoardResult,
  DraftKind,
  DraftPick,
  DraftPickCreate,
  DraftRecapResult,
  DraftSession,
  DraftSessionCreate,
  DraftSessionUpdate,
  DraftType,
  MockAdvance,
  MockUntil,
  ScoringFormat,
} from "@cv/core/types/draft";

export type ModelStatus = "loading" | "signed-out" | "error" | "ready";

/**
 * Everything a draft room needs from outside: the session, its board, and the
 * writes. The live room reads and writes the API; the demo
 * runs the same draft in the browser. Writes reject on failure after the model
 * has said why (a toast), so callers only report success.
 */
export interface RoomModel {
  demo: boolean;
  status: ModelStatus;
  /** Why the room could not load, for the error state. */
  message: string | null;
  session: DraftSession | null;
  board: DraftBoardResult | null;
  boardLoading: boolean;
  boardError: string | null;
  pick: (body: DraftPickCreate) => Promise<DraftPick>;
  picking: boolean;
  /** `andLater`: every pick after it goes too, so the draft is back where it was made. */
  undo: (overall: number, andLater?: boolean) => Promise<void>;
  undoing: boolean;
  advance: (until: NonNullable<MockUntil>) => Promise<MockAdvance>;
  advancing: boolean;
  update: (body: DraftSessionUpdate) => Promise<DraftSession>;
  updating: boolean;
  refetch: () => void;
  hrefs: { lobby: string; room: string; recap: string };
}

export interface RecapModel {
  demo: boolean;
  status: ModelStatus;
  message: string | null;
  session: DraftSession | null;
  recap: DraftRecapResult | null;
  refetch: () => void;
  hrefs: { lobby: string; room: string; recap: string };
}

export interface TeamChoice {
  id: number;
  name: string;
  /** "ESPN · PTS", "MLB · ESPN · PTS" */
  tag: string;
  sport: SportKey;
  espn: boolean;
}

export interface LobbyModel {
  demo: boolean;
  status: ModelStatus;
  message: string | null;
  rooms: DraftSession[];
  selectedId: number | null;
  select: (id: number | null) => void;
  /** The selected room with its picks (the list carries none); null while it loads. */
  selected: DraftSession | null;
  hrefFor: (id: number, view?: "room" | "recap") => string;
  teams: TeamChoice[];
  /** Why some of your teams aren't among them; null when all are. */
  leftOut: string | null;
  selectedTeamId: number | null;
  create: (body: DraftSessionCreate) => Promise<DraftSession>;
  creating: boolean;
  rename: (id: number, name: string | null) => Promise<void>;
  finish: (id: number) => Promise<void>;
  remove: (id: number) => Promise<void>;
  /** Fold a finished ESPN draft into a new room (live only). */
  importDraft: ((teamId: number, name: string | null) => Promise<DraftSession>) | null;
  reset: (() => void) | null;
  refetch: () => void;
}

/** The new-room form's "No league — generic settings". */
export const NO_TEAM = 0;

/**
 * Where the new-room form starts: on the selected team when it is one of
 * yours, following that league's ESPN draft when it is an ESPN league, else on
 * no league as a mock. Plain values on purpose: the dialog resets when they
 * change, and the lobby hands it a freshly built team list on every render.
 */
export function createFormStart(teams: readonly TeamChoice[], selectedTeamId: number | null): { teamId: number; kind: DraftKind } {
  const preferred = teams.find((t) => t.id === selectedTeamId);
  return { teamId: preferred?.id ?? NO_TEAM, kind: preferred?.espn ? "live" : "mock" };
}

/** Where the import form starts: the selected team when it can be imported, else the first that can. */
export function importFormStart(teams: readonly TeamChoice[], selectedTeamId: number | null): number | null {
  return (teams.find((t) => t.id === selectedTeamId) ?? teams[0])?.id ?? null;
}

/**
 * Where R and Escape lead from a recap, and what the status line calls it:
 * back to the room, or to the lobby for an imported draft, which has no room.
 */
export function recapExit(kind: DraftKind | null | undefined, hrefs: RecapModel["hrefs"]): { href: string; label: string } {
  return kind === "import" ? { href: hrefs.lobby, label: "all rooms" } : { href: hrefs.room, label: "back to the room" };
}

/** A room that follows an ESPN draft can open without your seat: ESPN says which it is when the Draft Tap connects. */
export const seatFromEspn = (kind: DraftKind): boolean => kind === "live";

/** What a new room is asked with, however the form that asks looks. */
export interface NewRoom {
  name?: string;
  /** The team whose league it goes by, or none. */
  team: TeamChoice | null;
  /** What a room that no league is behind drafts. */
  sport?: SportKey;
  kind: DraftKind;
  draftType: DraftType | null;
  /** How many teams, where no league says it. */
  seats: number | null;
  slot: number | null;
  /** Null for as many as the league's roster takes. */
  rounds: number | null;
  format: ScoringFormat;
  demo: boolean;
}

export const newRoomBody = ({ name, team, sport, kind, draftType, seats, slot, rounds, format, demo }: NewRoom): DraftSessionCreate => ({
  name: name?.trim() || null,
  team_id: team?.id ?? null,
  ...(team || !sport ? {} : { sport }),
  kind: demo ? "mock" : kind,
  draft_type: demo ? "snake" : draftType,
  my_slot: slot,
  rounds,
  // Seats for a team-less room: positional ids, only their count matters.
  pick_order: team || seats == null ? null : Array.from({ length: seats }, (_, i) => i + 1),
  scoring_format: team ? null : format,
  keepers: [],
});

/** The room that already follows a league's draft, when that is why a second one was refused. */
export function roomInTheWay(error: unknown): number | null {
  const api = toApiError(error);
  const id = (api.data as { existing_session_id?: number } | null)?.existing_session_id;
  return api.code === "DRAFT_ROOM_ALREADY_LINKED" && id ? id : null;
}
