import { describe, expect, test } from "bun:test";
import { draftingNow, roomsInOrder, seatToCome } from "@cv/core/desks/draft/format";
import { NO_TEAM, createFormStart, importFormStart, newRoomBody, recapExit, roomInTheWay, seatFromEspn, type NewRoom, type TeamChoice } from "@cv/core/desks/draft/model";
import { ApiError } from "@cv/core/lib/api-error";
import type { DraftSession } from "@cv/core/types/draft";

const HOME: TeamChoice = { id: 22, name: "The Sunday Run", tag: "ESPN · PTS", sport: "nba", espn: true };
const WORK: TeamChoice = { id: 40, name: "Office League", tag: "ESPN · CATS", sport: "nba", espn: true };
const YAHOO: TeamChoice = { id: 31, name: "Paint Beasts", tag: "YAHOO · PTS", sport: "nba", espn: false };

describe("createFormStart", () => {
  test("starts on the selected team; an ESPN league's room follows its ESPN draft", () => {
    expect(createFormStart([YAHOO, HOME], HOME.id)).toEqual({ teamId: HOME.id, kind: "live" });
    expect(createFormStart([YAHOO, HOME], YAHOO.id)).toEqual({ teamId: YAHOO.id, kind: "mock" });
  });

  test("no league, as a mock, when the selected team is not one of yours", () => {
    expect(createFormStart([YAHOO, HOME], 99)).toEqual({ teamId: NO_TEAM, kind: "mock" });
    expect(createFormStart([YAHOO, HOME], null)).toEqual({ teamId: NO_TEAM, kind: "mock" });
    expect(createFormStart([], null)).toEqual({ teamId: NO_TEAM, kind: "mock" });
  });
});

describe("importFormStart", () => {
  test("the selected team when it can be imported, else the first that can", () => {
    expect(importFormStart([HOME, WORK], WORK.id)).toBe(WORK.id);
    expect(importFormStart([HOME, WORK], YAHOO.id)).toBe(HOME.id);
    expect(importFormStart([HOME, WORK], null)).toBe(HOME.id);
    expect(importFormStart([], HOME.id)).toBeNull();
  });
});

describe("the lobby dialogs' reset", () => {
  // The dialogs reset when these values change. The lobby hands them a freshly
  // built team list on every render (a mutation settling, a refetch on focus),
  // so a rebuilt list holding the same teams must give the same plain values,
  // or the reset would wipe an error the dialog has just shown.
  test("a rebuilt list with the same teams starts both forms on the same values", () => {
    const teams = [YAHOO, HOME, WORK];
    const rebuilt = teams.map((t) => ({ ...t }));
    const before = createFormStart(teams, HOME.id);
    const after = createFormStart(rebuilt, HOME.id);
    expect(Object.is(before.teamId, after.teamId)).toBe(true);
    expect(Object.is(before.kind, after.kind)).toBe(true);
    const espn = (list: TeamChoice[]) => list.filter((t) => t.espn);
    expect(Object.is(importFormStart(espn(teams), WORK.id), importFormStart(espn(rebuilt), WORK.id))).toBe(true);
  });
});

describe("recapExit", () => {
  const hrefs = { lobby: "/lab", room: "/lab/12", recap: "/lab/12/recap" };

  test("a drafted room's recap goes back to the room", () => {
    for (const kind of ["live", "mock", "manual"] as const) {
      expect(recapExit(kind, hrefs)).toEqual({ href: "/lab/12", label: "back to the room" });
    }
  });

  test("an imported draft has no room, so its recap goes to the lobby", () => {
    expect(recapExit("import", hrefs)).toEqual({ href: "/lab", label: "all rooms" });
  });

  test("before the session has loaded, the room as before", () => {
    expect(recapExit(undefined, hrefs).href).toBe("/lab/12");
    expect(recapExit(null, hrefs).href).toBe("/lab/12");
  });
});

