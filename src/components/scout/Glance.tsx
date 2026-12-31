"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { usePlayerNewsQuery } from "@cv/core/hooks/usePlayerNews";
import { usePhone } from "@/hooks/usePhone";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { kindLabel, newsAge, newsStories } from "@cv/core/lib/player-news";
import { averageLine, dow, fmtDelta, fmtPct, fmtStat, gameFocus, monthDay, deltaSign, type Focus, type StatLine, type Window } from "@cv/core/lib/scout";
import { MESH, dayAt, dayAtX, dayIndex, gameResult, gamesIn, meshParts, meshRange, moveSpan, nearerHandle, niceStep, rangeOf, spanDays, spanOf, startFor, type DateSpan, type Handle, type Span } from "@cv/core/lib/scout-glance";
import type { ScheduleGame } from "@cv/core/types/games";
import type { GameLog, PlayerStatusData, PointWeights } from "@cv/core/types/player";
import { StatusChip } from "./blocks";
import g from "./glance.module.css";

// The player sheet's summary, laid out by James on 2026-12-06: the newest story,
// his rank and averages, a slider on the border for the span of days, then the games in
// that span twice: a chart of what each stat was worth, and their box scores.

export interface GlanceProps {
  playerId: number;
  name: string | null;
  logs: GameLog[];
  /** What one of each stat is worth, as sent with the games. */
  weights: PointWeights;
  seasonLine: StatLine | null;
  /** The page's window: changing it moves the slider to the same span. */
  window: Window;
  today: string;
  team: string | null;
  status: PlayerStatusData | null | undefined;
  next: ScheduleGame[];
  /** Whether `next` has been read: an empty list only means "no games ahead" once it is "ready". */
  nextState: "loading" | "error" | "ready";
  rank: { rank: number; move_1d: number | null; move_7d: number | null } | null;
  espnRank: number | null;
  owned: number | null;
  owned7d: number | null;
  settled: boolean;
  open: (focus: Focus) => void;
  onAllNews: () => void;
}

