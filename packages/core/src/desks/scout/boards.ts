/** The one table of players, sorted four ways: what the website has as Pool and as Market. */
import type { components } from "@cv/core/types/generated/api";
import { clockText, gameState, periodName } from "@cv/core/lib/scout";
import type { People, SeasonPlayer } from "./people";
import { averagedRow, countedRow, type Row } from "./rows";
import type { GameRow } from "./slate";

export const BOARDS = [
  { key: "tonight", label: "Tonight", wide: 84, head: "Playing today", value: "FPTS" },
  { key: "season", label: "Season", wide: 80, head: "Season, a game", value: "FPTS" },
  { key: "rest", label: "Rest of season", wide: 128, head: "Season, a game", value: "REST" },
  { key: "added", label: "Added", wide: 98, head: "Added the most", value: "7 DAYS" },
] as const;
export type BoardKey = (typeof BOARDS)[number]["key"];

export const SPOTS = ["All", "G", "F", "C"] as const;
export type SpotKey = (typeof SPOTS)[number];

export interface BoardRow {
  id: number;
  name: string;
  position: string | null;
  /** His place in this order, whatever is filtered out of it. */
  place: number;
  team: string | null;
  row: Row;
  onCourt: boolean;
  /** Under his name: his game tonight, or his team. */
  say: string;
  live: boolean;
  /** Whether he can play is said where he isn't in a game. */
  player: SeasonPlayer | null;
}

type LiveLine = components["schemas"]["LivePlayerItem"];
type TrendingPlayer = components["schemas"]["TrendingPlayer"];
type LiveRankingsPlayer = components["schemas"]["LiveRankingsPlayer"];

const blank = (p: Omit<BoardRow, "onCourt" | "live" | "place">): Omit<BoardRow, "place"> => ({ onCourt: false, live: false, ...p });
const numbered = (rows: Omit<BoardRow, "place">[]): BoardRow[] => rows.map((r, i) => ({ ...r, place: i + 1 }));
const bySeason = (p: SeasonPlayer | undefined): Row => (p ? averagedRow(p) : { cells: ["", "", "", "", "", "", "", ""], fg: "", ft: "", value: "–" });

/** Everybody with a line today, the most points first. */
export function tonightBoard(lines: readonly LiveLine[], people: People, games: readonly GameRow[]): BoardRow[] {
  const byGame = new Map(games.map((g) => [g.id, g]));
  return numbered(
    [...lines]
      .sort((a, b) => b.fpts - a.fpts)
      .map((l) => {
        const player = people.byId.get(l.player_id) ?? null;
        const [game, team] = [byGame.get(l.game_id), player?.team ?? null];
        const state = gameState(l.game_status);
        const clock = game?.clock ?? (state === "final" ? "Final" : `${periodName(l.period)} ${clockText(l.game_clock)}`.trim());
        const opp = !game || !team ? "" : game.home === team ? ` vs ${game.away}` : ` @${game.home}`;
        return { id: l.player_id, name: l.player_name, position: player?.position ?? null, team, row: countedRow(l), onCourt: l.on_court && state === "live", say: `${clock}${opp}`, live: state === "live", player };
      }),
  );
}

/** Who has played this few games has an average that says little: he isn't among the first by it. */
const FEW = 5;

export const seasonBoard = (people: People): BoardRow[] =>
  numbered([...people.byId.values()].filter((p) => p.gp >= FEW).sort((a, b) => (b.fpts ?? 0) - (a.fpts ?? 0)).map((p) => blank({ id: p.nba_player_id, name: p.name, position: p.position, team: p.team, row: averagedRow(p), say: teamAnd(p.team, p.position), player: p })));

/** Court Vision's own ranking for the rest of the season: what he is worth a game from here on, and how many of them he is likely to play. */
export const restBoard = (ranked: readonly LiveRankingsPlayer[], people: People): BoardRow[] =>
  ranked
    .filter((r) => r.points)
    .sort((a, b) => a.points!.rank - b.points!.rank)
    .map((r) => {
      const player = people.byId.get(r.player_id);
      return { ...blank({ id: r.player_id, name: r.name, position: r.position, team: r.team, row: { ...bySeason(player), value: r.points!.value?.toFixed(1) ?? "–" }, say: r.games == null ? teamAnd(r.team, r.position) : `${r.team}, ${Math.round(r.games)} left`, player: player ?? null }), place: r.points!.rank };
    });

/** Whose roster share moved the most in a week, up and down. */
export function addedBoard(trending: { trending_up: readonly TrendingPlayer[]; trending_down: readonly TrendingPlayer[] }, people: People): Record<"added" | "dropped", BoardRow[]> {
  const one = (t: TrendingPlayer) => {
    const player = people.byId.get(t.player_id);
    return blank({ id: t.player_id, name: t.player_name, position: player?.position ?? null, team: t.team, row: { ...bySeason(player), value: `${t.change > 0 ? "+" : "−"}${Math.abs(t.change).toFixed(1)}` }, say: `${Math.round(t.current_ownership)}% rostered`, player: player ?? null });
  };
  return {
    added: numbered([...trending.trending_up].sort((a, b) => b.change - a.change).map(one)),
    dropped: numbered([...trending.trending_down].sort((a, b) => a.change - b.change).map(one)),
  };
}

const teamAnd = (team: string | null, position: string | null) => [team, position].filter(Boolean).join(" ");
