import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { NO_CHOICES, WeekDeskLink, namedAgent, nothingStaged, type DeskIo } from "@cv/core/lib/week-desk-link";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { WeekChoices, WeekDeskData, WeekDeskRequest, WeekMarketData, WeekMarketRequest } from "@cv/core/types/week-desk";

const KEY = ["desk", 7];
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  for (let i = 0; i < 4; i++) await tick();
};

const fa = (player_id: number, over: Partial<StreamerPlayer> = {}) =>
  ({ player_id, name: `Player ${player_id}`, team: "SAS", valid_positions: ["C"], avg_points_season: 40, game_days: [1, 3], games_remaining: 2, ...over }) as StreamerPlayer;

const staging = (day: number, player: number, slot: number) => ({ do: "move", day, moves: [[player, slot]] }) as unknown as WeekDeskRequest["act"];

/**
 * A server for one desk: every ask waits until the test answers it, and the
 * answer holds the choices it was asked with, one more move staged when the ask
 * was a press.
 */
function server(over: { nowMs?: number; changes?: DeskIo["changes"] } = {}) {
  let now = over.nowMs ?? 1_000_000;
  let readAt = 1;
  const asks: Array<{ body: WeekDeskRequest; answer: (over?: Partial<WeekDeskData>) => Promise<void>; fail: (e: unknown) => Promise<void> }> = [];
  const markets: WeekMarketRequest[] = [];
  let market: WeekMarketData = { market: { rows: [] }, pool: null, pool_id: "p1" } as unknown as WeekMarketData;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const io: DeskIo = {
    key: KEY,
    changes: over.changes,
    desk: (body) =>
      new Promise((resolve, reject) => {
        asks.push({
          body: structuredClone(body),
          answer: async (more) => {
            if (body.read !== "kept") readAt++;
            const choices: WeekChoices = structuredClone(body.choices);
            const act = body.act as { do?: string; day?: number; moves?: Array<[number, number]> } | undefined;
            if (act?.do === "sent") choices.staged = {};
            if (act?.do === "move") choices.staged = { ...choices.staged, [act.day!]: { ...choices.staged[act.day!], ...Object.fromEntries(act.moves!) } };
            resolve({
              desk: { choices }, boards: body.boards ? null : [null], boards_id: "b1", today_day: null,
              read_at: readAt, playing: false, live_age_ms: null, ...more,
            } as unknown as WeekDeskData);
            await settle();
          },
          fail: async (e) => {
            reject(e);
            await settle();
          },
        });
      }),
    market: async (body) => {
      markets.push(structuredClone(body));
      return market;
    },
  };
  const link = new WeekDeskLink(client, io, () => now);
  /** The next desk on the same week: a link of its own, over the same cache. */
  const again = () => {
    const next = new WeekDeskLink(client, io, () => now);
    next.enter();
    return next;
  };
  const query = new QueryObserver(client, { queryKey: KEY, queryFn: ({ signal }) => link.read(signal), staleTime: Infinity });
  return {
    client, link, again, asks, markets,
    open: () => query.subscribe(() => {}),
    refetch: () => void query.refetch({ cancelRefetch: false }),
    later: (ms: number) => (now += ms),
    now: () => now,
    /** How old the status line takes the week for. */
    dated: () => client.getQueryState(KEY)?.dataUpdatedAt,
    giveMarket: (m: Partial<WeekMarketData>) => (market = { ...market, ...m }),
    staged: () => link.data?.desk.choices.staged,
    choices: () => link.data!.desk.choices,
  };
}

/** A desk on screen: opened, and its first read answered. */
async function opened(over?: Parameters<typeof server>[0]) {
  const s = server(over);
  s.open();
  await settle();
  await s.asks[0].answer();
  return s;
}

describe("opening the desk", () => {
  test("one ask reads the whole week, with nothing staged; its answer is the desk", async () => {
    const s = await opened();
    expect(s.asks.map((a) => a.body.read)).toEqual(["all"]);
    expect(s.asks[0].body.choices).toEqual(NO_CHOICES);
    expect(s.asks[0].body.boards).toBeUndefined();
    expect(s.staged()).toEqual({});
  });

  test("what arrives before the first answer asks nothing of its own, and is drawn right after it", async () => {
    const s = server();
    s.open();
    await settle();
    s.link.setKnown([{ id: "start-1", kind: "start_benched" }] as never, [], "");
    await settle();
    expect(s.asks).toHaveLength(1);
    expect(s.asks[0].body.rows).toEqual([]);
    await s.asks[0].answer();
    expect(s.asks.map((a) => a.body.read)).toEqual(["all", "kept"]);
    expect(s.asks[1].body.rows).toHaveLength(1);
  });
});

