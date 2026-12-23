import { describe, expect, test } from "bun:test";
import { addsRoom, addsSummary, type MatchupAdds } from "../matchup-adds";

/** The count as the server sends it: 3 of 7 used, one for each of seven game days. */
function adds(over: Partial<MatchupAdds> = {}): MatchupAdds {
  return {
    used: 3,
    kind: "total",
    total: 7,
    perGameDay: 1,
    gameDays: 7,
    start: "2026-11-23",
    end: "2026-11-29",
    scheduled: 0,
    staged: 0,
    left: 4,
    seasonLeft: null,
    seasonUsed: 21,
    seasonLimit: null,
    ...over,
  };
}

const range = (a: string, b: string) => `${a}..${b}`;

describe("the matchup's adds", () => {
  test("what is left, the tighter of the matchup's room and the season's", () => {
    expect(addsRoom(adds())).toBe(4);
    expect(addsRoom(adds({ left: 0 }))).toBe(0);
    expect(addsRoom(adds({ left: 3, seasonLeft: 2, seasonLimit: 25 }))).toBe(2);
    // With no matchup limit at all, the season's room is what's left.
    expect(addsRoom(adds({ kind: "none", total: null, left: null, seasonLeft: 19, seasonLimit: 40 }))).toBe(19);
  });

  test("a total not counted yet promises nothing, whatever the season's room", () => {
    const uncounted = adds({ kind: "uncounted", total: null, gameDays: null, left: null, seasonLeft: 19, seasonLimit: 40 });
    expect(addsRoom(uncounted)).toBeNull();
    expect(addsSummary(uncounted, range)).toContain("total isn't counted yet");
    expect(addsSummary(uncounted, range)).toContain("Season: 21 of 40 used, 19 left");
  });

  test("the summary says what ESPN counts and how the total is made", () => {
    const text = addsSummary(adds({ scheduled: 1, staged: 1, left: 2 }), range);
    expect(text).toContain("ESPN counts 3 adds this matchup (2026-11-23..2026-11-29)");
    expect(text).toContain("The league allows 7: 1 for each of the matchup's 7 days with games");
    expect(text).toContain("1 scheduled pickup this matchup and 1 add in the tray");
    expect(text).toContain("That leaves 2.");
    expect(addsSummary(adds({ total: 4, perGameDay: null, gameDays: null }), range)).toContain("The league allows 4 this matchup, usable on any day.");
    expect(addsSummary(adds({ kind: "none", total: null, perGameDay: null, gameDays: null, left: null }), range)).toContain("no limit");
  });
});
