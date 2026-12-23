import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { answer, type HostDeps } from "@/components/desk/terminal-host";
import * as demoWeek from "@/components/week/useDemoWeek";
import { onTerminalDrop } from "@/components/desk/useTerminal";
import { apiClient } from "@/lib/api";
import { cancelCatchUp, catchUpPending } from "@/lib/catch-up-reads";
import type { Plan, PlanPlayer } from "@/lib/terminal-data";

const TEAM = 21;
const WEMBY = 4278073;
const player = (espnId: number, name: string): PlanPlayer => ({ who: { name, nbaId: null, espnId }, team: null, ros: null, avg: null });

/** A plan as the server prints it: an add with a drop, made now or scheduled for a later day. */
function addPlan(id: number, scheduled: boolean): Plan {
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
    cancelCatchUp(TEAM);
  });

  async function planAndSend(plan: Plan) {
    spies.push(spyOn(apiClient, "planTerminalWrite").mockResolvedValue({ data: { plan }, message: "" }));
    spies.push(spyOn(apiClient, "sendTerminalPlan").mockResolvedValue({ ok: true, message: "ESPN made it" }));
    const d = deps(new QueryClient());
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "add", fa: 77, drop: WEMBY } }, d);
    return JSON.parse(await answer("send", { id: plan.id, teamId: TEAM }, d));
  }

  test("an add made now tells the Week desks of the drop, and reads the team again a few seconds on", async () => {
    expect((await planAndSend(addPlan(501, false))).ok.ok).toBe(true);
    expect(dropped).toEqual([[TEAM, WEMBY]]);
    expect(catchUpPending(TEAM)).toBe(true);
  });

  test("a pickup scheduled for a later day drops nobody now and reads nothing again", async () => {
    expect((await planAndSend(addPlan(502, true))).ok.ok).toBe(true);
    expect(dropped).toEqual([]);
    expect(catchUpPending(TEAM)).toBe(false);
  });

  test("a pickup called off drops nobody: the player it would have dropped stays", async () => {
    expect((await planAndSend({ ...addPlan(503, false), kind: "cancel", day: "Thu 12/24" })).ok.ok).toBe(true);
    expect(dropped).toEqual([]);
    expect(catchUpPending(TEAM)).toBe(false);
  });
});

describe("the roster lock from the terminal", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => spies.splice(0).forEach((s) => s.mockRestore()));

  for (const answered of [true, false]) {
    test(`protecting him ${answered ? "drops nobody" : "with no answer"}: who is protected and what it calls off are read again`, async () => {
      const dropped: number[] = [];
      const stop = onTerminalDrop((_, espn) => dropped.push(espn));
      const plan: Plan = { ...addPlan(701, false), kind: "protect", add: player(WEMBY, "Victor Wembanyama"), drop: null, cancels: ["the pickup of A Free Agent on Thu 12/24"] };
      spies.push(spyOn(apiClient, "planTerminalWrite").mockResolvedValue({ data: { plan }, message: "" }));
      const send = spyOn(apiClient, "sendTerminalPlan");
      spies.push(answered ? send.mockResolvedValue({ ok: true, message: "" }) : send.mockRejectedValue(new Error("network down")));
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
      // ESPN has no part in it: nothing to wait for.
      expect(catchUpPending(TEAM)).toBe(false);
    });
  }
});

