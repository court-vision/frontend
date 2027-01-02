import { describe, expect, test } from "bun:test";
import { ApiError } from "@cv/core/lib/api-error";
import { cancelRefusal, pickupNote, pickupViews } from "@cv/core/lib/pickups";
import { DEMO_DAYS, DEMO_STREAMERS, demoScheduledPickup } from "@cv/core/lib/week-demo";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";

const camara = DEMO_STREAMERS.find((s) => s.name === "Toumani Camara")!;
const daniels = DEMO_STREAMERS.find((s) => s.name === "Dyson Daniels")!;
const pending = demoScheduledPickup(1, camara, null, 5);
const settled = (over: Partial<ScheduledPickup>): ScheduledPickup => ({ ...demoScheduledPickup(9, daniels, null, 4), ...over });

test("the demo's pickups are timed by the first tips of its own games", () => {
  const thursday = "2026-11-13T00:30:00.000Z"; // 7:30 PM ET
  const friday = "2026-11-14T00:00:00.000Z"; // 7 PM ET
  expect([settled({}).not_before_at, settled({}).deadline_at]).toEqual([thursday, friday]);
  expect(pending.not_before_at).toBe(friday);
});

describe("pickupViews", () => {
  test("pending first, then those that didn't go through for a day of this week; made and cancelled ones left out", () => {
    const views = pickupViews(
      {
        pending: [pending],
        recent: [
          settled({ id: 2, status: "executed", seated_slot: "PG" }),
          settled({ id: 3, status: "cancelled" }),
          settled({ id: 4, status: "skipped", reason: "unavailable", nba_date: "2026-11-02" }),
          settled({ id: 5, status: "expired", reason: "deadline" }),
        ],
      },
      DEMO_DAYS
    );
    // The one made is on the roster from his day (that day's board has him), not in this list.
    expect(views.map((v) => [v.id, v.status, v.day])).toEqual([
      [1, "pending", 5],
      [5, "expired", 4],
    ]);
    expect(views[1].note).toBe("Expired: that day's games started first");
  });

  test("a stream lane's pickups leave the list only while that lane's row shows them", () => {
    const list = {
      pending: [{ ...pending, id: 11, lane_id: 3 }, { ...pending, id: 14, lane_id: 4 }],
      recent: [settled({ id: 12, status: "executed", lane_id: 3 }), settled({ id: 13, status: "failed", lane_id: 2 })],
    };
    // Lanes 3 and 4 are open and drawn: their pickups are in their rows. Lane 2 has ended: its pickup stays here.
    expect(pickupViews(list, DEMO_DAYS, [3, 4]).map((v) => [v.id, v.lane])).toEqual([[13, true]]);
    expect(pickupViews(list, DEMO_DAYS, [3]).map((v) => v.id)).toEqual([14, 13]);
    // No lane row (none open, or the lanes didn't load): every pickup not yet made shows, marked as a lane's.
    expect(pickupViews(list, DEMO_DAYS, []).map((v) => [v.id, v.status, v.lane])).toEqual([
      [11, "pending", true],
      [14, "pending", true],
      [13, "failed", true],
    ]);
    expect(pickupViews({ pending: [pending], recent: [] }, DEMO_DAYS, [3])[0].lane).toBe(false);
  });

  test("a pending pickup for another week keeps its date and no day", () => {
    const later = { ...pending, id: 7, nba_date: "2026-11-17" };
    expect(pickupViews({ pending: [later], recent: [] }, DEMO_DAYS)[0]).toMatchObject({ day: null, date: "2026-11-17" });
  });
});

