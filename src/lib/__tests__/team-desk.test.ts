import { describe, expect, test } from "bun:test";
import {
  chartRange,
  clearsLine,
  dayRange,
  groupShares,
  lineWindow,
  noTradesText,
  pct,
  pts,
  rankTone,
  rosterSums,
  signedPts,
  spread,
  startersOf,
  teamTracks,
  tierEdge,
  tierRows,
  trackPos,
  tradeMoves,
  tradePartners,
  tradesSummary,
  weekBars,
  windowFromParam,
} from "@/lib/team-desk";
import { TEAM_DEMO } from "@/lib/team-desk-demo";
import type { FoundTrade, LeagueTradesData, LeagueValuesData, MovePlayer, PlayerWindowValue } from "@/types/team-desk";

function player(p: Partial<PlayerWindowValue> & { name: string; league_team_id: number | null }): PlayerWindowValue {
  return {
    player_id: null,
    espn_id: null,
    nba_team: null,
    positions: ["PG"],
    team_name: null,
    mine: false,
    slot: null,
    availability: null,
    injury_status: null,
    per_game: 30,
    team_games: 4,
    games: 4,
    value: 120,
    started: 120,
    window_rank: 1,
    season_games: 4,
    season_value: 120,
    season_rank: 1,
    projected: true,
    ...p,
  };
}

describe("the window", () => {
  test("a bad or missing ?w= opens the rest of the season", () => {
    expect(windowFromParam("next_4")).toBe("next_4");
    expect(windowFromParam("nope")).toBe("rest_of_season");
    expect(windowFromParam(null)).toBe("rest_of_season");
  });

  test("the line reads four matchups at most", () => {
    expect(lineWindow("this_week", 3)).toBe("this_week");
    expect(lineWindow("next_4", 3)).toBe("next_4");
    expect(lineWindow("playoffs", 3)).toBe("playoffs");
    expect(lineWindow("playoffs", null)).toBe("playoffs");
    expect(lineWindow("playoffs", 5)).toBe("next_4");
    expect(lineWindow("to_playoffs", 3)).toBe("next_4");
    expect(lineWindow("rest_of_season", 3)).toBe("next_4");
  });
});

describe("numbers", () => {
  test("points: whole above a thousand, a tenth below, a real minus", () => {
    expect(pts(1520.9)).toBe("1,521");
    expect(pts(350.1)).toBe("350.1");
    expect(pts(-11.74)).toBe("−11.7");
    expect(pts(null)).toBe("–");
    expect(signedPts(19.6)).toBe("+19.6");
    expect(signedPts(-1204.4)).toBe("−1,204");
    expect(signedPts(0.01)).toBe("0.0");
  });

  test("odds stay honest at the ends", () => {
    expect(pct(0.988)).toBe("99%");
    expect(pct(0.9991)).toBe(">99%");
    expect(pct(0.003)).toBe("<1%");
    expect(pct(0)).toBe("0%");
    expect(pct(1)).toBe("100%");
  });

  test("date ranges", () => {
    expect(dayRange("2026-11-27", "2026-11-29")).toBe("Nov 27–29");
    expect(dayRange("2026-11-27", "2026-12-20")).toBe("Nov 27 – Dec 20");
    expect(dayRange("2026-11-27", "2026-11-27")).toBe("Nov 27");
  });
});

describe("spread", () => {
  test("median, playoff line, best, worst and rank among every team", () => {
    const sp = spread(30, [10, 20, 30, 40, 50, 60], 4);
    expect(sp).toEqual({ you: 30, median: 35, line: 30, best: 60, worst: 10, rank: 4, teams: 6 });
  });

  test("fewer is better runs the other way", () => {
    const sp = spread(20, [10, 20, 30], 2, false);
    expect(sp.best).toBe(10);
    expect(sp.worst).toBe(30);
    expect(sp.line).toBe(20);
    expect(sp.rank).toBe(2);
  });

  test("a tie shares the better rank", () => {
    expect(spread(20, [20, 20, 10], 2).rank).toBe(1);
  });

  test("a rank's tone: top and bottom quarter", () => {
    expect(rankTone(2, 8)).toBe("up");
    expect(rankTone(3, 8)).toBe("flat");
    expect(rankTone(7, 8)).toBe("down");
  });

  test("the track runs worst to best", () => {
    expect(trackPos(30, { worst: 10, best: 50 })).toBe(50);
    expect(trackPos(20, { worst: 30, best: 10 })).toBe(50);
    expect(trackPos(99, { worst: 10, best: 50 })).toBe(100);
    expect(trackPos(5, { worst: 5, best: 5 })).toBe(50);
  });
});

