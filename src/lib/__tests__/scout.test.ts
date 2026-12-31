import { describe, expect, test } from "bun:test";
import { addDays } from "@cv/core/lib/calendar-day";
import type { GameDetailData } from "@cv/core/types/games";
import type { GameLog } from "@cv/core/types/player";
import type { RankingsPlayer, RankingsScoring } from "@cv/core/types/rankings";
import type { CategoryDef } from "@cv/core/types/scoring";
import type { TeamResponseData } from "@cv/core/types/team";
import { DEFAULT_9CAT } from "@cv/core/lib/category-format";
import {
  ageOn,
  averageLine,
  basisLabel,
  bestOf,
  clockText,
  dayName,
  deltaSign,
  filterPool,
  fmtDelta,
  fmtPctDot,
  fmtTotal,
  focusFromSearch,
  focusToSearch,
  gameDetailPollMs,
  gameStatusText,
  hasPosition,
  isDate,
  leagueChoiceFor,
  leagueChoices,
  lensOf,
  lineFromAvg,
  matchPool,
  matchTeams,
  nextLens,
  nextWindow,
  parseDateQuery,
  poolScore,
  projectionRows,
  sameFocus,
  scoredBy,
  scoringWarning,
  shortName,
  shortNames,
  slateDates,
  splitLines,
  standings,
  tier,
  tipText,
} from "@cv/core/lib/scout";

function log(i: number, over: Partial<GameLog> = {}): GameLog {
  return {
    date: `2026-01-${String(i + 1).padStart(2, "0")}`,
    game_id: null,
    opponent: "LAL",
    home: true,
    fpts: 40 + i,
    pts: 20 + i,
    reb: 10,
    ast: 5,
    stl: 1,
    blk: 1,
    tov: 3,
    min: 34,
    fgm: 8,
    fga: 16,
    fg3m: 2,
    fg3a: 6,
    ftm: 4,
    fta: 5,
    team_score: null,
    opp_score: null,
    ...over,
  };
}

function row(id: number, name: string, over: Partial<RankingsPlayer> = {}): RankingsPlayer {
  return {
    id,
    player_name: name,
    team: "DEN",
    position: "C",
    rank: id,
    rank_change: 0,
    avg_fpts: 50 - id,
    total_fpts: 1000,
    gp: 20,
    categories: null,
    category_z: null,
    score: null,
    ...over,
  };
}

describe("focus ↔ URL", () => {
  test("a player, a team, a game, a market list, an overview, or nothing", () => {
    expect(focusFromSearch(new URLSearchParams("p=203999"))).toEqual({ kind: "player", id: 203999 });
    expect(focusFromSearch(new URLSearchParams("t=den"))).toEqual({ kind: "team", abbrev: "DEN" });
    expect(focusFromSearch(new URLSearchParams("g=2026-10-20:0022600001"))).toEqual({ kind: "game", date: "2026-10-20", gameId: "0022600001" });
    expect(focusFromSearch(new URLSearchParams("m=drops"))).toEqual({ kind: "market", section: "drops" });
    expect(focusFromSearch(new URLSearchParams("o=teams"))).toEqual({ kind: "overview", lens: "teams" });
    expect(focusFromSearch(new URLSearchParams("o=slate&d=2026-10-20"))).toEqual({ kind: "overview", lens: "slate" });
    expect(focusFromSearch(new URLSearchParams(""))).toBeNull();
    expect(focusFromSearch(new URLSearchParams("p=abc"))).toBeNull();
    expect(focusFromSearch(new URLSearchParams("t=XXX"))).toBeNull();
    expect(focusFromSearch(new URLSearchParams("g=2026-02-31:1"))).toBeNull();
    expect(focusFromSearch(new URLSearchParams("m=sells"))).toBeNull();
    expect(focusFromSearch(new URLSearchParams("o=nope"))).toBeNull();
  });

  test("round trips", () => {
    for (const f of [
      { kind: "player" as const, id: 7 },
      { kind: "team" as const, abbrev: "BOS" },
      { kind: "game" as const, date: "2026-11-01", gameId: "0022600123" },
      { kind: "game" as const, date: "2026-11-01", gameId: "BOS@NYK" },
      { kind: "market" as const, section: "draft" as const },
      { kind: "overview" as const, lens: "market" as const },
      { kind: "overview" as const, lens: "slate" as const },
    ]) {
      expect(focusFromSearch(new URLSearchParams(focusToSearch(f)))).toEqual(f);
    }
    expect(focusToSearch(null)).toBe("");
  });

  test("sameFocus compares by identity, not reference; lensOf names the lens", () => {
    expect(sameFocus({ kind: "player", id: 1 }, { kind: "player", id: 1 })).toBe(true);
    expect(sameFocus({ kind: "player", id: 1 }, { kind: "team", abbrev: "DEN" })).toBe(false);
    expect(sameFocus({ kind: "overview", lens: "slate" }, { kind: "overview", lens: "pool" })).toBe(false);
    expect(sameFocus(null, null)).toBe(true);
    expect(sameFocus(null, { kind: "player", id: 1 })).toBe(false);
    expect(lensOf({ kind: "game", date: "2026-10-20", gameId: "x" })).toBe("slate");
    expect(lensOf({ kind: "market", section: "adds" })).toBe("market");
  });
});