describe("pickupNote", () => {
  test("says why a pickup waits, or how it settled", () => {
    expect(pickupNote({ status: "pending", reason: null, seated_slot: null, detail: null })).toBeNull();
    expect(pickupNote({ status: "pending", reason: "add_on_waivers", seated_slot: null, detail: null })).toBe("Waiting: he's on waivers");
    expect(pickupNote({ status: "executed", reason: null, seated_slot: null, detail: null })).toBe("Added, on the bench");
    expect(pickupNote({ status: "skipped", reason: "unavailable", seated_slot: null, detail: null })).toBe("Skipped: he was no longer available");
    expect(pickupNote({ status: "failed", reason: "espn_rejected", seated_slot: null, detail: "Roster limit" })).toBe("Failed: Roster limit");
    expect(pickupNote({ status: "expired", reason: "some_new_reason", seated_slot: null, detail: null })).toBe("Expired: some new reason");
  });

  test("a pickup that claims him off waivers says where the claim is, and how it ended", () => {
    const note = (status: ScheduledPickup["status"], reason: string | null, over: Partial<ScheduledPickup> = {}) =>
      pickupNote({ status, reason, seated_slot: null, detail: null, claim_on_waivers: true, ...over });
    expect(note("pending", null)).toBe("Claims him off waivers");
    expect(note("pending", "claim_in")).toBe("Waiting: the claim is in, and ESPN runs it overnight");
    expect(note("executed", "claim_won", { seated_slot: "UT" })).toBe("Won on a waiver claim, starting at UT");
    expect(note("skipped", "claim_lost")).toBe("Skipped: another team's claim got him");
    expect(note("failed", "claim_failed", { detail: "ESPN ran the claim and said NEWRULE" })).toBe("Failed: ESPN ran the claim and said NEWRULE");
  });

  test("a pickup whose drop was protected since is an add only, or skipped", () => {
    expect(pickupNote({ status: "executed", reason: "drop_protected", seated_slot: null, detail: null })).toBe(
      "Added, on the bench, nothing dropped: the player to drop is protected"
    );
    expect(pickupNote({ status: "skipped", reason: "drop_protected", seated_slot: null, detail: null })).toBe(
      "Skipped: the player to drop is protected"
    );
    expect(pickupNote({ status: "pending", reason: "protections_unread", seated_slot: null, detail: null })).toBe(
      "Waiting: your protected players couldn't be read"
    );
  });

  test("a pickup Dime scheduled, stopped when it came due, says why", () => {
    expect(pickupNote({ status: "skipped", reason: "dime_paused", seated_slot: null, detail: null })).toBe("Skipped: Dime is paused on this team");
    expect(pickupNote({ status: "skipped", reason: "dime_reserve", seated_slot: null, detail: null })).toBe(
      "Skipped: it would have used the add Dime keeps for you"
    );
  });
});

describe("cancelRefusal", () => {
  const refused = (code: string, message: string, data: unknown = null) => {
    const body = { status: "conflict", message, error_code: code, data };
    return ApiError.fromResponse(new Response(JSON.stringify(body), { status: 409 }), body);
  };

  test("a pickup being made right now is an error, in the server's words", () => {
    const err = refused(
      "SCHEDULED_PICKUP_IN_PROGRESS",
      "That pickup is being attempted right now and cannot be cancelled — check back in a few minutes",
      { status: "pending" }
    );
    expect(cancelRefusal(err)).toEqual({
      tone: "error",
      message: "That pickup is being attempted right now and cannot be cancelled — check back in a few minutes",
    });
  });

  test("one that settled first: an error only if it ran", () => {
    const notPending = (status: string) =>
      cancelRefusal(refused("SCHEDULED_PICKUP_NOT_PENDING", "That pickup is no longer pending", { status }));
    expect(notPending("executed")).toEqual({ tone: "error", message: "Too late to cancel: that pickup already ran" });
    expect(notPending("cancelled")).toEqual({ tone: "info", message: "That pickup was already cancelled" });
    expect(notPending("expired")).toEqual({ tone: "info", message: "That pickup is no longer pending" });
  });

  test("a cancel that never got an answer is an error", () => {
    expect(cancelRefusal(ApiError.network(new TypeError("Failed to fetch")))).toEqual({
      tone: "error",
      message: "Can't reach the Court Vision API — check your connection and retry",
    });
  });
});
