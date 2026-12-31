"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { BarChart3, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink } from "@/components/desk/PlayerLink";
import dk from "@/components/desk/desk.module.css";
import { DEFAULT_FILTERS, byStat, isInjured, joinBreakouts, marketCols, matchesFilters, positionLabel, seasonOf, type BreakoutRow, type MarketCol, type MarketFilters } from "@cv/core/lib/market";
import { fmtStat } from "@cv/core/lib/scout";
import { windowGames, type StatWindow } from "@cv/core/lib/statWindow";
import type { Pick } from "@cv/core/lib/week-desk";
import type { Gain, LineupMode, MarketAnswer, MarketRow, StripState, WeekAdd, WeekDay } from "@cv/core/types/week-desk";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { PositionFilter } from "@cv/core/types/draft";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { monthDay, pts, signed } from "@cv/core/desks/week/format";
import type { MarketStats } from "@/components/week/usePlayerLines";
import { useStatWindow } from "@cv/core/desks/week/useStatWindow";
import type { MarketFailed } from "@cv/core/desks/week/useWeekDesk";
import { WindowPicker } from "./WindowPicker";
import s from "./week.module.css";

export type MarketMode = "week" | "day" | "breakouts";
/** A pick off the list: when it is made is the desk's to say. */
export type MarketPick = Omit<Pick, "from">;

const MODES: Array<{ id: MarketMode; label: string; title: string }> = [
  { id: "week", label: "WEEK", title: "Held for the rest of the week: every remaining game counts" },
  { id: "day", label: "ONE DAY", title: "A pickup for one day's games" },
  { id: "breakouts", label: "BREAKOUTS", title: "A starter is out and his minutes go to someone" },
];
const POSITIONS: PositionFilter[] = ["all", "PG", "SG", "SF", "PF", "C"];

interface MarketProps {
  days: WeekDay[];
  todayIndex: number | null;
  /** The first day an add made now counts (today's first tip has passed), or null. */
  addFrom: number | null;
  /** The grid's lineup view, which every gain here is measured in. */
  lineupMode: LineupMode;
  mode: MarketMode;
  onMode: (mode: MarketMode) => void;
  /** The one-day mode's day (today or later), or null when no day of the week is left (the last day's games have started). */
  day: number | null;
  onDay: (day: number) => void;
  /** The list as ranked for the week (or the day), best first; null until it is in. */
  answer: MarketAnswer | null;
  /** The free agents the answer names. */
  pool: StreamerPlayer[];
  /** Their averages over the window picked: what each row shows and the list can be sorted by. */
  stats: MarketStats;
  /** Category leagues: fantasy points aren't the measure, so the stats leave them out. */
  categories: boolean;
  loading: boolean;
  failed: MarketFailed | null;
  breakouts: BreakoutCandidateResp[];
  breakoutsLoading: boolean;
  /** Everyone the picked free agent could replace, in the order to offer them; null until they are in. */
  offers: MarketAnswer | null;
  offersFailed: MarketFailed | null;
  nameOf: (id: number) => string;
  /** A roster player's projected points per game. */
  avgOf: (id: number) => number | null;
  /** A roster player's rest-of-season price (what giving him up costs), when the live projection has one. */
  seasonOf: (id: number) => number | null;
  pinned: WeekAdd | null;
  /** Why the pinned add can't be sent, if it can't. */
  pinnedBlocked: string | null;
  /** The player whose stats are open beside the market (any player, by ESPN id), if any. */
  statsId: number | null;
  /** The open stats are a free agent's: they follow the list's focus. */
  statsFollow: boolean;
  /** Open a free agent's stats, or close them (null). */
  onStats: (fa: StreamerPlayer | null) => void;
  /** Free agents already scheduled to be picked up, and the day each is for ("Thu"). */
  scheduled: ReadonlyMap<number, string>;
  onHover: (pick: MarketPick | null) => void;
  onPin: (pick: MarketPick | null) => void;
  onClose: () => void;
  /**
   * Drawn in place under its own row (a phone's daily lineups) rather than as a
   * pane at the edge: that row is its head, saying what is here and closing it.
   */
  inline?: boolean;
}

/** What the market holds, in words: its head's line, and a phone's market row. */
export function marketSummary({ mode, found, breakouts, room }: { mode: MarketMode; found: number; breakouts: BreakoutCandidateResp[]; room: number }): string {
  return (
    (mode === "breakouts" ? `${breakouts.length} candidates` : `${found} free agents`) +
    (room > 0 ? ` · ${room} open roster spot${room === 1 ? "" : "s"}` : "")
  );
}

