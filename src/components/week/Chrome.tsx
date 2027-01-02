"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { QueryKey } from "@tanstack/react-query";
import { Credit } from "@/components/desk/Credit";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import { motion } from "motion/react";
import { AlertTriangle, ArrowLeft, ChevronDown, Flame, SlidersHorizontal, Store } from "lucide-react";
import type { Reread } from "@/components/desk/RefreshButton";
import { TeamSwitch } from "@/components/desk/TeamSwitch";
import { AutopilotMark } from "@/components/desk/AutopilotMark";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import type { LineupMode, MatchupAdds, Race, WeekDay, WeekGrid } from "@cv/core/types/week-desk";
import type { Coverage, SportKey } from "@cv/core/lib/sports";
import { formatRelativeTime } from "@cv/core/lib/relative-time";
import { useDataUpdatedAt } from "@cv/core/hooks/useDataUpdatedAt";
import { addsSummary } from "@cv/core/lib/matchup-adds";
import { weekResult, type WeekKind } from "@cv/core/lib/season-weeks";
import { ADJUSTED } from "@cv/core/lib/week-grid";
import type { WeekFinal } from "@cv/core/types/matchup";
import type { BarNotice, TeamOption } from "./WeekPage";
import { gainText, scoreAtEnd, scoreNote, scoreNow, type CategoryScore } from "@cv/core/desks/week/categories";
import { quotasOf, weekScopeTitle, type Quota } from "@cv/core/desks/week/say";
import { marginText, periodRange, pts, signed } from "@cv/core/desks/week/format";
import { WeekPicker, type WeekLabel, type WeekPickerModel } from "./WeekPicker";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

// ---------------------------------------------------------------------------
// Bar
// ---------------------------------------------------------------------------

interface BarProps {
  teams: TeamOption[];
  teamId: number | null;
  onTeam: (id: number) => void;
  /** Opens the add-team flow here; without it the switcher only links to the Account desk. */
  onAdd?: () => void;
  /** Something the team's account needs before its week can be read. */
  notice: BarNotice | null;
  /** Dime Autopilot is running this team: the bar carries its mark. */
  autopilot?: boolean;
  /** The week on screen; null before it is read. */
  week: WeekLabel | null;
  /** The week picker (ESPN teams): the label becomes its button. Without it the label is plain. */
  weeks: WeekPickerModel | null;
  liveGames: number;
  /** The sport whose made-up week is shown, which the desks' links keep; null for a team's own. */
  demo: SportKey | null;
  /** Null: nothing on screen that could have moved. */
  onRefresh: Reread | null;
  container: HTMLElement | null;
}

export function Bar({ teams, teamId, onTeam, onAdd, notice, autopilot = false, week, weeks, liveGames, demo, onRefresh, container }: BarProps) {
  return (
    <DeskBar
      desk="week"
      demo={demo}
      onRefresh={onRefresh ?? undefined}
      right={
        <>
          {notice ? (
            <button type="button" className={`${dk.badge} ${dk.badgeWarn}`} onClick={notice.onAction} title={notice.text}>
              <AlertTriangle size={11} /> {notice.text} · {notice.action}
            </button>
          ) : null}
          {liveGames > 0 ? (
            <span className={dk.badge}>
              <span className={dk.liveDot} />
              {liveGames} live
            </span>
          ) : null}
          {autopilot ? <AutopilotMark team={teams.find((t) => t.id === teamId)?.name} teamId={teamId} demo={!!demo} /> : null}
        </>
      }
    >
      <TeamSwitch teams={teams} teamId={teamId} onTeam={onTeam} onAdd={onAdd} demo={!!demo} container={container} />
      {weeks ? (
        <WeekPicker label={week} model={weeks} container={container} />
      ) : week ? (
        <span className={dk.label} style={{ color: "var(--text-2)" }}>
          Week {week.period} · {periodRange(week.start, week.end)}
          {week.opp ? ` · vs ${week.opp}` : ""}
        </span>
      ) : null}
    </DeskBar>
  );
}

// ---------------------------------------------------------------------------
// Tape: the headline numbers
// ---------------------------------------------------------------------------

