import { describe, expect, test } from "bun:test";
import { chanceOf, healthOf, isNamed, isUnlikely, menuSeated, ownValue, playSay, startSay, whenSay } from "@cv/core/lib/week-grid";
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

describe("who may not play", () => {
  test("his chance is said where he is day-to-day, or often sits; not where it is as good as sure", () => {
    const of = (chance: number, injury: string | null) => chanceOf({ chance }, injury);
    expect([of(0.074, "DAY_TO_DAY"), of(0.8, "QUESTIONABLE"), of(0.946, "DAY_TO_DAY")]).toEqual([7, 80, null]);
    expect([of(0.97, null), of(0.8, "ACTIVE"), of(0.55, null)]).toEqual([null, null, 55]);
    expect([of(0.001, "DAY_TO_DAY"), chanceOf({}, "DAY_TO_DAY"), chanceOf(null, null)]).toEqual([1, null, null]);
  });

  test("of who starts one game in several, the chance is that he starts it", () => {
    expect(chanceOf({ chance: 0.62, starts: 0.62 }, "DAY_TO_DAY")).toBeNull();
  });

  test("in words, in the place of the time, and as what fades his number", () => {
    expect([playSay(7), playSay(null)]).toEqual(["7% to play", null]);
    const at = (chance: number | null) => whenSay({ note: "19:05", date: "2026-11-10" }, (hhmm) => hhmm ?? "", chance);
    expect([at(7), at(null)]).toEqual(["7%", "19:05"]);
    expect([7, 49, 50, null].map(isUnlikely)).toEqual([true, true, false, false]);
  });

  test("his own number is what he scores if he plays, where that is known", () => {
    expect([ownValue({ value: 2.7, ifPlays: 36.1 }), ownValue({ value: 24 }), ownValue({ value: null })]).toEqual([36.1, 24, null]);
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