describe("a send with no answer, and plans from another world", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => {
    spies.splice(0).forEach((s) => s.mockRestore());
    cancelCatchUp(TEAM);
  });

  test("a scheduled pickup whose send went unanswered has the pickups read again, and is not sent again", async () => {
    const plan = addPlan(601, true);
    spies.push(spyOn(apiClient, "planTerminalWrite").mockResolvedValue({ data: { plan }, message: "" }));
    const sendSpy = spyOn(apiClient, "sendTerminalPlan").mockRejectedValue(new Error("network down"));
    spies.push(sendSpy);
    const queryClient = new QueryClient();
    const read = spyOn(queryClient, "invalidateQueries");
    const d = deps(queryClient);
    await answer("plan", { teamId: TEAM, day: 3, op: { kind: "add", fa: 77, drop: WEMBY } }, d);
    const sent = JSON.parse(await answer("send", { id: 601, teamId: TEAM }, d));
    expect(sent.err).toBeDefined();
    expect(read.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey)).toContainEqual(["pickups", TEAM]);
    expect(JSON.parse(await answer("send", { id: 601, teamId: TEAM }, d)).ok.ok).toBe(false);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  test("a signed-in team's plan is never sent from the demo", async () => {
    const plan = addPlan(602, false);
    spies.push(spyOn(apiClient, "planTerminalWrite").mockResolvedValue({ data: { plan }, message: "" }));
    const sendSpy = spyOn(apiClient, "sendTerminalPlan").mockResolvedValue({ ok: true, message: "ESPN made it" });
    spies.push(sendSpy);
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "add", fa: 77, drop: WEMBY } }, deps(new QueryClient()));
    const sent = JSON.parse(await answer("send", { id: 602, teamId: TEAM }, deps(new QueryClient(), true)));
    expect(sent.ok).toEqual({ ok: false, message: "that plan is gone: run it again" });
    expect(sendSpy).not.toHaveBeenCalled();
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
    const planSpy = spyOn(apiClient, "planSampleTerminalWrite").mockImplementation(async () => plans.shift()!);
    spies.push(planSpy);
    const made = spyOn(demoWeek, "demoSendPlanned").mockResolvedValue(undefined);
    spies.push(made);
    const d = deps(new QueryClient(), true);
    const op = { kind: "add", fa: 77, drop: WEMBY };
    const first = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op }, d)).ok.plan.id;
    expect(JSON.parse(await answer("send", { id: first, teamId: TEAM }, d)).ok.ok).toBe(true);
    expect(made).toHaveBeenCalledWith(sentEntry);
    const second = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op }, d)).ok.plan.id;
    const late = JSON.parse(await answer("send", { id: second, teamId: TEAM }, d)).ok;
    expect(late.ok).toBe(false);
    expect(late.message).toBe("the sample changed since this plan: nothing sent, run it again");
    expect(made).toHaveBeenCalledTimes(1);
    expect(planSpy).toHaveBeenCalledTimes(4);
  });
});

describe("a move Dime proposed", () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => {
    spies.splice(0).forEach((s) => s.mockRestore());
    cancelCatchUp(TEAM);
  });

  test("is planned by its chip and, once sent, has the AI desk read its chips again", async () => {
    const plan = addPlan(701, false);
    const planSpy = spyOn(apiClient, "planTerminalWrite").mockResolvedValue({ data: { plan }, message: "" });
    spies.push(planSpy, spyOn(apiClient, "sendTerminalPlan").mockResolvedValue({ ok: true, message: "ESPN made it" }));
    const queryClient = new QueryClient();
    const read = spyOn(queryClient, "invalidateQueries");
    const d = deps(queryClient);
    await answer("plan", { teamId: TEAM, day: null, op: { kind: "chip", proposal: 88 } }, d);
    expect(planSpy.mock.calls[0][2]).toMatchObject({ day: null, op: { kind: "chip", proposal: 88 } });
    expect(JSON.parse(await answer("send", { id: 701, teamId: TEAM }, d)).ok.ok).toBe(true);
    expect(read.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey)).toContainEqual(["ai", "u"]);
  });

  test("is not planned in the demo", async () => {
    const planSpy = spyOn(apiClient, "planSampleTerminalWrite");
    spies.push(planSpy);
    const said = JSON.parse(await answer("plan", { teamId: TEAM, day: null, op: { kind: "chip", proposal: 88 } }, deps(new QueryClient(), true)));
    expect(said.err.message).toBe("the demo has no moves of Dime's to send");
    expect(planSpy).not.toHaveBeenCalled();
  });
});