describe("standings", () => {
  test("orders by winning percentage within each conference and measures games behind", () => {
    const row = (abbrev: string, conference: string, w: number, l: number, net: number) => ({ abbrev, name: abbrev, conference, w, l, net, off: null, def: null, pace: null, pts: null });
    const table = standings([row("OKC", "West", 68, 14, 12.1), row("DEN", "West", 50, 32, 3.8), row("CLE", "East", 64, 18, 9.2), row("BOS", "East", 61, 21, 8.0), row("NYK", "East", 61, 21, 6.0)]);
    expect(table.West.map((r) => r.abbrev)).toEqual(["OKC", "DEN"]);
    expect(table.West[1].gb).toBe(18);
    expect(table.East.map((r) => r.abbrev)).toEqual(["CLE", "BOS", "NYK"]);
    expect(table.East[1].gb).toBe(3);
    expect(fmtPctDot(table.West[0].pct)).toBe(".829");
  });
});

describe("lens and window cycling", () => {
  test("wrap around both ways", () => {
    expect(nextLens("pool", 1)).toBe("teams");
    expect(nextLens("market", 1)).toBe("pool");
    expect(nextLens("pool", -1)).toBe("market");
    expect(nextWindow("season")).toBe("l5");
    expect(nextWindow("l30")).toBe("season");
    expect(nextWindow("season", -1)).toBe("l30");
  });
});

