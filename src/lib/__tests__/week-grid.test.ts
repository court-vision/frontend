import { describe, expect, test } from "bun:test";
import { healthOf, isNamed, menuSeated, startSay, whenSay } from "@cv/core/lib/week-grid";
import type { Seat, WeekGrid } from "@cv/core/types/week-desk";

describe("healthOf", () => {
  test("active is green, day-to-day yellow, out and suspended red", () => {
    expect([null, "ACTIVE", ""].map(healthOf)).toEqual(["ok", "ok", "ok"]);
    expect(["DAY_TO_DAY", "QUESTIONABLE", "DTD"].map(healthOf)).toEqual(["dtd", "dtd", "dtd"]);
    expect(["OUT", "SUSPENSION", "INJURY_RESERVE"].map(healthOf)).toEqual(["out", "out", "out"]);
  });
});

describe("who starts one game in several", () => {
  const time = (hhmm: string | null | undefined) => hhmm ?? "";

  test("named from nine in ten, and a chance until then; nobody else has one", () => {
    expect([0.96, 0.9, 0.62, 0.06, null, undefined].map(startSay)).toEqual(["starts", "starts", "62% to start", "6% to start", null, null]);
    expect([0.9, 0.89, null].map(isNamed)).toEqual([true, false, false]);
  });

  test("where there is room for one of the two: his chance until he is named, then the time", () => {
    const at = (starts?: number) => whenSay({ note: "19:05", date: "2027-04-09", starts }, time);
    expect([at(0.62), at(0.96), at()]).toEqual(["62%", "19:05", "19:05"]);
  });
});

describe("menuSeated", () => {
  test("a day's players whose name opens his menu", () => {
    const WEMBY = 5104157, GONE = 1, ADD = 2, LEAVING = 3, DROPPING = 4;
    const seat = (id: number, over: Partial<Seat> = {}) => ({ player: { id }, incoming: false, ...over }) as Seat;
    const grid = {
      rows: [WEMBY, LEAVING, DROPPING, ADD].map((id) => ({ key: `player-${id}`, kind: "player", player: { id } })),
      lineups: {
        seats: [
          // a past day's recorded seat for a player since dropped has no row, so no menu
          [seat(WEMBY), seat(GONE), null],
          [seat(WEMBY), seat(ADD, { incoming: true }), seat(LEAVING, { outgoing: true }), seat(DROPPING, { outgoing: true, dropped: true })],
        ],
      },
    } as unknown as Pick<WeekGrid, "rows" | "lineups">;
    expect(menuSeated(grid).map((d) => [...d])).toEqual([[WEMBY], [WEMBY, DROPPING]]);
  });
});
