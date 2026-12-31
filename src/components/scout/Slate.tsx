"use client";

import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { gamesKeys, todaySlatePollMs, useGameDetailQuery, useGamesOnDateQuery } from "@cv/core/hooks/useGames";
import { useNBATeamLiveGameQuery } from "@cv/core/hooks/useNBATeam";
import { useReturnText } from "@cv/core/hooks/useSeason";
import { getGamesOnDate } from "@cv/core/lib/generated/calls";
import { userMessage } from "@cv/core/lib/api-error";
import { BY_FPTS, sortLines, type BoxCol, type BoxSort } from "@cv/core/lib/box-sort";
import { addDays } from "@cv/core/lib/calendar-day";
import { clockText, dayName, dow, favoured, gameFocus, gameState, gameStatusText, monthDay, nearestTime, periodName, shortNames, teamInfo, tipText, type Focus } from "@cv/core/lib/scout";
import { etInstant, zoneName } from "@cv/core/lib/local-time";
import { usePhone } from "@/hooks/usePhone";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import type { GameDetailData, GameInfo, GameScoreSnapshot, InjuredPlayer, NBATeamLiveGameData } from "@cv/core/types/games";
import type { LivePlayerData } from "@cv/core/types/live";
import type { RankingsPlayer } from "@cv/core/types/rankings";
import { Block, LinesNote, RowPlayer, Skeleton, Tape } from "./blocks";
import { BoxHeads } from "./BoxHeads";
import { Plays } from "./Plays";
import dk from "@/components/desk/desk.module.css";
import s from "./scout.module.css";

export interface LiveCtx {
  leaders: LivePlayerData[] | undefined;
  leadersLoading: boolean;
  poolById: Map<number, RankingsPlayer>;
}

// ---------------------------------------------------------------------------
// The tracker: tonight as it runs, last night in a line, the nights ahead
// ---------------------------------------------------------------------------

const AHEAD = 5;

