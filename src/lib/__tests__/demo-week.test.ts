import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { demoSend, demoSendPlanned, useDemoWeek } from "@/components/week/useDemoWeek";
import { apiClient } from "@/lib/api";
import { DEMO_ROSTER, DEMO_STREAMERS, DEMO_TODAY, demoAssignment, demoSource, demoTransact } from "@/lib/week-demo";
import type { SampleDeskData, SampleSent } from "@/types/week-desk";

const START = useDemoWeek.getState();
const WEMBY = 1, DANIELS = 2, POELTL = 3;
const protect = (player: number): SampleSent => ({ do: "protect", player });

/** The demo's server: protects everyone sent, `slow` ones last, and refuses `refused`. */
function server({ slow, refused }: { slow?: number; refused?: number } = {}) {
  return spyOn(apiClient, "getSampleDesk").mockImplementation(async ({ sent }) => {
    const players = sent.flatMap((s) => (s.do === "protect" ? [s.player] : []));
    const last = players.at(-1);
    await new Promise((r) => setTimeout(r, last === slow ? 20 : 0));
    if (last === refused) throw new Error("He isn't on the roster");
    return { pickups: { pending: [], recent: [] }, lanes: { open: [], recent: [] }, protected: players } as unknown as SampleDeskData;
  });
}

afterEach(() => useDemoWeek.setState(START, true));

describe("sending in the demo", () => {
  let api: ReturnType<typeof server>;
  afterEach(() => api.mockRestore());

  test("two at once are both kept, in the order they were sent, however long the first takes", async () => {
    api = server({ slow: WEMBY });
    await Promise.all([demoSend(protect(WEMBY)), demoSend(protect(DANIELS))]);
    expect(useDemoWeek.getState().sent).toEqual([protect(WEMBY), protect(DANIELS)]);
    expect([...useDemoWeek.getState().protectedIds]).toEqual([WEMBY, DANIELS]);
    expect(api.mock.calls.map(([body]) => body.sent.length)).toEqual([1, 2]);
  });

  test("one the server refuses isn't kept, and the next goes without it", async () => {
    api = server({ refused: DANIELS });
    const refused = demoSend(protect(DANIELS)).catch((e: Error) => e.message);
    await demoSend(protect(POELTL));
    expect(await refused).toBe("He isn't on the roster");
    expect(useDemoWeek.getState().sent).toEqual([protect(POELTL)]);
  });

  test("a terminal write keeps the boards the desk's demo writes answer with in step", async () => {
    api = server({ refused: -1 });
    const before = demoAssignment(DEMO_ROSTER, {}, DEMO_TODAY);
    const benched = Number(Object.keys(before).find((id) => before[Number(id)] !== 12));
    await demoSendPlanned({ do: "lineup", day: DEMO_TODAY, moves: [[benched, 12]] });
    const s = useDemoWeek.getState();
    expect(s.edits[DEMO_TODAY][benched]).toBe(12);
    expect(s.version).toBe(START.version + 1);

    const fa = DEMO_STREAMERS[0].player_id;
    await demoSendPlanned({ do: "roster", add: fa, drop: benched });
    const after = useDemoWeek.getState();
    expect(after.roster).toEqual(demoTransact(DEMO_ROSTER, fa, benched));
    expect(after.addsMade).toBe(1);
    expect(after.sent.map((x) => x.do)).toEqual(["lineup", "roster"]);
  });

  test("lineups for several days keep each day's board in step, each over the days before it", async () => {
    api = server({ refused: -1 });
    const before = demoAssignment(DEMO_ROSTER, {}, DEMO_TODAY);
    const [first, second] = Object.keys(before).map(Number).filter((id) => before[id] !== 12);
    await demoSendPlanned({
      do: "lineups",
      days: [
        { day: DEMO_TODAY, lineup: [[first, 12]] },
        { day: DEMO_TODAY + 1, lineup: [[second, 12]] },
      ],
    });
    const { edits, version, sent } = useDemoWeek.getState();
    expect([edits[DEMO_TODAY][first], edits[DEMO_TODAY][second]]).toEqual([12, before[second]]);
    expect([edits[DEMO_TODAY + 1][first], edits[DEMO_TODAY + 1][second]]).toEqual([12, 12]);
    expect(version).toBe(START.version + 1);
    expect(sent).toHaveLength(1);
  });

  test("a pickup for a later day changes no board now", async () => {
    api = server({ refused: -1 });
    const fa = DEMO_STREAMERS[0].player_id;
    await demoSendPlanned({ do: "pickup", add: fa, drop: null, day: DEMO_TODAY + 1 });
    const s = useDemoWeek.getState();
    expect(s.roster).toBe(START.roster);
    expect(s.version).toBe(START.version);
    expect(s.sent).toHaveLength(1);
  });
});

describe("the demo's roster", () => {
  test("a move counts from tomorrow: tonight he plays on, and his points stay", () => {
    const id = (name: string) => [...DEMO_ROSTER, ...DEMO_STREAMERS.map((f) => ({ id: f.player_id, name: f.name }))].find((p) => p.name === name)!.id;
    const [jokic, camara] = [id("Nikola Jokić"), id("Toumani Camara")];
    const roster = demoTransact(demoTransact(DEMO_ROSTER, null, jokic), camara, null);
    const [before, after] = [demoSource(), demoSource(roster)];
    expect(after.you.current).toBe(before.you.current);
    expect(after.mine.some((p) => p.id === jokic)).toBe(true);
    expect(after.onRoster!.map((day) => day && [day.has(jokic), day.has(camara)]).slice(0, 3)).toEqual([null, [true, false], [false, true]]);
    const [arriving] = after.arriving!;
    expect(arriving.id).toBe(camara);
    expect(arriving.games.slice(0, DEMO_TODAY + 1)).toEqual([null, null]);
    expect(arriving.games.some(Boolean)).toBe(true);
  });
});
