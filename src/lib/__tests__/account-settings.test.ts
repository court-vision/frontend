import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { aiKeys } from "@cv/core/hooks/useAi";
import { notificationKeys } from "@cv/core/hooks/useNotificationPreferences";
import { accessUnknown, liveSaves } from "@cv/core/desks/account/settings";
import { accountPick, alertPick, autoPick } from "@cv/core/desks/account/table";
import { DEMO_PREFS, demoDimeTeam, idleDemoDime } from "@cv/core/lib/account-demo";
import { ApiError } from "@cv/core/lib/api-error";
import { setAutopilot, upsertTeamPreference } from "@cv/core/lib/generated/calls";
import type { NotificationPreference, NotificationTeamPreference, NotificationTeamPreferenceRequest } from "@cv/core/types/notifications";

const NONE = { has_override: false, lineup_alerts_enabled: null, alert_minutes_before: null, auto_lineup_enabled: null, late_scratch_level: null, daily_actions_level: null, email: null, channels: null };

// ---- the server: what it holds, which somebody on another screen may change too
let base: NotificationPreference;
let teams: NotificationTeamPreference[];
let sent: Array<{ to: string; body: unknown }>;
/** The answer to the next write is lost: it is stored all the same. */
let lose: boolean;

const dimeOf = (id: number) => demoDimeTeam(idleDemoDime(id), base, teams.find((t) => t.team_id === id));
function elsewhere(id: number, data: NotificationTeamPreferenceRequest) {
  const row = { ...NONE, team_id: id, ...teams.find((t) => t.team_id === id), ...data, has_override: true } as NotificationTeamPreference;
  teams = [...teams.filter((t) => t.team_id !== id), row];
  return row;
}
function answer(method: string, path: string, body: never): unknown {
  if (path.endsWith("/ai/checkins")) return { teams: [1, 2].map(dimeOf), checkins: [] };
  if (path.endsWith("/team-preferences")) return teams;
  if (path.endsWith("/preferences")) return method === "GET" ? base : (base = { ...base, ...(body as object) });
  const id = Number(path.split("/").pop());
  if (path.includes("/team-preferences/") && method === "PUT") return elsewhere(id, body);
  if (path.includes("/team-preferences/") && method === "DELETE") return void (teams = teams.filter((t) => t.team_id !== id));
  throw new Error(`${method} ${path}`);
}