export function SlateOverview({ today, open, live }: { today: string; open: (focus: Focus) => void; live: LiveCtx }) {
  const tz = useViewerZone();
  const dates = useMemo(() => [addDays(today, -1), today, ...Array.from({ length: AHEAD }, (_, i) => addDays(today, i + 1))], [today]);
  const results = useQueries({
    queries: dates.map((d) => ({
      queryKey: gamesKeys.onDate(d),
      queryFn: ({ signal }: { signal?: AbortSignal }) => getGamesOnDate.orNull({ signal, path: { game_date: d } }),
      staleTime: d === today ? 0 : 1000 * 60 * 5,
      refetchInterval: d === today ? todaySlatePollMs : (false as const),
      retry: false,
      meta: { toast: false },
    })),
  });
  const byDate = useMemo(() => Object.fromEntries(dates.map((d, i) => [d, results[i]])), [dates, results]);
  const tonight = byDate[today];
  const games = tonight.data?.games ?? [];
  const liveCount = games.filter((g) => gameState(g.status) === "live").length;
  const finals = games.filter((g) => gameState(g.status) === "final").length;
  const playing = onCourt(live.leaders ?? []);
  const tips = games.map((g) => g.start_time_et).filter((t): t is string => !!t).sort();
  // Tips arrive in ET and print in the viewer's zone; each tile names it at its own tip (a night can span a clock change).
  const zoneAt = (hhmm: string | undefined) => zoneName(etInstant(today, hhmm) ?? undefined, tz);
  const tipZone = zoneAt(tips[0]);
  const yesterday = byDate[dates[0]];
  const ahead = dates.slice(2);
  return (
    <div className={s.sheetInner}>
      <header className={s.head}>
        <div className={s.headBody}>
          <div className={s.headName}>
            <span>Tracker</span>
            <span className={dk.sub}>
              {dayName(today, today)} · {dow(today)} {monthDay(today)}
            </span>
          </div>
          <span>Tonight as it runs: every game, everyone&apos;s line, and who is on the court right now. Last night and the nights ahead in a line each; a matchup in the sidebar has the whole thing.</span>
        </div>
      </header>
      <Tape
        ticks={[
          { label: "Tonight", value: tonight.isLoading ? "…" : `${games.length}`, sub: games.length === 1 ? "game" : "games" },
          { label: "Live now", value: <span className={liveCount ? s.live : ""}>{liveCount}</span>, sub: finals ? `${finals} final` : undefined },
          { label: "First tip", value: tips.length ? tipText(tips[0], today, { tz }) : "—", sub: tips.length ? tipZone : "no tips yet" },
          { label: "Last tip", value: tips.length ? tipText(tips[tips.length - 1], today, { tz }) : "—", sub: tips.length ? zoneAt(tips[tips.length - 1]) : undefined },
          { label: "Have played", value: live.leaders ? `${live.leaders.length}` : live.leadersLoading ? "…" : "0", sub: playing ? `${playing} on the court` : "players tonight" },
        ]}
      />

      <Block title="Tonight" note={liveCount ? "scores refresh every 15 s" : games.length ? `tip times in ${tipZone}` : undefined}>
        {tonight.isLoading ? (
          <Skeleton rows={4} className={s.ledgerSkel} />
        ) : tonight.error ? (
          <div className={dk.error}>{userMessage(tonight.error, "Couldn't load tonight")}</div>
        ) : games.length === 0 ? (
          <div className={s.blockEmpty}>No games tonight.</div>
        ) : (
          <GameCards games={games} date={today} open={open} leaders={live.leaders} poolById={live.poolById} />
        )}
      </Block>

      {live.leaders && live.leaders.length > 0 ? (
        <Block title="Tonight's lines" note={<LinesNote count="everyone who has played" playing={playing} />}>
          <div className={s.tableWrap}>
            <LeadersTable leaders={live.leaders} open={open} poolById={live.poolById} games={games} date={today} />
          </div>
        </Block>
      ) : null}

      <div className={s.two}>
        <Block title="Last night" note={`${dow(dates[0])} ${monthDay(dates[0])}`}>
          {yesterday.isLoading ? (
            <Skeleton rows={3} className={s.ledgerSkel} />
          ) : yesterday.error ? (
            <div className={dk.error}>{userMessage(yesterday.error, "Couldn't load last night")}</div>
          ) : !yesterday.data || yesterday.data.games.length === 0 ? (
            <div className={s.blockEmpty}>No games last night.</div>
          ) : (
            <ResultLines games={yesterday.data.games} date={dates[0]} open={open} />
          )}
        </Block>
        <Block title="Ahead" note={`the next ${AHEAD} nights`}>
          <div className={s.aheadList}>
            {ahead.map((d) => {
              const q = byDate[d];
              const list = q.data?.games ?? [];
              return (
                <div key={d} className={s.aheadRow}>
                  <span className={s.aheadDay}>
                    <span className={s.teamAbbrev}>{dow(d).toUpperCase()}</span>
                    <span className={s.muted}>{monthDay(d)}</span>
                  </span>
                  <span className={s.aheadCount}>{q.isLoading ? "…" : q.error ? "!" : `${list.length}`}</span>
                  <span className={s.aheadGames}>
                    {q.error ? <span className={dk.error}>{userMessage(q.error, "Couldn't load this night")}</span> : null}
                    {list.map((g) => (
                      <button key={g.game_id ?? `${g.away_team}@${g.home_team}`} type="button" className={s.aheadChip} onClick={() => open(gameFocus(d, g.game_id, g.away_team, g.home_team))} title={`${g.away_team} at ${g.home_team}${g.start_time_et ? ` · ${tipText(g.start_time_et, d, { tz, label: true })}` : ""}`}>
                        <TeamLogo abbrev={g.away_team} size={12} />
                        {g.away_team}
                        <span className={s.dim}>@</span>
                        <TeamLogo abbrev={g.home_team} size={12} />
                        {g.home_team}
                      </button>
                    ))}
                    {!q.isLoading && !q.error && list.length === 0 ? <span className={s.muted}>off</span> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </Block>
      </div>
    </div>
  );
}

function ResultLines({ games, date, open }: { games: GameInfo[]; date: string; open: (f: Focus) => void }) {
  const tz = useViewerZone();
  return (
    <table className={s.table}>
      <tbody>
        {games.map((g) => {
          const awayWon = g.away_score != null && g.home_score != null && g.away_score > g.home_score;
          const homeWon = g.away_score != null && g.home_score != null && g.home_score > g.away_score;
          return (
            <tr key={g.game_id ?? `${g.away_team}@${g.home_team}`} className={s.click} onClick={() => open(gameFocus(date, g.game_id, g.away_team, g.home_team))}>
              <td className={s.text}>
                <span className={s.inline}>
                  <TeamLogo abbrev={g.away_team} size={16} />
                  <span className={awayWon ? s.strong : ""}>{g.away_team}</span>
                </span>
              </td>
              <td className={awayWon ? s.strong : ""}>{g.away_score ?? "—"}</td>
              <td className={s.muted} style={{ width: 20, textAlign: "center" }}>
                @
              </td>
              <td className={s.text}>
                <span className={s.inline}>
                  <TeamLogo abbrev={g.home_team} size={16} />
                  <span className={homeWon ? s.strong : ""}>{g.home_team}</span>
                </span>
              </td>
              <td className={homeWon ? s.strong : ""}>{g.home_score ?? "—"}</td>
              <td className={s.muted}>{gameStatusText(g.status, g.period, g.game_clock, g.start_time_et, g.game_date, tz)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Game cards: a night's matchups, each with its top lines while it runs
// ---------------------------------------------------------------------------

export function GameCards({ games, date, open, leaders, poolById }: { games: GameInfo[]; date: string; open: (f: Focus) => void; leaders?: LivePlayerData[]; poolById?: Map<number, RankingsPlayer> }) {
  const tz = useViewerZone();
  return (
    <div className={s.games}>
      {games.map((g) => {
        const state = gameState(g.status);
        const status = gameStatusText(g.status, g.period, g.game_clock, g.start_time_et, g.game_date, tz);
        const awayLead = g.away_score != null && g.home_score != null ? g.away_score > g.home_score : null;
        const f = gameFocus(date, g.game_id, g.away_team, g.home_team);
        const lines = leaders && g.game_id ? leaders.filter((p) => p.game_id === g.game_id).slice(0, 3) : [];
        return (
          <div key={g.game_id ?? `${g.away_team}@${g.home_team}`} className={s.game} data-state={state}>
            <button type="button" className={s.gameStatus} onClick={() => open(f)} title="The game's sheet">
              {state === "live" ? <span className={dk.liveDot} /> : null}
              {status}
              <span className={dk.spacer} />
              <ArrowRight size={11} />
            </button>
            {(
              [
                [g.away_team, g.away_score, awayLead],
                [g.home_team, g.home_score, awayLead === null ? null : !awayLead],
              ] as const
            ).map(([team, score, lead], i) => (
              <div key={team} className={s.gameRow}>
                <button type="button" className={s.gameTeam} onClick={() => open({ kind: "team", abbrev: team })}>
                  <TeamLogo abbrev={team} size={22} />
                  <span className={s.teamAbbrev}>{team}</span>
                  <span className={s.gameTeamName}>{teamInfo(team)?.name ?? ""}</span>
                </button>
                {state !== "scheduled" ? (
                  <span className={s.gameScore} data-lead={lead == null ? undefined : lead}>
                    {score ?? 0}
                  </span>
                ) : (
                  <span className={s.gameFoot}>{i === 0 ? "away" : "home"}</span>
                )}
              </div>
            ))}
            {lines.length ? (
              <div className={s.gameLines}>
                {lines.map((p) => (
                  <button key={p.player_id} type="button" className={s.gameLine} onClick={() => open({ kind: "player", id: p.player_id })}>
                    <Headshot nbaId={p.player_id} name={p.player_name} size={18} onCourt={p.on_court} />
                    <span className={s.rowName}>{p.player_name}</span>
                    <span className={s.muted}>{poolById?.get(p.player_id)?.team ?? ""}</span>
                    <span className={s.strong}>{p.fpts.toFixed(1)}</span>
                    <span className={s.muted}>
                      {p.pts}p {p.reb}r {p.ast}a
                    </span>
                  </button>
                ))}
              </div>
            ) : g.arena && state === "scheduled" ? (
              <div className={s.gameFoot}>{g.arena}</div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const NIGHT_COLS: readonly BoxCol[] = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "fg3m", "fg", "ft", "fpts"];
const GAME_COLS: readonly BoxCol[] = ["name", "min", "pts", "reb", "ast", "stl", "blk", "tov", "fg", "fpts"];

/** The night's lines, by any column; with `limit`, the first of them. */
export function LeadersTable({ leaders, open, limit, poolById, games, date }: { leaders: LivePlayerData[]; open: (f: Focus) => void; limit?: number; poolById?: Map<number, RankingsPlayer>; games?: GameInfo[]; date?: string }) {
  const [sort, setSort] = useState(BY_FPTS);
  const rows = useMemo(() => sortLines(leaders, sort).slice(0, limit), [leaders, sort, limit]);
  const phone = usePhone();
  const names = useMemo(() => shortNames(rows.map((p) => p.player_name)), [rows]);
  const gameOf = (id: string) => games?.find((g) => g.game_id === id) ?? null;
  const teamOf = (p: LivePlayerData) => poolById?.get(p.player_id)?.team ?? null;
  const whenOf = (p: LivePlayerData) => (
    <span className={`${s.muted} ${p.game_status === 2 ? s.live : ""}`}>
      {p.game_status >= 3 ? "Final" : p.game_status === 2 ? `${periodName(p.period)} ${clockText(p.game_clock)}` : "pre"}
    </span>
  );
  // A phone has room for the game sheet's columns; his team and where his game stands go under his name.
  if (phone) {
    return (
      <LineRows
        rows={rows}
        names={names}
        sub={(p) => (
          <>
            {teamOf(p)} {whenOf(p)}
          </>
        )}
        open={open}
        sort={sort}
        onSort={setSort}
      />
    );
  }
  return (
    <table className={s.table}>
      <thead>
        <tr>
          <BoxHeads cols={["name"]} sort={sort} onSort={setSort} />
          <th className={s.text}>TEAM</th>
          <th className={s.text}>GAME</th>
          <BoxHeads cols={NIGHT_COLS} sort={sort} onSort={setSort} />
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const team = teamOf(p);
          const g = gameOf(p.game_id);
          return (
            <tr key={p.player_id} className={s.click} onClick={() => open({ kind: "player", id: p.player_id })}>
              <td className={s.text}>
                <span className={s.inline}>
                  <Headshot nbaId={p.player_id} name={p.player_name} size={22} onCourt={p.on_court} />
                  {p.player_name}
                </span>
              </td>
              <td className={s.text}>{team ? <span className={s.inline} style={{ gap: 5 }}><TeamLogo abbrev={team} size={14} />{team}</span> : ""}</td>
              <td className={s.text}>
                {g && date ? (
                  <button type="button" className={s.linkBtn} style={{ font: "inherit" }} onClick={(e) => { e.stopPropagation(); open(gameFocus(date, g.game_id, g.away_team, g.home_team)); }}>
                    {g.away_team}@{g.home_team}
                  </button>
                ) : null}
                <span style={{ marginLeft: 6 }}>{whenOf(p)}</span>
              </td>
              <td>{p.min}</td>
              <td>{p.pts}</td>
              <td>{p.reb}</td>
              <td>{p.ast}</td>
              <td>{p.stl}</td>
              <td>{p.blk}</td>
              <td>{p.tov}</td>
              <td>{p.fg3m}</td>
              <td>
                {p.fgm}/{p.fga}
              </td>
              <td>
                {p.ftm}/{p.fta}
              </td>
              <td className={s.strong}>{p.fpts.toFixed(1)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// One matchup
// ---------------------------------------------------------------------------

/** A box-score line as both sheets have it: tonight's live read, or a finished game's last one, which has nobody on the court. */
type BoxLine = Pick<LivePlayerData, "player_id" | "player_name" | "min" | "pts" | "reb" | "ast" | "stl" | "blk" | "tov" | "fgm" | "fga" | "fpts"> &
  Partial<Pick<LivePlayerData, "on_court">>;

/** How many of these are on the court. */
const onCourt = (lines: readonly BoxLine[]) => lines.filter((p) => p.on_court).length;

interface Sides<T> {
  away: T[];
  home: T[];
}

/** What a game's sheet draws under its header, from tonight's live reads or a finished game's frozen one. */
interface SheetView {
  periods: Sides<number> | null;
  /** The By period table's totals: the same read as its periods. */
  totals: { away: number | null; home: number | null };
  history: GameScoreSnapshot[];
  lines: Sides<BoxLine> & { other: BoxLine[] };
  /** Who may miss it, once each side is read. Null hides the block: the report is of games still to tip. */
  injured: Sides<InjuredPlayer> | null;
}

function splitByTeam<T>(lines: T[], teamOf: (line: T) => string | null | undefined, game: GameInfo): Sides<T> & { other: T[] } {
  const out: Sides<T> & { other: T[] } = { away: [], home: [], other: [] };
  for (const line of lines) {
    const team = teamOf(line);
    if (team === game.away_team) out.away.push(line);
    else if (team === game.home_team) out.home.push(line);
    else out.other.push(line);
  }
  return out;
}

/** A finished game: every line, the period line and the margin, as the night ended. */
function frozenView(data: GameDetailData | null, game: GameInfo): SheetView {
  const lines = splitByTeam(data?.lines ?? [], (l) => l.team, game);
  return {
    periods: data && (data.home_periods.length || data.away_periods.length) ? { away: data.away_periods, home: data.home_periods } : null,
    totals: { away: game.away_score ?? null, home: game.home_score ?? null },
    history: data?.score_history ?? [],
    lines,
    injured: null,
  };
}

export function GameSheet({ date, gameId, today, open, live }: { date: string; gameId: string; today: string; open: (focus: Focus) => void; live: LiveCtx }) {
  const tz = useViewerZone();
  const games = useGamesOnDateQuery(date);
  const listed = useMemo(() => {
    const list = games.data?.games ?? [];
    return list.find((g) => g.game_id === gameId) ?? list.find((g) => `${g.away_team}@${g.home_team}` === gameId) ?? null;
  }, [games.data, gameId]);
  const isToday = date === today;
  // Over, so frozen where it ended: any game of a past night, and tonight's once final.
  const frozen = date < today || (isToday && listed != null && gameState(listed.status) === "final");
  const box = useGameDetailQuery(date, listed?.game_id ?? gameId, frozen);
  const ended = frozen ? (box.data ?? null) : null;
  // The frozen read's score and status win: they come from the league's box score, which has
  // the final before nba.games does in the hours between the 6 AM ET flip and the post-game run.
  const game = ended?.game ?? listed;

  // A game watched live has its plays above the lines, and keeps them there when it ends; one opened after the final has the lines first.
  const liveNow = game != null && gameState(game.status) === "live";
  const [watched, setWatched] = useState(liveNow);
  if (liveNow && !watched) setWatched(true);

  const detail = useNBATeamLiveGameQuery(isToday && !frozen && listed ? listed.home_team : null);
  const d: NBATeamLiveGameData | null = detail.data && listed && detail.data.game_id === listed.game_id ? detail.data : detail.data && listed && detail.data.home_team === listed.home_team && detail.data.away_team === listed.away_team ? detail.data : null;
  // Before the tip each side's own read says who may miss it.
  const toTip = listed != null && gameState(listed.status) === "scheduled";
  const away = useNBATeamLiveGameQuery(isToday && toTip && listed ? listed.away_team : null).data;
  const other = away && listed && away.home_team === listed.home_team && away.away_team === listed.away_team ? away : null;
  const liveLines = useMemo(() => (isToday && !frozen && listed?.game_id && live.leaders ? live.leaders.filter((p) => p.game_id === listed.game_id) : []), [isToday, frozen, listed, live.leaders]);
  const view = useMemo<SheetView | null>(() => {
    if (!game) return null;
    if (frozen) return frozenView(ended, game);
    return {
      periods: d ? { away: d.away_periods, home: d.home_periods } : null,
      totals: { away: d?.away_score ?? game.away_score ?? null, home: d?.home_score ?? game.home_score ?? null },
      history: d?.score_history ?? [],
      lines: splitByTeam(liveLines, (p) => live.poolById.get(p.player_id)?.team, game),
      injured: toTip && d && other ? { away: other.injured_players, home: d.injured_players } : null,
    };
  }, [game, frozen, ended, d, other, toTip, liveLines, live.poolById]);

  const people = useMemo(() => (view ? [...view.lines.away, ...view.lines.home, ...view.lines.other] : []), [view]);

  if (games.isLoading) return <Skeleton rows={8} />;
  if (games.error) return <div className={s.sheetError}>{userMessage(games.error, "Couldn't load this night")}</div>;
  if (!game || !view) {
    return (
      <div className={s.sheetInner}>
        <div>
          <span className={s.boardTitle}>No such game</span>
          <span className={s.boardSub}>Nothing on {dayName(date, today).toLowerCase()} matches this id. The night&apos;s matchups are in the sidebar.</span>
        </div>
      </div>
    );
  }
  const state = gameState(game.status);
  const status = gameStatusText(game.status, game.period, game.game_clock, game.start_time_et, game.game_date, tz);
  const awayLead = game.away_score != null && game.home_score != null ? game.away_score > game.home_score : null;
  const periods = view.periods ? Math.max(view.periods.away.length, view.periods.home.length, 4) : 0;
  const lineCount = view.lines.away.length + view.lines.home.length + view.lines.other.length;
  // A past game still listed as not played (postponed, or its night never recorded) has nothing to freeze.
  const unplayed = frozen && state === "scheduled" && !box.isLoading && !box.error && lineCount === 0;
  const plays = state === "scheduled" ? null : <Plays date={date} gameId={game.game_id ?? gameId} away={game.away_team} home={game.home_team} people={people} tonight={isToday} open={open} />;

  return (
    <div className={s.sheetInner}>
      <header className={`${s.head} ${s.gameHead}`}>
        <div className={s.gameSide}>
          <button type="button" className={s.gameBig} onClick={() => open({ kind: "team", abbrev: game.away_team })}>
            <TeamLogo abbrev={game.away_team} size={56} />
            <span>
              <span className={s.gameBigName}>{teamInfo(game.away_team)?.name ?? game.away_team}</span>
              <span className={dk.sub}>{game.away_team} · away</span>
            </span>
          </button>
          {state !== "scheduled" ? <span className={s.scoreBig} data-lead={awayLead == null ? undefined : awayLead}>{game.away_score ?? 0}</span> : null}
        </div>
        <div className={s.gameMid}>
          <span className={`${s.gameState} ${state === "live" ? s.live : ""}`}>
            {state === "live" ? <span className={dk.liveDot} /> : null}
            {status}
          </span>
          <span className={dk.sub}>{dayName(date, today)}</span>
          {game.arena ? <span className={dk.sub}>{game.arena}</span> : null}
        </div>
        <div className={`${s.gameSide} ${s.gameSideHome}`}>
          {state !== "scheduled" ? <span className={s.scoreBig} data-lead={awayLead == null ? undefined : !awayLead}>{game.home_score ?? 0}</span> : null}
          <button type="button" className={s.gameBig} onClick={() => open({ kind: "team", abbrev: game.home_team })}>
            <span style={{ textAlign: "right" }}>
              <span className={s.gameBigName}>{teamInfo(game.home_team)?.name ?? game.home_team}</span>
              <span className={dk.sub}>{game.home_team} · home</span>
            </span>
            <TeamLogo abbrev={game.home_team} size={56} />
          </button>
        </div>
      </header>

      {view.periods || view.history.length ? (
        <div className={s.two}>
          {view.periods ? (
            <Block title="By period">
              <table className={s.periods}>
                <thead>
                  <tr>
                    <th />
                    {Array.from({ length: periods }, (_, i) => (
                      <th key={i}>{i < 4 ? `Q${i + 1}` : i === 4 ? "OT" : `${i - 3}OT`}</th>
                    ))}
                    <th>T</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      [game.away_team, view.periods.away, view.totals.away],
                      [game.home_team, view.periods.home, view.totals.home],
                    ] as const
                  ).map(([team, per, total]) => (
                    <tr key={team}>
                      <td>
                        <span className={s.inline}>
                          <TeamLogo abbrev={team} size={16} />
                          {team}
                        </span>
                      </td>
                      {Array.from({ length: periods }, (_, i) => (
                        <td key={i}>{per[i] ?? ""}</td>
                      ))}
                      <td className={s.total}>{total ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
          ) : null}
          <Block title="Margin" note={view.history.length ? `${game.away_team} above the line${view.history.some((h) => h.home_win_chance != null) ? " · slide along it for the win chance" : ""}` : frozen ? undefined : "no snapshots yet"}>
            {view.history.length > 1 ? (
              <MarginChart history={view.history} away={game.away_team} home={game.home_team} />
            ) : (
              <div className={s.blockEmpty}>{frozen ? "No score history was kept for this game." : "The line draws once the game has run a while."}</div>
            )}
          </Block>
        </div>
      ) : null}

      {watched ? plays : null}

      {frozen && !unplayed ? (
        <Block title="Box score" note={lineCount ? `${lineCount} players · as the game ended` : undefined}>
          {box.isLoading ? (
            <Skeleton rows={5} className={s.ledgerSkel} />
          ) : box.error ? (
            <div className={dk.error}>{userMessage(box.error, "Couldn't load this game's lines")}</div>
          ) : lineCount === 0 ? (
            <div className={s.blockEmpty}>No lines on record for this game.</div>
          ) : (
            <Floor game={game} lines={view.lines} open={open} unplaced="team not on record" />
          )}
        </Block>
      ) : isToday && !frozen ? (
        <Block title="Box score" note={lineCount ? <LinesNote count={`${lineCount} have played`} playing={onCourt(people)} /> : state === "scheduled" ? "lines appear once the game tips" : "no lines on record"}>
          {live.leadersLoading ? (
            <Skeleton rows={5} className={s.ledgerSkel} />
          ) : lineCount === 0 ? (
            <div className={s.blockEmpty}>{state === "scheduled" ? `Tips ${status}.` : "Nobody has a line for this game."}</div>
          ) : (
            <Floor game={game} lines={view.lines} open={open} unplaced="not in the ranked pool" />
          )}
        </Block>
      ) : (
        <Block title="Box score" note={unplayed ? "not played" : "not yet played"}>
          <div className={s.blockEmpty}>{unplayed ? "This game is still listed as not played, and no lines are on record." : `Tips ${status}. Lines appear here while it runs.`}</div>
        </Block>
      )}

      {watched ? null : plays}

      {view.injured ? (
        <Block title="Out or doubtful" note={`${view.injured.away.length + view.injured.home.length}`}>
          <div className={s.sides}>
            {(
              [
                [game.away_team, view.injured.away],
                [game.home_team, view.injured.home],
              ] as const
            ).map(([team, list]) => (
              <div key={team} className={s.side}>
                <SideName team={team} />
                {list.length ? <OutTable list={list} open={open} /> : <div className={s.blockEmpty}>Nobody listed.</div>}
              </div>
            ))}
          </div>
        </Block>
      ) : null}
    </div>
  );
}

function SideName({ team }: { team: string }) {
  return (
    <div className={`${dk.label} ${s.inline}`} style={{ marginBottom: 6 }}>
      <TeamLogo abbrev={team} size={14} />
      {team}
    </div>
  );
}

function OutTable({ list, open }: { list: InjuredPlayer[]; open: (f: Focus) => void }) {
  const returns = useReturnText();
  return (
    <table className={`${s.table} ${s.injTable}`}>
      <tbody>
        {list.map((p) => (
          <tr key={p.player_id} className={s.click} onClick={() => open({ kind: "player", id: p.player_id })}>
            <td className={s.text}>{p.name}</td>
            <td className={s.text} style={{ color: "var(--warn)" }}>
              {p.status}
            </td>
            <td className={`${s.text} ${s.muted}`}>{p.injury_type ?? ""}</td>
            <td className={`${s.text} ${s.muted}`}>{returns(p.expected_return)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Each side's lines, away then home, both in the order the heads are set to, and anyone the sheet cannot place on either. */
function Floor({ game, lines, open, unplaced }: { game: GameInfo; lines: SheetView["lines"]; open: (f: Focus) => void; unplaced: string }) {
  const [sort, setSort] = useState(BY_FPTS);
  return (
    <div className={s.sides}>
      {(
        [
          [game.away_team, lines.away],
          [game.home_team, lines.home],
        ] as const
      ).map(([team, list]) => (
        <div key={team} className={s.side}>
          <SideName team={team} />
          <LineTable rows={list} open={open} sort={sort} onSort={setSort} />
        </div>
      ))}
      {lines.other.length ? (
        <div className={`${s.side} ${s.sideWide}`}>
          <div className={dk.label} style={{ marginBottom: 6 }}>
            Unplaced · {unplaced}
          </div>
          <LineTable rows={lines.other} open={open} sort={sort} onSort={setSort} />
        </div>
      ) : null}
    </div>
  );
}

function LineTable({ rows, open, sort, onSort }: { rows: BoxLine[]; open: (f: Focus) => void; sort: BoxSort; onSort: (sort: BoxSort) => void }) {
  const phone = usePhone();
  const sorted = useMemo(() => sortLines(rows, sort), [rows, sort]);
  const names = useMemo(() => {
    const whole = sorted.map((p) => p.player_name);
    return phone ? shortNames(whole) : whole;
  }, [sorted, phone]);
  if (rows.length === 0) return <div className={s.blockEmpty}>No lines.</div>;
  return <LineRows rows={sorted} names={names} open={open} sort={sort} onSort={onSort} />;
}

/** One game's columns, a line a player: a box score, and on a phone the whole night's lines too. */
function LineRows<T extends BoxLine>({ rows, names, sub, open, sort, onSort }: { rows: readonly T[]; names: readonly string[]; sub?: (p: T) => React.ReactNode; open: (f: Focus) => void; sort: BoxSort; onSort: (sort: BoxSort) => void }) {
  return (
    <table className={`${s.table} ${s.lineTable}`}>
      <thead>
        <tr>
          <BoxHeads cols={GAME_COLS} sort={sort} onSort={onSort} />
        </tr>
      </thead>
      <tbody>
        {rows.map((p, i) => (
          <tr key={p.player_id} className={s.click} onClick={() => open({ kind: "player", id: p.player_id })}>
            <td className={s.text}>
              <RowPlayer id={p.player_id} name={p.player_name} short={names[i]} size={20} sub={sub?.(p)} onCourt={p.on_court} />
            </td>
            <td>{p.min}</td>
            <td>{p.pts}</td>
            <td>{p.reb}</td>
            <td>{p.ast}</td>
            <td>{p.stl}</td>
            <td>{p.blk}</td>
            <td>{p.tov}</td>
            <td>
              {p.fgm}/{p.fga}
            </td>
            <td className={s.strong}>{p.fpts.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A snapshot's capture time in ms. The API sends UTC without a zone, and up to microseconds. */
function capturedMs(iso: string): number {
  const ms = iso.replace(/(\.\d{3})\d+/, "$1");
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(ms) ? ms : `${ms}Z`);
}

/** "SAS +5" or "tied", from away minus home. */
function marginText(v: number, away: string, home: string): string {
  return v > 0 ? `${away} +${v}` : v < 0 ? `${home} +${-v}` : "tied";
}

/** "SAS 72% to win", "even", or "SAS won" once final; null without a chance. */
function ChanceText({ snap, away, home }: { snap: GameScoreSnapshot; away: string; home: string }) {
  if (snap.game_status >= 3) {
    const v = snap.away_score - snap.home_score;
    return v === 0 ? null : <span style={{ color: "var(--text)" }}>{v > 0 ? away : home} won</span>;
  }
  const f = favoured(snap.home_win_chance, away, home);
  if (!f) return null;
  return f.team ? (
    <span>
      <b className={s.chancePct}>
        {f.team} {f.pct}%
      </b>{" "}
      to win
    </span>
  ) : (
    <span>
      <b className={s.chancePct}>even</b> to win
    </span>
  );
}

/**
 * The score margin through the game: away minus home, zero in the middle,
 * drawn against the clock on the wall, so halftime is a flat stretch and an
 * unchanged score holds its length (the API sends only the ends of each run).
 * Each snapshot carries the home side's chance to win then (the features
 * service's model); the row under the line reads the latest, or the snapshot
 * nearest the pointer while it moves over the line (a drag on a phone).
 */
function MarginChart({ history, away, home }: { history: GameScoreSnapshot[]; away: string; home: string }) {
  const [at, setAt] = useState<number | null>(null);
  const pts = useMemo(() => history.map((snap) => ({ t: capturedMs(snap.captured_at), v: snap.away_score - snap.home_score })), [history]);
  const times = useMemo(() => pts.map((p) => p.t), [pts]);
  const W = 1000;
  const H = 120;
  const largest = Math.max(0, ...pts.map((p) => Math.abs(p.v)));
  const max = Math.max(5, largest);
  const t0 = pts[0].t;
  const span = pts[pts.length - 1].t - t0;
  const x = (t: number, i: number) => (span > 0 ? ((t - t0) / span) * W : pts.length === 1 ? W / 2 : (i / (pts.length - 1)) * W);
  const y = (v: number) => H / 2 - (v / max) * (H / 2 - 6);
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t, i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const last = pts.length - 1;
  const active = at != null && at <= last ? at : last;
  const snap = history[active];
  const scrubbing = at != null && at <= last;
  // A finished game's latest chance is its result, so its first snapshot says where it started:
  // "at the tip" when nobody had scored yet, else at its own clock.
  const tip = history[0];
  const fromTip = !scrubbing && snap.game_status >= 3 && tip.period === 1 && tip.game_status === 2 ? favoured(tip.home_win_chance, away, home) : null;
  const tipWhen = tip.home_score + tip.away_score === 0 ? "at the tip" : `at ${gameStatusText(tip.game_status, tip.period, tip.game_clock, null)}`;
  const moment = gameStatusText(snap.game_status, snap.period, snap.game_clock, null);
  const ax = x(pts[active].t, active);
  const ay = y(pts[active].v);

  const pick = (clientX: number, box: DOMRect) => {
    if (box.width <= 0) return;
    const share = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    setAt(span > 0 ? nearestTime(times, t0 + share * span) : Math.round(share * last));
  };
  const move = (to: number) => setAt(Math.max(0, Math.min(last, to)));
  const onKey = (e: React.KeyboardEvent) => {
    const to = e.key === "ArrowLeft" ? active - 1 : e.key === "ArrowRight" ? active + 1 : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to == null) return;
    // The arrows here walk the game's snapshots, not the desk's focus.
    e.preventDefault();
    e.stopPropagation();
    move(to);
  };
  const chance = favoured(snap.home_win_chance, away, home);

  return (
    <>
      <div
        className={s.marginPlot}
        role="slider"
        tabIndex={0}
        aria-label="Score margin and win chance through the game"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={active}
        aria-valuetext={`${moment || "Start"}: ${marginText(pts[active].v, away, home)}${chance ? `, ${chance.team ? `${chance.team} ${chance.pct}%` : "even"} to win` : ""}`}
        onKeyDown={onKey}
        onBlur={() => setAt(null)}
      >
        <svg
          className={`${s.chart} ${s.marginSvg}`}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden
          onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setAt(null)}
          onPointerCancel={() => setAt(null)}
        >
          <line className={s.chartMean} x1={0} x2={W} y1={H / 2} y2={H / 2} vectorEffect="non-scaling-stroke" />
          {scrubbing ? <line className={s.marginCross} x1={ax} x2={ax} y1={0} y2={H} vectorEffect="non-scaling-stroke" /> : null}
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        {scrubbing ? <span className={s.marginDot} style={{ left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%` }} /> : null}
      </div>
      <div className={`${s.chartHover} ${s.marginReadout}`}>
        {scrubbing ? <span>{moment}</span> : null}
        <span style={{ color: "var(--text)" }}>{marginText(pts[active].v, away, home)}</span>
        <ChanceText snap={snap} away={away} home={home} />
        {fromTip ? (
          <span>
            {fromTip.team ? `${fromTip.team} ${fromTip.pct}%` : "even"} {tipWhen}
          </span>
        ) : null}
        <span className={dk.spacer} />
        <span>largest lead {largest}</span>
      </div>
    </>
  );
}
