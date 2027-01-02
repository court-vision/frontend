import { describe, expect, test } from "bun:test";
import { averagesOf, lookAtTeam, playedOf } from "@cv/core/desks/scout/team";
import type { ScheduleGame } from "@cv/core/types/games";
import type { TeamPlayerLines } from "@cv/core/types/nba-team";

const TODAY = "2027-01-02";
const game = (date: string, team_score: number | null, opponent_score: number | null, over: Partial<ScheduleGame> = {}): ScheduleGame =>
  ({ date, opponent: "CHA", home: true, back_to_back: false, status: team_score == null ? "scheduled" : "final", team_score, opponent_score, opponent_def_rating: null, cup_final: false, ...over });
const SCHEDULE = [
  game("2026-12-31", 115, 93, { home: false }),
  game("2026-10-21", 100, 110),
  game("2026-12-11", 84, 94, { opponent: "BOS", cup_final: true }),
  game("2026-12-22", 120, 101, { opponent: "WAS" }),
  game("2026-12-28", 90, 91),
  game(TODAY, 40, 38, { status: "in_progress" }),
  game("2027-01-04", null, null),
];
const line = (date: string, over: Partial<TeamPlayerLines["games"][number]> = {}) => ({ date, min: 30, pts: 20, reb: 10, ast: 4, stl: 1, blk: 3, tov: 2, fg3m: 2, fgm: 8, fga: 16, ftm: 2, fta: 2, fpts: 40, ...over });
const PLAYERS: TeamPlayerLines[] = [
  { nba_player_id: 1, name: "Victor Wembanyama", position: "F-C", games: [line("2026-12-11"), line("2026-12-22", { pts: 30, fgm: 12, fga: 20, fpts: 60 }), line("2026-12-31", { fgm: 3, fga: 10 }), line(TODAY)] },
  { nba_player_id: 2, name: "Keldon Johnson", position: "F", games: [line("2026-10-21")] },
  { nba_player_id: 3, name: "Stephon Castle", position: "G", games: [line("2026-12-28", { fpts: 70, fta: 0, ftm: 0 })] },
];
const played = playedOf(SCHEDULE, TODAY)!;

describe("a team's page", () => {
  test("opens on two weeks of the games that are over", () => {
    expect(played.games.map((g) => g.date)).toEqual(["2026-10-21", "2026-12-11", "2026-12-22", "2026-12-28", "2026-12-31"]);
    expect(played.opens).toEqual({ from: "2026-12-20", to: null });
    expect(playedOf(SCHEDULE.slice(-2), TODAY)).toBeNull();
  });

  test("says how the games of its span went", () => {
    const look = lookAtTeam(played.games, played.opens, TODAY, null);
    expect(look).toMatchObject({ name: "Last 14 days", head: "Players, a game" });
    expect(look.facts.map((f) => f.say)).toEqual(["2–1", "108.3", "95.0", "+13.3"]);
  });

  test("the Cup final is a game like any other, but in no record", () => {
    const look = lookAtTeam(played.games, { from: "2026-12-01", to: "2026-12-31" }, TODAY, null);
    expect(look.name).toBe("December");
    expect(look.games).toHaveLength(4);
    expect(look.facts[0]).toEqual({ label: "Record", say: "2–1" });
    expect(lookAtTeam(played.games, { from: "2026-12-10", to: "2026-12-12" }, TODAY, null).facts[0]!.say).toBe("–");
  });

  test("one of them that is picked is told by itself", () => {
    const look = lookAtTeam(played.games, played.opens, TODAY, "2026-12-31");
    expect(look).toMatchObject({ name: "Last 14 days", head: "at Hornets, Dec 31" });
    expect(look.facts.map((f) => f.say)).toEqual(["Won", "115", "93", "+22"]);
    const { players, total } = averagesOf(PLAYERS, look.days);
    expect(players.map((p) => p.name)).toEqual(["Victor Wembanyama"]);
    expect(players[0]!.row).toMatchObject({ fg: "3/10", value: "40" });
    expect(total!.value).toBe("40");
  });

  test("a span without a game has no numbers", () => {
    const look = lookAtTeam(played.games, { from: "2026-11-01", to: "2026-11-30" }, TODAY, null);
    expect(look.facts.map((f) => f.say)).toEqual(["–", "–", "–", "–"]);
    expect(averagesOf(PLAYERS, look.days)).toEqual({ players: [], total: null });
  });

  test("a player is averaged over the games he was in, the team over all of its own", () => {
    const { players, total } = averagesOf(PLAYERS, lookAtTeam(played.games, played.opens, TODAY, null).days);
    expect(players.map((p) => [p.id, p.games, p.row.value])).toEqual([[3, 1, "70.0"], [1, 2, "50.0"]]);
    // By every shot he took, 15 of 30, and no rate for who took none
    expect(players.map((p) => [p.row.fg, p.row.ft])).toEqual([["50%", "–"], ["50%", "100%"]]);
    expect(total!.cells.slice(0, 2)).toEqual(["", "23"]);
    expect(total!.value).toBe("56.7");
  });
});