interface Ranked {
  fa: StreamerPlayer;
  row: MarketRow;
}

const NO_OPEN: number[] = [];

/** The stat line's columns, by how wide each one's numbers run: "10", "34", "39.4", "6.8". */
const lineColumns = (cols: readonly MarketCol[]) =>
  cols.map((c) => (c.key === "gp" ? "20px" : `minmax(0, ${c.digits === 0 ? 0.9 : c.key === "fpts" || c.key === "pts" ? 1.2 : 1}fr)`)).join(" ");

/** The window in words, for one player ("his last 10 games") or for all of them. */
function windowWords(window: StatWindow, whose: "his" | "each player's"): string {
  const n = windowGames(window);
  return n == null ? "this season" : `${whose} last ${n === 1 ? "game" : `${n} games`}`;
}

export function MarketPane(props: MarketProps) {
  const { days, todayIndex, answer, mode, onMode, day, onDay, pool, stats, categories, pinned, onHover, onClose, inline = false } = props;
  const window = useStatWindow((st) => st.window);
  const [filters, setFilters] = useState<MarketFilters>(DEFAULT_FILTERS);
  const set = (patch: Partial<MarketFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const target = mode === "day" ? day : null;
  const open = answer?.open ?? NO_OPEN;
  const ranked = useMemo<Ranked[]>(() => {
    const byId = new Map(pool.map((fa) => [fa.player_id, fa]));
    return (answer?.rows ?? []).flatMap((row) => {
      const fa = byId.get(row.player);
      return fa ? [{ fa, row }] : [];
    });
  }, [answer, pool]);
  const rowById = useMemo(() => new Map(ranked.map((r) => [r.fa.player_id, r.row])), [ranked]);

  // The stat the list is in order of; null is the order it came in, by what each adds.
  const cols = marketCols(categories);
  const [sortKey, setSortKey] = useState<MarketCol["key"] | null>(null);
  const sort = mode === "breakouts" ? null : cols.find((c) => c.key === sortKey) ?? null;
  const list = useRef<HTMLDivElement>(null);
  const sortBy = (key: MarketCol["key"] | null) => {
    setSortKey(key);
    // A new order is read from its best.
    list.current?.scrollTo({ top: 0 });
  };
  const { lines } = stats;
  const visible = useMemo(() => {
    if (mode === "breakouts") return [];
    const found = ranked.filter((r) => matchesFilters(r.fa, filters));
    return sort ? byStat(found, lines, sort) : found;
  }, [mode, ranked, filters, sort, lines]);
  const breakoutRows = useMemo(() => (mode === "breakouts" ? joinBreakouts(props.breakouts, pool) : []), [mode, props.breakouts, pool]);
  const loading = props.loading || (mode === "breakouts" && props.breakoutsLoading);
  const remaining = days.filter((d) => d.kind !== "past");
  const dayInfo = day != null ? days[day] : undefined;

  return (
    <motion.aside
      className={inline ? `${s.market} ${s.marketInline}` : s.market}
      style={{ "--line-cols": lineColumns(cols) } as React.CSSProperties}
      data-market
      aria-label="Market"
      // In place it opens with its row's drawer, which moves it already.
      initial={inline ? false : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      onMouseLeave={() => onHover(null)}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const typing = (e.target as HTMLElement).closest("input");
        if (e.key === "Escape" || (e.key === "p" && !typing)) {
          e.preventDefault();
          onClose();
          return;
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        // Up and down walk the list; the focused row previews in the grid.
        const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-fa-row]")];
        const at = rows.indexOf(document.activeElement as HTMLButtonElement);
        const next = rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) {
          e.preventDefault();
          next.focus();
          next.scrollIntoView({ block: "nearest" });
        }
      }}
    >
      {inline ? null : (
        <div className={s.marketHead}>
          <span className={dk.label} style={{ color: "var(--text)" }}>
            Market
          </span>
          <span className={dk.sub}>{answer ? marketSummary({ mode, found: pool.length, breakouts: props.breakouts, room: answer.room }) : ""}</span>
          <span className={dk.spacer} />
          <span className={dk.kbd}>P</span>
          <button type="button" className={dk.iconBtn} onClick={onClose} aria-label="Close the market" title="Close (P)">
            <X size={14} />
          </button>
        </div>
      )}

      <div className={s.marketBar}>
        <div className={dk.rail} role="radiogroup" aria-label="Market mode">
          {MODES.map((m) => {
            const on = mode === m.id;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => onMode(m.id)} title={m.title}>
                {on ? <motion.span layoutId="market-mode" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                <span className={dk.segLabel}>{m.label}</span>
              </button>
            );
          })}
        </div>
        {mode === "day" && day != null && dayInfo ? (
          <span className={s.marketDay}>
            <button type="button" className={dk.iconBtn} disabled={!remaining.length || day <= Math.max(remaining[0].index, props.addFrom ?? 0)} onClick={() => onDay(day - 1)} aria-label="Previous day">
              <ChevronLeft size={14} />
            </button>
            <span className={s.marketDayLabel}>
              {dayInfo.dow} {monthDay(dayInfo.date)}
            </span>
            <button type="button" className={dk.iconBtn} disabled={day >= days.length - 1} onClick={() => onDay(day + 1)} aria-label="Next day">
              <ChevronRight size={14} />
            </button>
          </span>
        ) : null}
      </div>

      <div className={s.marketFilters}>
        {mode !== "breakouts" ? (
          <label className={s.marketSearch}>
            <Search size={13} className={s.marketSearchIcon} />
            <input value={filters.query} onChange={(e) => set({ query: e.target.value })} placeholder="Name or team" spellCheck={false} aria-label="Search free agents" />
          </label>
        ) : null}
        <WindowPicker />
        {mode !== "breakouts" ? (
          <>
            <div className={`${dk.rail} ${s.marketPos}`} role="radiogroup" aria-label="Position">
              {POSITIONS.map((p) => {
                const on = filters.position === p;
                return (
                  <button key={p} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => set({ position: p })}>
                    {on ? <motion.span layoutId="market-pos" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                    <span className={dk.segLabel}>{p === "all" ? "ALL" : p}</span>
                  </button>
                );
              })}
            </div>
            <span className={s.marketToggles}>
              <Toggle on={filters.b2bOnly} onClick={() => set({ b2bOnly: !filters.b2bOnly })} title="Only teams with a back-to-back left">
                B2B
              </Toggle>
              <Toggle on={filters.hideInjured} onClick={() => set({ hideInjured: !filters.hideInjured })} title="Hide anyone with an injury tag">
                Healthy
              </Toggle>
              <Toggle on={filters.hideWaivers} onClick={() => set({ hideWaivers: !filters.hideWaivers })} title="Hide players still on waivers">
                No waivers
              </Toggle>
            </span>
          </>
        ) : null}
      </div>

      {props.addFrom != null ? (
        <div className={s.marketNote}>
          Today&apos;s games have started, so an add counts from{" "}
          {days[props.addFrom] ? `${days[props.addFrom].dow} ${monthDay(days[props.addFrom].date)}` : "next week"}.
        </div>
      ) : null}
      {stats.season && days[0] && stats.season !== seasonOf(days[0].date) ? (
        <div className={s.marketNote}>Stats are from {stats.season} until this season&apos;s first game.</div>
      ) : null}
      {stats.failed ? (
        <div className={s.marketNote} role="alert">
          {stats.failed.why}{" "}
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={stats.failed.again} style={{ marginLeft: 6 }}>
            Try again
          </button>
        </div>
      ) : null}
      <div className={`${s.marketRow} ${s.marketColHead}`}>
        <span />
        <span
          className={dk.label}
          title={
            props.lineupMode === "best"
              ? "Measured with the best lineup each day"
              : "Measured against your lineup as set on ESPN, the add seated where he helps most. Switch the lineup to Best (L) to judge with ideal lineups"
          }
        >
          {mode === "breakouts" ? "Beneficiary" : sort ? `By ${sort.name}` : target != null ? `Best for ${days[target]?.dow ?? ""}` : mode === "day" ? "Best for one day" : "Best for your week"}
          <span className={dk.sub} style={{ display: "block", textTransform: "none", letterSpacing: 0, marginTop: 2 }}>
            {sort ? windowWords(window, "each player's") : `vs ${props.lineupMode === "best" ? "best lineups" : "lineups as set"}`}
          </span>
        </span>
        <span className={s.strip} title="Your open spots each day: where a game counts without benching anyone">
          {days.map((d) => (
            <span key={d.index} className={s.stripHead} data-today={d.index === todayIndex} data-target={d.index === target}>
              <span>{d.dow[0]}</span>
              <span className={s.stripOpen} data-open={(open[d.index] ?? 0) > 0}>
                {d.kind === "past" ? "·" : open[d.index] ?? 0}
              </span>
            </span>
          ))}
        </span>
        {mode === "breakouts" ? (
          <span className={dk.label} style={{ textAlign: "right" }}>
            Week
          </span>
        ) : (
          <button
            type="button"
            className={`${dk.label} ${s.marketSort}`}
            aria-pressed={!sort}
            onClick={() => sortBy(null)}
            title={sort ? `Back to the order by what each adds to your ${mode}` : `In order of what each adds to your ${mode}`}
          >
            {mode === "day" ? "Day" : "Week"}
          </button>
        )}
        <span className={s.marketLine} role="group" aria-label={`Stats, ${windowWords(window, "each player's")}`}>
          {cols.map((c) =>
            mode === "breakouts" ? (
              <span key={c.key} className={dk.label}>
                {c.label}
              </span>
            ) : (
              <button
                key={c.key}
                type="button"
                className={`${dk.label} ${s.marketSort}`}
                aria-pressed={c === sort}
                aria-label={`Sort by ${c.name}`}
                onClick={() => sortBy(c === sort ? null : c.key)}
                title={`Sort by ${c.name}${c.better === "low" ? ", fewest first" : ""}: ${windowWords(window, "each player's")}`}
              >
                {c.label}
              </button>
            )
          )}
        </span>
      </div>

      <div
        ref={list}
        className={s.marketList}
        role="list"
        // In place, a press keeps the focus where it is: focusing a row scrolls it into view first,
        // and the release then lands on the row that moved under the finger.
        onMouseDown={inline ? (e) => e.preventDefault() : undefined}
      >
        {loading && (mode === "breakouts" ? breakoutRows.length === 0 : ranked.length === 0) ? (
          Array.from({ length: 8 }, (_, i) => (
            <div key={i} className={s.marketRow} style={{ opacity: 1 - i * 0.1 }}>
              <span className={dk.skel} style={{ width: 30, height: 30, borderRadius: 15 }} />
              <span className={dk.skel} />
              <span className={dk.skel} />
              <span className={dk.skel} />
            </div>
          ))
        ) : props.failed ? (
          <Failed {...props.failed} />
        ) : mode === "breakouts" ? (
          breakoutRows.length === 0 ? (
            <Empty text="No breakout candidates right now." />
          ) : (
            breakoutRows.map((b) => (
              <BreakoutItem key={b.candidate.beneficiary.player_id} breakout={b} row={b.fa ? rowById.get(b.fa.player_id) : undefined} cols={cols} window={window} {...props} />
            ))
          )
        ) : visible.length === 0 ? (
          <Empty
            text={
              ranked.length
                ? "Nobody matches these filters."
                : mode === "day"
                  ? day == null
                    ? "No day left this week to pick up for."
                    : "No free agent plays that day."
                  : "No free agents to show."
            }
          />
        ) : (
          visible.map((r) => <FaItem key={r.fa.player_id} fa={r.fa} row={r.row} target={target} selected={pinned?.player === r.fa.player_id} cols={cols} sort={sort} window={window} {...props} />)
        )}
      </div>
    </motion.aside>
  );
}

