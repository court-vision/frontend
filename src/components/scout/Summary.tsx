"use client";

import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { gamesKeys } from "@/hooks/useGames";
import { apiClient } from "@/lib/api";
import {
  averageLine,
  dow,
  fmtStat,
  gameFocus,
  monthDay,
  type Focus,
  type StatLine,
} from "@/lib/scout";
import type { GameLog, PlayerStatusData } from "@/types/player";
import type { GamesOnDateData, ScheduleGame } from "@/types/games";
import { StatusChip } from "./blocks";
import m from "./summary.module.css";

// DRAFT: three takes on a summary at the top of a player's sheet, picked by
// ?sum=a|b|c. Box scores first: the last game, the few before it, and where
// he stands against his own season.

export type SummaryVariant = "a" | "b" | "c" | "d";

export function summaryVariant(
  v: string | null | undefined,
): SummaryVariant | null {
  return v === "a" || v === "b" || v === "c" || v === "d" ? v : null;
}

const SUMMARY_KEY = "cv.scout.summary-draft";

/** The draft picked by ?sum= (a, b or c; off clears it), kept for the tab so a flip or a link keeps it. */
export function useSummaryVariant(): SummaryVariant | null {
  const [v] = useState<SummaryVariant | null>(() => {
    if (typeof window === "undefined") return null;
    const asked = new URLSearchParams(window.location.search).get("sum");
    if (asked === "off") {
      sessionStorage.removeItem(SUMMARY_KEY);
      return null;
    }
    const picked = summaryVariant(asked);
    if (picked) sessionStorage.setItem(SUMMARY_KEY, picked);
    return picked ?? summaryVariant(sessionStorage.getItem(SUMMARY_KEY));
  });
  return v;
}

interface Result {
  won: boolean;
  us: number;
  them: number;
}

interface Row {
  log: GameLog;
  result: Result | null;
}

export interface SummaryProps {
  variant: SummaryVariant;
  logs: GameLog[];
  seasonLine: StatLine | null;
  team: string | null;
  status: PlayerStatusData | null | undefined;
  next: ScheduleGame[];
  rank: number | null;
  open: (focus: Focus) => void;
}

/** Each of the last games' final score, from the nights the slate already reads. */
function useResults(logs: GameLog[], team: string | null): Row[] {
  const dates = useMemo(() => [...new Set(logs.map((g) => g.date))], [logs]);
  const nights = useQueries({
    queries: dates.map((date) => ({
      queryKey: gamesKeys.onDate(date),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        apiClient.getGamesOnDate(date, { signal }),
      staleTime: 1000 * 60 * 30,
      enabled: !!team,
    })),
  });
  return logs.map((log) => {
    const night = nights[dates.indexOf(log.date)]?.data as
      | GamesOnDateData
      | null
      | undefined;
    const game = night?.games?.find(
      (g) =>
        (log.game_id && g.game_id === log.game_id) ||
        ((g.home_team === team || g.away_team === team) &&
          (g.home_team === log.opponent || g.away_team === log.opponent)),
    );
    if (
      !game ||
      game.home_score == null ||
      game.away_score == null ||
      game.status !== "final"
    )
      return { log, result: null };
    const home = game.home_team === team;
    const us = home ? game.home_score : game.away_score;
    const them = home ? game.away_score : game.home_score;
    return { log, result: { won: us > them, us, them } };
  });
}

const pct = (m: number, a: number) => (a ? `${m}/${a}` : "0/0");

function where(g: GameLog) {
  return g.home === false ? "@" : "vs";
}

function signed(v: number, digits = 1) {
  const r = v.toFixed(digits);
  return v > 0 ? `+${r}` : v < 0 ? `−${r.slice(1)}` : r;
}

function ResultTag({ r, className }: { r: Result | null; className?: string }) {
  if (!r) return null;
  return (
    <span className={`${m.result} ${className ?? ""}`} data-won={r.won}>
      <b>{r.won ? "W" : "L"}</b> {r.us}–{r.them}
    </span>
  );
}

