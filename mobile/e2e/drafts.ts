/**
 * The drafts of the test server's person, on the website's sample engine: one that follows ESPN's room, and mocks, which are
 * drafted here as the real server drafts them. `null` is an address that isn't a draft's.
 */
import points from "../../packages/core/src/__fixtures__/draft-demo/points.json";
import categories from "../../packages/core/src/__fixtures__/draft-demo/categories.json";
import { DemoRefusal, demoAdvance, demoBoard, demoPick, demoRecap, demoSession, demoUndoFrom, newDemoRoom, type DemoFixture, type DemoRoom } from "../../packages/core/src/lib/draft-demo";
import type { DimeDraftRoom, DraftPickCreate, DraftSession, DraftSessionCreate, MockUntil } from "../../packages/core/src/types/draft";

const POOL = { points, categories } as unknown as Record<DemoRoom["format"], DemoFixture>;
type Kept = { room: DemoRoom; team: number | null; espn: number | null; dime: boolean };
const rooms = new Map<number, Kept>();

const open = (room: DemoRoom, team: number | null, espn: number | null): Kept => {
  const kept = { room, team, espn, dime: false };
  rooms.set(room.id, kept);
  return kept;
};
/** For a second go through the test: none of them has been opened. */
export const forgetDrafts = () => rooms.clear();

/** ESPN's draft of the first team: its room sends the picks in, and you are up in four. */
const follow = (team: number) => {
  const room = newDemoRoom(1, { format: "points", size: 10, rounds: 13, mySlot: 2, name: null }, Date.now() - 600_000);
  let on = demoAdvance(room, POOL.points, "my_turn").room;
  on = demoPick(on, POOL.points, { player_id: demoBoard(on, POOL.points, "espn").recommendations[0]!.player_id, by_me: true, source: "manual" }).room;
  on = demoAdvance(on, POOL.points, "my_turn").room;
  return open({ ...on, picks: on.picks.slice(0, 15), status: "active" }, team, 70);
};

const session = ({ room, team, espn }: Kept): DraftSession => ({ ...demoSession(room, POOL[room.format]), team_id: team, kind: espn ? "live" : "mock", espn_league_id: espn });
const dime = ({ room, espn, dime }: Kept): DimeDraftRoom => ({
  available: true,
  enabled: true,
  notes_on: true,
  switched_off: false,
  can_seat: room.status === "active",
  seat_blocker: null,
  chat_id: null,
  lead: 3,
  notes: [],
  running: null,
  seat: { state: dime ? "drafting" : "off", espn: espn != null, live: dime, reason: null },
});

/** `beside` is what stands next to the data in the answer. */
type Answer = { data: unknown; beside?: object; status?: number; code?: string; message?: string };

export async function drafts(req: Request, at: string, team: number): Promise<Answer | null> {
  const [, asked] = at.split("/v1/internal/drafts");
  if (asked === undefined) return null;
  if (!rooms.size) follow(team);
  const [, id, what] = asked.split("/");
  const body = async <T>() => (await req.json()) as T;
  if (!id) {
    if (req.method === "GET") return { data: [...rooms.values()].reverse().map(session) };
    const asks = await body<DraftSessionCreate>();
    const size = asks.pick_order?.length ?? 10;
    const room = newDemoRoom(rooms.size + 1, { format: asks.scoring_format === "categories" ? "categories" : "points", size, rounds: asks.rounds ?? 13, mySlot: asks.my_slot ?? null, name: asks.name });
    return { data: session(open(room, asks.team_id ?? null, null)) };
  }
  const kept = rooms.get(Number(id));
  if (!kept) return { data: null, status: 404, code: "NOT_FOUND", message: "That draft is gone" };
  const pool = POOL[kept.room.format];
  try {
    if (!what) return { data: session(kept) };
    if (what === "board") {
      const { rows, message, ...beside } = demoBoard(kept.room, pool, "espn");
      return { data: rows, beside, message };
    }
    if (what === "recap") {
      const { picks, message, ...beside } = demoRecap(kept.room, pool);
      return { data: picks, beside, message };
    }
    if (what === "mock") {
      const { room, result } = demoAdvance(kept.room, pool, (await body<{ until: MockUntil }>()).until ?? "my_turn");
      kept.room = room;
      return { data: { ...result, session: session(kept) } };
    }
    if (what === "picks") {
      if (req.method === "DELETE") {
        const overall = Number(asked.split("/")[3]);
        kept.room = demoUndoFrom(kept.room, overall);
        return { data: overall };
      }
      const { room, overall } = demoPick(kept.room, pool, await body<DraftPickCreate>());
      kept.room = room;
      return { data: session(kept).picks.find((p) => p.overall_pick === overall) };
    }
    if (what === "dime") {
      if (asked.endsWith("/seat")) kept.dime = (await body<{ on: boolean }>()).on;
      return { data: dime(kept) };
    }
  } catch (error) {
    if (error instanceof DemoRefusal) return { data: null, status: 409, code: "DRAFT_REFUSED", message: error.message };
    throw error;
  }
  return null;
}