const realFetch = globalThis.fetch;
beforeEach(() => {
  base = { ...DEMO_PREFS, lineup_alerts_enabled: true, auto_lineup_enabled: false, late_scratch_level: "off", daily_actions_level: "off", delivery: "email", channels: {} };
  teams = [];
  sent = [];
  lose = false;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const [method, path] = [init?.method ?? "GET", new URL(String(url)).pathname];
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") sent.push({ to: path.replace(/.*\/notifications\//, ""), body });
    const data = answer(method, path, body as never) ?? null;
    if (lose && method !== "GET") throw new TypeError("Network request failed");
    return Response.json({ status: "success", message: "", data });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A screen of this account's settings; with CV AI, Dime's table was read before. */
function screen({ dime = false, getToken = async () => "key" }: { dime?: boolean; getToken?: () => Promise<string | null> } = {}) {
  const queryClient = new QueryClient();
  if (dime) queryClient.setQueryData(aiKeys.checkins("me"), { teams: [1, 2].map(dimeOf), checkins: [] });
  const saves = liveSaves({
    getToken,
    userId: "me",
    queryClient,
    saveTeam: ({ teamId, data }) => upsertTeamPreference({ getToken, path: { team_id: teamId }, body: data }),
    clearTeam: async (teamId) => void (teams = teams.filter((t) => t.team_id !== teamId)),
    setAutopilot: ({ teamId, change }) => setAutopilot({ getToken, path: { team_id: teamId }, body: change }),
  });
  return { ...saves, queryClient };
}
const team = (id: number) => teams.find((t) => t.team_id === id);

describe("a pick is worked out from what is stored when it is saved", () => {
  for (const dime of [false, true]) {
    test(`an alert's leaves an automation that was switched on elsewhere${dime ? ", with CV AI" : ""}`, async () => {
      const phone = screen({ dime });
      elsewhere(1, { lineup_alerts_enabled: true, auto_lineup_enabled: true, late_scratch_level: "act" });
      await phone.changeTeam(1, (t) => alertPick("lineup", "push", t));
      await phone.changeTeam(1, (t) => alertPick("late_scratch", "push", t));
      expect(team(1)).toMatchObject({ lineup_alerts_enabled: true, auto_lineup_enabled: true, late_scratch_level: "act", channels: { lineup_alert: "push", auto_lineup: "push", late_scratch: "push" } });
    });
  }

  test("an automation's leaves the way an alert was given elsewhere", async () => {
    elsewhere(1, { lineup_alerts_enabled: true, auto_lineup_enabled: true });
    const phone = screen();
    elsewhere(1, { channels: { lineup_alert: "off", auto_lineup: "off" } });
    await phone.changeTeam(1, (t) => autoPick("lineup", "off", t));
    expect(team(1)).toMatchObject({ lineup_alerts_enabled: false, auto_lineup_enabled: false });
  });

  test("one that is stored already sends nothing, and the screen takes what was read", async () => {
    const phone = screen();
    elsewhere(1, { channels: { stream_lane: "push" } });
    await phone.changeTeam(1, (t) => alertPick("stream_lane", "push", t));
    expect(sent).toEqual([]);
    expect(phone.queryClient.getQueryData<NotificationTeamPreference[]>(notificationKeys.teamPreferences())).toEqual(teams);
  });

  test("a read that began before it doesn't land over what was read", async () => {
    const phone = screen();
    const key = notificationKeys.preferences();
    const late = phone.queryClient.fetchQuery({ queryKey: key, queryFn: () => new Promise((done) => setTimeout(done, 20, { ...base, alert_minutes_before: 30 })) });
    base = { ...base, alert_minutes_before: 90 };
    await Promise.all([late.catch(() => {}), phone.changeTeam(1, () => null)]);
    await new Promise((done) => setTimeout(done, 30));
    expect(phone.queryClient.getQueryData<NotificationPreference>(key)?.alert_minutes_before).toBe(90);
  });

  test.each([0, 5])("one that was asked %i ms before another team's save doesn't land over it", async (ms) => {
    const page = screen({ dime: true });
    const key = aiKeys.checkins("me");
    const real = globalThis.fetch;
    let arrive = () => {};
    const held = new Promise<void>((done) => (arrive = done));
    // What the second team's save read, on its way for longer than the first team's whole save
    globalThis.fetch = (async (...asked: Parameters<typeof fetch>) => {
      const answer = await real(...asked);
      await held;
      return answer;
    }) as typeof fetch;
    const asked = Date.now();
    const clock = spyOn(Date, "now").mockReturnValue(asked);
    const second = page.changeTeam(2, () => null);
    await Promise.resolve();
    clock.mockReturnValue(asked + ms);
    globalThis.fetch = real;
    const saved = { teams: [], checkins: [] };
    page.queryClient.setQueryData(key, saved);
    clock.mockRestore();
    arrive();
    await second;
    expect([page.queryClient.getQueryData<object>(key), page.queryClient.getQueryState(key)?.isInvalidated]).toEqual([saved, true]);
  });

  test("what comes back after its person signed out is not left for the next one", async () => {
    let token: string | null = "key";
    const phone = screen({ dime: true, getToken: async () => token });
    const read = phone.changeTeam(1, () => null);
    await Promise.resolve();
    token = null;
    phone.queryClient.clear();
    await read;
    expect(phone.queryClient.getQueryCache().getAll()).toEqual([]);
  });

  test("handing a team's alerts back keeps what runs there now", async () => {
    elsewhere(1, { channels: { stream_lane: "push" } });
    const page = screen();
    elsewhere(1, { lineup_alerts_enabled: true, auto_lineup_enabled: true });
    await page.clearTeamAlerts(1);
    expect(team(1)).toMatchObject({ lineup_alerts_enabled: true, auto_lineup_enabled: true, channels: null });
    elsewhere(2, { channels: { stream_lane: "push" } });
    await page.clearTeamAlerts(2);
    expect(team(2)).toBeUndefined();
  });
});

test("a save whose answer was lost is read again", async () => {
  const phone = screen({ dime: true });
  const keys = [notificationKeys.preferences(), notificationKeys.teamPreferences(), aiKeys.checkins("me")];
  // What is on screen was read a while ago, not in this same millisecond
  await Bun.sleep(2);
  await phone.changeTeam(1, () => null);
  const old = () => keys.map((k) => phone.queryClient.getQueryState(k)!.isInvalidated);
  expect(old()).toEqual([false, false, false]);
  lose = true;
  await expect(phone.changeTeam(1, (t) => alertPick("late_scratch", "push", t))).rejects.toThrow();
  expect(team(1)?.late_scratch_level).toBe("notify");
  expect(old()).toEqual([true, true, true]);
});

test("the account's lineup alert coming on starts no team's lineup", async () => {
  // From before Nov 15: the team's own auto-lineup under the account's alert, which is off
  base = { ...base, lineup_alerts_enabled: false };
  elsewhere(1, { auto_lineup_enabled: true });
  elsewhere(2, { lineup_alerts_enabled: true, auto_lineup_enabled: true });
  await screen().patchPrefs(accountPick("lineup", "email", false));
  expect(base.lineup_alerts_enabled).toBe(true);
  expect(sent.map((s) => s.to)).toEqual(["team-preferences/1", "preferences"]);
  expect([team(1)?.auto_lineup_enabled, team(2)?.auto_lineup_enabled]).toEqual([false, true]);
});

test("only an answer says that the account has no CV AI", () => {
  const failed = (code: string | null) => new ApiError({ message: "", status: code ? 503 : 0, kind: code ? "server" : "network", code });
  expect(accessUnknown({ data: undefined, error: failed("AI_DISABLED") })).toBeNull();
  expect(accessUnknown({ data: undefined, error: null })).toBeNull();
  expect(accessUnknown({ data: undefined, error: failed(null) })).toBeString();
});
