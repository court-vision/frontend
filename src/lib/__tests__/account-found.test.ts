import { describe, expect, test } from "bun:test";
import { formatChip, foundSay, foundTeams, leagueRefused, signInRefused } from "@cv/core/desks/account/found";
import { ApiError, GUEST_LEAGUE_PRIVATE, PROVIDER_AUTH_EXPIRED } from "@cv/core/lib/api-error";
import type { EspnAccountTeam } from "@cv/core/types/connections";

const team = (name: string, more: Partial<EspnAccountTeam> = {}): EspnAccountTeam => ({
  sport: "nba", season: 2027, league_id: 1, league_name: "Paint and Perimeter", league_size: 14, scoring_type: "H2H_POINTS", espn_team_id: 1, team_name: name, team_abbrev: null, tracked_team_id: null, previous_season_team_id: null, ...more,
});

describe("the teams ESPN lists on an account", () => {
  const rows = foundTeams(
    [
      team("Here already", { league_id: 1, tracked_team_id: 9 }),
      team("An old one", { league_id: 2, season: 2026 }),
      team("New", { league_id: 3, scoring_type: "H2H_EACH_CATEGORY" }),
      team("Moves on", { league_id: 4, previous_season_team_id: 8 }),
    ],
    "2026-27"
  );

  test("those to add stand first and are ticked, then those here, then an earlier season's", () => {
    const told = rows.map((r) => [r.team.team_name, r.wanted, r.here]);
    expect(told.slice(0, 2).sort()).toEqual([["Moves on", true, false], ["New", true, false]]);
    expect(told.slice(2)).toEqual([["Here already", false, true], ["An old one", false, false]]);
  });

  test("say their league and what is particular about them", () => {
    const sub = (name: string) => rows.find((r) => r.team.team_name === name)?.sub;
    expect(sub("New")).toBe("Paint and Perimeter, 14 teams");
    expect(sub("Moves on")).toBe("Paint and Perimeter, moves on from last season");
    expect(sub("Here already")).toBe("Paint and Perimeter");
    expect(sub("An old one")).toBe("Paint and Perimeter, 2025–26");
    expect(foundTeams([team("No name", { league_name: null, league_size: null, league_id: 77 })], "2026-27")[0].sub).toBe("League 77");
  });

  test("are counted over them", () => {
    expect(foundSay(rows)).toEqual({ title: "Four teams on ESPN", sub: "One is here already" });
    expect(foundSay([rows[0]])).toEqual({ title: "One team on ESPN", sub: "Tick the ones you want here" });
    const here = rows.filter((r) => r.here);
    expect(foundSay(here).sub).toBe("It is here already");
    expect(foundSay([...here, ...here]).sub).toBe("All of them are here already");
    expect(foundSay(Array.from({ length: 12 }, () => rows[0])).title).toBe("12 teams on ESPN");
  });

  test("have their format in a chip", () => {
    expect(["H2H_POINTS", "TOTAL_SEASON_POINTS", "H2H_EACH_CATEGORY", "H2H_MOST_CATEGORIES", "ROTO", "", null].map(formatChip)).toEqual(["PTS", "PTS", "CAT", "CAT", "ROTO", null, null]);
  });
});

describe("what ESPN wouldn't do", () => {
  const error = (code: string, message = "The server's own words.") => new ApiError({ message, code, status: 400 });

  test("a sign-in that was refused starts over, and any other failure asks again with the same one", () => {
    expect(signInRefused(error(PROVIDER_AUTH_EXPIRED))).toEqual({ say: "ESPN didn't accept that sign-in. Sign in once more.", again: true });
    expect(signInRefused(new Error("x")).again).toBe(false);
  });

  test("a private league points to the sign-in", () => {
    expect(leagueRefused(error(GUEST_LEAGUE_PRIVATE)).signIn).toBe(true);
    expect(leagueRefused(new Error("x")).signIn).toBe(false);
  });
});