/** At or under this many games each stat gets its own bar. */
const SPLIT_AT = 5;
/** The slider handles' width in px; their centers run half of it in from each end of the track. */
const HANDLE = 16;
/** How far a finger moves before the track decides between a drag and a scroll. */
const TOUCH_SLOP = 6;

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
  const { playerId, name, logs, weights, seasonLine, window, today, team, status, next, nextState, rank, espnRank, owned, owned7d, settled, open, onAllNews } = props;

  // ---- the span: a first and a last day between his first game and today,
  // one day a step, each on its own handle. The page's window is a separate
  // control, but changing it moves the span to the same games, ending today
  // (James's rule); the slider never moves the page.
  const first = logs[0].date;
  const total = spanDays(first, today);
  const last = total - 1;
  // Kept as dates (see DateSpan): the sheet may swap in logs that start earlier.
  const [range, setRange] = useState<DateSpan>(() => ({ from: dayAt(first, startFor(logs, today, "default")), to: null }));
  const [lastWindow, setLastWindow] = useState(window);
  if (lastWindow !== window) {
    setLastWindow(window);
    setRange({ from: dayAt(first, startFor(logs, today, window)), to: null });
  }
  const span = spanOf(range, first, today);
  const setSpan = (next: Span) => setRange(rangeOf(next, first, today));
  const { start, end } = span;
  const toToday = end === last;

  const days = end - start + 1;
  const games = useMemo(() => gamesIn(logs, start, end), [logs, start, end]); // oldest first
  const line = useMemo(() => averageLine(games), [games]);
  const [hover, setHover] = useState<string | null>(null);
  const phone = usePhone();
  const shown = games.find((x) => keyOf(x) === hover) ?? games[games.length - 1] ?? null;
  const openGame = (x: GameLog) => open(gameFocus(x.date, x.game_id, x.home === false ? team ?? "" : x.opponent ?? "", x.home === false ? x.opponent ?? "" : team ?? ""));
  const fromText = monthDay(dayAt(first, start));
  const toText = toToday ? "today" : monthDay(dayAt(first, end));
  const rangeText = start === end ? (toToday ? "today" : fromText) : `${fromText} – ${toText}`;

  // ---- news
  const news = usePlayerNewsQuery(playerId, settled);
  const stories = useMemo(() => newsStories(news.data?.items ?? [], playerId), [news.data, playerId]);
  const top = stories[0] ?? null;
  const tz = useViewerZone();
  const now = useMinute();

  // "Healthy" only when the status says so; unknown (loading, failed, no record) shows a dash.
  const statusWord = status?.status?.toUpperCase() ?? null;
  const healthy = statusWord != null && ["ACTIVE", "HEALTHY", "AVAILABLE"].includes(statusWord);
  const pctPos = (i: number) => (total <= 1 ? 1 : i / (total - 1));
  const at = (i: number) => `calc(${HANDLE / 2}px + (100% - ${HANDLE}px) * ${pctPos(i)})`;

  // ---- dragging. The two range inputs carry the keyboard and screen readers;
  // the pointer works on the track, which hands each press to the nearer handle.
  const trackRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  // One drag at a time, bound to the pointer that started it. A mouse takes the
  // press at once; a finger or pen waits until it moves sideways (or lifts as a
  // tap), so scrolling the page over the track never moves a handle.
  const drag = useRef<{
    id: number;
    which: Handle | null;
    from: number;
    x0: number;
    y0: number;
    live: boolean;
  } | null>(null);
  const dayUnder = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect();
    return dayAtX(clientX - r.left, r.width, total, HANDLE / 2);
  };
  const take = (which: Handle, d: number) => {
    setSpan(moveSpan(span, which, d));
    // Arrow keys carry on from the handle just moved.
    const el = (which === "start" ? startRef : endRef).current;
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  };
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current || e.button !== 0) return;
    const d = dayUnder(e.clientX);
    const which = nearerHandle(span, d);
    const mouse = e.pointerType === "mouse";
    drag.current = { id: e.pointerId, which, from: d, x0: e.clientX, y0: e.clientY, live: mouse };
    if (!mouse) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (which) take(which, d);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || e.pointerId !== now.id) return;
    if (!now.live) {
      const dx = Math.abs(e.clientX - now.x0);
      const dy = Math.abs(e.clientY - now.y0);
      if (dx < TOUCH_SLOP && dy < TOUCH_SLOP) return;
      if (dy > dx) {
        drag.current = null; // a scroll, not a drag
        return;
      }
      now.live = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const d = dayUnder(e.clientX);
    if (!now.which) {
      // Both handles on one day: the first move says which one he meant.
      if (d === now.from) return;
      now.which = d < now.from ? "start" : "end";
    }
    take(now.which, d);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || e.pointerId !== now.id) return;
    // A finger lifted without moving is a tap: it jumps the nearer handle, as a click does.
    if (!now.live && now.which) take(now.which, now.from);
    drag.current = null;
  };
  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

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
            {toToday ? "Last " : ""}
            <b>{days}</b> {days === 1 ? "day" : "days"} · <b>{games.length}</b> {games.length === 1 ? "game" : "games"}
            {/* On a phone the dates beside the track are hidden, so a span that stops before today names them here. */}
            {toToday ? null : <span className={g.tabDates}> · {rangeText}</span>}
          </span>
          <div ref={trackRef} className={g.track} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
            <span className={g.trackOn} style={{ left: at(start), width: `calc((100% - ${HANDLE}px) * ${pctPos(end) - pctPos(start)})` }} />
            {logs.map((x) => {
              const i = dayIndex(first, x.date);
              return <span key={keyOf(x)} className={g.tick} data-in={i >= start && i <= end} style={{ left: at(i) }} />;
            })}
            <input
              ref={startRef}
              type="range"
              className={g.range}
              min={0}
              max={last}
              step={1}
              value={start}
              onChange={(e) => setSpan(moveSpan(span, "start", Number(e.target.value)))}
              aria-label="First day of the summary"
              aria-valuetext={`From ${fromText}: ${days} days, ${games.length} games`}
            />
            <input
              ref={endRef}
              type="range"
              className={g.range}
              min={0}
              max={last}
              step={1}
              value={end}
              onChange={(e) => setSpan(moveSpan(span, "end", Number(e.target.value)))}
              aria-label="Last day of the summary"
              aria-valuetext={`To ${toText}: ${days} days, ${games.length} games`}
            />
          </div>
          <span className={g.ruleEnd}>
            {rangeText}
          </span>
        </div>

        {/* ---------------------------------------------------------- the games, twice */}
        <div className={g.boxes}>
          <div className={g.box}>
            <div className={g.boxHead}>
              <span className={g.key}>Fantasy points by stat</span>
              <span className={g.boxNote}>{games.length <= SPLIT_AT ? "each stat its own bar" : "stacked per game"}</span>
            </div>
            {games.length ? <Mesh games={games} weights={weights} mean={seasonLine?.fpts ?? null} hover={hover} setHover={setHover} onOpen={openGame} /> : <div className={g.empty}>No games in {toToday ? `the last ${days} ${days === 1 ? "day" : "days"}` : days === 1 ? "that day" : "those days"}. Widen the span for more.</div>}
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
                {meshParts(shown, weights).map((v, i) => {
                  const c = MESH[i];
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
                    {phone ? null : <th className={g.text}>OPP</th>}
                    <th>MIN</th>
                    <th>PTS</th>
                    <th>REB</th>
                    <th>AST</th>
                    <th>STL</th>
                    <th>BLK</th>
                    <th>TO</th>
                    <th>3PM</th>
                    <th>
                      FG
                      {phone ? <span className={g.under}>FT</span> : null}
                    </th>
                    {phone ? null : <th>FT</th>}
                    <th>FPTS</th>
                  </tr>
                </thead>
                <tbody>
                  {[...games].reverse().map((x) => {
                    const r = gameResult(x);
                    const opponent = (
                      <>
                        <span className={g.muted}>{where(x)}</span> {x.opponent}
                      </>
                    );
                    const result = r ? (
                      <span className={g.res} data-won={r.won}>
                        {r.won ? "W" : "L"}
                        {phone ? null : ` ${r.us}-${r.them}`}
                      </span>
                    ) : null;
                    const free = `${x.ftm}/${x.fta}`;
                    return (
                      <tr key={keyOf(x)} data-on={hover === keyOf(x)} onMouseEnter={() => setHover(keyOf(x))} onMouseLeave={() => setHover(null)} onClick={() => openGame(x)}>
                        <td className={g.text}>
                          {/* The row opens the night on a click; this button is the same action for the keyboard. */}
                          <button type="button" className={g.rowOpen} aria-label={`Open ${monthDay(x.date)} ${where(x)} ${x.opponent ?? ""}`.trim()} onClick={(e) => { e.stopPropagation(); openGame(x); }} onFocus={() => setHover(keyOf(x))} onBlur={() => setHover(null)}>
                            {monthDay(x.date)}
                          </button>
                          {phone ? (
                            <>
                              {result}
                              <span className={g.under}>{opponent}</span>
                            </>
                          ) : null}
                        </td>
                        {phone ? null : (
                          <td className={g.text}>
                            {opponent}
                            {result}
                          </td>
                        )}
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
                          {phone ? <span className={g.under}>{free}</span> : null}
                        </td>
                        {phone ? null : <td>{free}</td>}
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
                  <button
                    type="button"
                    key={n.date}
                    className={g.footGame}
                    onClick={() => open(gameFocus(n.date, null, n.home ? n.opponent : team ?? "", n.home ? team ?? "" : n.opponent))}
                    title={n.opponent_def_rating != null ? `${n.opponent} defensive rating ${n.opponent_def_rating.toFixed(1)}` : undefined}
                  >
                    {dow(n.date)} {n.home ? "vs" : "@"} <TeamLogo abbrev={n.opponent} size={14} /> {n.opponent}
                    {n.back_to_back ? <span className={g.b2b}>B2B</span> : null}
                  </button>
                ))
              : !team
                ? "no team"
                : nextState === "loading"
                  ? "…"
                  : nextState === "error"
                    ? "schedule unavailable"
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
              {statusWord == null ? "—" : healthy ? "Healthy" : <StatusChip status={status} detail />}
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

function Mesh({ games, weights, mean, hover, setHover, onOpen }: { games: GameLog[]; weights: PointWeights; mean: number | null; hover: string | null; setHover: (k: string | null) => void; onOpen: (x: GameLog) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const split = games.length <= SPLIT_AT;
  const H = 232;
  const pad = { top: 12, right: 44, bottom: 22, left: 30 };
  const W = Math.max(200, width);
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const parts = games.map((x) => meshParts(x, weights));
  const range = meshRange(parts, split, mean);
  const step = niceStep((range.hi - range.lo) / 4);
  const hi = Math.ceil(range.hi / step) * step;
  const lo = Math.floor(range.lo / step) * step;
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
              p.forEach((v, j) => {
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
