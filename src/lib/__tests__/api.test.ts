import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { cancelAsk, cancelPickup, deleteTeamPreference, setAutopilot, stopStreamLane, updatePreferences } from "@cv/core/lib/generated/calls";
import { serve } from "./serve";

const getToken = async () => "token";
/** How long the backend waits for the durable flows before it does the work itself (its `restate_timeout_seconds`). */
const SERVER_WAITS = 15_000;

describe("how long a call is given", () => {
  const api = serve({
    "PUT /v1/internal/notifications/preferences": () => ({}),
    "DELETE /v1/internal/notifications/team-preferences/{team_id}": () => ({}),
    "PUT /v1/internal/ai/autopilot/{team_id}": () => ({}),
    "DELETE /v1/internal/ai/asks/{ask_id}": () => ({}),
    "DELETE /v1/internal/teams/{team_id}/pickups/{pickup_id}": () => ({}),
    "DELETE /v1/internal/teams/{team_id}/stream-lanes/{lane_id}": () => ({}),
  });
  const timers = spyOn(globalThis, "setTimeout");
  afterEach(() => timers.mockClear());
  afterAll(() => {
    api.mockRestore();
    timers.mockRestore();
  });

  const ask = { getToken };
  test.each([
    ["a save of settings", () => updatePreferences({ ...ask, body: {} })],
    ["a team back on its account's settings", () => deleteTeamPreference({ ...ask, path: { team_id: 1 } })],
    ["Dime's settings", () => setAutopilot({ ...ask, path: { team_id: 1 }, body: {} })],
    ["a cancelled ask", () => cancelAsk({ ...ask, path: { ask_id: 1 } })],
    ["a cancelled pickup", () => cancelPickup({ ...ask, path: { team_id: 1, pickup_id: 1 } })],
    ["a stopped lane", () => stopStreamLane({ ...ask, path: { team_id: 1, lane_id: 1 } })],
  ])("%s outwaits the server, which stores it itself when the flows don't answer", async (_, call) => {
    await call();
    const given = Math.max(...timers.mock.calls.map(([, ms]) => ms ?? 0));
    expect(given).toBeGreaterThan(SERVER_WAITS + 5_000);
  });
});
