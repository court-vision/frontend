import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { gamesKeys, todaySlatePollMs, useGamesOnDateQuery } from "@cv/core/hooks/useGames";
import { useNow } from "@cv/core/hooks/useNow";
import { useLiveLeadersQuery } from "@cv/core/hooks/useScout";
import { useTeamsOverviewQuery } from "@cv/core/hooks/useTeamsOverview";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { useGamePlaysQuery } from "@cv/core/hooks/useGamePlays";
import { getGame, getGamesOnDate, getNbaTeams, getSeasonPlayers } from "@cv/core/lib/generated/calls";
import { getTodayDate } from "@cv/core/lib/nba-date";
import type { PrintedName } from "@cv/core/lib/names";
import { gameDetailPollMs, gameState } from "@cv/core/lib/scout";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { courseOf, type Course } from "./course";
import { boxOf, basketsOf, missing, toCome, type Basket, type BoxLine } from "./game";
import { namesOf, peopleOf, yoursOf, type People, type SeasonPlayer } from "./people";
import { gameRow, gameRows, periodsOf, type GameRow, type Periods } from "./slate";
import { leagueOf, type League } from "./teams";

/** The reads of the app's Scout, and what its screens share of them. */

const NOBODY: People = { byId: new Map(), ofTeam: new Map() };
const NONE: ReadonlySet<number> = new Set();
/** The points by period while a game is on: the score itself is pushed. */
const PERIODS_EVERY = 30_000;

/** Today by the league's day, which turns in the morning: asked again as the clock goes, for a page left open. */
export function useToday(): string {
  useNow(60_000);
  return getTodayDate();
}

/** Everybody who has played this season with his line, and whether he can play. `wanted`: false reads nothing yet. */
export function usePeople(wanted = true) {
  const query = useQuery({ enabled: wanted, queryKey: ["players", "season"], queryFn: ({ signal }) => getSeasonPlayers({ signal }), staleTime: 10 * 60_000, meta: { toast: false } });
  const people = useMemo(() => (query.data ? peopleOf(query.data.players) : null), [query.data]);
  return { ...query, people };
}

/** Every team's record and ratings. */
export function useLeague() {
  const query = useQuery({ queryKey: ["nba-team", "all"], queryFn: ({ signal }) => getNbaTeams({ signal }), staleTime: 10 * 60_000, meta: { toast: false } });
  const league = useMemo(() => (query.data ? leagueOf(query.data.teams) : null), [query.data]);
  return { ...query, league };
}

/** The players of the team that is picked, by their NBA ids. */
export function useYours(): ReadonlySet<number> {
  const overview = useTeamsOverviewQuery();
  const picked = useUIStore((s) => s.selectedTeam);
  return useMemo(() => (overview.data ? yoursOf(overview.data, picked) : NONE), [overview.data, picked]);
}

/** How many games each of some days has. */
export function useCounts(days: readonly string[], today: string): (number | null)[] {
  const reads = useQueries({
    queries: days.map((date) => ({
      queryKey: gamesKeys.onDate(date),
      queryFn: ({ signal }: { signal: AbortSignal }) => getGamesOnDate.orNull({ signal, path: { game_date: date } }),
      staleTime: date === today ? 0 : 5 * 60_000,
      ...(date === today ? { refetchInterval: todaySlatePollMs } : {}),
      meta: { toast: false },
    })),
  });
  return reads.map((r) => (r.data ? r.data.games.length : r.isSuccess ? 0 : null));
}

/** A night's games, live where they are. */
export function useNight(date: string, today: string) {
  const tz = useViewerZone();
  const query = useGamesOnDateQuery(date);
  const rows = useMemo(() => (query.isSuccess ? gameRows(query.data?.games ?? [], today, tz) : null), [query.isSuccess, query.data, today, tz]);
  return { ...query, rows };
}