describe("newRoomBody", () => {
  const asked: NewRoom = { name: "  ", team: null, kind: "manual", draftType: null, seats: 4, slot: 3, rounds: null, format: "categories", demo: false };

  test("without a league it says how many teams there are, and how they score", () => {
    expect(newRoomBody(asked)).toMatchObject({ name: null, team_id: null, kind: "manual", pick_order: [1, 2, 3, 4], my_slot: 3, scoring_format: "categories" });
  });

  test("a league says both itself", () => {
    expect(newRoomBody({ ...asked, team: HOME, kind: "live", name: " Sunday " })).toMatchObject({ name: "Sunday", team_id: HOME.id, kind: "live", pick_order: null, scoring_format: null });
  });

  test("without a league it says which sport it drafts, and with one the league does", () => {
    expect(newRoomBody({ ...asked, sport: "mlb" }).sport).toBe("mlb");
    expect("sport" in newRoomBody({ ...asked, sport: "mlb", team: HOME })).toBe(false);
  });

  test("a sample room is always a snake mock", () => {
    expect(newRoomBody({ ...asked, kind: "live", draftType: "auction", demo: true })).toMatchObject({ kind: "mock", draft_type: "snake" });
  });
});

describe("the seat ESPN says", () => {
  const room = (more: Partial<DraftSession>) => ({ kind: "live", status: "active", my_slot: null, espn_league_id: 999, ...more }) as DraftSession;

  test("only a room that follows an ESPN draft opens without one", () => {
    expect((["live", "mock", "manual"] as const).filter(seatFromEspn)).toEqual(["live"]);
  });

  test("is still to come in a live room, linked or not, and in a mock that joined an ESPN lobby", () => {
    expect([room({}), room({ espn_league_id: null }), room({ kind: "mock" })].map(seatToCome)).toEqual([true, true, true]);
  });

  test("is not once a seat is set, in a draft that is over, or where nothing comes from ESPN", () => {
    expect([room({ my_slot: 4 }), room({ status: "completed" }), room({ kind: "mock", espn_league_id: null })].map(seatToCome)).toEqual([false, false, false]);
  });
});

describe("roomInTheWay", () => {
  test("names the room that has the league's draft already, and nothing for any other refusal", () => {
    const refused = (code: string, data: unknown) => new ApiError({ status: 409, message: "no", code, data });
    expect(roomInTheWay(refused("DRAFT_ROOM_ALREADY_LINKED", { existing_session_id: 12 }))).toBe(12);
    expect(roomInTheWay(refused("DRAFT_ROOM_ALREADY_LINKED", null))).toBeNull();
    expect(roomInTheWay(refused("CONFLICT", { existing_session_id: 12 }))).toBeNull();
    expect(roomInTheWay(new Error("offline"))).toBeNull();
  });
});

describe("roomsInOrder", () => {
  test("drafts under way come first, then the one touched last", () => {
    const at = (id: number, status: string, day: number) => ({ id, status, updated_at: `2026-10-0${day}T12:00:00Z` }) as DraftSession;
    expect(roomsInOrder([at(1, "completed", 9), at(2, "active", 1), at(3, "completed", 5), at(4, "active", 2)]).map((r) => r.id)).toEqual([4, 2, 1, 3]);
  });
});

describe("draftingNow", () => {
  const now = Date.parse("2026-10-18T20:30:00Z");
  const room = (more: Partial<DraftSession>) => [{ kind: "live", status: "active", pick_count: 14, updated_at: "2026-10-18T20:29:00Z", ...more } as DraftSession];

  test("an ESPN draft with picks coming in, and neither a mock nor one that hasn't begun or is over", () => {
    expect(draftingNow(room({}), now)).toBe(true);
    expect([{ kind: "mock" as const }, { pick_count: 0 }, { status: "completed" as const }].map((more) => draftingNow(room(more), now))).toEqual([false, false, false]);
  });
  test("one left standing halfway stops counting", () => {
    expect(draftingNow(room({ updated_at: "2026-10-18T20:05:00Z" }), now)).toBe(false);
  });
});
