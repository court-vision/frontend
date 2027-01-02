import { describe, expect, test } from "bun:test";
import type { SeasonPlayer } from "@cv/core/desks/scout/people";
import { find, findPlayers, nameScore, type Found } from "@cv/core/desks/search/find";

const player = (nba_player_id: number, name: string, team: string, fpts: number) => ({ nba_player_id, name, team, position: "C", fpts }) as SeasonPlayer;
const SEASON = [
  player(1, "Jalen Green", "PHX", 26),
  player(2, "Jalen Johnson", "ATL", 44),
  player(3, "Victor Wembanyama", "SAS", 58),
  player(4, "Shai Gilgeous-Alexander", "OKC", 55),
  player(5, "C.J. McCollum", "ATL", 30),
  player(6, "Nikola Jokić", "DEN", 62),
  player(7, "Scottie Barnes", "TOR", 41),
];
const LISTED = [{ id: 3, name: "Victor Wembanyama", team: "SAS", position: "C" }, { id: 90, name: "Jalen Nobody", team: null, position: null }];
const COMMANDS = [
  { label: "Scout", note: "One player, NBA team or night of games", group: "Pages", keywords: ["players"] },
  { label: "Draft", note: "A draft room, live or mock", group: "Pages" },
  { label: "Sign out", group: "Account" },
];
const names = (q: string) => findPlayers(q, SEASON, LISTED).map(({ player: p }) => p.name);
const say = (f: Found<(typeof COMMANDS)[number]>) => (f.kind === "command" ? f.command.label : f.kind === "player" ? f.player.name : f.team.abbrev);
const all = (q: string) => find(q, { commands: COMMANDS, season: SEASON, listed: LISTED }).map(say);

describe("a player's name", () => {
  test("is found by the start of any of its words, in any order", () => {
    expect([nameScore("wemb", "Victor Wembanyama"), nameScore("wemb vic", "Victor Wembanyama"), nameScore("victor", "Victor Wembanyama")]).toEqual([1, 1, 0]);
    expect(nameScore("alexander", "Shai Gilgeous-Alexander")).toBe(0);
    expect(nameScore("cj", "C.J. McCollum")).toBe(0);
    expect(nameScore("jokic", "Nikola Jokić")).toBe(0);
  });
  test("is found by initials and by what people call him", () => {
    expect([names("sga"), names("wemby"), names("joker")]).toEqual([["Shai Gilgeous-Alexander"], ["Victor Wembanyama"], ["Nikola Jokić"]]);
  });
  test("is found by its middle only from three letters on", () => {
    expect([nameScore("an", "Shai Gilgeous-Alexander"), nameScore("xan", "Shai Gilgeous-Alexander"), nameScore("zz", "Victor Wembanyama")]).toEqual([null, 2, null]);
  });
  test("puts the better season first, and who hasn't played last, once each", () => {
    expect(names("jalen")).toEqual(["Jalen Johnson", "Jalen Green", "Jalen Nobody"]);
    expect(names("victor")).toEqual(["Victor Wembanyama"]);
    expect(names("j")).toEqual([]);
  });
});

describe("one list, the best first", () => {
  test("a page by its name goes before a player", () => {
    expect(all("sco").slice(0, 2)).toEqual(["Scout", "Scottie Barnes"]);
    expect(all("sign")[0]).toBe("Sign out");
  });
  test("a player goes before a page that only mentions the word", () => expect(all("joh")[0]).toBe("Jalen Johnson"));
  test("a team's own letters go before players", () => expect(all("atl")[0]).toBe("ATL"));
  test("nothing typed, or nothing like it, finds nothing", () => expect([all("  "), all("qqqq")]).toEqual([[], []]));
});
