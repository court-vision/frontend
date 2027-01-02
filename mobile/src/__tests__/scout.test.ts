import { describe, expect, test } from "bun:test";
import { addedBoard, restBoard, tonightBoard } from "@cv/core/desks/scout/boards";
import { basketsOf, boxOf, missing, toCome } from "@cv/core/desks/scout/game";
import { hurtOf, namesOf, nth, peopleOf, signedOr, yoursOf, type SeasonPlayer } from "@cv/core/desks/scout/people";
import { aboutOf, gamesOf, lookAt } from "@cv/core/desks/scout/player";
import { averagedRow, changeRow, countedRow, totalRow, worthRow, type Averaged, type Counted } from "@cv/core/desks/scout/rows";
import { daysOf, gameRow, gameRows, gameSay, gameSpan, mondayOf, nickOf, periodsOf, weeksOf, type GameRow } from "@cv/core/desks/scout/slate";
import { ticksOf } from "@cv/core/desks/scout/window";
import { leagueOf, placeOf, rankOf, recordOf } from "@cv/core/desks/scout/teams";
import type { GameInfo, GamePlay } from "@cv/core/types/games";
import type { NBATeamStatsData } from "@cv/core/types/nba-team";
import type { GameLog, PlayerStats } from "@cv/core/types/player";
import type { PlayerProfileDetails } from "@cv/core/types/scout";
import type { TeamsOverviewData } from "@cv/core/types/team-overview";
import { placeBars } from "../screens/scout/columns";

const TODAY = "2026-12-31";
const TZ = "America/Chicago";
const game = (over: Partial<GameInfo> = {}): GameInfo => ({ game_id: "1", game_date: TODAY, away_team: "SAS", home_team: "CHA", start_time_et: "19:00", status: "scheduled", away_score: null, home_score: null, period: null, game_clock: null, arena: null, ...over }) as GameInfo;
const row = (over: Partial<GameInfo> = {}): GameRow => gameRow(game(over), TODAY, TZ);
const line = (over: Partial<Counted> = {}): Counted => ({ min: 30, pts: 20, reb: 5, ast: 4, stl: 1, blk: 0, fg3m: 2, tov: 3, fgm: 8, fga: 16, ftm: 2, fta: 2, fpts: 30, ...over });
const player = (id: number, name: string, over: Partial<SeasonPlayer> = {}) => ({ nba_player_id: id, name, team: "SAS", position: "F-C", gp: 30, min: 31, pts: 25, reb: 11, ast: 4, stl: 1, blk: 4, tov: 3, fg3m: 2, fg_pct: 51.6, ft_pct: null, fpts: 50, injury_status: null, expected_return: null, ...over }) as SeasonPlayer;
const WEMBY = player(1, "Victor Wembanyama");
const CASTLE = player(2, "Stephon Castle", { position: "G", fpts: 37 });
const FOX = player(3, "De'Aaron Fox", { position: "G", injury_status: "OUT", expected_return: "2027-01-06", fpts: 28 });
const people = peopleOf([WEMBY, CASTLE, FOX]);

