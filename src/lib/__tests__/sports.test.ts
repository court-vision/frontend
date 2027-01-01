import { describe, expect, test } from "bun:test";
import { deskHref } from "@cv/core/desks/desk/routes";
import { viewsFor } from "@/components/week/Chrome";
import type { StatLine } from "@cv/core/types/week-desk";
import { statLabel } from "@cv/core/lib/category-format";
import { demoSport } from "@cv/core/lib/demo-team";
import { SPORT_TABLES } from "@cv/core/lib/generated/sports";
import { isOpen, leagueTag, notYet, OPEN_SPORTS, openSports, SPORT_NAMES, sportOf, SPORTS, wordsOf } from "@cv/core/lib/sports";
import { sayLine } from "@cv/core/lib/sports/nfl";

const { nba, nfl } = SPORTS;
const line = (stats: Record<string, number>): StatLine => ({ stats }) as unknown as StatLine;

describe("a league's sport", () => {
  test("what names none, or one we don't know, is basketball", () => {
    for (const key of [null, undefined, "", "mlb", "nba"]) expect(sportOf(key)).toBe(nba);
    expect(sportOf("nfl")).toBe(nfl);
  });

  test("every sport with a look stands under its own key, on the server's table of it", () => {
    for (const [key, sport] of Object.entries(SPORTS)) {
      expect(sport.key as string).toBe(key);
      expect(SPORT_TABLES[sport.key]).toMatchObject({ key: sport.key, name: sport.name, league: sport.league });
    }
  });

  test("a team is tagged by its league, but for basketball", () => {
    expect([leagueTag(null), leagueTag("nba"), leagueTag("nfl")]).toEqual([null, null, "NFL"]);
  });

  test("what a desk says of a sport it doesn't do", () => {
    expect(notYet("The Team desk", nfl)).toBe("The Team desk does basketball for now. Football comes later.");
  });
});

describe("the sports users see", () => {
  test("basketball alone, until another is opened", () => {
    expect(OPEN_SPORTS).toEqual([nba]);
    expect(SPORT_NAMES).toBe("basketball");
    expect([isOpen("nba"), isOpen(null), isOpen("nfl"), isOpen("mlb")]).toEqual([true, true, false, false]);
  });

  test("a site can be run with one that isn't open yet, and with none we don't know", () => {
    expect(openSports(undefined)).toEqual([nba]);
    expect(openSports("nfl")).toEqual([nba, nfl]);
    expect(openSports(" nfl , mlb,toString")).toEqual([nba, nfl]);
  });
});

describe("slots and stats, from the server's table", () => {
  test("the bench, IR and what counts", () => {
    expect([nba.bench, nba.ir, nfl.bench, nfl.ir]).toEqual([12, 13, 20, 21]);
    // The same number is another slot in each sport
    expect([nba.slotName(4), nfl.slotName(4)]).toEqual(["C", "WR"]);
    expect([nba.isActiveSlot(12), nfl.isActiveSlot(12)]).toEqual([false, true]);
    expect([nfl.isActiveSlot(20), nfl.isActiveSlot(21), nfl.isActiveSlot(22), nfl.isActiveSlot(23)]).toEqual([false, false, false, true]);
    expect([nba.slotName(14), nfl.slotName(99)]).toEqual(["Slot 14", "Slot 99"]);
  });

  test("a position is not a slot several share", () => {
    expect(["PG", "UT", "G"].map(nba.isPosition)).toEqual([true, false, false]);
    expect(["RB", "FLEX", "D/ST"].map(nfl.isPosition)).toEqual([true, false, true]);
  });

  test("basketball's stats read as they did before there was a table", () => {
    for (const { key } of SPORT_TABLES.nba.stats) expect([key, nba.statLabel(key)]).toEqual([key, statLabel(key)]);
    expect(nfl.statLabel("rec_yds")).toBe("REC YDS");
  });

  test("a football lineup's games run from its Tuesday to the Monday after; basketball's are that day's", () => {
    expect(nfl.lastDate("2026-11-17")).toBe("2026-11-23");
    expect(nfl.lastDate("2026-12-29")).toBe("2027-01-04");
    expect(nba.lastDate("2026-11-17")).toBe("2026-11-17");
  });
});