describe("one step back", () => {
  test("stages what was staged before the last press, and reads nothing", async () => {
    const s = await opened();
    for (const [i, act] of [staging(1, 11, 4)!, staging(2, 12, 5)!].entries()) {
      void s.link.press(act);
      await settle();
      await s.asks[i + 1].answer();
    }
    void s.link.back();
    void s.link.back();
    await settle();
    expect(s.asks[3].body.choices.staged).toEqual({ 1: { 11: 4 } });
    expect(s.asks[3].body.act).toBeUndefined();
    expect(s.asks[3].body.read).toBe("kept");
    await s.asks[3].answer();
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
    // The second one goes on from where the first one left it
    await s.asks[4].answer();
    expect(s.staged()).toEqual({});
  });

  test("one that failed can be made again, and a press that changed nothing is no step", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    void s.link.press({ do: "autoslot", days: [1] });
    await settle();
    await s.asks[2].answer();
    const failed = s.link.back().catch((e: Error) => e.message);
    await settle();
    await s.asks[3].fail(new Error("offline"));
    expect(await failed).toBe("offline");
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
    void s.link.back();
    await settle();
    expect(s.asks[4].body.choices.staged).toEqual({});
  });

  test("a send is no step to go back over: what was staged beside it all goes", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    void s.link.sent({ days: [], drops: [], add: false }, s.choices());
    await settle();
    await s.asks[2].answer({ desk: { choices: { ...NO_CHOICES, staged: { 1: { 11: 4 } } } } } as never);
    void s.link.back();
    await settle();
    expect(s.asks[3].body.act).toEqual({ do: "reset" });
  });
});

describe("presses", () => {
  test("go one at a time, each on the choices the one before it left, and read nothing", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    void s.link.press(staging(1, 12, 5)!);
    await settle();
    expect(s.asks).toHaveLength(2);
    await s.asks[1].answer();
    expect(s.asks).toHaveLength(3);
    expect(s.asks[2].body.choices.staged).toEqual({ 1: { 11: 4 } });
    await s.asks[2].answer();
    expect(s.staged()).toEqual({ 1: { 11: 4, 12: 5 } });
    expect(s.asks.slice(1).map((a) => a.body.read)).toEqual(["kept", "kept"]);
  });

  test("a refused press says why and leaves the desk as it was; the next one goes", async () => {
    const s = await opened();
    const refused = s.link.press(staging(1, 11, 4)!).catch((e: Error) => e.message);
    void s.link.press(staging(2, 12, 5)!);
    await settle();
    await s.asks[1].fail(new Error("He can't play there"));
    expect(await refused).toBe("He can't play there");
    expect(s.staged()).toEqual({});
    await s.asks[2].answer();
    expect(s.staged()).toEqual({ 2: { 12: 5 } });
  });

  test("one is out until what it staged is on screen, or it is refused", async () => {
    const s = await opened();
    // What a watcher would draw at each step: is a press out, and is anything staged?
    const seen: Array<[boolean, boolean]> = [];
    s.link.watch(() => seen.push([s.link.pressing, Object.keys(s.staged() ?? {}).length > 0]));
    void s.link.press(staging(1, 11, 4)!);
    expect(s.link.pressing).toBe(true);
    await settle();
    await s.asks[1].answer();
    await settle();
    expect(s.link.pressing).toBe(false);
    expect(seen).toEqual([[true, false], [false, true]]);

    const refused = s.link.press(staging(1, 12, 5)!).catch(() => "refused");
    await settle();
    await s.asks[2].fail(new Error("no"));
    expect(await refused).toBe("refused");
    expect(s.link.pressing).toBe(false);
  });

  test("the boards come once: an answer without them keeps the ones on screen", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    expect(s.asks[1].body.boards).toBe("b1");
    await s.asks[1].answer();
    expect(s.link.data?.boards).toEqual([null]);
  });
});

