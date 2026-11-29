import { describe, expect, test } from "bun:test";
import type { AcquisitionState } from "@/types/lineup-editor";
import { addsRoom, addsSummary, matchupAdds } from "../matchup-adds";
import { DEMO_ROSTER, demoBoard } from "../week-demo";

function acq(over: Partial<AcquisitionState> = {}): AcquisitionState {
  return {
    per: "game_day",
    limit: 7,
    per_game_day: 1,
    game_days: 7,
    matchup_period_id: 6,
    matchup_start: "2026-11-23",
    matchup_end: "2026-11-29",
    matchup_used: 3,
    season_limit: null,
    season_used: 21,
    waiver_hours: 24,
    ...over,
  };
}

const range = (a: string, b: string) => `${a}..${b}`;

describe("the matchup's adds", () => {
  test("ESPN's count of the total, with the rest left", () => {
    const a = matchupAdds(acq(), [])!;
    expect(a).toMatchObject({ used: 3, kind: "total", total: 7, left: 4, scheduled: 0, staged: 0, seasonLeft: null });
    expect(addsRoom(a)).toBe(4);
  });

  test("pickups waiting this matchup take one each; a later matchup's do not", () => {
    const a = matchupAdds(acq(), ["2026-11-27", "2026-11-29", "2026-11-30"])!;
    expect(a.scheduled).toBe(2);
    expect(a.left).toBe(2);
  });

  test("the tray's add counts on the day it lands, and not once it lands in the next matchup", () => {
    expect(matchupAdds(acq(), [], ["2026-11-28"])!).toMatchObject({ staged: 1, left: 3 });
    expect(matchupAdds(acq(), [], [null])!).toMatchObject({ staged: 0, left: 4 });
    expect(matchupAdds(acq(), [], ["2026-11-30"])!).toMatchObject({ staged: 0, left: 4 });
  });

  test("never below nothing left", () => {
    const a = matchupAdds(acq({ matchup_used: 7 }), ["2026-11-28"])!;
    expect(a.left).toBe(0);
    expect(addsRoom(a)).toBe(0);
  });

  test("a per-game-day limit whose total isn't counted yet leaves nothing to subtract from", () => {
    const a = matchupAdds(acq({ limit: null, game_days: null }), ["2026-11-28"])!;
    expect(a).toMatchObject({ kind: "uncounted", total: null, perGameDay: 1, left: null, scheduled: 1 });
    expect(addsRoom(a)).toBeNull();
    // A season cap's room is no stand-in for the matchup's unknown one: it goes in the title only.
    const capped = matchupAdds(acq({ limit: null, game_days: null, season_limit: 40 }), [])!;
    expect(capped.seasonLeft).toBe(19);
    expect(addsRoom(capped)).toBeNull();
    expect(addsSummary(capped, range)).toContain("Season: 21 of 40 used, 19 left");
    // With no matchup limit at all, the season's room is what's left.
    expect(addsRoom(matchupAdds(acq({ per: "matchup", limit: null, per_game_day: null, game_days: null, season_limit: 40 }), [])!)).toBe(19);
    expect(addsSummary(a, range)).toContain("total isn't counted yet");
  });

  test("no matchup limit, or no matchup dates", () => {
    const none = matchupAdds(acq({ per: "matchup", limit: null, per_game_day: null, game_days: null }), [])!;
    expect(none).toMatchObject({ kind: "none", left: null, perGameDay: null });
    expect(addsSummary(none, range)).toContain("no limit");
    // Without the matchup's dates a pickup can't be placed in it (Dime's scheduled_this_matchup: null)...
    const undated = matchupAdds(acq({ matchup_start: null, matchup_end: null }), ["2026-11-28"], ["2026-11-28"])!;
    expect(undated.scheduled).toBeNull();
    // ...but an add made now still counts in it.
    expect(undated).toMatchObject({ staged: 1, left: 3 });
  });

  test("a season cap binds when it is the tighter one, every pickup waiting counted against it", () => {
    const a = matchupAdds(acq({ season_limit: 25, season_used: 21 }), ["2026-11-28", "2026-12-02"])!;
    expect(a.left).toBe(3);
    expect(a.seasonLeft).toBe(2);
    expect(addsRoom(a)).toBe(2);
    expect(addsSummary(a, range)).toContain("Season: 21 of 25 used, 2 left");
    // The tray's add for the next matchup leaves this one's room alone but still takes one of the season's.
    const later = matchupAdds(acq({ season_limit: 25, season_used: 24 }), [], [null])!;
    expect(later).toMatchObject({ left: 4, seasonLeft: 0 });
    expect(addsRoom(later)).toBe(0);
  });

  test("none when the league sends no add settings", () => {
    expect(matchupAdds(null, [])).toBeNull();
    expect(matchupAdds(undefined, ["2026-11-28"])).toBeNull();
  });

  test("the summary says what ESPN counts and how the total is made", () => {
    const text = addsSummary(matchupAdds(acq(), ["2026-11-28"], ["2026-11-27"])!, range);
    expect(text).toContain("ESPN counts 3 adds this matchup (2026-11-23..2026-11-29)");
    expect(text).toContain("The league allows 7: 1 for each of the matchup's 7 days with games");
    expect(text).toContain("1 scheduled pickup this matchup and 1 add in the tray");
    expect(text).toContain("That leaves 2.");
    expect(addsSummary(matchupAdds(acq({ per: "matchup", limit: 4, per_game_day: null, game_days: null }), [])!, range)).toContain(
      "The league allows 4 this matchup, usable on any day."
    );
  });

  test("the demo's board counts the adds it is told were made", () => {
    expect(matchupAdds(demoBoard().acquisitions, [])!).toMatchObject({ used: 2, total: 7, left: 5 });
    expect(matchupAdds(demoBoard(DEMO_ROSTER, "demo-1", 1, undefined, 1).acquisitions, [])!).toMatchObject({ used: 3, left: 4 });
  });
});
