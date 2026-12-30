import { describe, expect, test } from "bun:test";
import { healthOf, menuSeated } from "@cv/core/lib/week-grid";
import type { Seat, WeekGrid } from "@cv/core/types/week-desk";

describe("healthOf", () => {
  test("active is green, day-to-day yellow, out and suspended red", () => {
    expect([null, "ACTIVE", ""].map(healthOf)).toEqual(["ok", "ok", "ok"]);
    expect(["DAY_TO_DAY", "QUESTIONABLE", "DTD"].map(healthOf)).toEqual(["dtd", "dtd", "dtd"]);
    expect(["OUT", "SUSPENSION", "INJURY_RESERVE"].map(healthOf)).toEqual(["out", "out", "out"]);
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
