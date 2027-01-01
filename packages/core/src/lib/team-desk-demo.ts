/**
 * The Team desk's demo (`/team?demo`): one real league's reads from Nov 27, 2026, with every
 * team renamed (the demo opens signed out). The fixture is kept compact; this builds the three
 * reads' shapes from it. Loaded only by the demo, so the live desk never ships it.
 *
 * Its trades are the trades route's own answers for that league (`league_moves_service.find_trades`
 * over the fixture's rosters, per window and per partner, at the Rust finder's cap). The fixture
 * keeps no free agents, so no side picks anyone up.
 */
import raw from "@cv/core/__fixtures__/team-desk-demo.json";
import rawTrades from "@cv/core/__fixtures__/team-desk-demo-trades.json";
import type {
  FoundTrade,
  LeagueProjectionData,
  LeagueTrack,
  LeagueTradesData,
  LeagueValuesData,
  MatchupBenchmark,
  MovePlayer,
  PlayerWindowValue,
  StreamingLineData,
  TeamProjection,
  TierBenchmark,
  TradeWindow,
  ValueWindow,
  ValueWindowKey,
} from "@cv/core/types/team-desk";

type Num = number | null;

interface Fixture {
  teams: string[];
  proj: {
    today: string;
    slots: Record<string, number>;
    cur: number;
    rs: number;
    pm: number[];
    pt: number;
    iw: number[];
    tw: number;
    bench: LeagueProjectionData["benchmarks"];
    notes: string[];
    // id, standing, wins, losses, pf, pa, week, week rank, playoff week, its rank, wins projected, playoff odds, title odds, seeds, players
    teams: Array<[number, Num, number, number, Num, Num, Num, Num, Num, Num, Num, Num, Num, number[], number]>;
    // matchup, status, you, rank, median, low, high, line, best, worst, opponent id, opponent score, win chance, start, end, playoffs, incomplete
    m: Array<[number, string, Num, Num, Num, Num, Num, Num, Num, Num, Num, Num, Num, string, string, number, number]>;
    // matchup (none that is final): each team's score in it and what of that it has, in the teams' order
    s: Record<string, Array<[number, number]>>;
  };
  // name, NBA team, positions, team id, slot, injury, per game, NBA id
  players: Array<[string, string, string, number, string, string | null, number, number]>;
  // the day ESPN expects a hurt player back, by name
  back: Record<string, string>;
  // per window: its range, notes, each player's [team games, games, value, started, window rank], and
  // your team against the league's as the values route answers it
  windows: Array<{
    w: ValueWindow;
    notes: string[];
    p: Array<[number, number, number, number, number]>;
    // tier by tier: you, rank, average, against the average, median, best, worst, teams
    t: Array<[number, number, number, number, number, number, number, number]>;
    // track by track, in TRACKS' order: you, median, playoff line, best, worst, rank, teams
    k: Array<[number, number, number, number, number, number, number]>;
    // over the starters' tiers: total, ahead at, tiers, best tier, worst tier
    e: [number, number, number, Num, Num];
  }>;
  lines: Record<
    string,
    {
      f: number;
      l: number;
      line: Num;
      low: Num;
      notes: string[];
      // matchup, start, end, days, adds, base, worth running, line, low, games, streamed, lanes
      m: Array<[number, string, string, number, number, number, number, Num, Num, number, string[], number]>;
      // name, per game, below the line, streamed in, worth, slot, protected, on IR, by matchup
      p: Array<[string, number, boolean | null, number[], number, string, number, number, number[]]>;
    }
  >;
}

// kind, give, get, add, drop, partner adds, partner drops (players by their index), you, them, you a week, them a week
type TradeRow = [string, number[], number[], number[], number[], number[], number[], Num, Num, Num, Num];

interface Search {
  tried: number;
  valued: number;
  both: number;
  complete: boolean;
  t: TradeRow[];
}

interface TradesFixture {
  protected: string[];
  windows: Record<
    string,
    Omit<Search, "t"> & {
      w: TradeWindow;
      from: string;
      min: number;
      notes: string[];
      // player index -> [season value, window value]
      v: Record<string, [number, number]>;
      // every team's search: the partner's league team id leads each row
      t: Array<[string, number, number[], number[], number[], number[], number[], number[], Num, Num, Num, Num]>;
      // one partner's search, by league team id
      by: Record<string, Search>;
    }
  >;
}

const F = raw as unknown as Fixture;
const mean = (of: readonly number[]) => of.reduce((sum, n) => sum + n, 0) / of.length;
const tenth = (n: number) => Math.round(n * 10) / 10;

const T = rawTrades as unknown as TradesFixture;
const MINE = 1;
const LEAGUE = "The Sunday Run";
const STARTERS = 10;
// The values route's tracks, and whether more is better on each
const TRACKS: ReadonlyArray<[LeagueTrack["id"], boolean]> = [
  ["lineup", true],
  ["guards", true],
  ["forwards", true],
  ["centers", true],
  ["bench", false],
  ["depth", true],
  ["missed", false],
];