function nextText(g: ScheduleGame) {
  return `${dow(g.date)} ${g.home ? "vs" : "@"} ${g.opponent}`;
}

export function Summary(props: SummaryProps) {
  const { variant, logs, team } = props;
  const recent = useMemo(() => logs.slice(-10).reverse(), [logs]);
  const rows = useResults(recent, team);
  if (!logs.length) return null;
  return (
    <div className={m.wrap}>
      {variant === "a" ? (
        <Scoreboard {...props} rows={rows} />
      ) : variant === "b" ? (
        <Agate {...props} rows={rows} />
      ) : (
        <Tape {...props} rows={rows} />
      )}
    </div>
  );
}

type Inner = SummaryProps & { rows: Row[] };

function useForm(rows: Row[], seasonLine: StatLine | null) {
  const last5 = averageLine(rows.slice(0, 5).map((r) => r.log));
  const mean = seasonLine?.fpts ?? null;
  const delta = last5 && mean != null ? last5.fpts - mean : null;
  return { last5, mean, delta };
}

// ---------------------------------------------------------------------------
// A · Scoreboard: the last game as the hero, the four before it as a strip
// ---------------------------------------------------------------------------

function Scoreboard({
  rows,
  seasonLine,
  team,
  status,
  next,
  rank,
  open,
}: Inner) {
  const { last5, mean, delta } = useForm(rows, seasonLine);
  const hero = rows[0];
  const before = rows.slice(1, 5);
  const g = hero.log;
  const vsMean = mean != null ? g.fpts - mean : null;
  const top = Math.max(
    ...rows.slice(0, 5).map((r) => r.log.fpts),
    mean ?? 0,
    1,
  );
  const openGame = (x: GameLog) =>
    open(
      gameFocus(
        x.date,
        x.game_id,
        x.home === false ? (team ?? "") : (x.opponent ?? ""),
        x.home === false ? (x.opponent ?? "") : (team ?? ""),
      ),
    );
  return (
    <section className={m.board} aria-label="Summary">
      <button type="button" className={m.hero} onClick={() => openGame(g)}>
        <span className={m.tab}>Last game</span>
        <span className={m.heroWhen}>
          {dow(g.date)} {monthDay(g.date)}
          <span className={m.heroOpp}>
            {where(g)}{" "}
            {g.opponent ? <TeamLogo abbrev={g.opponent} size={18} /> : null}{" "}
            {g.opponent ?? "—"}
          </span>
          <ResultTag r={hero.result} />
        </span>
        <span className={m.heroLine}>
          <span className={m.heroFpts}>
            <span className={m.heroBig}>{g.fpts.toFixed(1)}</span>
            <span className={m.heroUnit}>FPTS</span>
            {vsMean != null ? (
              <span
                className={m.heroVs}
                data-sign={vsMean >= 0 ? "up" : "down"}
              >
                {signed(vsMean)} vs his {mean!.toFixed(1)}
              </span>
            ) : null}
          </span>
          <span className={m.box}>
            {(
              [
                ["MIN", g.min],
                ["PTS", g.pts],
                ["REB", g.reb],
                ["AST", g.ast],
                ["STL", g.stl],
                ["BLK", g.blk],
                ["TO", g.tov],
                ["3PM", g.fg3m],
                ["FG", pct(g.fgm, g.fga)],
                ["FT", pct(g.ftm, g.fta)],
              ] as const
            ).map(([k, v]) => (
              <span key={k} className={m.boxCell}>
                <span className={m.boxVal}>{v}</span>
                <span className={m.boxKey}>{k}</span>
              </span>
            ))}
          </span>
        </span>
      </button>
      <div className={m.strip}>
        <span className={m.stripHead}>Before that</span>
        <div className={m.stripCols}>
          {before.map(({ log, result }) => (
            <button
              type="button"
              key={`${log.date}-${log.game_id}`}
              className={m.col}
              onClick={() => openGame(log)}
              data-above={mean != null && log.fpts >= mean}
            >
              <span className={m.colWhen}>
                {dow(log.date)} {monthDay(log.date)}
              </span>
              <span className={m.colOpp}>
                {where(log)} {log.opponent}
              </span>
              <span className={m.colBarWrap}>
                <span
                  className={m.colBar}
                  style={{ height: `${(log.fpts / top) * 100}%` }}
                />
                {mean != null ? (
                  <span
                    className={m.colMean}
                    style={{ bottom: `${(mean / top) * 100}%` }}
                  />
                ) : null}
              </span>
              <span className={m.colFpts}>{log.fpts.toFixed(1)}</span>
              <span className={m.colLine}>
                {log.pts}-{log.reb}-{log.ast}
              </span>
              <ResultTag r={result} className={m.colResult} />
            </button>
          ))}
        </div>
      </div>
      <footer className={m.foot}>
        <span className={m.footItem}>
          <span className={m.footKey}>Season</span>
          <b>{fmtStat(mean)}</b>
        </span>
        <span className={m.footItem}>
          <span className={m.footKey}>Last 5</span>
          <b>{fmtStat(last5?.fpts)}</b>
          {delta != null ? (
            <span data-sign={delta >= 0 ? "up" : "down"}>
              {delta >= 0 ? "▲" : "▼"}
              {Math.abs(delta).toFixed(1)}
            </span>
          ) : null}
        </span>
        {rank != null ? (
          <span className={m.footItem}>
            <span className={m.footKey}>Rank</span>
            <b>#{rank}</b>
          </span>
        ) : null}
        <span className={m.footItem}>
          <span className={m.footKey}>Status</span>
          {status?.status &&
          !["ACTIVE", "HEALTHY", "AVAILABLE"].includes(status.status.toUpperCase()) ? (
            <StatusChip status={status} />
          ) : (
            <b>Healthy</b>
          )}
        </span>
        {next.length ? (
          <span className={`${m.footItem} ${m.footNext}`}>
            <span className={m.footKey}>Next</span>
            {next.slice(0, 3).map((n) => (
              <span key={n.date} className={m.footGame}>
                {nextText(n)}
                {n.back_to_back ? <span className={m.b2b}>B2B</span> : null}
              </span>
            ))}
          </span>
        ) : null}
      </footer>
    </section>
  );
}