interface TapeProps {
  grid: WeekGrid;
  /** The week so far, day by day. */
  race: Race | null;
  /** Projected change from the staged lineup moves and drops. */
  stagedDelta: number;
  stagedCount: number;
  /** Players staged to drop. */
  dropCount?: number;
  /** Projected change from the previewed free agent. */
  previewDelta: number | null;
  /** `nextTip` is an ET wall time on `date`; it prints in the viewer's zone. */
  tonight: { live: number; toTip: number; nextTip: string | null; date: string | null };
  /** Today's moves, beside Tonight. */
  today?: React.ReactNode;
  /** The edge's race (replaces the plain edge bar). */
  edge?: React.ReactNode;
  /** The matchup's adds (lib/matchup-adds.ts); none for a league that sends no add limits. */
  adds?: MatchupAdds | null;
}

function Diff({ value, className, pin = false, text }: { value: number; className?: string; pin?: boolean; text?: string }) {
  const cls = className ?? (value > 0.05 ? dk.up : value < -0.05 ? dk.down : dk.flat);
  // Pinned: on a phone the margin sits at the end of the tick's label, so the figures keep the line.
  return <span className={`${dk.chip} ${cls}${pin ? ` ${s.tickPin}` : ""}`}>{text ?? signed(value)}</span>;
}

/** A category league's score: the categories each side has. Null: the week can't be projected right now. */
function Categories({ score }: { score: CategoryScore | null }) {
  if (!score) return <span className={s.tickSub} title="The projection isn't available right now">—</span>;
  const margin = score.you - score.opp;
  return (
    <>
      {score.you}
      <span className={s.vs}>vs</span>
      <span className={s.tickSub}>{score.opp}</span>
      <Diff value={margin} text={marginText(margin, 0)} pin />
      <span className={s.tickNote}>{scoreNote(score)}</span>
    </>
  );
}

/**
 * The matchup's adds: ESPN's count of those made, of the league's total, and
 * what is left once the pickups waiting and the tray's add are made.
 */
function AddsTick({ adds }: { adds: MatchupAdds }) {
  const waiting = [
    adds.scheduled ? `${adds.scheduled} scheduled` : "",
    adds.staged ? `${adds.staged} in tray` : "",
  ].filter(Boolean);
  return (
    <div className={s.tick} data-tick="adds" title={addsSummary(adds, periodRange)}>
      <span className={dk.label}>Adds</span>
      <span className={s.tickValue}>
        {adds.used}
        {adds.kind === "total" ? (
          <>
            <span className={s.vs}>of</span>
            <span className={s.tickSub}>{adds.total}</span>
          </>
        ) : (
          <span className={s.tickSub}>{adds.kind === "uncounted" ? `used · ${adds.perGameDay} a game day` : "used · no limit"}</span>
        )}
        {waiting.length ? <span className={s.tickSub}>+{waiting.join(" · ")}</span> : null}
        {adds.room != null ? <span className={`${dk.chip} ${adds.room > 0 ? dk.flat : dk.down}`}>{adds.room} left</span> : null}
      </span>
    </div>
  );
}

/** Where the week is headed. */
function ProjectedTick({ grid }: { grid: WeekGrid }) {
  return (
    <div className={s.tick} data-tick="proj">
      <span className={dk.label}>
        {grid.categories ? "Projected" : ADJUSTED}<span className={dk.wideOnly}> finish</span>
      </span>
      <span className={s.tickValue}>
        {grid.categories ? (
          <Categories score={scoreAtEnd(grid)} />
        ) : (
          <>
            {pts(grid.projected.you)}
            <span className={s.vs}>vs</span>
            <span className={s.tickSub}>{pts(grid.projected.opp)}</span>
            <Diff value={grid.projected.you - grid.projected.opp} pin />
          </>
        )}
      </span>
    </div>
  );
}

/** The plain edge bar, where the race can't be drawn. A category league has no points to share out. */
function EdgeBar({ grid }: { grid: WeekGrid }) {
  if (grid.categories) return null;
  const share = grid.projected.you + grid.projected.opp > 0 ? grid.projected.you / (grid.projected.you + grid.projected.opp) : 0.5;
  const shown = Math.min(1, Math.max(0, 0.5 + (share - 0.5) * 4));
  return (
    <div className={s.tick} data-tick="edge" style={{ justifyContent: "center" }}>
      <span className={dk.label}>Edge</span>
      <span className={s.edgeBar} title={`${Math.round(share * 1000) / 10}% of projected points`}>
        <span className={s.edgeFill} style={{ width: `${shown * 100}%` }} />
        <span className={s.edgeMid} />
      </span>
    </div>
  );
}