describe("the slate", () => {
  test("goes by weeks from Monday, over the whole season, and has today in it before and after", () => {
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(daysOf("2026-12-28").at(-1)).toBe("2027-01-03");
    expect(weeksOf("2026-10-20", "2026-11-03", TODAY)).toHaveLength(11);
    expect(weeksOf("2026-10-20", "2026-11-03", "2026-10-21")).toEqual(["2026-10-19", "2026-10-26", "2026-11-02"]);
  });

  test("a game says its time, its clock or that it is over, and has no score before the tip", () => {
    expect(row()).toMatchObject({ clock: "6:00 PM", score: null, state: "scheduled" });
    expect(row({ status: "in_progress", period: 3, game_clock: "6:40", away_score: 88, home_score: 71 })).toMatchObject({ clock: "Q3 6:40", score: [88, 71] });
    expect(row({ game_date: "2026-12-01" }).clock).toBe("Not played");
    expect(gameSay(row())).toBe("Spurs at Hornets, 6:00 PM");
    expect(gameSay(row({ status: "final", away_score: 115, home_score: 93 }))).toBe("Spurs 115, Hornets 93, Final");
    expect(nickOf("POR")).toBe("Trail Blazers");
  });

  test("the first to start comes first", () => {
    expect(gameRows([game({ game_id: "2", start_time_et: "22:00" }), game({ game_id: "3" })], TODAY, TZ).map((g) => g.id)).toEqual(["3", "2"]);
  });

  test("the period being played is what the score has over the others", () => {
    const live = periodsOf({ state: "live", score: [70, 61], period: 3 }, [30, 25], [28, 20])!;
    expect(live.sides[0].map((c) => c.points)).toEqual([30, 25, 15, null]);
    expect(live.sides[1][2]).toEqual({ points: 13, won: false, now: true });
    expect(periodsOf({ state: "final", score: [120, 118], period: 5 }, [30, 30, 25, 25, 10], [28, 30, 27, 25, 8])!.names).toEqual(["Q1", "Q2", "Q3", "Q4", "OT"]);
    // What is stored is still a period behind: nothing rather than a wrong sum
    expect(periodsOf({ state: "live", score: [70, 61], period: 3 }, [30], [28])).toBeNull();
    expect(periodsOf({ state: "scheduled", score: null, period: 0 }, [], [])).toBeNull();
  });

  test("an open game's place is under every night's own line and every game before it", () => {
    const nights = [{ day: "a", count: 9, index: -1 }, { day: "b", count: 6, index: 2 }];
    expect(gameSpan(nights, "b")).toEqual({ nights: 2, games: 11 });
    expect(gameSpan(nights, "a")).toBeNull();
  });
});

describe("a game's players", () => {
  test("those on the court come first, on the side the game has them on", () => {
    const live = [
      { ...line({ fpts: 10 }), player_id: 1, player_name: "Victor Wembanyama", game_id: "1", on_court: true },
      { ...line({ fpts: 44 }), player_id: 2, player_name: "Stephon Castle", game_id: "1", on_court: false },
      { ...line({ fpts: 60 }), player_id: 9, player_name: "Somebody Else", game_id: "7", on_court: true },
    ] as unknown as Parameters<typeof boxOf>[2];
    const on = row({ status: "in_progress", period: 1, game_clock: "2:00", away_score: 9, home_score: 7 });
    expect(boxOf(on, 0, live, [], people).map((l) => [l.id, l.onCourt])).toEqual([[1, true], [2, false]]);
    // Traded since: the game's own lines say whom he played for
    expect(boxOf(on, 1, live, [{ ...line(), player_id: 2, player_name: "Stephon Castle", team: "CHA" }] as unknown as Parameters<typeof boxOf>[3], people).map((l) => l.id)).toEqual([2]);
  });

  test("before the tip, those who can play and then who is out; after it, whoever is out and has no line", () => {
    expect(toCome(people, "SAS")).toEqual({ play: [WEMBY, CASTLE], out: [FOX] });
    expect(missing(people, "SAS", new Set([1, 2]))).toEqual([FOX]);
    expect(missing(people, "SAS", new Set([3]))).toEqual([]);
  });

  test("a side's total adds up everything but the minutes", () => {
    expect(totalRow([line(), line({ pts: 11, fga: 4 })])).toMatchObject({ cells: ["", "31", "10", "8", "2", "0", "4", "6"], fg: "16/20", ft: "4/4", value: "60" });
  });
});

describe("the baskets", () => {
  const play = (over: Partial<GamePlay>) => ({ play_id: 1, period: 4, clock: "PT02M30.00S", kind: "2pt", words: "jumper", team: "SAS", player_id: 1, player: "V. Wembanyama", note: null, points: 2, away_score: 2, home_score: 0, ...over }) as unknown as GamePlay;

  test("are told newest first, with who passed, and a trip's free throws as one", () => {
    const told = basketsOf(
      [
        play({ play_id: 1, words: "three", points: 3, away_score: 3, note: "S. Castle assist" } as Partial<GamePlay>),
        play({ play_id: 2, points: 0, kind: "rebound" as never }),
        play({ play_id: 3, kind: "freethrow" as never, team: "CHA", player_id: 8, player: "L. Ball", points: 1, away_score: 3, home_score: 1 }),
        play({ play_id: 4, kind: "freethrow" as never, team: "CHA", player_id: 8, player: "L. Ball", points: 1, away_score: 3, home_score: 2 }),
      ],
      "SAS",
    );
    expect(told.map((b) => [b.side, b.name.short, b.say, b.score.join("–")])).toEqual([[1, "L. Ball", "2 free throws", "3–2"], [0, "V. Wembanyama", "Three, assist Castle", "3–0"]]);
    expect(told[0]!.clock).toBe("Q4 2:30");
  });
});