function Toggle({ on, onClick, title, children }: { on: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button type="button" className={`${dk.btn} ${dk.btnSmall} ${on ? dk.toggleOn : ""}`} aria-pressed={on} onClick={onClick} title={title}>
      {children}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <div className={s.marketEmpty}>{text}</div>;
}

function Failed({ why, again }: MarketFailed) {
  return (
    <div className={s.marketEmpty} role="alert">
      {why}{" "}
      <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={again} style={{ marginLeft: 6 }}>
        Try again
      </button>
    </div>
  );
}

function Strip({ states }: { states: StripState[] }) {
  return (
    <span className={s.strip} aria-hidden>
      {states.map((st, i) => (
        <span key={i} className={s.stripCell} data-state={st} />
      ))}
    </span>
  );
}

/** One free agent's averages over the window, under the headings they sort by. */
function StatLine({ fa, stats, cols, sort, window }: ItemProps) {
  const line = fa.nba_player_id != null ? stats.lines.get(fa.nba_player_id) : undefined;
  return (
    // His numbers in full, read out, are the stats button's to give.
    <span className={s.marketLine} data-stale={stats.stale || undefined} title={line ? `A game, ${windowWords(window, "his")}` : undefined} aria-hidden>
      {line ? (
        cols.map((c) => (
          <span key={c.key} data-on={c === sort || undefined}>
            {fmtStat(line[c.key], c.digits)}
          </span>
        ))
      ) : (
        <span className={s.marketNoLine}>{stats.season ? `No games in ${stats.season}` : ""}</span>
      )}
    </span>
  );
}

/** What a move does: to the day asked for, or to the week. */
const gainFor = (g: Gain, day: number | null) => (day != null ? g.byDay[day] ?? 0 : g.week);

/** How a row's stats are shown: which, over what games, and the one the list is in order of. */
interface StatShow {
  cols: readonly MarketCol[];
  window: StatWindow;
  sort: MarketCol | null;
}

interface ItemProps extends MarketProps, StatShow {
  fa: StreamerPlayer;
  row: MarketRow;
  target: number | null;
  selected: boolean;
}

function FaItem(props: ItemProps) {
  const { fa, row, target, selected, onHover, onPin, statsId, statsFollow, onStats } = props;
  // `worth` is the price his gain is built on: the day's expected points, or those of the games an
  // add made now still reaches, when the live projection has them; his recent average when it does not.
  const { best, worth } = row;
  const statsOpen = statsId === fa.player_id;
  const gain = best ? gainFor(best, target) : null;
  const injured = isInjured(fa);
  return (
    <div className={s.marketItem} data-selected={selected} role="listitem">
      <button
        type="button"
        className={s.marketRow}
        data-fa-row
        // A hover previews this row only while the pointer (or focus) is on it, and never
        // over the picked free agent: his preview is the pinned one, with the drop chosen below.
        onMouseEnter={() => best && !selected && onHover({ player: fa.player_id, drop: best.drop })}
        onMouseLeave={() => onHover(null)}
        onFocus={() => {
          if (best && !selected) onHover({ player: fa.player_id, drop: best.drop });
          // A free agent's stats walk the list with the focus.
          if (statsFollow && !statsOpen) onStats(fa);
        }}
        onBlur={() => onHover(null)}
        onKeyDown={(e) => {
          if (e.key !== "i" || e.metaKey || e.ctrlKey || e.altKey) return;
          e.preventDefault();
          onStats(statsOpen ? null : fa);
        }}
        onClick={() => onPin(selected ? null : best ? { player: fa.player_id, drop: best.drop } : null)}
        title={selected ? "Stop previewing" : "Preview him in the grid"}
      >
        <Headshot nbaId={fa.nba_player_id ?? null} name={fa.name} size={30} />
        <span className={s.marketWho}>
          <span className={s.marketName}>{fa.name}</span>
          <span className={s.marketMeta}>
            <span title={worth.live ? (target != null ? "Expected points that day: his role and his chance of playing counted" : "Expected points a game over his games left this week: his role and his chance of playing counted") : "Points a game: his recent average"}>
              {fa.team} · {positionLabel(fa)} · {pts(worth.value)}
              {worth.live ? " exp" : "/g"}
            </span>
            {fa.has_b2b ? <span className={s.marketTag}>B2B</span> : null}
            {fa.acquisition_status === "waivers" ? (
              <span className={`${s.marketTag} ${s.marketTagWarn}`} title={fa.waivers_until ? `Clears waivers ${fa.waivers_until}` : "On waivers"}>
                WAIVERS{fa.waivers_until ? ` ${monthDay(fa.waivers_until)}` : ""}
              </span>
            ) : null}
            {injured ? <span className={`${s.marketTag} ${s.marketTagWarn}`}>{(fa.injury_status ?? "INJ").replace("DAY_TO_DAY", "DTD")}</span> : null}
            {props.scheduled.has(fa.player_id) ? (
              <span className={`${s.marketTag} ${s.marketTagPv}`} title="A pickup of him is already scheduled">
                {props.scheduled.get(fa.player_id)!.toUpperCase()}
              </span>
            ) : null}
          </span>
        </span>
        <Strip states={row.strip} />
        <span className={s.marketGain} data-sign={gain == null ? "none" : gain > 0.05 ? "up" : gain < -0.05 ? "down" : "flat"}>
          {gain == null ? "—" : signed(gain)}
        </span>
        <StatLine {...props} />
      </button>
      <button
        type="button"
        className={`${dk.iconBtn} ${s.marketStats}`}
        aria-label={`${fa.name}'s stats`}
        aria-pressed={statsOpen}
        title="Stats (I)"
        onClick={() => onStats(statsOpen ? null : fa)}
      >
        <BarChart3 size={13} />
      </button>
      {selected ? <DropOptions {...props} /> : null}
    </div>
  );
}

/** The selected free agent: everyone he could replace, in the server's order, and the add. */
function DropOptions({ fa, target, days, offers, offersFailed, nameOf, avgOf, seasonOf, pinned, pinnedBlocked, onHover, onPin }: ItemProps) {
  const pick = pinned && pinned.player === fa.player_id ? pinned : null;
  const day = pick?.from != null ? days[pick.from] : null;
  if (!offers) {
    return (
      <div className={s.marketDetail}>
        <span className={dk.label}>Make room</span>
        {offersFailed ? <Failed {...offersFailed} /> : null}
      </div>
    );
  }
  return (
    <div className={s.marketDetail}>
      <span className={dk.label}>
        {day ? `Make room from ${day.dow}` : "Make room"} · {offers.priced ? "least to lose the rest of the season" : "your weakest players"}
      </span>
      <div className={s.marketOptions}>
        {offers.drops.map((o) => {
          const on = pick != null && pick.drop === o.drop;
          const value = gainFor(o, target);
          const season = o.drop == null ? null : seasonOf(o.drop);
          return (
            <button key={o.drop ?? "open"} type="button" className={s.marketOption} aria-pressed={on} onClick={() => {
                onHover(null);
                onPin({ player: fa.player_id, drop: o.drop });
              }}>
              <span className={s.marketOptionName}>{o.drop == null ? "Open roster spot" : nameOf(o.drop)}</span>
              <span
                className={dk.sub}
                title={season != null ? "Expected points a game over the rest of the season, the games he is expected to miss counted" : undefined}
              >
                {o.drop == null ? "" : season != null ? `${pts(season)} ROS` : `${pts(avgOf(o.drop))}/g`}
                {target != null ? ` · ${signed(o.week)} wk` : ""}
              </span>
              <span className={s.marketGain} data-sign={value > 0.05 ? "up" : value < -0.05 ? "down" : "flat"}>
                {signed(value)}
              </span>
            </button>
          );
        })}
      </div>
      {pick && pinnedBlocked ? (
        <div className={s.marketActs}>
          <span className={s.marketBlocked}>{pinnedBlocked}</span>
        </div>
      ) : null}
    </div>
  );
}

function BreakoutItem({ breakout, row, ...props }: MarketProps & Omit<StatShow, "sort"> & { breakout: BreakoutRow; row: MarketRow | undefined }) {
  const { candidate, fa } = breakout;
  const inj = candidate.injured_player;
  const sig = candidate.signals;
  const back = inj.expected_return ? `back ${monthDay(inj.expected_return)}` : "no return date";
  return (
    <div className={s.breakout} data-available={!!(fa && row)}>
      <div className={s.breakoutWhy}>
        <span className={`${s.marketTag} ${s.marketTagDown}`}>{inj.status}</span>
        <span>
          {inj.name} · {inj.avg_min.toFixed(0)} min · {back}
        </span>
      </div>
      {fa && row ? (
        <FaItem fa={fa} row={row} target={null} sort={null} selected={props.pinned?.player === fa.player_id} {...props} />
      ) : (
        <div className={`${s.marketRow} ${s.marketRowStatic}`}>
          <Headshot nbaId={candidate.beneficiary.nba_player_id ?? null} name={candidate.beneficiary.name} size={30} />
          <span className={s.marketWho}>
            {/* Not a free agent here, so the desk's pane has nothing on him: his sheet on Scout */}
            <PlayerLink nbaId={candidate.beneficiary.nba_player_id} className={s.marketName}>
              {candidate.beneficiary.name}
            </PlayerLink>
            <span className={s.marketMeta}>
              {candidate.beneficiary.team} · {candidate.beneficiary.position}
            </span>
            <span className={s.marketDrop} title="Rostered in your league, or beyond the free agents searched">Not on your market</span>
          </span>
          <span />
          <span />
        </div>
      )}
      <div className={s.breakoutSignals}>
        #{sig.depth_rank} on the depth chart · +{sig.projected_min_boost.toFixed(1)} min
        {sig.opp_fpts_avg != null ? ` · ${sig.opp_fpts_avg.toFixed(1)} FP/g in ${sig.opp_game_count} games without him` : ""}
      </div>
    </div>
  );
}