describe("where your points come from", () => {
  test("a player eligible at two groups counts half to each", () => {
    expect(groupShares(["PG", "SG"])).toEqual({ G: 1 });
    expect(groupShares(["PF", "C"])).toEqual({ F: 0.5, C: 0.5 });
    expect(groupShares(["UT"])).toEqual({});
  });

  test("a roster's sums: lineup, groups, bench, depth past the starters, games missed", () => {
    const sums = rosterSums(
      [
        player({ name: "a", league_team_id: 1, positions: ["PG"], value: 100, started: 100 }),
        player({ name: "b", league_team_id: 1, positions: ["PF", "C"], value: 80, started: 60 }),
        player({ name: "c", league_team_id: 1, positions: ["C"], value: 50, started: 0, per_game: 25, team_games: 4, games: 2 }),
        player({ name: "fa", league_team_id: null, value: 999, started: null }),
      ],
      2
    ).get(1)!;
    expect(sums.lineup).toBe(160);
    expect(sums.guards).toBe(100);
    expect(sums.forwards).toBe(30);
    expect(sums.centers).toBe(30);
    expect(sums.bench).toBe(70);
    expect(sums.depth).toBe(50);
    expect(sums.missed).toBe(50);
  });

  test("the lineup's seats leave out the bench and IR", () => {
    expect(startersOf({ PG: 1, SG: 1, SF: 1, PF: 1, C: 1, G: 1, F: 1, UT: 3, BE: 3, IR: 1 })).toBe(10);
    expect(startersOf(null)).toBe(10);
  });

  test("no tracks until your roster is in the read", () => {
    const values = { players: [player({ name: "x", league_team_id: 2 })] } as unknown as LeagueValuesData;
    expect(teamTracks(values, { starters: 10, playoffTeams: 4 })).toBeNull();
  });
});

describe("your roster by tier", () => {
  test("your Nth best player beside the league's Nth best", () => {
    const values = {
      players: [
        player({ name: "low", league_team_id: 1, mine: true, value: 50, window_rank: 9 }),
        player({ name: "high", league_team_id: 1, mine: true, value: 90, window_rank: 2 }),
      ],
      tiers: [
        { tier: 2, you: 50, rank: 3, average: 60, median: 60, best: 70, worst: 50, teams: 3 },
        { tier: 1, you: 90, rank: 1, average: 80, median: 80, best: 90, worst: 70, teams: 3 },
      ],
    } as unknown as LeagueValuesData;
    const rows = tierRows(values);
    expect(rows.map((r) => [r.tier, r.player?.name, r.diff])).toEqual([
      [1, "high", 10],
      [2, "low", -10],
    ]);
    const edge = tierEdge(rows, 2);
    expect(edge.total).toBe(0);
    expect(edge.ahead).toBe(1);
    expect(edge.best?.tier).toBe(1);
    expect(edge.worst?.tier).toBe(2);
  });
});

describe("the demo", () => {
  test("its tiers are what the backend sent that day (team tier 1 to 3 over the next 4)", () => {
    const tiers = TEAM_DEMO.values("next_4").tiers.slice(0, 3);
    expect(tiers.map((t) => [t.tier, t.you, t.rank])).toEqual([
      [1, 350.1, 8],
      [2, 309.8, 8],
      [3, 299.4, 6],
    ]);
    // Averaged from rounded values here and rounded again, so within a tenth of the backend's
    [433.7, 341.4, 313].forEach((avg, i) => expect(Math.abs(tiers[i].average! - avg)).toBeLessThanOrEqual(0.1 + 1e-9));
  });

  test("the week-by-week bars: scored, now, undercounted, playoffs", () => {
    const bars = weekBars(TEAM_DEMO.projections);
    expect(bars).toHaveLength(23);
    expect(bars[0].result).toBe("L");
    expect(bars[2].result).toBe("W");
    expect(bars[5].status).toBe("current");
    expect(bars[6].incomplete).toBe(true);
    expect(clearsLine(bars[6])).toBe(false);
    expect(bars[22].playoffs).toBe(true);
    expect(clearsLine(bars[22])).toBe(true);
    const r = chartRange(bars);
    expect(r.lo).toBeLessThanOrEqual(-183);
    expect(r.hi).toBeGreaterThanOrEqual(244);
  });

  test("the tracks: your lineup over the next four is about what the projections add up to", () => {
    const tracks = teamTracks(TEAM_DEMO.values("next_4"), { starters: 10, playoffTeams: 6 })!;
    const lineup = tracks.find((t) => t.id === "lineup")!;
    expect(lineup.teams).toBe(8);
    expect(Math.round(lineup.you)).toBe(3456);
    const g = tracks.find((t) => t.id === "guards")!.you;
    const f = tracks.find((t) => t.id === "forwards")!.you;
    const c = tracks.find((t) => t.id === "centers")!.you;
    expect(g + f + c).toBeCloseTo(lineup.you, 6);
  });

  test("the streaming line it carries", () => {
    expect(TEAM_DEMO.line("next_4")?.line).toBe(29);
    expect(TEAM_DEMO.line("rest_of_season")).toBeNull();
  });

  test("its trades are the route's answers: you give your own players and get the partner's", () => {
    const owner = new Map(TEAM_DEMO.values("rest_of_season").players.map((p) => [p.espn_id, p.league_team_id]));
    for (const w of ["this_week", "next_4", "to_playoffs", "playoffs", "rest_of_season"] as const) {
      const d = TEAM_DEMO.trades(w, null);
      expect(d.window.key).toBe(w);
      expect(d.trades.length).toBeGreaterThan(0);
      expect(d.both_gain).toBeGreaterThanOrEqual(d.trades.length);
      for (const t of d.trades) {
        expect(t.give.every((p) => owner.get(p.espn_id) === 1)).toBe(true);
        expect(t.get.every((p) => owner.get(p.espn_id) === t.partner_league_team_id)).toBe(true);
        expect(t.you_gain_week!).toBeGreaterThanOrEqual(d.min_gain_week);
        expect(t.them_gain_week!).toBeGreaterThanOrEqual(d.min_gain_week);
      }
    }
    const best = TEAM_DEMO.trades("rest_of_season", null).trades[0];
    expect([best.partner_name, best.give[0].name, best.get[0].name, best.you_gain_week]).toEqual(["Hack-a-Team", "Naz Reid", "VJ Edgecombe", 9.9]);
  });

  test("its trades with one partner are that partner's own search", () => {
    const d = TEAM_DEMO.trades("next_4", 3);
    expect(d.trades.length).toBe(12);
    expect(d.trades.every((t) => t.partner_league_team_id === 3 && t.partner_name === "Hack-a-Team")).toBe(true);
    expect(TEAM_DEMO.trades("this_week", 4).trades).toEqual([]);
    expect(TEAM_DEMO.trades("next_4", null).trades.some((t) => t.kind === "2-for-1" && t.partner_drops.length === 1)).toBe(true);
  });

  test("no real team or league names", () => {
    const names = [TEAM_DEMO.projections.league_name, ...TEAM_DEMO.projections.teams.map((t) => t.team_name)];
    expect(names).toEqual(["The Sunday Run", "Hack-a-Team", "Splash Dept.", "Paint Beasts", "Full Court Press", "Backdoor Cuts", "Iso Lab", "And-One Club", "Glass Cleaners"]);
  });
});