describe("redraws", () => {
  test("any number waiting are one ask, of the desk as it is when it goes out", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    s.link.setLook({ matchup: false, stats: 1 });
    s.link.setLook({ matchup: false, stats: 2 });
    s.link.setLook({ matchup: true, stats: 3 });
    await settle();
    expect(s.asks).toHaveLength(2);
    await s.asks[1].answer();
    expect(s.asks).toHaveLength(3);
    expect(s.asks[2].body.look).toEqual({ matchup: true, stats: 3 });
    expect(s.asks[2].body.choices.staged).toEqual({ 1: { 11: 4 } });
  });

  test("the same look, or the same moves on screen, asks nothing", async () => {
    const s = await opened();
    s.link.setLook({ matchup: true });
    await settle();
    await s.asks[1].answer();
    s.link.setLook({ matchup: true });
    s.link.setKnown([], [], "");
    await settle();
    // What goes with the asks was told once, and hasn't changed since.
    const told = s.asks.length;
    s.link.setKnown([], [], "");
    await settle();
    expect(s.asks).toHaveLength(told);
  });

  test("a redraw that fails says so until it is tried again", async () => {
    const s = await opened();
    s.link.setLook({ matchup: true });
    await settle();
    expect(s.link.undrawn).toBeNull();
    const down = new Error("down");
    await s.asks[1].fail(down);
    expect(s.link.undrawn).toBe(down);

    s.link.redraw();
    await settle();
    expect(s.link.undrawn).toBeNull();
    expect(s.asks[2].body.look).toEqual({ matchup: true });
    await s.asks[2].answer();
    expect(s.link.undrawn).toBeNull();
  });

  test("a switched view shows at once, and every ask after it carries it", async () => {
    const s = await opened();
    s.link.show({ mode: "best" });
    expect(s.link.switched).toEqual({ mode: "best" });
    await settle();
    expect(s.asks[1].body.choices.mode).toBe("best");
    await s.asks[1].answer();
    s.link.show({ view_day: 3 });
    await settle();
    expect(s.asks[2].body.choices).toMatchObject({ mode: "best", view_day: 3 });
  });

  test("a press that switches the view itself wins over the switch before it", async () => {
    const s = await opened();
    s.link.show({ mode: "best" });
    await settle();
    await s.asks[1].answer();
    void s.link.press({ do: "autoslot" } as never);
    await settle();
    await s.asks[2].answer({ desk: { choices: { ...NO_CHOICES, mode: "espn" } } } as never);
    expect(s.link.switched).toEqual({});
    expect(s.link.data?.desk.choices.mode).toBe("espn");
  });
});

describe("a switch that couldn't be drawn", () => {
  test("says why, and goes back to the view on screen", async () => {
    const s = await opened();
    const failed = s.link.show({ mode: "best" }).catch((e: Error) => e.message);
    await settle();
    await s.asks[1].fail(new Error("offline"));
    expect(await failed).toBe("offline");
    expect(s.link.switched).toEqual({});
  });

  test("leaves alone the one made since", async () => {
    const s = await opened();
    void s.link.show({ mode: "best" }).catch(() => {});
    await settle();
    void s.link.show({ view_day: 3 });
    await s.asks[1].fail(new Error("offline"));
    expect(s.asks[2].body.choices).toMatchObject({ mode: "best", view_day: 3 });
    expect(s.link.switched).toEqual({ mode: "best", view_day: 3 });
  });
});

