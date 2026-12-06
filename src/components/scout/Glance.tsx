"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { useQueries } from "@tanstack/react-query";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { gamesKeys } from "@/hooks/useGames";
import { usePlayerNewsQuery } from "@/hooks/usePlayerNews";
import { useViewerZone } from "@/hooks/useViewerZone";
import { apiClient } from "@/lib/api";
import { kindLabel, newsAge, newsStories } from "@/lib/player-news";
import { averageLine, dow, fmtDelta, fmtPct, fmtStat, gameFocus, monthDay, deltaSign, type Focus, type StatLine, type Window } from "@/lib/scout";
import { windowGames } from "@/lib/statWindow";
import type { GamesOnDateData, ScheduleGame } from "@/types/games";
import type { GameLog, PlayerStatusData } from "@/types/player";
import { StatusChip } from "./blocks";
import g from "./glance.module.css";

// DRAFT (?sum=d): the summary James laid out on 2026-12-06. The newest story,
// his rank and averages, a last-N-days slider on the border, then the games
// in that span twice: a chart of what each stat was worth and their box scores.

export interface GlanceProps {
  playerId: number;
  name: string | null;
  logs: GameLog[];
  seasonLine: StatLine | null;
  /** The page's window: changing it moves the slider to the same span. */
  window: Window;
  today: string;
  team: string | null;
  status: PlayerStatusData | null | undefined;
  next: ScheduleGame[];
  rank: { rank: number; move_1d: number | null; move_7d: number | null } | null;
  espnRank: number | null;
  owned: number | null;
  owned7d: number | null;
  settled: boolean;
  open: (focus: Focus) => void;
  onAllNews: () => void;
}

const DAY = 86_400_000;
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const DEFAULT_DAYS = 14;
/** At or under this many games each stat gets its own bar. */
const SPLIT_AT = 5;

// ---------------------------------------------------------------------------
// What each stat was worth: the house formula, one term per stat
// pts + reb + 2ast + 4stl + 4blk - 2to + 3pm + (2fgm - fga) + (ftm - fta)
// ---------------------------------------------------------------------------

interface MeshCat {
  key: string;
  label: string;
  worth: (x: GameLog) => number;
  raw: (x: GameLog) => string;
}

export const MESH: MeshCat[] = [
  { key: "pts", label: "PTS", worth: (x) => x.pts, raw: (x) => `${x.pts}` },
  { key: "reb", label: "REB", worth: (x) => x.reb, raw: (x) => `${x.reb}` },
  { key: "ast", label: "AST", worth: (x) => 2 * x.ast, raw: (x) => `${x.ast}` },
  { key: "stl", label: "STL", worth: (x) => 4 * x.stl, raw: (x) => `${x.stl}` },
  { key: "blk", label: "BLK", worth: (x) => 4 * x.blk, raw: (x) => `${x.blk}` },
  { key: "fg3m", label: "3PM", worth: (x) => x.fg3m, raw: (x) => `${x.fg3m}` },
  { key: "shot", label: "Shooting", worth: (x) => 2 * x.fgm - x.fga + x.ftm - x.fta, raw: (x) => `${x.fgm}/${x.fga} FG, ${x.ftm}/${x.fta} FT` },
  { key: "tov", label: "TO", worth: (x) => -2 * x.tov, raw: (x) => `${x.tov}` },
];

interface Result {
  won: boolean;
  us: number;
  them: number;
}

/** Each game's final score, from the nights the slate already reads. */
function useResults(logs: GameLog[], team: string | null): Map<string, Result> {
  const dates = useMemo(() => [...new Set(logs.map((x) => x.date))], [logs]);
  const nights = useQueries({
    queries: dates.map((date) => ({
      queryKey: gamesKeys.onDate(date),
      queryFn: ({ signal }: { signal: AbortSignal }) => apiClient.getGamesOnDate(date, { signal }),
      staleTime: 1000 * 60 * 30,
      enabled: !!team,
    })),
  });
  const out = new Map<string, Result>();
  logs.forEach((log) => {
    const night = nights[dates.indexOf(log.date)]?.data as GamesOnDateData | null | undefined;
    const game = night?.games?.find((x) => (log.game_id && x.game_id === log.game_id) || ((x.home_team === team || x.away_team === team) && (x.home_team === log.opponent || x.away_team === log.opponent)));
    if (!game || game.home_score == null || game.away_score == null || game.status !== "final") return;
    const home = game.home_team === team;
    const us = home ? game.home_score : game.away_score;
    const them = home ? game.away_score : game.home_score;
    out.set(`${log.date}-${log.game_id}`, { won: us > them, us, them });
  });
  return out;
}