describe("who is who", () => {
  test("yours are those of the team that is picked, on its bench and its IR too", () => {
    const team = (team_id: number, sport: string, ids: (number | null)[]) => ({ team_id, sport, tonight: { seats: [{ nba_player_id: ids[0] }], bench: [{ nba_player_id: ids[1] }], ir: [{ nba_player_id: ids[2] }] } });
    const overview = { teams: [team(1, "nba", [1, null, 3]), team(2, "nba", [2, 4, 5]), team(3, "nfl", [6, 7, 8])] } as unknown as TeamsOverviewData;
    expect([...yoursOf(overview, 2)]).toEqual([2, 4, 5]);
    expect([...yoursOf(overview, 3)]).toEqual([1, 3]);
    expect(yoursOf(null, 1).size).toBe(0);
  });

  test("names are an initial and a surname, whole where that is not enough", () => {
    const names = namesOf([{ id: 1, name: "Jalen Williams" }, { id: 2, name: "Jaylin Williams" }, { id: 3, name: "Victor Wembanyama" }]);
    expect([...names.values()].map((n) => n.short)).toEqual(["Jalen Williams", "Jaylin Williams", "V. Wembanyama"]);
  });

  test("a status says whether he is out, and a healthy one says nothing", () => {
    expect(hurtOf("OUT_FOR_SEASON")).toEqual({ word: "Out", out: true });
    expect(hurtOf("Questionable")).toEqual({ word: "Questionable", out: false });
    expect([hurtOf("Available"), hurtOf(null), hurtOf("ACTIVE")]).toEqual([null, null, null]);
  });

  test("places and changes", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(nth)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "112th"]);
    expect([signedOr(4), signedOr(-3), signedOr(0), signedOr(null), signedOr(-1.72, 1)]).toEqual(["+4", "−3", "Same", "–", "−1.7"]);
  });
});