describe("stat lines", () => {
  test("averages count the games and derive rates from totals", () => {
    const line = averageLine([log(0, { fgm: 10, fga: 20 }), log(1, { fgm: 0, fga: 10 })]);
    expect(line?.gp).toBe(2);
    expect(line?.fpts).toBe(40.5);
    // 10/30 = 33.3%, not the mean of 50% and 0%
    expect(line?.fgPct).toBe(33.3);
    expect(line?.ftPct).toBe(80);
  });

  test("no games is no line; no attempts is no rate", () => {
    expect(averageLine([])).toBeNull();
    expect(averageLine([log(0, { fta: 0, ftm: 0 })])?.ftPct).toBeNull();
  });

  test("splits take the last N games in date order, whatever order they came in", () => {
    const logs = Array.from({ length: 12 }, (_, i) => log(i)).reverse();
    const splits = splitLines(logs);
    const by = Object.fromEntries(splits.map((s) => [s.window, s.line]));
    expect(by.season?.gp).toBe(12);
    expect(by.l5?.gp).toBe(5);
    expect(by.l5?.fpts).toBe((47 + 48 + 49 + 50 + 51) / 5);
    expect(by.l10?.gp).toBe(10);
    expect(by.l30?.gp).toBe(12);
  });

  test("the API's averages become a line, with a rate only where attempts exist", () => {
    const line = lineFromAvg(
      {
        avg_fpts: 50,
        avg_points: 25,
        avg_rebounds: 10,
        avg_assists: 8,
        avg_steals: 1,
        avg_blocks: 1,
        avg_turnovers: 3,
        avg_minutes: 34,
        avg_fg_pct: 55.5,
        avg_fg3_pct: 0,
        avg_ft_pct: 0,
        avg_ts_pct: 60,
        avg_efg_pct: 58,
        avg_three_rate: 30,
        avg_ft_rate: 20,
        avg_fgm: 10,
        avg_fga: 18,
        avg_fg3m: 0,
        avg_fg3a: 0,
        avg_ftm: 0,
        avg_fta: 0,
      },
      40
    );
    expect(line.gp).toBe(40);
    expect(line.fgPct).toBe(55.5);
    expect(line.ftPct).toBeNull();
    expect(line.fg3Pct).toBeNull();
  });

  test("deltas read right for stats where lower is better", () => {
    expect(fmtDelta(2.44)).toBe("+2.4");
    expect(fmtDelta(-0.3)).toBe("−0.3");
    expect(fmtDelta(0.01)).toBe("0.0");
    expect(deltaSign(1, "high")).toBe("up");
    expect(deltaSign(1, "low")).toBe("down");
    expect(deltaSign(-1, "low")).toBe("up");
    expect(deltaSign(0.01, "high")).toBeNull();
  });
});

describe("compare", () => {
  test("the best cell per row, ties shared, nulls skipped", () => {
    expect([...bestOf([3, 5, null, 5], "high")]).toEqual([1, 3]);
    expect([...bestOf([3, 5, null, 1], "low")]).toEqual([3]);
    expect(bestOf([null, undefined], "high").size).toBe(0);
  });

  test("percentile tiers", () => {
    expect(tier(95)).toBe("hot");
    expect(tier(80)).toBe("hot");
    expect(tier(50)).toBe("mid");
    expect(tier(20)).toBe("cold");
  });
});

describe("calendar", () => {
  test("real dates only", () => {
    expect(isDate("2026-10-20")).toBe(true);
    expect(isDate("2026-02-29")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("10/20/2026")).toBe(false);
  });

  test("day arithmetic crosses months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(slateDates("2026-10-20", 1, 2)).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22"]);
  });

  test("day names relative to today", () => {
    expect(dayName("2026-10-08", "2026-10-08")).toBe("Today");
    expect(dayName("2026-10-09", "2026-10-08")).toBe("Tomorrow");
    expect(dayName("2026-10-07", "2026-10-08")).toBe("Yesterday");
    expect(dayName("2026-10-20", "2026-10-08")).toBe("Tue Oct 20");
  });

  test("age counts the birthday", () => {
    expect(ageOn("1995-02-19", "2026-02-18")).toBe(30);
    expect(ageOn("1995-02-19", "2026-02-19")).toBe(31);
    expect(ageOn(null, "2026-02-19")).toBeNull();
    expect(ageOn("not a date", "2026-02-19")).toBeNull();
  });

  test("the finder reads dates the way people type them", () => {
    const today = "2026-10-08"; // a Thursday
    expect(parseDateQuery("today", today)).toBe(today);
    expect(parseDateQuery("Tonight", today)).toBe(today);
    expect(parseDateQuery("tomorrow", today)).toBe("2026-10-09");
    expect(parseDateQuery("yesterday", today)).toBe("2026-10-07");
    expect(parseDateQuery("2026-10-20", today)).toBe("2026-10-20");
    expect(parseDateQuery("10/20", today)).toBe("2026-10-20");
    expect(parseDateQuery("10/20/26", today)).toBe("2026-10-20");
    expect(parseDateQuery("2/31", today)).toBeNull();
    expect(parseDateQuery("fri", today)).toBe("2026-10-09");
    expect(parseDateQuery("thursday", today)).toBe(today);
    expect(parseDateQuery("wed", today)).toBe("2026-10-14");
    expect(parseDateQuery("jokic", today)).toBeNull();
    expect(parseDateQuery("", today)).toBeNull();
  });
});