describe("reads", () => {
  test("one that comes back to a desk that moved on isn't drawn: the week is drawn again with the choices as they are", async () => {
    const s = await opened();
    s.link.wants("all");
    s.refetch();
    await settle();
    expect(s.asks[1].body.read).toBe("all");
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[2].answer();
    await s.asks[1].answer();
    // The read held no moves: it went out before the press.
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
    expect(s.asks[3].body).toMatchObject({ read: "kept", choices: { staged: { 1: { 11: 4 } } } });
    await s.asks[3].answer();
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
  });

  test("a week marked out of date is read whole; the timer reads only the scores until the lineup is due", async () => {
    const s = await opened();
    s.later(30_000);
    s.refetch();
    await settle();
    expect(s.asks[1].body.read).toBe("live");
    await s.asks[1].answer();
    void s.client.invalidateQueries({ queryKey: KEY });
    await settle();
    expect(s.asks[2].body.read).toBe("all");
  });

  test("a failed read is owed: the next one takes as much of the week", async () => {
    const s = await opened();
    s.link.wants("all");
    s.refetch();
    await settle();
    await s.asks[1].fail(new Error("offline"));
    expect(s.staged()).toEqual({});
    s.refetch();
    await settle();
    expect(s.asks[2].body.read).toBe("all");
  });

  test("while the tray is being sent nothing is read or drawn; the press that ends the send reads it all", async () => {
    const s = await opened();
    s.link.hold();
    void s.client.invalidateQueries({ queryKey: KEY });
    s.link.setLook({ matchup: true });
    await settle();
    expect(s.asks).toHaveLength(1);
    s.link.release();
    void s.link.sent({ days: [1], drops: [], add: false }, s.choices());
    await settle();
    expect(s.asks[1].body).toMatchObject({ read: "all", look: { matchup: true } });
  });

  test("a refresh pressed while the tray is being sent reads the week once the send is over", async () => {
    const s = await opened();
    let free = false;
    s.link.hold();
    void s.link.free().then(() => (free = true));
    await settle();
    expect(free).toBe(false);
    s.link.release();
    await settle();
    expect(free).toBe(true);
    await s.link.free();
    s.link.wants("all");
    s.refetch();
    await settle();
    expect(s.asks[1].body.read).toBe("all");
  });

  test("a send whose last read fails is let go of by the next ask, once", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    s.link.hold();
    const failed = s.link.sent({ days: [1], drops: [], add: false }, s.choices()).catch((e: Error) => e.message);
    await settle();
    await s.asks[2].fail(new Error("offline"));
    expect(await failed).toBe("offline");
    s.link.release();
    // A press in the meantime waits for it, or what it stages would be let go of too.
    void s.link.press(staging(1, 12, 5)!);
    await settle();
    expect(s.asks[3].body.act).toEqual({ do: "sent", days: [1], drops: [], add: false });
    await s.asks[3].answer();
    expect(s.staged()).toEqual({});
    await s.asks[4].answer();
    expect(s.staged()).toEqual({ 1: { 12: 5 } });
    s.link.show({ view_day: 2 });
    await settle();
    expect(s.asks[5].body.act).toBeUndefined();
  });

  test("until the week on screen has let go of what was sent, nothing is sent from it", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    void s.link.sent({ days: [1], drops: [], add: false }, s.choices()).catch(() => {});
    await settle();
    await s.asks[2].fail(new Error("offline"));
    expect(s.link.owes).toBe(true);
    const next = s.link.settled();
    await settle();
    expect(s.asks[3].body.act).toMatchObject({ do: "sent", days: [1] });
    await s.asks[3].answer();
    expect((await next)?.desk.choices.staged).toEqual({});
    expect(s.link.owes).toBe(false);
    expect(await s.link.settled()).toBe(s.link.data);
    expect(s.asks).toHaveLength(4);
  });

  test("a send waits for the presses still out, and goes by the week after them", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    void s.link.back();
    const ready = s.link.ready();
    await settle();
    await s.asks[2].answer();
    expect((await ready)?.desk.choices.staged).toEqual({});
  });

  test("a press that fails under a send stops it: what it was to take back is still staged", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    void s.link.back().catch(() => {});
    const ready = s.link.ready();
    await settle();
    await s.asks[2].fail(new Error("offline"));
    expect(await ready).toBeNull();
    expect((await s.link.ready())?.desk.choices.staged).toEqual({ 1: { 11: 4 } });
  });

  test("what was changed while the tray went out stays staged", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    const from = s.choices();
    s.link.hold();
    void s.link.press(staging(1, 12, 5)!);
    void s.link.sent({ days: [0, 1], drops: [7], add: true }, from);
    await settle();
    await s.asks[2].answer();
    expect(s.asks[3].body.act).toEqual({ do: "sent", days: [0], drops: [7], add: true });
  });

  test("a day staged again in a press made while the send's end waits for another stays staged too", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    const from = s.choices();
    s.link.hold();
    void s.link.press(staging(2, 11, 4)!);
    void s.link.sent({ days: [0, 1], drops: [], add: false }, from);
    void s.link.press(staging(1, 12, 5)!);
    await settle();
    await s.asks[2].answer();
    await s.asks[3].answer();
    expect(s.asks[4].body.act).toEqual({ do: "sent", days: [0], drops: [], add: false });
  });

  test("coming back to the tab reads the week again once it is old enough", async () => {
    const s = await opened();
    s.later(10_000);
    expect(s.link.wantsAfter(60_000)).toBe(false);
    s.later(60_000);
    expect(s.link.wantsAfter(60_000)).toBe(true);
    s.refetch();
    await settle();
    expect(s.asks[1].body.read).toBe("all");
  });

  test("a lineup due a moment after the scores is read with them, not on its own right after", async () => {
    const board = { today: "2026-10-28", can_write: true, players: [] } as unknown as LineupState;
    const s = server();
    s.open();
    await settle();
    await s.asks[0].answer({ today_day: 0, boards: [board] });
    const due = 5 * 60_000;
    expect(s.link.nextMs()).toBe(due);
    s.later(due - 5_000);
    s.refetch();
    await settle();
    expect(s.asks[1].body.read).toBe("lineup");
    await s.asks[1].answer({ today_day: 0, boards: [board] });
    expect(s.link.nextMs()).toBe(due);
    s.later(due - 6_000);
    s.refetch();
    await settle();
    expect(s.asks[2].body.read).toBe("live");
  });

  test("one the provider failed waits its turn like any other, and the week stays as old as it was", async () => {
    const s = await opened();
    const wait = s.link.nextMs() as number;
    expect(wait).toBeGreaterThan(5_000);
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    const read = { at: s.dated(), stamp: s.link.data!.read_at };
    s.later(wait);
    expect(s.link.nextMs()).toBe(5_000);

    // The server answers with the week it kept.
    s.refetch();
    await settle();
    expect(s.asks[2].body.read).toBe("live");
    await s.asks[2].answer({ read_at: read.stamp });
    expect(s.link.nextMs()).toBe(wait);
    expect(s.dated()).toBe(read.at);

    // The server can't be asked at all.
    s.later(wait);
    s.refetch();
    await settle();
    await s.asks[3].fail(new Error("offline"));
    expect(s.link.nextMs()).toBe(wait);
    expect(s.dated()).toBe(read.at);
  });

  test("only the week under way is read on a timer: not a later week, a finished one or the demo's", async () => {
    for (const changes of ["elsewhere", "never"] as const) {
      const other = await opened({ changes });
      expect(other.link.nextMs()).toBe(false);
    }
    const live = await opened();
    expect(live.link.nextMs()).toBeGreaterThanOrEqual(5_000);
  });
});