describe("a player's page", () => {
  const log = (date: string, over: Partial<GameLog> = {}) => ({ ...line(), date, opponent: "CHA", home: false, team_score: 115, opp_score: 93, ...over }) as unknown as GameLog;
  const logs = [log("2026-12-01", { fpts: 20 }), log("2026-12-20", { fpts: 40 }), log("2026-12-29", { fpts: 60, pts: 31 })];
  const season = { avg_minutes: 30, avg_points: 23.7, avg_rebounds: 5, avg_assists: 4, avg_steals: 1, avg_blocks: 0, avg_turnovers: 3, avg_fg3m: 2, avg_fgm: 8, avg_fga: 16, avg_ftm: 2, avg_fta: 2, avg_fg_pct: 50, avg_ft_pct: 100, avg_fpts: 40 };
  const stats = { id: 1, name: "Victor Wembanyama", team: "SAS", games_played: 3, avg_stats: season, game_logs: logs, point_weights: { pts: 1, reb: 1, ast: 2, stl: 4, blk: 4, tov: -2 } } as unknown as PlayerStats;
  const opened = gamesOf(stats, TODAY)!;
  const since = (from: string, picked: string | null = null) => lookAt(stats, opened.logs, { from, to: null }, TODAY, picked);

  test("a span is the average of its games, against the season's", () => {
    expect(since("2026-12-18")).toMatchObject({ title: "Last 14 days", head: "A game", count: "2 games", whole: false });
    expect(since("2026-12-18").row!.value).toBe("50.0");
    expect(since("2026-12-18").change!.value).toEqual({ say: "+10.0", tone: "up" });
  });

  test("the whole season isn't held against itself", () => {
    expect(since(opened.first)).toMatchObject({ title: "This season", change: null, whole: true });
  });

  test("a span between two days says them, one without a game says so", () => {
    const between = (from: string, to: string) => lookAt(stats, opened.logs, { from, to }, TODAY, null);
    expect(between("2026-12-18", "2026-12-22")).toMatchObject({ title: "Dec 18–22", count: "1 game" });
    expect(between("2026-12-05", "2026-12-10")).toMatchObject({ row: null, count: "0 games" });
  });

  test("one game that is picked is shown as it was", () => {
    const one = since("2026-12-18", "2026-12-29");
    expect(one).toMatchObject({ title: "@CHA", head: "Dec 29", count: "Won 115–93" });
    expect(one.row).toMatchObject({ fg: "8/16", value: "60" });
  });

  test("a mark for each game, from the first of them to today", () => {
    expect(ticksOf(opened.logs, TODAY).map((t) => Math.round(t * 30))).toEqual([0, 19, 28]);
    expect(gamesOf({ ...stats, game_logs: [] } as PlayerStats, TODAY)).toBeNull();
  });

  test("what each stat was worth adds up to his points", () => {
    const worth = worthRow([logs[2]!], stats.point_weights)!;
    expect(worth.cells).toEqual(["", "31", "5", "8", "4", "0", "0", "−6"]);
    expect(worthRow([], stats.point_weights)).toBeNull();
  });

  test("who he is, without what the league doesn't tell", () => {
    const wemby = { birthdate: "2004-01-04", height: "7-4", weight: 235, from_year: 2023, season_exp: 4, draft_year: 2023, draft_number: 1, country: "France", school: "Metropolitans 92" } as PlayerProfileDetails;
    expect(aboutOf(wemby, TODAY)).toEqual(["22 years", "7′4″", "235 lb", "4th season", "1st pick, 2023", "France"]);
    // The same season in its first month and his next one, whatever is stored
    expect([aboutOf(wemby, "2026-10-20")[3], aboutOf(wemby, "2027-10-20")[3]]).toEqual(["4th season", "5th season"]);
    expect(aboutOf({ ...wemby, birthdate: null, from_year: 2026, draft_year: null, draft_number: null, country: "USA", school: "Duke" }, TODAY)).toEqual(["7′4″", "235 lb", "Rookie", "Undrafted", "Duke"]);
    expect(aboutOf(null, TODAY)).toEqual([]);
  });

  test("more turnovers are bad news, and a change too small to print is none", () => {
    const now: Averaged = { min: 31, pts: 20, reb: 5.02, ast: 4, stl: 1, blk: 0, fg3m: 2, tov: 4, fpts: 30, fg_pct: 50, ft_pct: null };
    const change = changeRow(now, { ...now, reb: 5, tov: 3 });
    expect(change.cells[7]).toEqual({ say: "+1.0", tone: "down" });
    expect(change.cells[2]).toEqual({ say: "–", tone: null });
    expect(change.ft).toEqual({ say: "–", tone: null });
  });
});

describe("the players' table", () => {
  test("tonight goes by points, and says each one's game", () => {
    const lines = [
      { ...line({ fpts: 12 }), player_id: 2, player_name: "Stephon Castle", game_id: "1", game_status: 2, period: 3, game_clock: "PT06M40.00S", on_court: true },
      { ...line({ fpts: 66 }), player_id: 1, player_name: "Victor Wembanyama", game_id: "1", game_status: 2, period: 3, game_clock: "PT06M40.00S", on_court: false },
    ] as unknown as Parameters<typeof tonightBoard>[0];
    const board = tonightBoard(lines, people, [row({ status: "in_progress", period: 3, game_clock: "6:40", away_score: 88, home_score: 71 })]);
    expect(board.map((r) => [r.place, r.id, r.say, r.onCourt])).toEqual([[1, 1, "Q3 6:40 @CHA", false], [2, 2, "Q3 6:40 @CHA", true]]);
  });

  test("the rest of the season keeps the ranking's own places, and says how many games he has left", () => {
    const ranked = [
      { player_id: 2, name: "Stephon Castle", team: "SAS", position: "G", games: 39.2, points: { rank: 4, value: 59 } },
      { player_id: 1, name: "Victor Wembanyama", team: "SAS", position: "F-C", games: 43.5, points: { rank: 3, value: 57.4 } },
    ] as unknown as Parameters<typeof restBoard>[0];
    expect(restBoard(ranked, people).map((r) => [r.place, r.id, r.row.value, r.say])).toEqual([[3, 1, "57.4", "SAS, 44 left"], [4, 2, "59.0", "SAS, 39 left"]]);
  });

  test("those being added and those being dropped are two lists", () => {
    const one = (player_id: number, change: number) => ({ player_id, player_name: "X Y", team: "SAS", current_ownership: 50.2, previous_ownership: 40, change, velocity: 1 });
    const { added, dropped } = addedBoard({ trending_up: [one(1, 3), one(2, 12)], trending_down: [one(3, -2), one(4, -11.3)] }, people);
    expect(added.map((r) => [r.place, r.id, r.row.value])).toEqual([[1, 2, "+12.0"], [2, 1, "+3.0"]]);
    expect(dropped.map((r) => [r.place, r.id, r.row.value, r.say])).toEqual([[1, 4, "−11.3", "50% rostered"], [2, 3, "−2.0", "50% rostered"]]);
  });

  test("a row's numbers", () => {
    expect(countedRow(line())).toEqual({ cells: ["30", "20", "5", "4", "1", "0", "2", "3"], fg: "8/16", ft: "2/2", value: "30" });
    expect(averagedRow(WEMBY)).toMatchObject({ cells: ["31", "25", "11", "4", "1", "4", "2", "3"], fg: "52%", ft: "–", value: "50.0" });
  });
});

