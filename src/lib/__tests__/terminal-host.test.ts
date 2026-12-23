import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { answer, type HostDeps } from "@/components/desk/terminal-host";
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

function deps(queryClient: QueryClient): HostDeps {
  return {
    push: () => {},
    pathname: "/week",
    demo: false,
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
});
