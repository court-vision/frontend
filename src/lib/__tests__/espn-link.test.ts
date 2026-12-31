import { describe, expect, test } from "bun:test";
import { readEspnLink } from "@cv/core/lib/espn-link";
import { openSports } from "@cv/core/lib/sports";

describe("readEspnLink", () => {
  test("a team's page names the league and the team", () => {
    expect(readEspnLink("https://fantasy.espn.com/basketball/team?leagueId=123456789&teamId=4&seasonId=2027")).toEqual({
      ok: true,
      leagueId: 123456789,
      teamId: 4,
    });
  });

  test("a league's page, and any other page of it, names only the league", () => {
    for (const page of ["league", "league/standings", "boxscore", "players/add"]) {
      expect(readEspnLink(`https://fantasy.espn.com/basketball/${page}?leagueId=123456789`)).toEqual({ ok: true, leagueId: 123456789, teamId: null });
    }
  });

  test("however it was copied: spaces around it, no https, another order or case", () => {
    expect(readEspnLink("  fantasy.espn.com/basketball/team?seasonId=2027&teamid=12&LEAGUEID=99 \n")).toEqual({ ok: true, leagueId: 99, teamId: 12 });
  });

  test("the league's number alone", () => {
    expect(readEspnLink(" 123456789 ")).toEqual({ ok: true, leagueId: 123456789, teamId: null });
  });

  test("a number the API can't hold is no league", () => {
    for (const text of ["0", "99999999999", "https://fantasy.espn.com/basketball/league?leagueId=99999999999", "https://fantasy.espn.com/basketball/league?leagueId=0"]) {
      expect(readEspnLink(text)).toMatchObject({ ok: false });
    }
  });

  test("a link with no league in it says what is missing", () => {
    for (const text of ["", "my league", "https://fantasy.espn.com/basketball/", "https://fantasy.espn.com/basketball/team?teamId=4"]) {
      expect(readEspnLink(text)).toEqual({ ok: false, why: expect.stringContaining("league's number") });
    }
  });

  test("a Yahoo team says an account opens it", () => {
    expect(readEspnLink("https://basketball.fantasysports.yahoo.com/nba/12345/3")).toEqual({ ok: false, why: expect.stringContaining("Yahoo"), account: true });
  });

  test("a league of another sport says which one is played here", () => {
    for (const page of ["football", "baseball", "hockey", "womens-basketball"]) {
      expect(readEspnLink(`https://fantasy.espn.com/${page}/team?leagueId=1&teamId=2`)).toEqual({ ok: false, why: "That league isn't NBA basketball, the only game Court Vision plays." });
    }
  });

  test("once football is open, its team says an account opens it", () => {
    const open = openSports("nfl");
    expect(readEspnLink("https://fantasy.espn.com/football/team?leagueId=1&teamId=2", open)).toEqual({ ok: false, why: "A football team needs an account for now.", account: true });
    expect(readEspnLink("https://fantasy.espn.com/baseball/team?leagueId=1&teamId=2", open)).toEqual({ ok: false, why: "That league isn't NBA basketball or NFL football, the only games Court Vision plays." });
  });
});