describe("words for more than one team", () => {
  test("one sport's own while they share it, and neutral ones across two", () => {
    expect(wordsOf([])).toBe(nba.words);
    expect(wordsOf([null, "nba"])).toBe(nba.words);
    expect(wordsOf(["nfl", "nfl"])).toBe(nfl.words);
    expect(wordsOf(["nba", "nfl"])).toMatchObject({ now: "Now", starts: "starts", toStart: "to start" });
  });
});

describe("a football player's line, in words", () => {
  test("a quarterback who also ran", () => {
    expect(sayLine(line({ pass_att: 35, pass_cmp: 24, pass_yds: 301, pass_td: 2, pass_int: 1, rush_att: 4, rush_yds: 18 }))).toBe("24/35 301 YD 2 TD 1 INT · 4 CAR 18 YD");
  });
  test("a back and a receiver, with what he was thrown and what he lost", () => {
    expect(sayLine(line({ rush_att: 18, rush_yds: 92, rush_td: 1, rec: 3, targets: 4, rec_yds: 21, fum_lost: 1 }))).toBe("18 CAR 92 YD 1 TD · 3/4 REC 21 YD · 1 FUM");
    expect(sayLine(line({ targets: 2 }))).toBe("0/2 REC");
  });
  test("a kicker's are made of tried", () => {
    expect(sayLine(line({ fg_0_39: 1, fg_50: 1, fg_miss: 1, pat: 3 }))).toBe("2/3 FG · 3/3 XP");
  });
  test("a defense always says what it allowed, a shutout too", () => {
    expect(sayLine(line({ def_sack: 3, def_int: 1, pts_allowed: 17, pa_14_17: 1 }))).toBe("3 SACK 1 INT · 17 PA");
    expect(sayLine(line({ def_sack: 5, pa_0: 1 }))).toBe("5 SACK · 0 PA");
  });
  test("nothing done is an empty line", () => {
    expect(sayLine(line({}))).toBe("");
    expect(sayLine({} as StatLine)).toBe("");
  });
});

describe("the pictures", () => {
  test("a defense's is its team's mark, and an id nobody has gives none", () => {
    expect(nfl.headshot(-16034, "dark")).toBe(nfl.logo("HOU", "dark"));
    expect(nfl.headshot(-16099, "dark")).toBeNull();
    expect(nfl.logo("FA", "light")).toBeNull();
    expect(nfl.headshot(4431299, "light")).toContain("/headshots/nfl/players/full/4431299.png");
  });
});

describe("the demo's sport", () => {
  test("a page's ?demo names it, and one that isn't open is basketball's", () => {
    expect([demoSport(undefined), demoSport(""), demoSport("1"), demoSport("nba"), demoSport("nfl"), demoSport(["nfl", "nfl"]), demoSport("toString")]).toEqual([null, "nba", "nba", "nba", "nba", "nba", "nba"]);
  });

  test("the desks' links keep it", () => {
    expect([deskHref("/week", null), deskHref("/week", true), deskHref("/week", "nba"), deskHref("/week", "nfl")]).toEqual(["/week", "/week?demo", "/week?demo", "/week?demo=nfl"]);
    expect([deskHref("/account?add", true), deskHref("/account?add", "nfl"), deskHref("/account?add", false)]).toEqual(["/account?add&demo", "/account?add&demo=nfl", "/account?add"]);
  });
});

test("a matchup of one lineup day has no view by player", () => {
  expect(viewsFor(1)).toEqual(["daily", "matchup"]);
  expect(viewsFor(2)).toEqual(["daily", "players", "matchup"]);
  expect(viewsFor(7)).toEqual(["daily", "players", "matchup"]);
});