/** The game of a team on a night. */
export function useGameOf(team: string | null, date: string, today: string): GameRow | null {
  const { rows } = useNight(date, today);
  return rows?.find((g) => g.away === team || g.home === team) ?? null;
}

export interface OpenGame {
  /** As the game itself has it: the final comes here first. */
  game: GameRow;
  periods: Periods | null;
  /** Its score from the tip on; null until it is read, and for a game whose scores were not kept. */
  course: Course | null;
  sides: readonly [Side, Side];
  names: ReadonlyMap<number, PrintedName>;
  people: People;
  reading: boolean;
  failed: boolean;
  again: () => void;
}
export interface Side {
  team: string;
  lines: BoxLine[];
  /** Before the tip: who is likely to play. */
  ahead: SeasonPlayer[];
  out: SeasonPlayer[];
  /** Everybody above as his side's list has him; the plays have both sides in them, and names of their own. */
  names: ReadonlyMap<number, PrintedName>;
}
type Named = Omit<Side, "names">;
const everybodyOf = (s: Named) => [...s.lines, ...[...s.ahead, ...s.out].map((p) => ({ id: p.nba_player_id, name: p.name }))];

/** One game with everybody in it. Nothing of a game is read before it is opened. */
export function useOpenGame(row: GameRow, today: string): OpenGame {
  const tz = useViewerZone();
  const begun = row.state !== "scheduled";
  const live = row.state === "live";
  const { people: known } = usePeople();
  const people = known ?? NOBODY;
  const leaders = useLiveLeadersQuery(live);
  const read = useQuery({
    queryKey: gamesKeys.detail(row.date, row.id ?? ""),
    queryFn: ({ signal }) => getGame.orNull({ signal, path: { game_date: row.date, game_id: row.id ?? "" } }),
    enabled: begun && row.id != null,
    staleTime: live ? 0 : 30 * 60_000,
    // Over, and what is held is from before the end
    refetchInterval: ({ state }) => (live || (state.data && gameState(state.data.game.status) !== "final") ? PERIODS_EVERY : gameDetailPollMs(state.data)),
    meta: { toast: false },
  });
  return useMemo(() => {
    const detail = read.data ?? null;
    const game = detail && row.state === "final" && gameState(detail.game.status) === "final" ? gameRow(detail.game, today, tz) : row;
    const side = (s: 0 | 1): Named => {
      const team = s ? game.home : game.away;
      if (!begun) {
        const { play, out } = toCome(people, team);
        return { team, lines: [], ahead: play, out };
      }
      const lines = boxOf(game, s, leaders.data?.players ?? [], detail?.lines ?? [], people);
      // Who is hurt today says nothing about another night
      return { team, lines, ahead: [], out: game.date === today && lines.length ? missing(people, team, new Set(lines.map((l) => l.id))) : [] };
    };
    const named = (s: Named): Side => ({ ...s, names: namesOf(everybodyOf(s)) });
    const sides = [named(side(0)), named(side(1))] as const;
    return {
      game,
      periods: detail ? periodsOf(game, detail.away_periods, detail.home_periods) : null,
      course: detail ? courseOf(detail.score_history, game) : null,
      sides,
      names: namesOf(sides.flatMap(everybodyOf)),
      people,
      reading: begun ? read.isLoading : !known,
      failed: begun ? read.isError && !detail : false,
      again: () => void read.refetch(),
    };
  }, [read, row, today, tz, begun, people, known, leaders.data]);
}

/** The baskets of a game that has begun, followed while it is on. */
export function useBaskets({ game, names }: Pick<OpenGame, "game" | "names">, today: string): { baskets: Basket[] | null; failed: boolean } {
  const plays = useGamePlaysQuery(game.date, game.id ?? "", { enabled: game.state !== "scheduled", tonight: game.date === today });
  const baskets = useMemo(() => (plays.data ? basketsOf(plays.data.plays, game.away, names) : null), [plays.data, game.away, names]);
  return { baskets, failed: plays.isError && !plays.data };
}

export type { League, People };