describe("finder matching", () => {
  test("teams by abbreviation, city or name", () => {
    expect(matchTeams("den").map((t) => t.abbrev)).toEqual(["DEN"]);
    expect(matchTeams("los")[0].abbrev).toBe("LAC");
    expect(matchTeams("Lakers").map((t) => t.abbrev)).toEqual(["LAL"]);
    expect(matchTeams("x")).toEqual([]);
  });

  test("players by name, word, initials and team, best first then by rank", () => {
    const pool = [row(1, "Nikola Jokić"), row(2, "Jalen Johnson"), row(3, "Shai Gilgeous-Alexander"), row(4, "Jamal Murray")];
    expect(matchPool("jokic", pool).map((p) => p.id)).toEqual([1]);
    expect(matchPool("ja", pool).map((p) => p.id)).toEqual([2, 4]);
    expect(matchPool("sga", pool).map((p) => p.id)).toEqual([3]);
    expect(matchPool("den", pool).map((p) => p.id)).toEqual([1, 2, 3, 4]);
    expect(matchPool("", pool)).toEqual([]);
  });

  test("the pool filter honours position and sort", () => {
    const pool = [row(1, "A", { position: "G-F" }), row(2, "B", { position: "C", gp: 30 }), row(3, "C", { position: "F" })];
    expect(hasPosition("G-F", "F")).toBe(true);
    expect(hasPosition("C", "G")).toBe(false);
    expect(hasPosition(null, "ALL")).toBe(true);
    expect(filterPool(pool, "", "F", "rank").map((p) => p.id)).toEqual([1, 3]);
    expect(filterPool(pool, "", "ALL", "gp").map((p) => p.id)).toEqual([2, 1, 3]);
    expect(filterPool(pool, "b", "ALL", "rank").map((p) => p.id)).toEqual([2]);
  });

  test("total points order the pool apart from the average, ties by rank", () => {
    const pool = [row(1, "A", { avg_fpts: 60, total_fpts: 600 }), row(2, "B", { avg_fpts: 45, total_fpts: 1350 }), row(3, "C", { avg_fpts: 50, total_fpts: 600 })];
    expect(filterPool(pool, "", "ALL", "total").map((p) => p.id)).toEqual([2, 1, 3]);
    expect(filterPool(pool, "", "ALL", "fpts").map((p) => p.id)).toEqual([1, 3, 2]);
    expect(fmtTotal(1842.4)).toBe("1,842");
    expect(fmtTotal(0)).toBe("0");
    expect(fmtTotal(null)).toBe("—");
  });
});

describe("games", () => {
  test("clocks, tips and states", () => {
    expect(clockText("PT05M23.00S")).toBe("5:23");
    expect(clockText("PT00M09.40S")).toBe("0:09");
    expect(clockText(null)).toBe("");
    // Tips arrive in ET; with no browser (the server, these tests) they print in ET.
    expect(tipText("19:30")).toBe("7:30 PM");
    expect(tipText("12:00")).toBe("12:00 PM");
    // In a browser they print in the viewer's zone, on the game's own date.
    expect(tipText("19:30", "2026-11-05", { tz: "America/Chicago" })).toBe("6:30 PM");
    expect(tipText("19:30", "2026-11-05", { tz: "America/Los_Angeles", label: true })).toBe("4:30 PM PST");
    expect(gameStatusText("scheduled", null, null, "19:30", "2026-11-05")).toBe("7:30 PM EST");
    expect(gameStatusText("scheduled", null, null, "19:30", "2026-10-21")).toBe("7:30 PM EDT");
    expect(gameStatusText("scheduled", null, null, "19:30", "2026-11-05", "America/Denver")).toBe("5:30 PM MST");
    expect(gameStatusText("scheduled", null, null, null)).toBe("TBD");
    expect(gameStatusText("in_progress", 3, "PT05M23.00S", "19:30")).toBe("Q3 5:23");
    expect(gameStatusText("in_progress", 2, "PT00M00.00S", null)).toBe("Half");
    expect(gameStatusText("final", 4, null, null)).toBe("Final");
    expect(gameStatusText("final", 5, null, null)).toBe("Final/OT");
    expect(gameStatusText(2, 1, "PT11M00.00S", null)).toBe("Q1 11:00");
  });
});