describe("leaving the desk", () => {
  test("lets go of what is staged: the desk opens next on the week as ESPN holds it", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    expect(nothingStaged(s.link.data!.desk.choices)).toBe(false);
    s.link.leave();
    expect(s.staged()).toEqual({});
  });

  test("with nothing staged, the desk stays as it is", async () => {
    const s = await opened();
    const before = s.link.data;
    s.link.leave();
    expect(s.link.data).toBe(before);
  });

  test("a press still out when it is left goes nowhere, and one in line behind it is never asked", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    void s.link.press(staging(1, 12, 5)!);
    s.link.setLook({ matchup: true });
    await settle();
    s.link.leave();
    const next = s.again();
    void next.press(staging(2, 13, 6)!);
    await settle();
    await s.asks[2].answer();
    expect(s.staged()).toEqual({ 2: { 13: 6 } });
    await s.asks[1].answer();
    expect(s.staged()).toEqual({ 2: { 13: 6 } });
    expect(s.asks).toHaveLength(3);
  });

  test("left in the middle of a send, the week is read again on the next visit", async () => {
    const s = await opened();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    s.link.hold();
    s.link.leave();
    expect(s.staged()).toEqual({});
    expect(s.client.getQueryState(KEY)?.isInvalidated).toBe(true);
    // The send runs on to its end, and has no desk to draw.
    s.link.release();
    await s.link.sent({ days: [1], drops: [], add: false }, s.choices());
    expect(s.asks).toHaveLength(2);
  });

  test("the next visit opens on the week kept, as old as it is, and leaves it as it found it", async () => {
    const s = await opened();
    const [before, at] = [s.link.data, s.dated()];
    s.link.leave();
    s.later(40_000);
    const next = s.again();
    void next.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
    expect(s.dated()).toBe(at);
    next.leave();
    expect(s.link.data).toEqual(before);
    expect(s.dated()).toBe(at);
  });

  test("on screen again after React's rehearsal of leaving it, it draws", async () => {
    const s = server();
    s.link.enter();
    s.link.leave();
    s.link.enter();
    s.open();
    await settle();
    await s.asks[0].answer();
    void s.link.press(staging(1, 11, 4)!);
    await settle();
    await s.asks[1].answer();
    expect(s.staged()).toEqual({ 1: { 11: 4 } });
  });
});