const keyOf = (x: GameLog) => `${x.date}-${x.game_id}`;
const where = (x: GameLog) => (x.home === false ? "@" : "vs");

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Glance(props: GlanceProps) {
  const { playerId, name, logs, seasonLine, window, today, team, status, next, rank, espnRank, owned, owned7d, settled, open, onAllNews } = props;

  // ---- the span: a start day from his first game to today, one day a step
  const first = logs[0].date;
  const total = Math.max(1, Math.round((dayMs(today) - dayMs(first)) / DAY) + 1);
  const idxOf = useCallback((d: string) => Math.max(0, Math.round((dayMs(d) - dayMs(first)) / DAY)), [first]);
  const startFor = (w: Window | "default"): number => {
    if (w === "season") return 0;
    if (w === "default") {
      const s14 = Math.max(0, total - DEFAULT_DAYS);
      const inIt = logs.filter((x) => idxOf(x.date) >= s14).length;
      // Two weeks, reaching back to his fifth-latest game when he played fewer than three in them.
      return inIt >= 3 ? s14 : idxOf(logs[Math.max(0, logs.length - 5)].date);
    }
    const k = windowGames(w) ?? logs.length;
    return idxOf(logs[Math.max(0, logs.length - k)].date);
  };
  const [start, setStart] = useState(() => startFor("default"));
  const lastWindow = useRef(window);
  useEffect(() => {
    if (lastWindow.current === window) return;
    lastWindow.current = window;
    setStart(startFor(window));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window]);

  const days = total - start;
  const games = useMemo(() => logs.filter((x) => idxOf(x.date) >= start), [logs, start, idxOf]); // oldest first
  const line = useMemo(() => averageLine(games), [games]);
  const results = useResults(logs.slice(-30), team);
  const [hover, setHover] = useState<string | null>(null);
  const shown = games.find((x) => keyOf(x) === hover) ?? games[games.length - 1] ?? null;
  const openGame = (x: GameLog) => open(gameFocus(x.date, x.game_id, x.home === false ? team ?? "" : x.opponent ?? "", x.home === false ? x.opponent ?? "" : team ?? ""));
  const fromText = monthDay(new Date(dayMs(first) + start * DAY).toISOString().slice(0, 10));

  // ---- news
  const news = usePlayerNewsQuery(playerId, settled);
  const stories = useMemo(() => newsStories(news.data?.items ?? [], playerId), [news.data, playerId]);
  const top = stories[0] ?? null;
  const tz = useViewerZone();
  const now = useMinute();

  const hurt = status?.status && !["ACTIVE", "HEALTHY", "AVAILABLE"].includes(status.status.toUpperCase());
  const pctPos = (i: number) => (total <= 1 ? 1 : i / (total - 1));

  return (
    <div className={g.wrap}>
      <section className={g.glance} aria-label="Summary">
        {/* ---------------------------------------------------------- news */}
        <div className={g.news}>
          <span className={g.newsTag}>Latest</span>
          {top ? (
            <>
              <span className={g.newsMeta}>
                {newsAge(top.at, now, tz).text}
                {kindLabel(top.kind) ? <span className={g.newsKind}>{kindLabel(top.kind)}</span> : null}
                <span>{top.sources.map((x) => x.label).join(" · ")}</span>
              </span>
              <span className={g.newsHead} title={top.body ?? undefined}>
                {top.headline}
              </span>
              <button type="button" className={g.newsAll} onClick={onAllNews}>
                All {stories.length} {stories.length === 1 ? "story" : "stories"}
                <ArrowDown size={12} aria-hidden />
              </button>
            </>
          ) : (
            <span className={g.newsMeta}>{news.isLoading || !settled ? "Reading his news…" : `Nothing about ${name ?? "him"} in the last 14 days.`}</span>
          )}
        </div>

        {/* ---------------------------------------------------------- rank + averages */}
        <div className={g.numbers}>
          <div className={g.rank}>
            <span className={g.key}>CV rank</span>
            <span className={g.rankBig}>{rank ? `#${rank.rank}` : "—"}</span>
            <span className={g.sub}>
              {rank ? (
                <>
                  1D <Moved v={rank.move_1d} /> · 7D <Moved v={rank.move_7d} />
                </>
              ) : (
                "not on the board"
              )}
              {espnRank != null ? ` · ESPN #${espnRank}` : ""}
            </span>
          </div>
          <div className={g.avgLead}>
            <span className={g.key}>FPTS / G</span>
            <span className={g.avgBig}>{fmtStat(line?.fpts)}</span>
            <span className={g.sub} data-sign={deltaSign(line && seasonLine ? line.fpts - seasonLine.fpts : null, "high") ?? undefined}>
              {line && seasonLine ? `${fmtDelta(line.fpts - seasonLine.fpts)} vs season` : " "}
            </span>
          </div>
          <div className={g.avgs}>
            {(
              [
                ["MIN", "min", "high"],
                ["PTS", "pts", "high"],
                ["REB", "reb", "high"],
                ["AST", "ast", "high"],
                ["STL", "stl", "high"],
                ["BLK", "blk", "high"],
                ["TO", "tov", "low"],
                ["3PM", "fg3m", "high"],
                ["FG%", "fgPct", "high"],
                ["FT%", "ftPct", "high"],
              ] as const
            ).map(([label, k, better]) => {
              const v = line?.[k] as number | null | undefined;
              const base = seasonLine?.[k] as number | null | undefined;
              const d = v != null && base != null ? v - base : null;
              return (
                <span key={k} className={g.avg}>
                  <span className={g.avgVal}>{fmtStat(v)}</span>
                  <span className={g.key}>{label}</span>
                  <span className={g.avgDelta} data-sign={deltaSign(d, better) ?? undefined}>
                    {d != null && Math.abs(d) >= 0.05 ? fmtDelta(d) : "·"}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        {/* ---------------------------------------------------------- the slider, on the border */}
        <div className={g.rule}>
          <span className={g.ruleTab}>
            Last <b>{days}</b> {days === 1 ? "day" : "days"} · <b>{games.length}</b> {games.length === 1 ? "game" : "games"}
          </span>
          <div className={g.track}>
            <span className={g.trackOn} style={{ left: `calc(8px + (100% - 16px) * ${pctPos(start)})` }} />
            {logs.map((x) => (
              <span key={keyOf(x)} className={g.tick} data-in={idxOf(x.date) >= start} style={{ left: `calc(8px + (100% - 16px) * ${pctPos(idxOf(x.date))})` }} />
            ))}
            <input
              type="range"
              className={g.range}
              min={0}
              max={total - 1}
              step={1}
              value={start}
              onChange={(e) => setStart(Number(e.target.value))}
              aria-label="How far back the summary looks"
              aria-valuetext={`Last ${days} days, ${games.length} games, from ${fromText}`}
            />
          </div>
          <span className={g.ruleEnd}>
            {fromText} – today
          </span>
        </div>

        {/* ---------------------------------------------------------- the games, twice */}
        <div className={g.boxes}>
          <div className={g.box}>
            <div className={g.boxHead}>
              <span className={g.key}>Fantasy points by stat</span>
              <span className={g.boxNote}>{games.length <= SPLIT_AT ? "each stat its own bar" : "stacked per game"}</span>
            </div>
            {games.length ? <Mesh games={games} mean={seasonLine?.fpts ?? null} hover={hover} setHover={setHover} onOpen={openGame} /> : <div className={g.empty}>No games in the last {days} days. Drag the line left for earlier ones.</div>}
            <ul className={g.legend} aria-label="Legend">
              {MESH.map((c, i) => (
                <li key={c.key}>
                  <i style={{ background: `var(--mesh-${i + 1})` }} />
                  {c.label}
                </li>
              ))}
            </ul>
            {shown ? (
              <div className={g.readout}>
                <span className={g.readWhen}>
                  {dow(shown.date)} {monthDay(shown.date)} {where(shown)} {shown.opponent}
                </span>
                <b>{shown.fpts.toFixed(1)}</b>
                <span>=</span>
                {MESH.map((c) => {
                  const v = c.worth(shown);
                  return (
                    <span key={c.key} className={g.readPart}>
                      {c.label} {v < 0 ? "−" : "+"}
                      {Math.abs(v)}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className={g.box}>
            <div className={g.boxHead}>
              <span className={g.key}>Box scores</span>
              <span className={g.boxNote}>newest first · click for the night</span>
            </div>
            <div className={g.tableWrap}>
              <table className={g.table}>
                <thead>
                  <tr>
                    <th className={g.text}>DATE</th>
                    <th className={g.text}>OPP</th>
                    <th>MIN</th>
                    <th>PTS</th>
                    <th>REB</th>
                    <th>AST</th>
                    <th>STL</th>
                    <th>BLK</th>
                    <th>TO</th>
                    <th>3PM</th>
                    <th>FG</th>
                    <th>FT</th>
                    <th>FPTS</th>
                  </tr>
                </thead>
                <tbody>
                  {[...games].reverse().map((x) => {
                    const r = results.get(keyOf(x));
                    return (
                      <tr key={keyOf(x)} data-on={hover === keyOf(x)} onMouseEnter={() => setHover(keyOf(x))} onMouseLeave={() => setHover(null)} onClick={() => openGame(x)}>
                        <td className={g.text}>{monthDay(x.date)}</td>
                        <td className={g.text}>
                          <span className={g.muted}>{where(x)}</span> {x.opponent}
                          {r ? (
                            <span className={g.res} data-won={r.won}>
                              {r.won ? "W" : "L"} {r.us}-{r.them}
                            </span>
                          ) : null}
                        </td>
                        <td>{x.min}</td>
                        <td>{x.pts}</td>
                        <td>{x.reb}</td>
                        <td>{x.ast}</td>
                        <td>{x.stl}</td>
                        <td>{x.blk}</td>
                        <td>{x.tov}</td>
                        <td>{x.fg3m}</td>
                        <td>
                          {x.fgm}/{x.fga}
                        </td>
                        <td>
                          {x.ftm}/{x.fta}
                        </td>
                        <td className={g.fpts}>{x.fpts.toFixed(1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ---------------------------------------------------------- under */}
        <footer className={g.foot}>
          <span className={g.footItem}>
            <span className={g.key}>Next</span>
            {next.length
              ? next.slice(0, 4).map((n) => (
                  <span key={n.date} className={g.footGame}>
                    {dow(n.date)} {n.home ? "vs" : "@"} <TeamLogo abbrev={n.opponent} size={14} /> {n.opponent}
                    {n.back_to_back ? <span className={g.b2b}>B2B</span> : null}
                  </span>
                ))
              : "no games ahead"}
          </span>
          <span className={g.footRight}>
            <span className={g.footItem}>
              <span className={g.key}>Owned</span>
              {owned != null ? fmtPct(owned) : "—"}
              {owned7d != null && Math.abs(owned7d) >= 0.05 ? (
                <span data-sign={owned7d > 0 ? "up" : "down"}>
                  {fmtDelta(owned7d)} 7d
                </span>
              ) : null}
            </span>
            <span className={g.footItem}>
              <span className={g.key}>Status</span>
              {hurt ? <StatusChip status={status} detail /> : "Healthy"}
            </span>
          </span>
        </footer>
      </section>
    </div>
  );
}

function Moved({ v }: { v: number | null }) {
  if (v == null) return <span>—</span>;
  if (v === 0) return <span>0</span>;
  return <span data-sign={v > 0 ? "up" : "down"}>{v > 0 ? `▲${v}` : `▼${-v}`}</span>;
}

// ---------------------------------------------------------------------------
// The mesh: each game's fantasy points split by the stat that earned them,
// stacked above the line (and the misses and turnovers below it); at five
// games or fewer each stat stands as its own bar.
// ---------------------------------------------------------------------------

function Mesh({ games, mean, hover, setHover, onOpen }: { games: GameLog[]; mean: number | null; hover: string | null; setHover: (k: string | null) => void; onOpen: (x: GameLog) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const split = games.length <= SPLIT_AT;
  const H = 232;
  const pad = { top: 12, right: 44, bottom: 22, left: 30 };
  const W = Math.max(200, width);
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const parts = games.map((x) => MESH.map((c) => c.worth(x)));
  let hi = 1;
  let lo = 0;
  parts.forEach((p) => {
    if (split) {
      p.forEach((v) => {
        hi = Math.max(hi, v);
        lo = Math.min(lo, v);
      });
    } else {
      hi = Math.max(hi, p.filter((v) => v > 0).reduce((a, b) => a + b, 0));
      lo = Math.min(lo, p.filter((v) => v < 0).reduce((a, b) => a + b, 0));
    }
  });
  if (!split && mean != null) hi = Math.max(hi, mean);
  const step = niceStep((hi - lo) / 4);
  hi = Math.ceil(hi / step) * step;
  lo = Math.floor(lo / step) * step;
  const y = (v: number) => pad.top + ((hi - v) / (hi - lo)) * plotH;
  const slot = plotW / games.length;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const label = (x: GameLog) => (split && slot >= 84 ? `${monthDay(x.date)} ${where(x) === "@" ? "@" : "v"}${x.opponent}` : monthDay(x.date));
  const labelEvery = Math.max(1, Math.ceil(((split && slot >= 84 ? 12 : 6) * 6.2 + 8) / slot));

  return (
    <div ref={ref} className={g.chartWrap}>
      {width ? (
        <svg className={g.chart} width={W} height={H} role="img" aria-label="Fantasy points by stat, per game" onMouseLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line className={v === 0 ? g.zero : g.grid} x1={pad.left} x2={W - pad.right} y1={y(v)} y2={y(v)} />
              <text className={g.axis} x={pad.left - 6} y={y(v) + 3.5} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {games.map((x, i) => {
            const k = keyOf(x);
            const cx = pad.left + slot * i + slot / 2;
            const dim = hover != null && hover !== k;
            const p = parts[i];
            const rects: React.ReactNode[] = [];
            if (split) {
              const n = MESH.length;
              const bw = Math.min(14, (slot * 0.84) / n - 2);
              const groupW = n * bw + (n - 1) * 2;
              p.forEach((v, j) => {
                if (v === 0) return;
                const x0 = cx - groupW / 2 + j * (bw + 2);
                const top = v > 0 ? y(v) : y(0);
                const h = Math.abs(y(v) - y(0));
                rects.push(<rect key={j} x={x0} y={top} width={bw} height={Math.max(1, h)} rx={2} style={{ fill: `var(--mesh-${j + 1})` }} />);
              });
            } else {
              const bw = Math.min(24, slot * 0.62);
              let up = 0;
              let down = 0;
              const order = [0, 1, 2, 3, 4, 5, 6, 7];
              order.forEach((j) => {
                const v = p[j];
                if (v === 0) return;
                const from = v > 0 ? up : down;
                const to = from + v;
                if (v > 0) up = to;
                else down = to;
                const a = y(Math.max(from, to));
                const b = y(Math.min(from, to));
                const h = b - a - 2;
                if (h <= 0) return;
                rects.push(<rect key={j} x={cx - bw / 2} y={a + 1} width={bw} height={h} rx={1.5} style={{ fill: `var(--mesh-${j + 1})` }} />);
              });
            }
            return (
              <g key={k} opacity={dim ? 0.35 : 1}>
                {rects}
                {i % labelEvery === (games.length - 1) % labelEvery ? (
                  <text className={g.axis} x={cx} y={H - 6} textAnchor="middle">
                    {label(x)}
                  </text>
                ) : null}
                <rect className={g.hit} x={pad.left + slot * i} y={pad.top} width={slot} height={plotH} onMouseEnter={() => setHover(k)} onClick={() => onOpen(x)} />
              </g>
            );
          })}
          {!split && mean != null ? (
            <g>
              <line className={g.mean} x1={pad.left} x2={W - pad.right} y1={y(mean)} y2={y(mean)} />
              <text className={g.axis} x={W - pad.right + 4} y={y(mean) + 3.5}>
                avg {mean.toFixed(1)}
              </text>
            </g>
          ) : null}
        </svg>
      ) : null}
    </div>
  );
}

function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