describe("a team among the others", () => {
  const team = (abbrev: string, w: number, l: number, def: number) => ({ team: abbrev, team_name: abbrev, conference: abbrev === "BOS" ? "East" : "West", w, l, net_rating: 0, off_rating: 110, def_rating: def, pace: 99, pts: 110 }) as unknown as NBATeamStatsData;
  const league = leagueOf([team("SAS", 29, 6, 106.2), team("LAL", 25, 8, 113), team("BOS", 20, 12, 104)]);
  test("its record, its place, and a low defensive rating as the better one", () => {
    expect([recordOf(league, "SAS"), placeOf(league, "LAL"), rankOf(league, "SAS", "def_rating"), rankOf(league, "LAL", "off_rating")]).toEqual(["29–6", "2nd in the West", 2, 1]);
    expect([recordOf(null, "SAS"), placeOf(league, "XXX"), rankOf(league, "XXX", "pace")]).toEqual([null, null, null]);
  });
});

describe("the bars", () => {
  const box = { width: 300, top: 20, bottom: 110, text: 10, least: 30, snap: (y: number) => Math.round(y) };
  const bar = (at: number | null, soon: number | null = null) => ({ key: String(at), label: "", say: "", at, soon });
  test("stand side by side with no gap, the highest with room for its number", () => {
    const { bars } = placeBars([bar(80), bar(40), bar(null, 60)], box);
    expect(bars.map((b) => [b.left, b.wide, b.tall, b.soonTall])).toEqual([[0, 100, 80, 0], [100, 100, 40, 0], [200, 100, 0, 60]]);
    expect([bars[0]!.top, bars[0]!.say]).toEqual([30, 20]);
  });
  test("a lost margin goes down from the line, with its number under it", () => {
    const { zero, bars } = placeBars([bar(20), bar(-20)], box);
    expect([zero, bars[0]!.top, bars[1]!.top, bars[1]!.say]).toEqual([65, 30, 65, 100]);
  });
  test("few points aren't drawn as a tall bar", () => {
    expect(placeBars([bar(3)], box).bars[0]!.tall).toBe(8);
  });
  test("a line between two bars is as high as the lower one, and what is expected is a height too", () => {
    const seams = (...of: Parameters<typeof bar>[]) => placeBars(of.map((b) => bar(...b)), box).bars.map((b) => [b.seamTop, b.seamTall]);
    expect(seams([80], [40], [60])).toEqual([[110, 0], [70, 40], [70, 40]]);
    expect(seams([80], [null, 60], [null, 60], [null])).toEqual([[110, 0], [50, 60], [50, 60], [110, 0]]);
    // Tonight's, with fewer points so far than what is expected of it
    expect(seams([80], [20, 60])[1]).toEqual([50, 60]);
  });
  test("a line between two lost margins is under the line of zero, and there is none where one goes up and the other down", () => {
    const { zero, bars } = placeBars([bar(40), bar(-20), bar(-10), bar(20)], box);
    expect(bars.map((b) => [b.seamTop, b.seamTall])).toEqual([[zero, 0], [zero, 0], [zero, bars[2]!.tall], [zero, 0]]);
  });
});