function StartsTick({ grid, left = false }: { grid: WeekGrid; left?: boolean }) {
  const { you, opp } = grid.startsLeft;
  const { spots } = useSport().words;
  return (
    <div className={s.tick} data-tick="starts">
      <span className={dk.label}>{left ? `${spots} left` : spots}</span>
      <span className={s.tickValue}>
        {you}
        <span className={s.vs}>vs</span>
        <span className={s.tickSub}>{opp}</span>
        <Diff value={you - opp} className={you >= opp ? dk.up : dk.down} pin />
      </span>
    </div>
  );
}

/** What a league counts only so much of, or asks for a least of, over the matchup. */
function QuotaTick({ quota: { label, you, opp, bound, off, title } }: { quota: Quota }) {
  return (
    <div className={s.tick} data-tick="quota" title={title}>
      <span className={dk.label}>{label}</span>
      <span className={s.tickValue}>
        <span data-off={off || undefined}>{you}</span>
        <span className={s.vs}>vs</span>
        <span className={s.tickSub}>{opp}</span>
        <span className={s.tickNote}>{bound}</span>
      </span>
    </div>
  );
}

/** What is staged and what is previewed, each with its change to the week. */
function PendingTick({ staged, stagedDelta, previewDelta, byStats }: { staged: string; stagedDelta: number; previewDelta: number | null; byStats: boolean }) {
  return (
    <div className={s.tick} data-tick="pending" title={byStats ? "What it adds over all of your league's categories at once. Projected says what that does to the week." : undefined}>
      <span className={dk.label}>Pending</span>
      <span className={s.tickValue} style={{ fontSize: 15 }}>
        {staged ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span className={s.tickSub}>{staged}</span>
            <Diff value={stagedDelta} text={gainText(stagedDelta, byStats)} />
          </span>
        ) : null}
        {previewDelta != null ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span className={s.tickSub}>preview</span>
            <Diff value={previewDelta} text={gainText(previewDelta, byStats)} className={dk.pv} />
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** The way back from another week. */
function BackTick({ onBack }: { onBack: () => void }) {
  return (
    <div className={`${s.tick} ${s.tickBack}`}>
      <button type="button" className={dk.btn} onClick={onBack} title="Back to the week under way">
        <ArrowLeft size={13} />
        This week
      </button>
    </div>
  );
}

const movesWord = (n: number) => (n > 0 ? `${n} move${n === 1 ? "" : "s"}` : "");

export function Tape({ grid, race, stagedDelta, stagedCount, dropCount = 0, previewDelta, tonight, today, edge, adds }: TapeProps) {
  const sport = useSport();
  const { words } = sport;
  const gameTime = useGameTime();
  const quotas = quotasOf(grid, sport);
  const pending = [movesWord(stagedCount), dropCount > 0 ? `${dropCount} drop${dropCount === 1 ? "" : "s"}` : ""]
    .filter(Boolean)
    .join(" · ");
  const score = scoreNow(grid, race);
  const nowDiff = grid.now.you - grid.now.opp;
  // A phone shows the score now and where it's headed (and today's moves while there are any); the
  // rest of the tape folds under them.
  const [more, setMore] = useState(false);
  const folded = ["edge", `${words.spots.toLowerCase()} left`, ...quotas.map((q) => q.label.toLowerCase()), adds ? "adds" : "", words.during, pending || previewDelta != null ? "pending" : ""].filter(Boolean).join(" · ");
  return (
    <section className={s.tape} aria-label="This week" data-fold={more ? "open" : "shut"}>
      <div className={s.tick} data-tick="now">
        <span className={dk.label}>Now</span>
        <span className={s.tickValue}>
          {score ? (
            <Categories score={score} />
          ) : (
            <>
              {pts(grid.now.you)}
              <span className={s.vs}>vs</span>
              <span className={s.tickSub}>{pts(grid.now.opp)}</span>
              <Diff value={nowDiff} pin />
            </>
          )}
        </span>
      </div>
      <ProjectedTick grid={grid} />
      <button
        type="button"
        className={s.tapeFold}
        onClick={() => setMore((m) => !m)}
        aria-expanded={more}
        aria-label={more ? "Fewer of the week's numbers" : `More of the week's numbers: ${folded}`}
        title={more ? "Fold the week's numbers" : folded}
      >
        <ChevronDown size={15} />
      </button>
      {edge ?? <EdgeBar grid={grid} />}
      <StartsTick grid={grid} left />
      {quotas.map((q) => <QuotaTick key={q.key} quota={q} />)}
      {adds ? <AddsTick adds={adds} /> : null}
      <div className={s.tick} data-tick="tonight">
        <span className={dk.label}>{words.now}</span>
        <span className={s.tickValue} style={{ fontSize: 15 }}>
          {tonight.live > 0 ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span className={dk.liveDot} /> {tonight.live} live
            </span>
          ) : null}
          <span className={s.tickSub}>
            {tonight.toTip > 0 ? `${tonight.toTip} ${words.toStart}${tonight.nextTip ? ` · next ${gameTime(tonight.nextTip, tonight.date, { label: true })}` : ""}` : tonight.live ? "" : "no games left"}
          </span>
        </span>
      </div>
      {today}
      {pending || previewDelta != null ? <PendingTick staged={pending} stagedDelta={stagedDelta} previewDelta={previewDelta} byStats={!!grid.categories} /> : null}
    </section>
  );
}

/**
 * A later week's tape: nothing has scored and nothing is on tonight, so where it is headed as the
 * lineups stand, the starts on each side, what is staged, and the way back.
 */
export function AheadTape({ grid, stagedDelta, stagedCount, edge, onBack }: { grid: WeekGrid; stagedDelta: number; stagedCount: number; edge?: React.ReactNode; onBack: () => void }) {
  const sport = useSport();
  return (
    <section className={s.tape} aria-label="Week to come">
      <ProjectedTick grid={grid} />
      <StartsTick grid={grid} />
      {quotasOf(grid, sport).map((q) => <QuotaTick key={q.key} quota={q} />)}
      {edge ?? <EdgeBar grid={grid} />}
      {stagedCount > 0 ? <PendingTick staged={movesWord(stagedCount)} stagedDelta={stagedDelta} previewDelta={null} byStats={!!grid.categories} /> : null}
      <BackTick onBack={onBack} />
    </section>
  );
}

/**
 * A finished week's tape: how it ended (ESPN's final where it has one for every
 * day, else the box scores summed), the race day by day, and the way back.
 */
export function PastTape({ grid, final, edge, onBack }: { grid: WeekGrid; final: WeekFinal | null; edge?: React.ReactNode; onBack: () => void }) {
  const result = weekResult(final);
  const cats = final?.scoring_format === "categories";
  const you = final?.your_score ?? grid.now.you;
  const opp = final?.opponent_score ?? grid.now.opp;
  return (
    <section className={s.tape} aria-label="Finished week">
      <div className={s.tick} data-tick="final">
        <span className={dk.label}>Final</span>
        <span className={s.tickValue}>
          {cats ? Math.round(you) : pts(you)}
          <span className={s.vs}>vs</span>
          <span className={s.tickSub}>{cats ? Math.round(opp) : pts(opp)}</span>
          {cats ? <span className={s.tickSub}>categories</span> : <Diff value={you - opp} pin />}
        </span>
      </div>
      {result ? (
        <div className={s.tick} data-tick="result">
          <span className={dk.label}>Result</span>
          <span className={s.tickValue} style={{ fontSize: 15 }}>
            <span className={`${dk.chip} ${result.kind === "win" ? dk.up : result.kind === "loss" ? dk.down : dk.flat}`}>
              {result.kind === "win" ? "Won" : result.kind === "loss" ? "Lost" : "Tied"} {result.score}
            </span>
            <span className={s.tickNote}>
              {final?.score_source === "provider" ? "ESPN's final" : "Summed from box scores"}
            </span>
          </span>
        </div>
      ) : null}
      {edge}
      <BackTick onBack={onBack} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Toolbar: the lineup day rail and the grid's switches
// ---------------------------------------------------------------------------

export type WeekView = "daily" | "players" | "matchup";

/** The views of a matchup of `days` lineup days: one of a single day has no days to lay a player's row across. */
export const viewsFor = (days: number): readonly WeekView[] => (days === 1 ? ["daily", "matchup"] : ["daily", "players", "matchup"]);

const VIEW_TITLES: Record<WeekView, string> = {
  daily: "Every day's lineup, spot by spot",
  players: "One row per player across the week",
  matchup: "One day, your lineup against theirs, box scores live",
};
const ONE_DAY_TITLES: Record<WeekView, string> = {
  daily: "Your lineup, spot by spot",
  players: "",
  matchup: "Your lineup against theirs, box scores live",
};

interface ToolbarProps {
  days: WeekDay[];
  todayIndex: number | null;
  /** The day rail: the players view's lineup day, the matchup's day; none in the daily view. */
  rail: DayRailProps["rail"] | null;
  canAutoslot: boolean;
  /** The day autoslot acts on, e.g. "Thu 11/12". */
  autoslotLabel: string;
  /** Every day left in the week, at once. */
  canAutoslotWeek: boolean;
  /** The days the week's autoslot fills, e.g. "Mon to Sun". */
  autoslotWeekLabel: string;
  onAutoslotWeek: () => void;
  /** Which autoslot is waiting on today's plan. */
  autoslotting: "day" | "week" | null;
  onAutoslot: () => void;
  heat: boolean;
  onHeat: () => void;
  note: string | null;
  mode: LineupMode;
  onMode: () => void;
  /** Projected points the best lineup each day adds over the lineup as set (a category league: value). */
  bestGain: number;
  /** A category league: nothing here is points. */
  byStats: boolean;
  view: WeekView;
  onView: (view: WeekView) => void;
  /** The market pane, open or not. */
  market: boolean;
  onMarket: () => void;
  /** Whether the toolbar carries the market's button (a phone's daily lineups carry it as `phoneMarket`). */
  marketButton?: boolean;
  /**
   * A phone's daily lineups open the market in place, above the day: its button is an icon beside the
   * drawer's, on the view switch's line. `summary` names what it holds ("24 free agents · 1 open roster spot").
   */
  phoneMarket?: { summary: string } | null;
  /** A finished week has nothing to change, so no lineup switch, autoslot or market; a later one no market. */
  kind?: WeekKind;
}

export function Toolbar({
  days,
  todayIndex,
  rail,
  canAutoslot,
  autoslotLabel,
  canAutoslotWeek,
  autoslotWeekLabel,
  onAutoslotWeek,
  autoslotting,
  onAutoslot,
  heat,
  onHeat,
  note,
  mode,
  onMode,
  bestGain,
  byStats,
  view,
  onView,
  market,
  onMarket,
  marketButton = true,
  phoneMarket = null,
  kind = "current",
}: ToolbarProps) {
  const past = kind === "past";
  const { words, does } = useSport();
  // A narrow phone keeps the first word: the switch shares its line with two buttons.
  const labels: Record<WeekView, readonly [string, string]> = { daily: words.lineups, players: ["PLAYERS", ""], matchup: ["MATCHUP", ""] };
  const titles = days.length === 1 ? ONE_DAY_TITLES : VIEW_TITLES;
  // A phone: the view switch across the width, everything else in a drawer under it.
  const [tools, setTools] = useState(false);
  // The day autoslot acts on, named on its button: "Thu 11/12" reads THU.
  const autoslotDow = /^[A-Z][a-z]{2} /.test(autoslotLabel) ? autoslotLabel.slice(0, 3).toUpperCase() : null;
  return (
    <div className={s.toolbar} data-tools={tools ? "open" : "shut"} data-market-up={phoneMarket ? true : undefined}>
      <span className={`${dk.label} ${dk.wideOnly}`}>View</span>
      <div className={`${dk.rail} ${s.viewRail}`} role="radiogroup" aria-label="Grid view">
        {viewsFor(days.length).map((v) => {
          const on = view === v;
          const [label, more] = labels[v];
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              className={`${dk.seg} ${on ? dk.segOn : ""}`}
              onClick={() => !on && onView(v)}
              title={titles[v]}
            >
              {on ? <motion.span layoutId="view-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
              <span className={dk.segLabel}>
                <span>
                  {label}
                  {more ? <span className={s.viewMore}>{more}</span> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <span className={`${dk.kbd} ${dk.wideOnly}`}>V</span>
      <span className={`${dk.divider} ${dk.wideOnly}`} />
      <button
        type="button"
        className={`${dk.iconBtn} ${s.toolsBtn}`}
        onClick={() => setTools((x) => !x)}
        aria-expanded={tools}
        aria-label={past ? "More for this view" : "Lineup, autoslot and more"}
        title={past ? "More for this view" : "Lineup, autoslot and more"}
      >
        <SlidersHorizontal size={15} />
      </button>
      {phoneMarket ? (
        <button
          type="button"
          className={`${dk.iconBtn} ${s.marketIconBtn}`}
          onClick={onMarket}
          aria-pressed={market}
          aria-label={`Market: ${phoneMarket.summary}`}
          title={`Market: ${phoneMarket.summary}`}
        >
          <Store size={15} />
        </button>
      ) : null}
      {past ? null : (
      <>
      <div className={s.toolGroup}>
      <span className={dk.label}>Lineup</span>
      <div className={dk.rail} role="radiogroup" aria-label="Lineup view">
        {(["espn", "best"] as const).map((m) => {
          const on = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              className={`${dk.seg} ${on ? dk.segOn : ""}`}
              onClick={() => !on && onMode()}
              title={m === "espn" ? "Your lineup as set on ESPN, carried forward" : "The best lineup for each day's games"}
            >
              {on ? <motion.span layoutId="mode-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
              <span className={dk.segLabel}>
                {m === "espn" ? "AS SET" : "BEST"}
                {m === "best" && bestGain > 0.05 ? <span className={`${dk.chip} ${dk.up}`}>{gainText(bestGain, byStats)}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
      </div>
      <span className={`${dk.kbd} ${dk.wideOnly}`}>L</span>
      <span className={`${dk.divider} ${dk.wideOnly}`} />
      </>
      )}
      {/* A phone picks the day where it shows: the players' day heads, the scoreboard's arrows. */}
      {rail ? (
        <>
          <span className={`${dk.label} ${dk.wideOnly}`}>Day</span>
          <DayRail days={days} todayIndex={todayIndex} byStats={byStats} rail={rail} />
          <span className={`${dk.divider} ${dk.wideOnly}`} />
        </>
      ) : null}
      {past || !does.autoslot ? null : (
      <>
      {/* Two actions under one label, like the switches before them, but buttons: neither holds a pill. */}
      <div className={s.toolGroup}>
      <span className={dk.label}>Autoslot</span>
      <div className={dk.rail} role="group" aria-label="Autoslot">
        <button
          type="button"
          className={`${dk.seg} ${dk.segAct}`}
          onClick={onAutoslot}
          disabled={!canAutoslot || autoslotting != null}
          aria-label={`Autoslot ${autoslotLabel}`}
          title={`Fill ${autoslotLabel}'s lineup: the best lineup for its games (A)`}
        >
          <span className={dk.segLabel}>
            {autoslotting === "day" ? (
              "PLANNING…"
            ) : (
              <>
                {words.spans[0]}{autoslotDow ? <span className={dk.segNote}>{autoslotDow}</span> : null}
              </>
            )}
            <span className={`${dk.kbd} ${dk.wideOnly}`}>A</span>
          </span>
        </button>
        <button
          type="button"
          className={`${dk.seg} ${dk.segAct}`}
          onClick={onAutoslotWeek}
          disabled={!canAutoslotWeek || autoslotting != null}
          aria-label="Autoslot the rest of the week"
          title={`Fill every day left this week${autoslotWeekLabel ? `, ${autoslotWeekLabel}` : ""}: the best lineup for each day's games, staged in the tray (Shift+A)`}
        >
          <span className={dk.segLabel}>
            {autoslotting === "week" ? "PLANNING…" : words.spans[1]}
            <span className={`${dk.kbd} ${dk.wideOnly}`}>⇧A</span>
          </span>
        </button>
      </div>
      </div>
      <span className={`${dk.divider} ${dk.wideOnly}`} />
      </>
      )}
      {view !== "matchup" ? (
        <button type="button" className={`${dk.btn} ${heat ? dk.toggleOn : ""}`} onClick={onHeat} aria-pressed={heat} title={`Shade cells by ${byStats ? "how good each game is" : "points"} (H)`}>
          <Flame size={13} />
          Heat
          <span className={`${dk.kbd} ${dk.wideOnly}`}>H</span>
        </button>
      ) : null}
      {note ? <span className={s.note}>{note}</span> : null}
      {marketButton && kind === "current" ? (
        <button type="button" className={`${dk.btn} ${market ? dk.toggleOn : ""}`} onClick={onMarket} aria-pressed={market} title="Free agents, ranked by what they add to your week (P)">
          <Store size={13} />
          Market
          <span className={`${dk.kbd} ${dk.wideOnly}`}>P</span>
        </button>
      ) : null}
    </div>
  );
}

interface DayRailProps {
  days: WeekDay[];
  todayIndex: number | null;
  /** A category league: a week is each player's stats, not his points. */
  byStats: boolean;
  rail: {
    day: number;
    enabled: ReadonlySet<number> | null;
    onDay: (d: number) => void;
    /** The matchup's week so far, a choice at the rail's end that stays in sight while the days scroll. */
    week?: { on: boolean; onSelect: () => void } | null;
  };
}

const PILL = { type: "spring", stiffness: 600, damping: 45 } as const;

/**
 * The days of the matchup, one segment each, and (the matchup view) the week before them. When the
 * toolbar is short of room (a long matchup, a narrow window) the days scroll inside the rail, behind
 * the week, which stays pinned to its left end.
 */
function DayRail({ days, todayIndex, byStats, rail }: DayRailProps) {
  const { dayTab, words } = useSport();
  const box = useRef<HTMLDivElement>(null);
  const weekOn = !!rail.week?.on;
  const picked = weekOn ? null : rail.day;
  // Days scrolled out of sight at either end (on the left, behind the week): each edge fades them out.
  const [edges, setEdges] = useState({ less: false, more: false });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const less = el.scrollLeft > 1;
      const more = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges((e) => (e.less === less && e.more === more ? e : { less, more }));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", read);
    };
  }, [days.length]);

  // Focus on the picker follows the choice when the arrows (or [ ]) move it.
  useEffect(() => {
    const el = box.current;
    if (!el || !el.contains(document.activeElement)) return;
    el.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [picked, weekOn]);

  // Keep the picked day in sight, clear of the pinned week.
  useEffect(() => {
    const el = box.current;
    if (!el || picked == null) return;
    const seg = el.querySelector<HTMLElement>(`[data-day="${picked}"]`);
    if (!seg) return;
    const edge = el.getBoundingClientRect();
    const at = seg.getBoundingClientRect();
    const pinned = el.querySelector<HTMLElement>("[data-pinned]")?.getBoundingClientRect();
    const start = pinned ? pinned.right + 2 : edge.left + 4;
    const end = edge.right - 4;
    if (at.left < start) el.scrollLeft -= start - at.left;
    else if (at.right > end) el.scrollLeft += Math.ceil(at.right - end);
  }, [picked, days.length]);

  return (
    <div
      ref={box}
      className={`${dk.rail} ${s.dayRail}`}
      data-less={edges.less || undefined}
      data-more={edges.more || undefined}
      role="radiogroup"
      aria-label={rail.week ? "Day or week" : "Day"}
      // A wheel scrolls the days sideways when they overflow.
      onWheel={(e) => {
        const el = box.current;
        if (el && el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY;
      }}
    >
      {rail.week ? (
        <button
          type="button"
          role="radio"
          aria-checked={weekOn}
          data-pinned
          className={`${dk.seg} ${weekOn ? dk.segOn : ""} ${s.dayRailWeek}`}
          onClick={() => !weekOn && rail.week!.onSelect()}
          title={weekScopeTitle(byStats)}
        >
          {weekOn ? <motion.span layoutId="day-pill" className={dk.segPill} transition={PILL} /> : null}
          <span className={dk.segLabel}>{words.spans[1]}</span>
        </button>
      ) : null}
      {days.map((d) => {
        const on = d.index === picked;
        return (
          <button
            key={d.date}
            type="button"
            role="radio"
            aria-checked={on}
            data-day={d.index}
            className={`${dk.seg} ${on ? dk.segOn : ""}`}
            disabled={rail.enabled != null && !rail.enabled.has(d.index)}
            onClick={() => rail.onDay(d.index)}
          >
            {on ? <motion.span layoutId="day-pill" className={dk.segPill} transition={PILL} /> : null}
            <span className={dk.segLabel}>
              {d.index === todayIndex ? <span className={s.todayDot} /> : null}
              {dayTab(d)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Status line
// ---------------------------------------------------------------------------

const WEEK_KEYS: Array<[string, string]> = [
  ["↑↓←→", "move"],
  ["⏎", "open"],
  ["M", "move player"],
  ["R", "replace"],
  ["S", "stream spot"],
  ["K", "protect"],
  ["I", "stats"],
  ["A", "autoslot"],
  ["⇧A", "autoslot week"],
  ["L", "as set / best"],
  ["V", "view"],
  ["W", "day / week"],
  ["[ ]", "day"],
  ["H", "heat"],
  ["P", "market"],
  ["D", "today's moves"],
  ["E", "edge"],
  ["T", "theme"],
  ["esc", "clear"],
];

/** A finished week's keys: nothing in it can be changed. */
const PAST_WEEK_KEYS: Array<[string, string]> = [
  ["↑↓←→", "move"],
  ["⏎", "stats"],
  ["I", "stats"],
  ["V", "view"],
  ["W", "day / week"],
  ["[ ]", "day"],
  ["H", "heat"],
  ["E", "edge"],
  ["T", "theme"],
  ["esc", "clear"],
];

/** A later week's keys: its lineups can be set, and everything made from today on is this week's. */
const AHEAD_WEEK_KEYS: Array<[string, string]> = [
  ["↑↓←→", "move"],
  ["⏎", "open"],
  ["M", "move player"],
  ["I", "stats"],
  ["A", "autoslot"],
  ["⇧A", "autoslot week"],
  ["L", "as set / best"],
  ["V", "view"],
  ["[ ]", "day"],
  ["H", "heat"],
  ["E", "edge"],
  ["T", "theme"],
  ["esc", "clear"],
];

const KEYS_OF: Record<WeekKind, Array<[string, string]>> = { current: WEEK_KEYS, past: PAST_WEEK_KEYS, ahead: AHEAD_WEEK_KEYS };

/** The keys as the status line lists them that work on something the sport hasn't got here yet, or on days it hasn't got. */
const KEYS_FOR = { market: ["R", "S", "K", "P", "D"], stats: ["I"], autoslot: ["A", "⇧A"], days: ["W", "[ ]"] } as const;

function keysOf(kind: WeekKind, does: Coverage, oneDay: boolean): Array<[string, string]> {
  const off = new Set<string>([
    ...(does.market ? [] : KEYS_FOR.market),
    ...(does.stats ? [] : KEYS_FOR.stats),
    ...(does.autoslot ? [] : KEYS_FOR.autoslot),
    ...(oneDay ? KEYS_FOR.days : []),
  ]);
  return off.size ? KEYS_OF[kind].filter(([key]) => !off.has(key)) : KEYS_OF[kind];
}

/**
 * `watch`: the queries whose last answer "Updated …" reports; the line follows them itself.
 * `note`: something the desk has to say about what is on it right now, ahead of the rest.
 * `week`: which kind of week is on screen, for the keys that work on it.
 */
export function StatusLine({
  watch,
  demo,
  note = null,
  week = "current",
  oneDay = false,
  terminal = true,
}: {
  watch: readonly QueryKey[];
  demo: boolean;
  note?: string | null;
  week?: WeekKind;
  /** The matchup is one lineup day: there is no other to turn to. */
  oneDay?: boolean;
  /** Draw the terminal pane over the line: off for a week kept out of sight behind the one on screen. */
  terminal?: boolean;
}) {
  const updatedAt = useDataUpdatedAt(watch);
  const { does } = useSport();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <DeskStatus keys={keysOf(week, does, oneDay)} terminal={terminal}>
      <Credit />
      {note ? <span className={s.statusNote}>{note}</span> : null}
      {demo ? <span>Demo · sample data · nothing is sent to ESPN</span> : null}
      {!demo && updatedAt ? <span>Updated {formatRelativeTime(updatedAt, now)}</span> : null}
    </DeskStatus>
  );
}

// ---------------------------------------------------------------------------
// Empty and loading states
// ---------------------------------------------------------------------------

export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className={dk.empty}>
      <span className={dk.emptyTitle}>{title}</span>
      <span style={{ maxWidth: 420, lineHeight: 1.5 }}>{body}</span>
      <span style={{ display: "flex", gap: 10 }}>
        {action}
        <Link href="/week?demo" className={dk.btn} style={{ textDecoration: "none" }}>
          Open the demo week
        </Link>
      </span>
    </div>
  );
}

export function LoadingGrid() {
  return (
    <div className={s.gridWrap} style={{ padding: 16, display: "flex", flexDirection: "column", gap: 18 }} aria-busy>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "240px repeat(7, 1fr) 90px", gap: 18 }}>
          {Array.from({ length: 9 }, (_, j) => (
            <span key={j} className={dk.skel} style={{ opacity: 1 - i * 0.06 }} />
          ))}
        </div>
      ))}
    </div>
  );
}