describe("trades both teams gain from", () => {
  const mover = (name: string, espn: number): MovePlayer => ({
    name,
    espn_id: espn,
    player_id: null,
    nba_team: null,
    positions: [],
    slot: null,
    per_game: null,
    season_value: null,
    window_value: null,
    projected: true,
  });
  const trade = (over: Partial<FoundTrade> = {}): FoundTrade => ({
    kind: "1-for-1",
    partner_league_team_id: 3,
    partner_name: "Hack-a-Team",
    give: [mover("A", 1)],
    get: [mover("B", 2)],
    add: [],
    drop: [],
    partner_adds: [],
    partner_drops: [],
    you_gain: 20,
    them_gain: 10,
    you_gain_week: 2,
    them_gain_week: 1,
    ...over,
  });
  const read = (over: Partial<LeagueTradesData> = {}): LeagueTradesData => ({
    ...TEAM_DEMO.trades("next_4", null),
    ...over,
  });

  test("the partners are the league's other teams, by name", () => {
    const partners = tradePartners(TEAM_DEMO.projections);
    expect(partners.length).toBe(7);
    expect(partners.some((p) => p.id === 1)).toBe(false);
    expect(partners.map((p) => p.name)).toEqual([...partners.map((p) => p.name)].sort((a, b) => a.localeCompare(b)));
    expect(tradePartners(undefined)).toEqual([]);
  });

  test("what else a trade has each side do, yours first", () => {
    expect(tradeMoves(trade())).toEqual([]);
    const t = trade({ kind: "2-for-1", give: [mover("A", 1), mover("C", 3)], add: [mover("F", 9)], partner_drops: [mover("D", 4)] });
    expect(tradeMoves(t).map((m) => `${m.side} ${m.verb} ${m.players.map((p) => p.name).join("+")}`)).toEqual(["you add F", "they drop D"]);
  });

  test("the search in a line", () => {
    expect(tradesSummary(read({ tried: 2095, both_gain: 22, trades: Array.from({ length: 18 }, () => trade()) }))).toBe(
      "22 of 2,095 trades tried gain both teams, the best 18 listed",
    );
    expect(tradesSummary(read({ tried: 140, both_gain: 1, trades: [trade()] }))).toBe("1 of 140 trades tried gains both teams");
  });

  test("an empty list says why", () => {
    expect(noTradesText(read({ trades: [] }), "the next 4 matchups", null)).toBe("No trade gains both teams at least a point a week over the next 4 matchups.");
    expect(noTradesText(read({ trades: [], min_gain_week: 2 }), "this matchup", "Iso Lab")).toBe("No trade with Iso Lab gains both teams at least 2 points a week over this matchup.");
    const none = read({ trades: [], window: { ...read().window, days: 0 } });
    expect(noTradesText(none, "this matchup", null)).toBe("The window has no days left once a trade counts, so no trade can gain in it.");
  });
});
