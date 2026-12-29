import { describe, expect, test } from "bun:test";
import { readEspnLink } from "../espn-link";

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

  test("a football team and a Yahoo team say an account opens them", () => {
    expect(readEspnLink("https://fantasy.espn.com/football/team?leagueId=1&teamId=2")).toEqual({ ok: false, why: expect.stringContaining("football"), account: true });
    expect(readEspnLink("https://basketball.fantasysports.yahoo.com/nba/12345/3")).toEqual({ ok: false, why: expect.stringContaining("Yahoo"), account: true });
  });

  test("a league of a sport nobody plays here says which ones are", () => {
    expect(readEspnLink("https://fantasy.espn.com/baseball/team?leagueId=1&teamId=2")).toEqual({ ok: false, why: "Court Vision plays basketball or football, and that league is neither." });
  });
});
