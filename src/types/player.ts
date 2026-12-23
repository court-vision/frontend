export interface GameLog {
  date: string;
  /** NBA game id, when the stored schedule identifies a unique fixture. */
  game_id: string | null;
  /** Opponent team abbreviation; null when the fixture is unknown. */
  opponent: string | null;
  /** True when the player's team hosted; null when the fixture is unknown. */
  home: boolean | null;
  /** His team's final score; null (or absent from an older server) until the game is final. */
  team_score?: number | null;
  /** The opponent's final score, likewise. */
  opp_score?: number | null;
  fpts: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  min: number;
  fgm: number;
  fga: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
}

export interface AvgStats {
  avg_fpts: number;
  avg_points: number;
  avg_rebounds: number;
  avg_assists: number;
  avg_steals: number;
  avg_blocks: number;
  avg_turnovers: number;
  avg_minutes: number;
  avg_fg_pct: number;
  avg_fg3_pct: number;
  avg_ft_pct: number;
  // Shooting efficiency
  avg_ts_pct: number;
  avg_efg_pct: number;
  avg_three_rate: number;
  avg_ft_rate: number;
  // Volume averages
  avg_fgm: number;
  avg_fga: number;
  avg_fg3m: number;
  avg_fg3a: number;
  avg_ftm: number;
  avg_fta: number;
}

export interface AdvancedStatsData {
  off_rating: number | null;
  def_rating: number | null;
  net_rating: number | null;
  usg_pct: number | null;
  ast_pct: number | null;
  ast_to_tov: number | null;
  reb_pct: number | null;
  oreb_pct: number | null;
  dreb_pct: number | null;
  tov_pct: number | null;
  pace: number | null;
  pie: number | null;
  plus_minus: number | null;
}

export interface PercentileData {
  /** Added with the player card; older backends omit it. */
  avg_fg3m?: number;
  avg_fpts: number;
  avg_points: number;
  avg_rebounds: number;
  avg_assists: number;
  avg_steals: number;
  avg_blocks: number;
  avg_turnovers: number;
  avg_minutes: number;
  avg_fg_pct: number;
  avg_fg3_pct: number;
  avg_ft_pct: number;
}

/** Fantasy points per stat, by a game log's field names. */
export type PointWeights = Record<string, number>;

export interface PlayerStats {
  id: number;
  name: string;
  team: string;
  games_played: number;
  window: string;
  window_games: number;
  avg_stats: AvgStats;
  advanced_stats: AdvancedStatsData | null;
  game_logs: GameLog[];
  /** What one of each stat is worth in a game log's `fpts`, by the log's own field names. */
  point_weights: PointWeights;
}

export interface PlayerStatusData {
  status: string | null;
  injury_type: string | null;
  injury_detail: string | null;
  expected_return: string | null;
  report_date: string | null;
  /** Days since report_date; the backend never returns a report older than 7 days. */
  report_age_days?: number | null;
}

export interface PlayerOwnershipData {
  current_ownership: number;
  prev_ownership: number | null;
  change: number | null;
  snapshot_date: string;
}
