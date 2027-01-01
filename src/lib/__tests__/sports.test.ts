import { describe, expect, test } from "bun:test";
import { deskHref } from "@cv/core/desks/desk/routes";
import { viewsFor } from "@/components/week/Chrome";
import type { MatchupCategory, StatLine } from "@cv/core/types/week-desk";
import { columnEdge } from "@cv/core/desks/week/categories";
import { statLabel } from "@cv/core/lib/category-format";
import { demoSport } from "@cv/core/lib/demo-team";
import { SPORT_TABLES } from "@cv/core/lib/generated/sports";
import { isOpen, leagueTag, notYet, OPEN_SPORTS, openSports, SPORT_NAMES, sportOf, SPORTS, wordsOf } from "@cv/core/lib/sports";
import { innings, sayLine as sayBaseball } from "@cv/core/lib/sports/mlb";
import { sayLine } from "@cv/core/lib/sports/nfl";

const { nba, nfl, mlb } = SPORTS;
const line = (stats: Record<string, number>): StatLine => ({ stats }) as unknown as StatLine;

describe("a league's sport", () => {
  test("what names none, or one we don't know, is basketball", () => {
    for (const key of [null, undefined, "", "nhl", "nba"]) expect(sportOf(key)).toBe(nba);
    expect([sportOf("nfl"), sportOf("mlb")]).toEqual([nfl, mlb]);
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
    expect(openSports(" nfl , nhl,toString")).toEqual([nba, nfl]);
    expect(openSports("mlb")).toEqual([nba, mlb]);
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

describe("a ballplayer's line, in words", () => {
  const pitched = { p_g: 1, gs: 1, outs: 20, tbf: 26, p_h: 5, p_bb: 1, er: 2, k: 8, w: 1 };
  const short = mlb.box.short!.get;

  test("a hitter's says what it has", () => {
    expect(sayBaseball(line({ g: 1, pa: 5, ab: 4, h: 2, hr: 1, rbi: 2, r: 1, bb: 1, so: 1 }))).toBe("2-4 · HR · 2 RBI · R · BB · SO");
    expect(sayBaseball(line({ g: 1, pa: 3, ab: 3 }))).toBe("0-3");
  });
  test("a pitcher's opens with how it ended, and always says what he gave up", () => {
    expect(sayBaseball(line(pitched))).toBe("W · 6.2 IP · 2 ER · 8 K · 5 H · 1 BB");
    expect(sayBaseball(line({ p_g: 1, outs: 3, tbf: 3, bs: 1 }))).toBe("BS · 1.0 IP · 0 ER · 0 K · 0 H · 0 BB");
  });
  test("who hit and pitched has both, and who hasn't played has neither", () => {
    expect(sayBaseball(line({ ...pitched, pa: 4, ab: 4, h: 1 }))).toBe("1-4 · W · 6.2 IP · 2 ER · 8 K · 5 H · 1 BB");
    expect(sayBaseball(line({}))).toBe("");
  });
  test("in little room: his bat or his arm, and a week's in whole numbers", () => {
    expect([short(line({ ab: 4, h: 2, hr: 1 })), short(line({ ab: 5, h: 3, hr: 2 })), short(line(pitched)), short(line({}))]).toEqual(["2-4 HR", "3-5 2HR", "6.2 8K", "–"]);
    expect([short(line({ ab: 2.8, h: 0.7, hr: 0.1 })), short(line({ ab: 21.8, h: 4.5, hr: 1.3 })), short(line({ outs: 29, k: 12.3 }))]).toEqual(["0.7-2.8", "5-22 HR", "9.2 12K"]);
  });
  test("in a row of one kind, his line in little room is of that kind, for who did both", () => {
    const both = line({ ...pitched, pa: 4, ab: 4, h: 1 });
    const at = (slot: string) => mlb.boxOf(mlb.kindOf(slot)).short!.get;
    expect([at("SP")(both), at("UTIL")(both), at("BE")(both)]).toEqual(["6.2 8K", "1-4", "1-4"]);
    expect([at("SP")(line({ ab: 4, h: 1 })), at("UTIL")(line(pitched)), at("BE")(line(pitched))]).toEqual(["–", "–", "6.2 8K"]);
    expect(nba.boxOf(nba.kindOf("PG"))).toBe(nba.box);
  });
  test("outs are innings and thirds", () => {
    expect([0, 1, 20, 27, 0.9].map(innings)).toEqual(["0.0", "0.1", "6.2", "9.0", "0.1"]);
  });
});

describe("hitters and pitchers", () => {
  const kinds = mlb.kinds!;
  const category = ({ key, label, higher_is_better, is_rate }: (typeof SPORT_TABLES.mlb.stats)[number]): MatchupCategory =>
    ({ key, label, higherIsBetter: higher_is_better, isRate: is_rate }) as MatchupCategory;
  const scores = (...keys: string[]) => SPORT_TABLES.mlb.stats.filter((s) => keys.includes(s.key)).map(category);
  const [hitter, pitcher] = kinds.map((kind) => (of: MatchupCategory[] | null) => kind.columns(of));
  const labels = (columns: readonly { label: string }[]) => columns.map((c) => c.label).join(" ");

  test("a spot is for the kind the server says, and the bench for both", () => {
    for (const slot of SPORT_TABLES.mlb.slots) expect([slot.name, mlb.kindOf(slot.name)?.key ?? null]).toEqual([slot.name, slot.player ?? null]);
    expect([nba.kindOf("PG"), nfl.kindOf("QB")]).toEqual([null, null]);
  });

  test("every stat a league can score is a column of one of them: the server's table has the hitters' first", () => {
    const all = SPORT_TABLES.mlb.stats.map(category);
    const keys = all.map((c) => c.key);
    const from = keys.indexOf("p_g");
    const scored = (columns: ReturnType<typeof hitter>) => columns.flatMap((c) => (c.category ? [c.category.key] : []));
    expect(scored(hitter(all))).toEqual(keys.slice(0, from));
    expect(scored(pitcher(all))).toEqual(keys.slice(from));
  });

  test("a category league has its own categories, after the at-bats and the innings behind them", () => {
    const five = scores("r", "hr", "rbi", "sb", "avg", "k", "w", "sv", "era", "whip");
    expect([labels(hitter(five)), labels(pitcher(five))]).toEqual(["H-AB HR R RBI SB AVG", "IP K W SV ERA WHIP"]);
    expect(labels(pitcher(scores("outs", "k")))).toBe("IP K");
  });

  test("a rate is worked out from what it is made of, and none where there is nothing to divide by", () => {
    const at = (key: string, stats: Record<string, number>) => [...hitter(scores(key)), ...pitcher(scores(key))].find((c) => c.key === key)!.get(line(stats));
    expect([at("avg", { h: 2, ab: 7 }), at("ops", { on_base: 3, on_base_pa: 8, tb: 5, ab: 7 }), at("avg", {})]).toEqual([".286", "1.089", "—"]);
    expect([at("era", { er: 3, outs: 20 }), at("whip", { p_wh: 6, outs: 20 }), at("era", { er: 2 })]).toEqual(["4.05", "0.90", "—"]);
  });

  test("the edge of one is written as it is: an ERA to two places, and none against a staff that hasn't pitched", () => {
    const of = scores("era", "avg");
    const [era, avg] = [pitcher(of).find((c) => c.key === "era")!, hitter(of).find((c) => c.key === "avg")!];
    expect(columnEdge(era, line({ er: 3, outs: 27 }), line({ er: 1, outs: 27 }), of)).toEqual({ text: "+2.00", leader: "opp" });
    // 2.4545 apart: rounded once, not to 2.455 and then to 2.46
    expect(columnEdge(era, line({ er: 0, outs: 3 }), line({ er: 1, outs: 11 }), of)).toEqual({ text: "−2.45", leader: "you" });
    expect(columnEdge(era, line({ er: 3, outs: 27 }), line({}), of)).toBeNull();
    expect(columnEdge(avg, line({ h: 1, ab: 4 }), line({}), of)).toEqual({ text: "+.250", leader: "you" });
  });

  test("in a points league each has a box score, with the decision a word in a game and a record over several", () => {
    expect([labels(hitter(null)), labels(pitcher(null))]).toEqual(["H-AB R HR RBI BB SO SB TB", "IP H ER BB K DEC"]);
    const decision = pitcher(null).at(-1)!.get;
    expect([{ w: 1 }, { sv: 1 }, { hld: 1 }, { bs: 1 }, {}, { w: 2, l: 1, sv: 1 }].map((n) => decision(line(n as Record<string, number>)))).toEqual(["W", "SV", "HD", "BS", "", "2-1"]);
  });

  test("who did what in a line", () => {
    const [bat, arm] = kinds.map((kind) => kind.did);
    const did = (stats: Record<string, number>) => [bat(line(stats)), arm(line(stats))];
    expect([did({ pa: 4, ab: 4 }), did({ p_g: 1, tbf: 1 }), did({ ab: 3, outs: 18 }), did({})]).toEqual([[true, false], [false, true], [true, true], [false, false]]);
  });
});

describe("the pictures", () => {
  test("a defense's is its team's mark, and an id nobody has gives none", () => {
    expect(nfl.headshot(-16034, "dark")).toBe(nfl.logo("HOU", "dark"));
    expect(nfl.headshot(-16099, "dark")).toBeNull();
    expect(nfl.logo("FA", "light")).toBeNull();
    expect(nfl.headshot(4431299, "light")).toContain("/headshots/nfl/players/full/4431299.png");
    expect(mlb.headshot(39832, "light")).toContain("/headshots/mlb/players/full/39832.png");
    expect([mlb.logo("FA", "dark"), mlb.logo("ATH", "dark")?.includes("/teamlogos/mlb/")]).toEqual([null, true]);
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