export const TEAM_DEMO_TEAM = { id: 1, name: F.teams[MINE - 1], tag: "ESPN · PTS" };

function teamName(id: Num): string | null {
  return id == null ? null : (F.teams[id - 1] ?? null);
}

function projections(): LeagueProjectionData {
  const p = F.proj;
  const status = { f: "final", c: "current", u: "upcoming" } as const;
  return {
    league_name: LEAGUE,
    format: "points",
    today: p.today,
    projection_as_of: p.today,
    teams_count: F.teams.length,
    playoff_teams: p.pt,
    seed_tiebreaker: "head_to_head",
    lineup_slots: p.slots,
    current_matchup: p.cur,
    regular_season_matchups: p.rs,
    playoff_matchups: p.pm,
    playoff_weeks: p.pm,
    incomplete_weeks: p.iw,
    typical_week: p.tw,
    simulations: 10_000,
    in_playoffs: false,
    benchmarks: p.bench,
    notes: p.notes,
    teams: p.teams.map(
      ([id, standing, wins, losses, pf, pa, week, weekRank, po, poRank, projWins, odds, title, seeds, projected]): TeamProjection => ({
        league_team_id: id,
        team_name: teamName(id) ?? "",
        mine: id === MINE,
        standing,
        wins,
        losses,
        ties: 0,
        points_for: pf,
        points_against: pa,
        regular_season_week: week,
        regular_season_rank: weekRank,
        playoff_week: po,
        playoff_rank: poRank,
        projected_wins: projWins,
        playoff_odds: odds,
        title_odds: title,
        seed_odds: seeds,
        players_projected: projected,
        players_unprojected: [],
      })
    ),
    matchups: p.m.map(
      ([matchup, st, you, rank, median, low, high, line, best, worst, opp, oppScore, win, start, end, playoffs, incomplete]): MatchupBenchmark => ({
        matchup,
        weeks: [matchup],
        start,
        end,
        status: status[st as keyof typeof status] ?? "upcoming",
        playoffs: playoffs === 1,
        schedule_incomplete: incomplete === 1,
        you,
        rank,
        median,
        low,
        high,
        line,
        best,
        worst,
        teams: F.teams.length,
        opponent: teamName(opp),
        opponent_league_team_id: opp,
        opponent_score: oppScore,
        win_chance: win,
        result: null,
        average: F.proj.s[matchup] ? tenth(mean(F.proj.s[matchup].map(([score]) => score))) : null,
        scores: (F.proj.s[matchup] ?? []).map(([score, so_far], i) => ({ league_team_id: i + 1, score, so_far })),
      })
    ),
  };
}

/** The league's nth-best lineup players over a window, as the values route has them: what each adds to his own team's lineup. */
function lineupTiers(players: readonly PlayerWindowValue[]): TierBenchmark[] {
  const teams = F.teams.map((_, i) => players.filter((p) => p.league_team_id === i + 1).map((p) => p.started ?? 0).sort((a, b) => b - a));
  return Array.from({ length: Math.max(...teams.map((t) => t.length)) }, (_, n) => {
    const at = teams.flatMap((t) => (n < t.length ? [t[n]] : [])).sort((a, b) => b - a);
    const you = teams[MINE - 1][n] ?? null;
    const average = tenth(mean(at));
    return { tier: n + 1, you, rank: you == null ? null : at.filter((v) => v > you).length + 1, average, vs_average: you == null ? null : tenth(you - average), median: tenth(mean([at[(at.length - 1) >> 1], at[at.length >> 1]])), best: at[0], worst: at[at.length - 1], teams: at.length };
  });
}

function values(key: ValueWindowKey): LeagueValuesData {
  const win = F.windows.find((w) => w.w.key === key) ?? F.windows[F.windows.length - 1];
  const players: PlayerWindowValue[] = F.players.map(([name, nbaTeam, positions, teamId, slot, injury, perGame, nbaId], i) => {
    const [teamGames, games, value, started, rank] = win.p[i];
    return {
      name,
      player_id: nbaId,
      espn_id: i + 1,
      nba_team: nbaTeam,
      positions: positions.split("/"),
      league_team_id: teamId,
      team_name: teamName(teamId),
      mine: teamId === MINE,
      slot,
      availability: null,
      injury_status: injury,
      expected_return: F.back[name] ?? null,
      per_game: perGame,
      team_games: teamGames,
      games,
      value,
      started,
      window_rank: rank,
      season_games: games,
      season_value: value,
      season_rank: rank,
      projected: true,
    };
  });
  const [total, ahead, tiers, best, worst] = win.e;
  return {
    league_name: LEAGUE,
    format: "points",
    today: F.proj.today,
    projection_as_of: F.proj.today,
    current_matchup: F.proj.cur,
    regular_season_matchups: F.proj.rs,
    final_matchup: F.proj.pm[F.proj.pm.length - 1] ?? F.proj.rs,
    season_end: "2027-04-04",
    window: win.w,
    players: [...players].sort((a, b) => a.window_rank - b.window_rank),
    free_agents_read: 150,
    ranked_players: 260,
    starters: STARTERS,
    tiers: win.t.map(([you, rank, average, vs_average, median, best, worst, teams], i) => ({ tier: i + 1, you, rank, average, vs_average, median, best, worst, teams })),
    lineup_tiers: lineupTiers(players),
    edge: { total, ahead, tiers, best, worst },
    tracks: win.k.map(([you, median, line, best, worst, rank, teams], i) => ({ id: TRACKS[i][0], higher: TRACKS[i][1], you, median, line, best, worst, rank, teams })),
    notes: win.notes,
  };
}

