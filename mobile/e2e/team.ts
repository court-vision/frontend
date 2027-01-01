/** What the Team screen reads, for the test server: the website's sample league, with a pickup beside its trades. Null is not one of its reads. */
import { TEAM_DEMO } from "../../packages/core/src/lib/team-desk-demo";
import type { FoundTrade, FreeAgentMove, LeagueMoveReq, LeagueTradesData, LeagueValuesData, MovePlayer, ValueWindowKey } from "../../packages/core/src/types/team-desk";

/** He is on both sample teams, the league's and the week's, so a pickup in his place opens in Week. Here he has his own ESPN id. */
const KESSLER = { name: "Walker Kessler", id: 4433136 };
const DANIELS = { name: "Dyson Daniels", espn_id: 4869342, player_id: 1630700, nba_team: "ATL", positions: ["PG", "SG"], slot: null, per_game: 38.4, season_value: null, window_value: null, projected: true } satisfies MovePlayer;

const named = <P extends { name: string; espn_id?: number | null }>(p: P): P => (p.name === KESSLER.name ? { ...p, espn_id: KESSLER.id } : p);
const valuesOf = (window: ValueWindowKey): LeagueValuesData => {
  const v = TEAM_DEMO.values(window);
  return { ...v, players: v.players.map(named) };
};
const tradesOf = (window: ValueWindowKey, partner: number | null): LeagueTradesData => {
  const t = TEAM_DEMO.trades(window, partner);
  const his = valuesOf(window).players.find((p) => p.espn_id === KESSLER.id)!;
  const pickup: FreeAgentMove = { add: DANIELS, drop: { ...DANIELS, name: his.name, espn_id: his.espn_id, player_id: his.player_id, nba_team: his.nba_team, positions: his.positions }, gain: (13.7 * t.window.days) / 7, gain_week: 13.7 };
  return { ...t, trades: t.trades.map((of) => ({ ...of, give: of.give.map(named), get: of.get.map(named) })), free_agent_moves: [pickup] };
};

/** What a trade does to both in every matchup left: a listed one has its own numbers, any other what each side gets for what it gives. */
function tested({ give, get, partner_league_team_id: partner }: LeagueMoveReq) {
  const { players } = valuesOf("rest_of_season");
  const of = (ids: readonly number[] = []) => ids.flatMap((id) => players.find((p) => p.espn_id === id) ?? []);
  const worth = (ids: readonly number[] = []) => of(ids).reduce((sum, p) => sum + (p.started ?? 0), 0) / 19;
  const same = (ps: FoundTrade["give"], ids: readonly number[] = []) => ps.length === ids.length && ps.every((p) => ids.includes(p.espn_id ?? 0));
  const known = tradesOf("rest_of_season", partner ?? null).trades.find((t) => same(t.give, give) && same(t.get, get));
  const by = Math.round((worth(get) - worth(give)) * 10) / 10;
  const after = { you: known?.you_gain_week ?? by, partner: known?.them_gain_week ?? -by };
  const matchups = TEAM_DEMO.projections.matchups.flatMap(({ matchup, status }) => (status === "final" ? [] : [{ matchup, before: { you: 0, partner: 0 }, after }]));
  return { move: { add: [], drop: [], partner_adds: [], partner_drops: [], give: of(give), get: of(get) }, matchups };
}

export async function league(req: Request, ask: string, query: URLSearchParams): Promise<object | null> {
  const window = (query.get("window") ?? "rest_of_season") as ValueWindowKey;
  if (ask === "league/projections") return TEAM_DEMO.projections;
  if (ask === "league/values") return valuesOf(window);
  if (ask === "league/trades") return tradesOf(window, query.has("partner") ? Number(query.get("partner")) : null);
  if (ask === "league/moves/test") return tested((await req.json()) as LeagueMoveReq);
  return null;
}