describe("free agents", () => {
  test("an ask names those it needs: the one pressed, the one looked at, today's moves' own", async () => {
    const s = await opened();
    s.link.learn("actions", [fa(1), fa(2), fa(3), fa(4)]);
    s.link.setKnown([], [3], "");
    await settle();
    await s.asks[1].answer();
    s.link.setLook({ matchup: false, add: { player: 2, drop: null, from: null } } as never);
    void s.link.press({ do: "add", pick: { player: 1, drop: null, from: null } } as never);
    await settle();
    await s.asks[2].answer();
    await s.asks[3].answer();
    const press = s.asks.find((a) => a.body.act)!;
    expect(press.body.free_agents?.map((f) => f.player_id).sort()).toEqual([1, 2, 3]);
    // One the desk never loaded can't be described: the server says it doesn't know him.
    expect(press.body.free_agents?.some((f) => f.player_id === 9)).toBe(false);
  });

  test("he is named by what the math reads, blanks as null", () => {
    expect(namedAgent(fa(1))).toEqual({
      player_id: 1, nba_player_id: null, name: "Player 1", team: "SAS", valid_positions: ["C"], injury_status: null,
      acquisition_status: null, avg_points_last_n: null, avg_points_season: 40, game_days: [1, 3], live_values: null, games_remaining: 2,
    });
  });

  test("the market's list is sent once, and asked for by its name after that", async () => {
    const s = await opened();
    s.giveMarket({ pool: [fa(1), fa(2)] as never, pool_id: "p1" });
    expect((await s.link.market({ ask: "week" } as never))?.pool.map((p) => p.player_id)).toEqual([1, 2]);
    expect(s.markets[0].pool).toBeUndefined();
    s.giveMarket({ pool: null });
    expect((await s.link.market({ ask: "week" } as never))?.pool.map((p) => p.player_id)).toEqual([1, 2]);
    expect(s.markets[1].pool).toBe("p1");
    expect(s.link.pool?.map((p) => p.player_id)).toEqual([1, 2]);
  });

  test("an answer kept from the desk's last visit brings its free agents to this one", async () => {
    const s = await opened();
    s.giveMarket({ pool: [fa(1), fa(2)] as never, pool_id: "p1" });
    const kept = (await s.link.market({ ask: "week" } as never))!;
    s.link.leave();
    const next = s.again();
    expect(next.pool).toBeNull();
    next.recall(kept);
    expect(next.pool?.map((p) => p.player_id)).toEqual([1, 2]);
    expect(next.agents.has(2)).toBe(true);
    // Known by its name now too: the server needn't send the list again.
    s.giveMarket({ pool: null });
    await next.market({ ask: "week" } as never);
    expect(s.markets[1].pool).toBe("p1");
    // A list the desk has read itself is newer than anything kept.
    s.giveMarket({ pool: [fa(3)] as never, pool_id: "p2" });
    await next.market({ ask: "week" } as never);
    next.recall(kept);
    expect(next.pool?.map((p) => p.player_id)).toEqual([3]);
  });

  test("a day's search is a list of its own; the week's record of a player is the one kept", async () => {
    const s = await opened();
    s.giveMarket({ pool: [fa(1, { game_days: [1, 3, 5] })] as never, pool_id: "week-1" });
    await s.link.market({ ask: "week" } as never);
    s.giveMarket({ pool: [fa(1, { game_days: [3] }), fa(8)] as never, pool_id: "day-1" });
    await s.link.market({ ask: "week", day: 3 } as never);
    expect(s.markets[1].pool).toBeUndefined();
    expect(s.link.agents.get(1)?.game_days).toEqual([1, 3, 5]);
    expect(s.link.agents.has(8)).toBe(true);
    expect(s.link.pool).toHaveLength(1);
  });
});
