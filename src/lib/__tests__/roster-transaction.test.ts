import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { matchupKeys } from "@/hooks/useMatchup";
import { rereadMarketAfterRefusal } from "@/hooks/useRosterTransaction";
import {
  STALE_POOL_REASONS,
  dropBlockedReason,
  transactionError,
  transactionOutcomeCopy,
} from "../roster-transaction";
import { ApiError } from "../api-error";
import { MOCK_LINEUP_STATE } from "../../__fixtures__/lineupState";
import { writeBlockedCopy } from "../../types/lineup-editor";

function invalid(reason: string, message: string, playerId: number | null = 4396993): ApiError {
  const body = {
    status: "validation_error",
    message,
    error_code: "ROSTER_TRANSACTION_INVALID",
    data: { reason, player_id: playerId },
  };
  return ApiError.fromResponse(new Response(JSON.stringify(body), { status: 422 }), body);
}

describe("transactionOutcomeCopy", () => {
  const cam = { player_id: 4396993, name: "Cam Thomas", team: "BKN" };
  const monk = { player_id: 4066261, name: "Malik Monk", team: "SAC" };

  test("names both sides, or the one that happened", () => {
    expect(transactionOutcomeCopy({ added: cam, dropped: monk, verified: true })).toEqual({
      tone: "success",
      message: "Added Cam Thomas · dropped Malik Monk on ESPN",
    });
    expect(transactionOutcomeCopy({ added: cam, dropped: null, verified: true })).toEqual({
      tone: "success",
      message: "Added Cam Thomas on ESPN",
    });
    expect(transactionOutcomeCopy({ added: null, dropped: monk, verified: true })).toEqual({
      tone: "success",
      message: "Dropped Malik Monk on ESPN",
    });
  });

  test("made after today's first tip, it says the day it counts from", () => {
    const today = { nba_date: "2026-10-22" };
    expect(transactionOutcomeCopy({ added: cam, dropped: monk, verified: true, counts_from: "2026-10-23", lineup: today })).toEqual({
      tone: "success",
      message: "Added Cam Thomas · dropped Malik Monk on ESPN, counts from Fri, Oct 23",
    });
    expect(transactionOutcomeCopy({ added: cam, dropped: null, verified: true, counts_from: "2026-10-22", lineup: today }).message).toBe(
      "Added Cam Thomas on ESPN"
    );
  });

  test("an unconfirmed write is a warning", () => {
    expect(transactionOutcomeCopy({ added: cam, dropped: monk, verified: false })).toEqual({
      tone: "warning",
      message: "Sent to ESPN — not confirmed yet, check your roster",
    });
  });
});

describe("transactionError", () => {
  test("a 422 carries the server's reason, player and sentence", () => {
    expect(transactionError(invalid("drop_locked", "Malik Monk is locked — his game has started", 4066261))).toEqual({
      reason: "drop_locked",
      playerId: 4066261,
      message: "Malik Monk is locked — his game has started",
    });
  });

  test("a 409 ESPN rejection is ESPN's own sentence, with no reason", () => {
    const body = {
      status: "conflict",
      message: JSON.stringify({
        messages: ["Roster limit exceeded."],
        details: [{ shortMessage: "Too many players.", type: "TRAN_ROSTER_LIMIT" }],
      }),
      error_code: "ROSTER_WRITE_REJECTED",
      data: { espn_status: 409, espn_error_code: "TRAN_ROSTER_LIMIT" },
    };
    const err = ApiError.fromResponse(new Response(JSON.stringify(body), { status: 409 }), body);
    expect(transactionError(err)).toEqual({ reason: null, playerId: null, message: "Too many players." });
  });

  test("everything else is null", () => {
    expect(transactionError(null)).toBeNull();
    expect(transactionError(undefined)).toBeNull();
    expect(transactionError(new Error("boom"))).toBeNull();
    const body = { status: "conflict", message: "stale", error_code: "ROSTER_STALE", data: { lineup: MOCK_LINEUP_STATE } };
    expect(transactionError(ApiError.fromResponse(new Response(JSON.stringify(body), { status: 409 }), body))).toBeNull();
  });

  test("the pool-is-stale reasons are the three about the added player's availability", () => {
    expect([...STALE_POOL_REASONS].sort()).toEqual(["add_not_available", "add_not_found", "add_on_waivers"]);
    expect(STALE_POOL_REASONS.has("drop_locked")).toBe(false);
  });
});

describe("rereadMarketAfterRefusal", () => {
  /** The desks of teams 23 and 24 on screen; the market's key carries `read_at`, so a week read again asks it again. */
  async function refuse(error: unknown) {
    const client = new QueryClient();
    const reads = new Map([[23, 0], [24, 0]]);
    const stops = [...reads.keys()].map((team) =>
      new QueryObserver(client, {
        queryKey: matchupKeys.desk(team),
        queryFn: async () => ({ read_at: reads.set(team, reads.get(team)! + 1).get(team) }),
        staleTime: Infinity,
      }).subscribe(() => {})
    );
    await new Promise((r) => setTimeout(r, 0));
    expect([...reads.values()]).toEqual([1, 1]);
    rereadMarketAfterRefusal(client, 23, error);
    await new Promise((r) => setTimeout(r, 0));
    stops.forEach((stop) => stop());
    client.clear();
    return [...reads.values()];
  }

  test("a player who can't be had any more has that team's week read again, and its market with it", async () => {
    for (const reason of STALE_POOL_REASONS) expect(await refuse(invalid(reason, "He is not available"))).toEqual([2, 1]);
  });

  test("any other refusal says nothing about the market", async () => {
    expect(await refuse(invalid("drop_locked", "Malik Monk is locked"))).toEqual([1, 1]);
    expect(await refuse(new Error("boom"))).toEqual([1, 1]);
  });
});

describe("dropBlockedReason", () => {
  test("ESPN only, then the board's own gate, never waivers", () => {
    expect(dropBlockedReason({ state: MOCK_LINEUP_STATE, provider: "yahoo" })).toMatch(/ESPN teams/);
    expect(
      dropBlockedReason({
        state: { ...MOCK_LINEUP_STATE, can_write: false, write_blocked_reason: "writes_disabled" },
        provider: "espn",
      })
    ).toBe(writeBlockedCopy("writes_disabled"));
    expect(dropBlockedReason({ state: null, provider: "espn" })).toBeNull();
    expect(dropBlockedReason({ state: MOCK_LINEUP_STATE, provider: "espn" })).toBeNull();
  });
});
