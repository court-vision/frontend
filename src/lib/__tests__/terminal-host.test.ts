import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { answer, type HostDeps } from "@/components/desk/terminal-host";
import * as demoWeek from "@cv/core/desks/week/useDemoWeek";
import { onTerminalDrop } from "@/components/desk/useTerminal";
import { lineupKeys } from "@cv/core/hooks/useLineupEditor";
import type { components } from "@cv/core/types/generated/api";
import { serve } from "./serve";

type S = components["schemas"];

const TEAM = 21;
const PLAN = "POST /v1/internal/terminal/{team_id}/plans";
const SEND = "POST /v1/internal/terminal/{team_id}/plans/{plan_id}/send";
const SAMPLE_PLAN = "POST /v1/week/sample/terminal/plans";
const made = () => ({ ok: true, message: "ESPN made it" });
const unanswered = () => {
  throw new Error("network down");
};
const WEMBY = 4278073;
const player = (espnId: number, name: string): NonNullable<S["KeptWritePlan"]["add"]> => ({ who: { name, nbaId: null, espnId }, team: null, ros: null, avg: null });

/** A plan as the server prints it: an add with a drop, made now or scheduled for a later day. */
function addPlan(id: number, scheduled: boolean): S["KeptWritePlan"] {
  return {
    id,
    kind: "add",
    team: "James's Finest Team",
    day: scheduled ? "Thu 12/24" : null,
    moves: [],
    carries: null,
    add: player(77, "A Free Agent"),
    games: 2,
    lands: null,
    drop: player(WEMBY, "Victor Wembanyama"),
    timing: scheduled ? null : "Made now, counts today",
    leaves: null,
    scheduled,
    gain: 3.1,
    addsLeft: 2,
    choice: false,
    over: null,
    benched: false,
  };
}

function deps(queryClient: QueryClient, demo = false): HostDeps {
  return {
    push: () => {},
    pathname: "/week",
    demo,
    page: { path: ["week"] } as unknown as HostDeps["page"],
    getToken: async () => "t",
    userId: "u",
    queryClient,
    setSelectedTeam: () => {},
    blur: () => {},
    event: () => {},
  };
}

describe("a send the terminal made", () => {
  let dropped: Array<[number, number]>;
  let stop: () => void;
  const spies: Array<{ mockRestore: () => void }> = [];

  beforeEach(() => {
    dropped = [];
    stop = onTerminalDrop((team, espn) => dropped.push([team, espn]));
  });
  afterEach(() => {
    stop();
    spies.splice(0).forEach((s) => s.mockRestore());
  });

  /** Whether today's board was read again: what a send that changed the roster has done. */
  let readAgain: boolean;

  async function planAndSend(plan: S["KeptWritePlan"]) {
    spies.push(serve({ [PLAN]: () => ({ plan }), [SEND]: made }));
    const queryClient = new QueryClient();
    const read = spyOn(queryClient, "invalidateQueries");
    const d = deps(queryClient);
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "add", fa: 77, drop: WEMBY } }, d);
    const sent = JSON.parse(await answer("send", { id: plan.id, teamId: TEAM }, d));
    readAgain = read.mock.calls.some(([f]) => (f as { queryKey: unknown[] }).queryKey.join() === lineupKeys.state(TEAM).join());
    return sent;
  }

  test("an add made now tells the Week desks of the drop, and has the team read again", async () => {
    expect((await planAndSend(addPlan(501, false))).ok.ok).toBe(true);
    expect(dropped).toEqual([[TEAM, WEMBY]]);
    expect(readAgain).toBe(true);
  });

  test("a pickup scheduled for a later day drops nobody now and reads nothing again", async () => {
    expect((await planAndSend(addPlan(502, true))).ok.ok).toBe(true);
    expect(dropped).toEqual([]);
    expect(readAgain).toBe(false);
  });

  test("a pickup called off drops nobody: the player it would have dropped stays", async () => {
    expect((await planAndSend({ ...addPlan(503, false), kind: "cancel", day: "Thu 12/24" })).ok.ok).toBe(true);
    expect(dropped).toEqual([]);
    expect(readAgain).toBe(false);
  });
});

describe("the roster lock from the terminal", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => spies.splice(0).forEach((s) => s.mockRestore()));

  for (const answered of [true, false]) {
    test(`protecting him ${answered ? "drops nobody" : "with no answer"}: who is protected and what it calls off are read again`, async () => {
      const dropped: number[] = [];
      const stop = onTerminalDrop((_, espn) => dropped.push(espn));
      const plan: S["KeptLockPlan"] = {
        id: 701,
        kind: "protect",
        team: "James's Finest Team",
        add: { who: { name: "Victor Wembanyama", nbaId: null, espnId: WEMBY }, team: "SAS" },
        cancels: ["the pickup of A Free Agent on Thu 12/24"],
      };
      spies.push(serve({ [PLAN]: () => ({ plan }), [SEND]: answered ? made : unanswered }));
      const queryClient = new QueryClient();
      const read = spyOn(queryClient, "invalidateQueries");
      const d = deps(queryClient);
      await answer("plan", { teamId: TEAM, day: null, op: { kind: "protect", p: WEMBY } }, d);
      await answer("send", { id: 701, teamId: TEAM }, d);
      stop();
      const keys = read.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey);
      expect(keys).toContainEqual(["rosterProtections", TEAM]);
      expect(keys).toContainEqual(["pickups", TEAM]);
      expect(dropped).toEqual([]);
    });
  }
});