function line(key: ValueWindowKey): StreamingLineData | null {
  const l = F.lines[key];
  if (!l) return null;
  const byName = new Map(F.players.map(([name, nbaTeam, positions, , , injury, , nbaId], i) => [name, { nbaTeam, positions, injury, id: i + 1, nbaId }]));
  return {
    league_name: LEAGUE,
    today: F.proj.today,
    projection_as_of: F.proj.today,
    current_matchup: F.proj.cur,
    key,
    first_matchup: l.f,
    last_matchup: l.l,
    line: l.line,
    line_low: l.low,
    free_agents_read: 150,
    notes: l.notes,
    matchups: l.m.map(([matchup, start, end, days, adds, base, worth, mLine, mLow, games, streamed, lanes]) => ({
      matchup,
      start,
      end,
      days,
      adds,
      playoffs: matchup > F.proj.rs,
      base,
      lanes: Array.from({ length: lanes }, (_, i) => ({ lane: i + 1, holder: "", holder_espn_id: 0, adds: 0, total: 0, gain: 0 })),
      worth_running: worth,
      line: mLine,
      line_low: mLow,
      games,
      streamed: streamed.map((name) => ({ name, espn_id: byName.get(name)?.id ?? 0 })),
      proven: true,
    })),
    players: l.p.map(([name, perGame, below, streamedIn, worth, slot, prot, ir, byMatchup]) => {
      const p = byName.get(name);
      return {
        name,
        player_id: p?.nbaId ?? null,
        espn_id: p?.id ?? 0,
        nba_team: p?.nbaTeam ?? null,
        positions: p?.positions.split("/") ?? [],
        injury_status: p?.injury ?? null,
        slot,
        on_ir: ir === 1,
        protected: prot === 1,
        per_game: perGame,
        below_line: below,
        streamed_in: streamedIn,
        worth,
        by_matchup: byMatchup,
      };
    }),
  };
}

const NO_FREE_AGENTS = "The sample league keeps no free agent list, so no side picks anyone up.";

/** The trades route's answer for the demo league over a window, every team's or one partner's. */
function trades(key: ValueWindowKey, partner: number | null): LeagueTradesData {
  const win = T.windows[key] ?? T.windows.rest_of_season;
  const one = partner != null ? win.by[String(partner)] : null;
  const mover = (i: number): MovePlayer => {
    const [name, nbaTeam, positions, , slot, , perGame, nbaId] = F.players[i];
    const [season, value] = win.v[String(i)] ?? [null, null];
    return {
      name,
      espn_id: i + 1,
      player_id: nbaId,
      nba_team: nbaTeam,
      positions: positions.split("/"),
      slot,
      per_game: perGame,
      season_value: season,
      window_value: value,
      projected: true,
    };
  };
  const found = (partnerId: number, [kind, give, get, add, drop, pAdds, pDrops, you, them, youWeek, themWeek]: TradeRow): FoundTrade => ({
    kind,
    partner_league_team_id: partnerId,
    partner_name: teamName(partnerId) ?? "",
    give: give.map(mover),
    get: get.map(mover),
    add: add.map(mover),
    drop: drop.map(mover),
    partner_adds: pAdds.map(mover),
    partner_drops: pDrops.map(mover),
    you_gain: you,
    them_gain: them,
    you_gain_week: youWeek,
    them_gain_week: themWeek,
  });
  const list = one ? one.t.map((r) => found(partner!, r)) : win.t.map(([kind, partnerId, ...rest]) => found(partnerId, [kind, ...rest]));
  const search = one ?? win;
  return {
    league_name: LEAGUE,
    format: "points",
    today: F.proj.today,
    projection_as_of: F.proj.today,
    from_day: win.from,
    window: win.w,
    trades: list,
    free_agent_moves: [],
    partner_free_agent_moves: [],
    tried: search.tried,
    valued: search.valued,
    both_gain: search.both,
    complete: search.complete,
    min_gain_week: win.min,
    protected: T.protected,
    protections_read: true,
    notes: [...win.notes, NO_FREE_AGENTS],
  };
}

export const TEAM_DEMO = {
  projections: projections(),
  values,
  line,
  trades,
};

export type TeamDemo = typeof TEAM_DEMO;