describe("projection vs actual", () => {
  test("rates scale up from fractions and deltas follow the actual", () => {
    const rows = projectionRows(
      { min: 34, pts: 26.5, reb: 12, ast: 9, stl: 1.3, blk: 0.8, tov: 3.2, fg3m: 1.1, fg_pct: 0.575, ft_pct: 0.81, fgm: null, fga: null, fg3a: null, ftm: null, fta: null, fg3_pct: null },
      averageLine([log(0, { pts: 30, fgm: 10, fga: 20 })])
    );
    const pts = rows.find((r) => r.key === "pts")!;
    expect(pts.projected).toBe(26.5);
    expect(pts.actual).toBe(30);
    expect(pts.delta).toBe(3.5);
    const fg = rows.find((r) => r.key === "fg_pct")!;
    expect(fg.projected).toBe(57.5);
    expect(fg.actual).toBe(50);
    expect(fg.delta).toBe(-7.5);
  });
});

describe("names", () => {
  test("short names drop suffixes", () => {
    expect(shortName("Nikola Jokić")).toBe("N. Jokić");
    expect(shortName("Jaren Jackson Jr.")).toBe("J. Jackson");
    expect(shortName("Nenê")).toBe("Nenê");
  });

  test("names in one list stay whole where their short forms would read the same", () => {
    expect(shortNames(["Jalen Williams", "Chet Holmgren", "Jaylin Williams"])).toEqual(["Jalen Williams", "C. Holmgren", "Jaylin Williams"]);
  });
});

function team(id: number, leagueId: number, over: { name?: string; league?: TeamResponseData["league"]; year?: number } = {}): TeamResponseData {
  return {
    team_id: id,
    league: over.league ?? null,
    league_info: {
      league_id: leagueId,
      league_name: over.name ?? "N/A",
      provider: "espn",
      team_name: `Team ${id} name`,
      year: over.year ?? 2027,
      espn_team_id: null,
      has_espn_credentials: false,
      has_yahoo_credentials: false,
      scoring_preview: null,
      yahoo_team_key: null,
    },
  } as unknown as TeamResponseData;
}

function scoring(over: Partial<RankingsScoring> = {}): RankingsScoring {
  return { basis: "league_points", league_id: 7, league_name: "The Sunday Run", point_weights: null, settings_synced: true, unsupported: [], ...over };
}