// ---------------------------------------------------------------------------
// B · Agate: a newspaper box score under a one-line headline
// ---------------------------------------------------------------------------

function headline(
  last5: StatLine | null,
  mean: number | null,
  delta: number | null,
): { kicker: string; text: string } {
  if (!last5 || mean == null || delta == null)
    return { kicker: "Lately", text: "" };
  const l5 = last5.fpts.toFixed(1);
  if (delta >= 2)
    return {
      kicker: "Heating up",
      text: `${l5} fantasy points a game over his last five, ${delta.toFixed(1)} above his season mark.`,
    };
  if (delta <= -2)
    return {
      kicker: "Cooling off",
      text: `${l5} fantasy points a game over his last five, ${Math.abs(delta).toFixed(1)} under his season mark.`,
    };
  return {
    kicker: "Steady",
    text: `${l5} fantasy points a game over his last five, right on his ${mean.toFixed(1)} season mark.`,
  };
}

function Agate({ rows, seasonLine, team, status, next, rank, open }: Inner) {
  const { last5, mean, delta } = useForm(rows, seasonLine);
  const five = rows.slice(0, 5);
  const top = Math.max(...five.map((r) => r.log.fpts), 1);
  const best = five.reduce(
    (b, r) => (r.log.fpts > b.log.fpts ? r : b),
    five[0],
  );
  const h = headline(last5, mean, delta);
  const openGame = (x: GameLog) =>
    open(
      gameFocus(
        x.date,
        x.game_id,
        x.home === false ? (team ?? "") : (x.opponent ?? ""),
        x.home === false ? (x.opponent ?? "") : (team ?? ""),
      ),
    );
  const hurt =
    status?.status &&
    !["ACTIVE", "HEALTHY", "AVAILABLE"].includes(status.status.toUpperCase());
  const dek = [
    hurt ? null : "Healthy",
    rank != null ? `#${rank} rest of season` : null,
    `best of the five ${best.log.fpts.toFixed(1)} ${where(best.log)} ${best.log.opponent}`,
    next[0] ? `next ${nextText(next[0])}` : null,
  ].filter(Boolean);
  const avgRow = (label: string, l: StatLine | null) =>
    l ? (
      <tr className={m.agAvg}>
        <td className={m.agText} colSpan={3}>
          {label}
        </td>
        <td>{l.min.toFixed(1)}</td>
        <td>{l.fgPct != null ? `${l.fgPct.toFixed(1)}%` : "—"}</td>
        <td>{l.ftPct != null ? `${l.ftPct.toFixed(1)}%` : "—"}</td>
        <td>{l.fg3m.toFixed(1)}</td>
        <td>{l.reb.toFixed(1)}</td>
        <td>{l.ast.toFixed(1)}</td>
        <td>{l.stl.toFixed(1)}</td>
        <td>{l.blk.toFixed(1)}</td>
        <td>{l.tov.toFixed(1)}</td>
        <td>{l.pts.toFixed(1)}</td>
        <td className={m.agFpts}>{l.fpts.toFixed(1)}</td>
        <td />
      </tr>
    ) : null;
  return (
    <section className={m.agate} aria-label="Summary">
      <div className={m.agHead}>
        <span className={m.agKicker}>{h.kicker}</span>
        <h2 className={m.agHeadline}>{h.text}</h2>
        <div className={m.agDek}>
          {hurt ? <StatusChip status={status} detail /> : null}
          {dek.join(" · ")}
        </div>
      </div>
      <div className={m.agWrap}>
        <table className={m.agTable}>
          <thead>
            <tr>
              <th className={m.agText}>DATE</th>
              <th className={m.agText}>OPP</th>
              <th className={m.agText}>RESULT</th>
              <th>MIN</th>
              <th>FG</th>
              <th>FT</th>
              <th>3PM</th>
              <th>REB</th>
              <th>AST</th>
              <th>STL</th>
              <th>BLK</th>
              <th>TO</th>
              <th>PTS</th>
              <th>FPTS</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {five.map(({ log: g, result }) => (
              <tr key={`${g.date}-${g.game_id}`} onClick={() => openGame(g)}>
                <td className={m.agText}>
                  {dow(g.date)} {monthDay(g.date)}
                </td>
                <td className={m.agText}>
                  <span className={m.agWhere}>{where(g)}</span> {g.opponent}
                </td>
                <td className={m.agText}>
                  <ResultTag r={result} />
                </td>
                <td>{g.min}</td>
                <td>{pct(g.fgm, g.fga)}</td>
                <td>{pct(g.ftm, g.fta)}</td>
                <td>{g.fg3m}</td>
                <td>{g.reb}</td>
                <td>{g.ast}</td>
                <td>{g.stl}</td>
                <td>{g.blk}</td>
                <td>{g.tov}</td>
                <td>{g.pts}</td>
                <td className={m.agFpts}>{g.fpts.toFixed(1)}</td>
                <td className={m.agBarCell}>
                  <span
                    className={m.agBar}
                    data-above={mean != null && g.fpts >= mean}
                    style={{ width: `${(g.fpts / top) * 100}%` }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {avgRow("Last 5", last5)}
            {avgRow("Season", seasonLine)}
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// C · Tape: the last ten as blocks of heat, one opened under them
// ---------------------------------------------------------------------------

function heat(fpts: number, mean: number | null): number {
  if (mean == null || mean <= 0) return 0;
  return Math.max(-1, Math.min(1, (fpts - mean) / (mean * 0.4)));
}

function Tape({ rows, seasonLine, team, status, next, rank, open }: Inner) {
  const { last5, mean, delta } = useForm(rows, seasonLine);
  const tape = useMemo(() => [...rows].reverse(), [rows]);
  const [pick, setPick] = useState(tape.length - 1);
  const sel = tape[Math.min(pick, tape.length - 1)];
  const g = sel.log;
  const hurt =
    status?.status &&
    !["ACTIVE", "HEALTHY", "AVAILABLE"].includes(status.status.toUpperCase());
  const openGame = (x: GameLog) =>
    open(
      gameFocus(
        x.date,
        x.game_id,
        x.home === false ? (team ?? "") : (x.opponent ?? ""),
        x.home === false ? (x.opponent ?? "") : (team ?? ""),
      ),
    );
  return (
    <section className={m.tapeWrap} aria-label="Summary">
      <div className={m.verdict}>
        <span className={m.vKey}>Season</span>
        <span className={m.vBig}>{fmtStat(mean)}</span>
        <span className={m.vKey}>fpts a game</span>
        <span className={m.vRow}>
          <span className={m.vKey}>L5</span>
          <b>{fmtStat(last5?.fpts)}</b>
          {delta != null ? (
            <span data-sign={delta >= 0 ? "up" : "down"}>
              {delta >= 0 ? "▲" : "▼"}
              {Math.abs(delta).toFixed(1)}
            </span>
          ) : null}
        </span>
        {rank != null ? (
          <span className={m.vRow}>
            <span className={m.vKey}>Rank</span>
            <b>#{rank}</b>
          </span>
        ) : null}
        <span className={m.vRow}>
          {hurt ? (
            <StatusChip status={status} />
          ) : (
            <span className={m.vOk}>Healthy</span>
          )}
        </span>
      </div>
      <div className={m.tapeMain}>
        <div className={m.tapeHead}>
          <span>Last {tape.length} games</span>
          <span className={m.tapeLegend}>
            <i data-h="-1" /> under his season <i data-h="0" /> near{" "}
            <i data-h="1" /> over
          </span>
        </div>
        <div className={m.tape} role="listbox" aria-label="Last games">
          {tape.map(({ log, result }, i) => {
            const h = heat(log.fpts, mean);
            return (
              <button
                type="button"
                role="option"
                aria-selected={i === pick}
                key={`${log.date}-${log.game_id}`}
                className={m.tile}
                data-on={i === pick}
                style={{ ["--h" as string]: h.toFixed(2) }}
                data-dir={h >= 0.12 ? "up" : h <= -0.12 ? "down" : "flat"}
                data-strong={Math.abs(h) >= 0.55}
                onClick={() => setPick(i)}
              >
                <span className={m.tileWhen}>{monthDay(log.date)}</span>
                <span className={m.tileFpts}>{log.fpts.toFixed(0)}</span>
                <span className={m.tileOpp}>
                  {where(log) === "@" ? "@" : ""}
                  {log.opponent}
                  {result ? <b>{result.won ? " W" : " L"}</b> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className={m.drawer}>
          <span className={m.drawerWhen}>
            {dow(g.date)} {monthDay(g.date)} · {where(g)} {g.opponent}
            <ResultTag r={sel.result} />
          </span>
          <span className={m.drawerLine}>
            <b className={m.drawerFpts}>{g.fpts.toFixed(1)}</b>
            <span>fpts</span>
            <span className={m.drawerSep} />
            {(
              [
                ["min", g.min],
                ["pts", g.pts],
                ["reb", g.reb],
                ["ast", g.ast],
                ["stl", g.stl],
                ["blk", g.blk],
                ["to", g.tov],
                ["3pm", g.fg3m],
                ["fg", pct(g.fgm, g.fga)],
                ["ft", pct(g.ftm, g.fta)],
              ] as const
            ).map(([k, v]) => (
              <span key={k} className={m.drawerCell}>
                <b>{v}</b> {k}
              </span>
            ))}
          </span>
          <button
            type="button"
            className={m.drawerOpen}
            onClick={() => openGame(g)}
          >
            Open the night →
          </button>
        </div>
        {next.length ? (
          <div className={m.tapeNext}>
            <span className={m.vKey}>Next</span>
            {next.slice(0, 4).map((n) => (
              <span key={n.date}>
                {nextText(n)}
                {n.back_to_back ? <span className={m.b2b}>B2B</span> : null}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
