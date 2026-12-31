import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { ApiError, GUEST_EXPIRED, GUEST_NEEDS_ACCOUNT, needsAccount, toApiError, userMessage } from "@cv/core/lib/api-error";
import { listHolds } from "@cv/core/lib/generated/calls";
import { beGuest, endGuest, forgetGuest, useGuest } from "@cv/core/lib/guest";

const GUEST = { token: "cvg_test", teamId: 41 };
let client: QueryClient;

beforeEach(() => {
  client = new QueryClient();
  useGuest.setState({ guest: null });
  useUIStore.setState({ selectedTeam: null });
});
afterEach(() => client.clear());

/** The last viewer's teams, as Home and Week cache them. */
function cacheTeams() {
  client.setQueryData(teamsKeys.lists(), []);
  client.setQueryData(overviewKeys.mine("user_1"), {});
  client.setQueryData(["rankings"], []);
}
const cached = () => client.getQueryCache().getAll().map((q) => q.queryKey);

describe("a guest", () => {
  test("starts on their team, with nobody else's list of teams", () => {
    cacheTeams();
    beGuest(client, GUEST);
    expect(useGuest.getState().guest).toEqual(GUEST);
    expect(useUIStore.getState().selectedTeam).toBe(41);
    expect(cached()).toEqual([["rankings"]]);
  });

  test("ends once: the reads that fail after it find no guest", () => {
    beGuest(client, GUEST);
    cacheTeams();
    expect(endGuest(client)).toEqual(GUEST);
    expect(useGuest.getState().guest).toBeNull();
    expect(useUIStore.getState().selectedTeam).toBeNull();
    expect(cached()).toEqual([["rankings"]]);
    expect(endGuest(client)).toBeNull();
  });

  test("isn't ended by a read of the guest before, which fails once its key is gone", async () => {
    const last = { token: "cvg_last", teamId: 40 };
    const spy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      Response.json({ status: "error", message: "", error_code: GUEST_EXPIRED }, { status: 401 })) as unknown as typeof fetch);
    const refused = (guest: typeof GUEST) =>
      listHolds({ getToken: async () => guest.token, path: { team_id: guest.teamId } })
        .then(() => null, (error) => toApiError(error).endedKey);
    beGuest(client, GUEST);
    expect(endGuest(client, await refused(last))).toBeNull();
    expect(useGuest.getState().guest).toEqual(GUEST);
    expect(endGuest(client, await refused(GUEST))).toEqual(GUEST);
    spy.mockRestore();
  });

  test("leaves alone the team an account has picked since", () => {
    beGuest(client, GUEST);
    useUIStore.getState().setSelectedTeam(7);
    endGuest(client);
    expect(useUIStore.getState().selectedTeam).toBe(7);
  });

  test("is forgotten by the API too, with the key that ends", async () => {
    beGuest(client, GUEST);
    const asked: Array<{ method?: string; path: string; key: string | null }> = [];
    const signedIn: Array<string | null> = [];
    const spy = spyOn(globalThis, "fetch").mockImplementation((async (url: string, init?: RequestInit) => {
      asked.push({ method: init?.method, path: new URL(url).pathname, key: new Headers(init?.headers).get("Authorization") });
      signedIn.push(new URL(url).searchParams.get("signed_in"));
      return Response.json({ status: "success", message: "", data: true });
    }) as typeof fetch);
    await forgetGuest(client);
    beGuest(client, GUEST);
    await forgetGuest(client, { signedIn: true });
    spy.mockRestore();
    const forgotten = { method: "DELETE", path: "/v1/internal/guest", key: "Bearer cvg_test" };
    expect(asked).toEqual([forgotten, forgotten]);
    expect(signedIn).toEqual(["false", "true"]);
  });

  test("is gone from this browser when the API can't be reached, and nobody hears of it", async () => {
    beGuest(client, GUEST);
    const spy = spyOn(globalThis, "fetch").mockImplementation((async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch);
    await forgetGuest(client);
    spy.mockRestore();
    expect(useGuest.getState().guest).toBeNull();
  });

  test("who never was one asks nothing", async () => {
    const spy = spyOn(globalThis, "fetch");
    await forgetGuest(client);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("what the API refuses a guest", () => {
  const refusal = (status: number, code: string, message: string) =>
    ApiError.fromResponse(new Response(null, { status }), { status: "error", message, error_code: code });

  test("an ended key says so, not that a session ended", () => {
    const err = refusal(401, GUEST_EXPIRED, "This league is no longer kept here. Add it again.");
    expect(userMessage(err)).toBe("This league is no longer kept here. Add it again.");
    expect(userMessage(ApiError.auth())).toContain("session expired");
    expect(needsAccount(err)).toBe(false);
  });

  test("a move takes an account", () => {
    const err = refusal(403, GUEST_NEEDS_ACCOUNT, "Make an account to do this.");
    expect(needsAccount(err)).toBe(true);
    expect(userMessage(err)).toBe("Make an account to do this.");
    expect(toApiError(err).retryable).toBe(false);
    expect(needsAccount(refusal(403, "OTHER", "No"))).toBe(false);
  });
});