describe("the pool's league score", () => {
  test("the rail's value: the league wins over the format", () => {
    expect(poolScore("league", "categories")).toBe("league");
    expect(poolScore("global", "categories")).toBe("categories");
    expect(poolScore("global", "points")).toBe("points");
  });

  test("one choice per league, in the teams' order, named or numbered", () => {
    const choices = leagueChoices([team(1, 100, { name: "Goblins" }), team(2, 200), team(3, 100, { name: "Goblins" }), team(4, 100, { name: "Goblins", year: 2026 })]);
    expect(choices.map((c) => [c.teamId, c.league])).toEqual([
      [1, "Goblins"],
      [2, "League 200"],
      [4, "Goblins"],
    ]);
    expect(choices[0].tag).toBe("PTS?");
    expect(choices[0].team).toBe("Team 1 name");
  });

  test("a football team's league scores no basketball player", () => {
    const football = team(6, 100);
    football.league_info.sport = "nfl";
    expect(leagueChoices([football, team(1, 100)]).map((c) => c.teamId)).toEqual([1]);
    expect(leagueChoiceFor([football], 6)).toBeNull();
  });

  test("the synced league's id keys it, and its type tags it", () => {
    const league = { id: 9, name: "Cats League", scoring_type: "categories", settings_synced: true } as TeamResponseData["league"];
    const [c] = leagueChoices([team(5, 300, { league })]);
    expect(c.key).toBe("id:9:categories");
    expect(c.league).toBe("Cats League");
    expect(c.tag).toBe("CATS");
  });

  test("the selected team's league, else the first", () => {
    const teams = [team(1, 100), team(2, 200), team(3, 200)];
    expect(leagueChoiceFor(teams, 2)?.teamId).toBe(2);
    expect(leagueChoiceFor(teams, 1)?.teamId).toBe(1);
    expect(leagueChoiceFor(teams, 99)?.teamId).toBe(1);
    expect(leagueChoiceFor(teams, null)?.teamId).toBe(1);
    expect(leagueChoiceFor([], 1)).toBeNull();
  });

  test("a league asks through the selected team when it is one of its own, so picking it keeps that team", () => {
    const teams = [team(1, 100), team(2, 200), team(3, 200)];
    const c = leagueChoiceFor(teams, 3);
    expect([c?.teamId, c?.team]).toEqual([3, "Team 3 name"]);
    expect(leagueChoices(teams, 3).map((x) => x.teamId)).toEqual([1, 3]);
    expect(leagueChoices(teams, 1).map((x) => x.teamId)).toEqual([1, 2]);
  });

  test("a team previewing another format scores the pool its own way, so it is a choice of its own", () => {
    const points = { id: 5, name: "Goblins", scoring_type: "points", settings_synced: true } as TeamResponseData["league"];
    const preview = { ...points, scoring_type: "categories", scoring_preview: "categories" } as TeamResponseData["league"];
    const choices = leagueChoices([team(2, 200, { league: points }), team(3, 200, { league: preview }), team(4, 200, { league: points })]);
    expect(choices.map((c) => [c.teamId, c.tag])).toEqual([
      [2, "PTS"],
      [3, "CATS"],
    ]);
  });

  test("previews on teams with no league row yet (league 0) stay apart", () => {
    const zero = { id: 0, name: null, scoring_type: "categories", settings_synced: true } as TeamResponseData["league"];
    expect(leagueChoices([team(1, 100, { league: zero }), team(2, 200, { league: zero })]).map((c) => c.teamId)).toEqual([1, 2]);
  });

  test("the basis says what scored the pool", () => {
    expect(basisLabel(null)).toBe("fantasy points");
    expect(basisLabel(scoring({ basis: "default_points", league_id: null, league_name: null }))).toBe("fantasy points");
    expect(basisLabel(scoring())).toBe("league points");
    expect(basisLabel(scoring({ basis: "categories" }))).toBe("league categories");
    expect(basisLabel(scoring({ basis: "categories", league_id: null, league_name: null }))).toBe("9-cat z-scores");
  });

  test("a roto league is ranked by the platform's points, and says so instead of naming the league", () => {
    const roto = { id: 9, name: "Roto League", scoring_type: "roto", settings_synced: true } as NonNullable<TeamResponseData["league"]>;
    expect(leagueChoices([team(5, 300, { league: roto })])[0].roto).toBe(true);
    expect(leagueChoices([team(5, 300, { league: { ...roto, settings_synced: false } })])[0].roto).toBe(false);
    expect(leagueChoices([team(5, 300)])[0].roto).toBe(false);

    const asPoints = scoring({ league_name: "Roto League" });
    expect(basisLabel(asPoints, true)).toBe("fantasy points");
    expect(scoringWarning(asPoints, { roto: true, categories: [] })?.short).toBe("roto · platform points");
    expect(scoredBy(asPoints, true)).toBeNull();
    expect(scoredBy(asPoints)).toBe("Roto League");
    expect(scoredBy(scoring({ basis: "default_points", league_id: null, league_name: null }))).toBeNull();
    // Once rankings score roto as categories, the numbers are the league's again.
    const asCategories = scoring({ basis: "categories", league_name: "Roto League" });
    expect(basisLabel(asCategories, true)).toBe("league categories");
    expect(scoringWarning(asCategories, { roto: true, categories: [] })).toBeNull();
    expect(scoredBy(asCategories, true)).toBe("Roto League");
  });

  test("a category league's categories the ranking can't score are named", () => {
    const cat = (key: string, label: string): CategoryDef => ({ key, label, higher_is_better: true, is_rate: false });
    const elevenCat = [...DEFAULT_9CAT, cat("dd", "DD"), cat("ato", "A/TO")];
    const summary = { id: 9, name: "Cats League", scoring_type: "categories", settings_synced: true, categories: elevenCat } as NonNullable<TeamResponseData["league"]>;
    const league = leagueChoices([team(5, 300, { league: summary })])[0];
    expect(league.categories.map((c) => c.key)).toEqual(elevenCat.map((c) => c.key));

    const cats = scoring({ basis: "categories" });
    expect(scoringWarning(cats, league, DEFAULT_9CAT)?.short).toBe("DD, A/TO left out");
    expect(scoringWarning(cats, { roto: false, categories: [...DEFAULT_9CAT, cat("dd", "DD")] }, DEFAULT_9CAT)?.long).toContain("leaves it out");
    expect(scoringWarning(cats, { roto: false, categories: DEFAULT_9CAT }, DEFAULT_9CAT)).toBeNull();
    // None of them rankable: the ranking falls back to the standard nine.
    expect(scoringWarning(cats, { roto: false, categories: [cat("dd", "DD"), cat("td", "TD")] }, DEFAULT_9CAT)?.short).toBe("standard 9-cat");
    // Nothing ranked to compare with, or a points ranking: nothing to say.
    expect(scoringWarning(cats, league, [])).toBeNull();
    expect(scoringWarning(scoring(), league, DEFAULT_9CAT)).toBeNull();
  });

  test("a league's settings that couldn't be read, or keys it can't score, are said", () => {
    expect(scoringWarning(scoring())).toBeNull();
    expect(scoringWarning(scoring({ league_id: null }))).toBeNull();
    expect(scoringWarning(scoring({ settings_synced: false }))?.short).toBe("settings unread · standard scoring");
    expect(scoringWarning(scoring({ unsupported: ["dd", "td"] }))?.short).toBe("DD, TD left out");
    expect(scoringWarning(scoring({ unsupported: ["dd"] }))?.long).toContain("leaves it out");
  });
});