describe("a send with no answer, and plans from another world", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => {
    spies.splice(0).forEach((s) => s.mockRestore());
  });

  test("a scheduled pickup whose send went unanswered has the pickups read again, and is not sent again", async () => {
    const plan = addPlan(601, true);
    const api = serve({ [PLAN]: () => ({ plan }), [SEND]: unanswered });
    spies.push(api);
    const queryClient = new QueryClient();
    const read = spyOn(queryClient, "invalidateQueries");
    const d = deps(queryClient);
    await answer("plan", { teamId: TEAM, day: 3, op: { kind: "add", fa: 77, drop: WEMBY } }, d);
    const sent = JSON.parse(await answer("send", { id: 601, teamId: TEAM }, d));
    expect(sent.err).toBeDefined();
    expect(read.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey)).toContainEqual(["pickups", TEAM]);
    expect(JSON.parse(await answer("send", { id: 601, teamId: TEAM }, d)).ok.ok).toBe(false);
    expect(api.to(SEND)).toHaveLength(1);
  });

  test("a signed-in team's plan is never sent from the demo", async () => {
    const plan = addPlan(602, false);
    const api = serve({ [PLAN]: () => ({ plan }), [SEND]: made });
    spies.push(api);
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "add", fa: 77, drop: WEMBY } }, deps(new QueryClient()));
    const sent = JSON.parse(await answer("send", { id: 602, teamId: TEAM }, deps(new QueryClient(), true)));
    expect(sent.ok).toEqual({ ok: false, message: "that plan is gone: run it again" });
    expect(api.to(SEND)).toEqual([]);
  });

  test("a demo plan is sent only if the sample still plans it the same at its y", async () => {
    const { id: _, ...printed } = addPlan(0, false);
    const sentEntry = { do: "roster" as const, add: 77, drop: WEMBY };
    const plans = [
      { plan: printed, sent: sentEntry },
      { plan: printed, sent: sentEntry },
      { plan: printed, sent: sentEntry },
      { plan: { ...printed, gain: 1.4 }, sent: sentEntry },
    ];
    const api = serve({ [SAMPLE_PLAN]: () => plans.shift() });
    const send = spyOn(demoWeek, "demoSendPlanned").mockResolvedValue(undefined);
    spies.push(api, send);
    const d = deps(new QueryClient(), true);
    const op = { kind: "add", fa: 77, drop: WEMBY };
    const first = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op }, d)).ok.plan.id;
    expect(JSON.parse(await answer("send", { id: first, teamId: TEAM }, d)).ok.ok).toBe(true);
    expect(send).toHaveBeenCalledWith(sentEntry);
    const second = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op }, d)).ok.plan.id;
    const late = JSON.parse(await answer("send", { id: second, teamId: TEAM }, d)).ok;
    expect(late.ok).toBe(false);
    expect(late.message).toBe("the sample changed since this plan: nothing sent, run it again");
    expect(send).toHaveBeenCalledTimes(1);
    expect(api.to(SAMPLE_PLAN)).toHaveLength(4);
  });
});

describe("a move Dime proposed", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => {
    spies.splice(0).forEach((s) => s.mockRestore());
  });

  test("is planned by its chip and, once sent, has the AI desk read its chips again", async () => {
    const plan = addPlan(701, false);
    const api = serve({ [PLAN]: () => ({ plan }), [SEND]: made });
    spies.push(api);
    const queryClient = new QueryClient();
    const read = spyOn(queryClient, "invalidateQueries");
    const d = deps(queryClient);
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "chip", proposal: 88 } }, d);
    expect(api.to(PLAN)[0].body).toMatchObject({ day: null, op: { kind: "chip", proposal: 88 } });
    expect(JSON.parse(await answer("send", { id: 701, teamId: TEAM }, d)).ok.ok).toBe(true);
    expect(read.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey)).toContainEqual(["ai", "u"]);
  });

  test("is not planned in the demo", async () => {
    const api = serve({ [SAMPLE_PLAN]: () => null });
    spies.push(api);
    const said = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op: { kind: "chip", proposal: 88 } }, deps(new QueryClient(), true)));
    expect(said.err.message).toBe("the demo has no moves of Dime's to send");
    expect(api.to(SAMPLE_PLAN)).toEqual([]);
  });
});