describe("gameDetailPollMs", () => {
  const detail = (over: Partial<GameDetailData> = {}, status = "final"): GameDetailData => ({
    game: {
      game_id: "0022600001", game_date: "2026-10-20", home_team: "DET", away_team: "BOS", home_score: 121, away_score: 113,
      status, period: 4, game_clock: null, start_time_et: "19:00", arena: null,
    },
    home_periods: [24, 21, 32, 44],
    away_periods: [23, 35, 23, 32],
    score_history: [],
    lines: [],
    lines_source: "settled",
    ...over,
  });

  test("a whole final game is never read again", () => {
    expect(gameDetailPollMs(detail())).toBe(false);
  });

  test("an open sheet asks again every five minutes until the game is whole", () => {
    expect(gameDetailPollMs(detail({ lines_source: "live" }))).toBe(300_000); // the game log has yet to land
    expect(gameDetailPollMs(detail({ lines_source: null }))).toBe(300_000);
    expect(gameDetailPollMs(detail({ away_periods: [] }))).toBe(300_000); // the league feed gave one side
    expect(gameDetailPollMs(detail({}, "scheduled"))).toBe(300_000);
  });

  test("nothing to poll before the first read or for a missing game", () => {
    expect(gameDetailPollMs(undefined)).toBe(false);
    expect(gameDetailPollMs(null)).toBe(false);
  });
});
