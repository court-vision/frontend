"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink, type PlayerDoor } from "@/components/desk/PlayerLink";
import { Credit } from "@/components/desk/Credit";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import dk from "@/components/desk/desk.module.css";
import { healthOf } from "@cv/core/lib/week-grid";
import type { DeskSource, DuelDay, DuelRow, DuelView, Fighter, StatBar, StatLine, WeekScorer, WeekSide, WeekSummary } from "@cv/core/types/week-desk";
import type { BoxScore, StatColumn } from "@cv/core/lib/sports";
import { scoreOf, type CategoryScore } from "@cv/core/desks/week/categories";
import { marginText, periodRange, pts } from "@cv/core/desks/week/format";
import { barShare, barText, daySide, gameNote, gameState, scorerFacts, spotsNote, weekNote, weekScopeTitle, weekSide } from "@cv/core/desks/week/say";
import s from "./week.module.css";

const NAME = "minmax(190px, 1fr)";
const FPTS = 60;
const SPINE = 54;
const statTracks = (cols: readonly StatColumn[]) => cols.map((c) => `minmax(${c.width}px, ${c.width / 34}fr)`).join(" ");
/** The box score's columns read outward from the middle on the opponent's side. */
const mirrorOf = (cols: readonly StatColumn[]) => [...cols].reverse();
/**
 * The table's tracks for its rows. A phone keeps only the duel: name, points, the spot, points, name. A category
 * league (`byStats`) has points nowhere: a phone shows his line in short there instead.
 */
const tableVars = (cols: readonly StatColumn[], byStats: boolean) => {
  const fpts = byStats ? [] : [`${FPTS}px`];
  return {
    ["--mu-cols" as string]: [NAME, statTracks(cols), ...fpts, `${SPINE}px`, ...fpts, statTracks(mirrorOf(cols)), NAME].join(" "),
    ["--mu-min" as string]: `${2 * (190 + cols.reduce((a, c) => a + c.width, 0) + (byStats ? 0 : FPTS)) + SPINE}px`,
  } as React.CSSProperties;
};
/** What stands where the points would: a category league's line in short. */
const inShort = (line: StatLine | null | undefined, { short }: BoxScore) => (line && short?.get(line)) || "—";

/** One day, spot against spot; or the week so far, each side's players ranked by the points that counted. */
export type MatchupScope = "day" | "week";

interface MatchupViewProps {
  /** Every day spot against spot, staging and preview in it; and the week as ESPN holds it. */
  view: DuelView;
  source: DeskSource;
  day: number;
  todayIndex: number | null;
  onDay: (day: number) => void;
  scope?: MatchupScope;
  onScope?: (scope: MatchupScope) => void;
  /** Open a player's stats (either side's), by ESPN id. */
  onPlayer?: (id: number) => void;
  /** What a player's name opens in the week's summary (the stats pane, else Scout). */
  playerDoor?: PlayerDoor;
}

export function MatchupView({ view, source, day, todayIndex, onDay, scope: picked = "day", onScope, onPlayer, playerDoor }: MatchupViewProps) {
  const { box, words, weekly, dayName } = useSport();
  const columns = box.matchup;
  const { days } = view;
  const md = days[day] ?? days[0];
  const [barPick, setBarPick] = useState<"day" | "week">("day");
  if (!md) return null;
  // A matchup of one lineup day is that day: there is no whole to tell apart from it.
  const oneDay = source.days.length === 1;
  const scope = oneDay ? "day" : picked;
  const barScope = oneDay ? "day" : barPick;
  const bars = barScope === "day" ? md.bars : view.bars;
  // The week's summary, its scoreboard included, reads what ESPN holds: the days carry any staging or preview.
  const summary = scope === "week" ? view.week : null;
  const d = source.days[md.day];
  // A spot neither side fills (an empty IR) is not worth a row.
  const filled = md.rows.filter((r) => r.you || r.opp);
  const active = filled.filter((r) => r.group === "active");
  const bench = filled.filter((r) => r.group === "bench");
  const ir = filled.filter((r) => r.group === "ir");
  const drop = filled.filter((r) => r.group === "drop");
  const label = d.kind === "today" ? (weekly ? words.now : "Today") : d.kind === "past" ? "Final" : "Ahead";
  // A finished week (every day played): its scores are finals, with nothing left to project.
  const over = source.days.length > 0 && source.days.every((x) => x.kind === "past");
  // A category league: a day is the categories each side leads, and a player his stats.
  const byStats = source.format === "categories";
  const score = byStats ? scoreOf(md.bars) : null;
  const ends = (side: "you" | "opp") => (over ? null : !byStats ? view.projected[side] : view.finish ? String(view.finish.record[side === "you" ? "wins" : "losses"]) : "");
  const spots = spotsNote(md);

  return (
    <div className={s.mu}>
      <div className={s.muScore}>
        {summary ? (
          <WeekScoreSide name={source.you.name} now={view.now.you} byStats={byStats} facts={weekSide(summary.you, ends("you"))} />
        ) : (
          <ScoreSide name={source.you.name} side={md.you} kind={md.kind} led={score?.you} />
        )}
        <div className={s.muCenter}>
          {/* A phone's toolbar scrolls its day picker out of sight; elsewhere the picker carries WEEK. */}
          {onScope && !oneDay ? <ScopeRail scope={scope} byStats={byStats} onScope={onScope} /> : null}
          {summary ? (
            <span className={s.muDayText}>
              <span className={s.muDayName}>Week {source.period}</span>
              <span className={dk.label}>{source.days.length ? periodRange(source.days[0].date, source.days[source.days.length - 1].date) : ""}</span>
            </span>
          ) : (
            <div className={s.muDay}>
              {oneDay ? null : (
                <button type="button" className={dk.iconBtn} disabled={md.day === 0} onClick={() => onDay(md.day - 1)} aria-label="Previous day" title="Previous day ([)">
                  <ChevronLeft size={15} />
                </button>
              )}
              <span className={s.muDayText}>
                <span className={s.muDayName}>{dayName(d)}</span>
                <span className={dk.label} style={d.kind === "today" ? { color: "var(--accent)" } : undefined}>
                  {d.index === todayIndex && d.kind === "today" ? `Live · ${label.toLowerCase()}` : label}
                </span>
              </span>
              {oneDay ? null : (
                <button type="button" className={dk.iconBtn} disabled={md.day === source.days.length - 1} onClick={() => onDay(md.day + 1)} aria-label="Next day" title="Next day (])">
                  <ChevronRight size={15} />
                </button>
              )}
            </div>
          )}
        </div>
        {summary ? (
          <WeekScoreSide name={source.opp.name} now={view.now.opp} byStats={byStats} facts={weekSide(summary.opp, ends("opp"))} mirror />
        ) : (
          <ScoreSide name={source.opp.name} side={md.opp} kind={md.kind} led={score?.opp} mirror />
        )}
      </div>

      {summary ? (
        <WeekBoard summary={summary} source={source} now={view.now} playerDoor={playerDoor} />
      ) : (
        <>
          <div className={s.muTable} style={tableVars(columns, byStats)} data-stats={byStats || undefined}>
            <div className={`${s.muRow} ${s.muHead}`}>
              <span className={s.muHeadName}>{source.you.name}</span>
              {columns.map((c) => (
                <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`} data-words={c.words}>
                  {c.label}
                </span>
              ))}
              <PointsHead byStats={byStats} />
              <span className={s.muHeadCell} />
              <PointsHead byStats={byStats} />
              {mirrorOf(columns).map((c) => (
                <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`} data-words={c.words} data-mirror>
                  {c.label}
                </span>
              ))}
              <span className={s.muHeadName} style={{ textAlign: "right" }}>
                {source.opp.name}
              </span>
            </div>
            {active.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} byStats={byStats} onPlayer={onPlayer} />
            ))}
            <TotalRow md={md} score={score} />
            {bench.length ? <GroupRow label="Bench" note="games here don't count" /> : null}
            {bench.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} byStats={byStats} onPlayer={onPlayer} />
            ))}
            {ir.length ? <GroupRow label="IR" /> : null}
            {ir.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} byStats={byStats} onPlayer={onPlayer} />
            ))}
            {drop.length ? <GroupRow label="Dropping" note="leaves the roster for the free agent: his games stop counting" tone="var(--down)" /> : null}
            {drop.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} byStats={byStats} onPlayer={onPlayer} />
            ))}
          </div>

          {spots ? <div className={s.muNote}>{spots}</div> : null}

          <section className={s.muBars} aria-label="Who's winning">
            <div className={s.muBarsHead}>
              <span className={dk.label}>Who&apos;s winning</span>
              {oneDay ? null : (
              <div className={dk.rail} role="radiogroup" aria-label="Scope">
                {(["day", "week"] as const).map((x) => {
                  const on = barScope === x;
                  return (
                    <button key={x} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setBarPick(x)}>
                      {on ? <motion.span layoutId="scope-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                      <span className={dk.segLabel}>{x === "day" ? dayName(d).toUpperCase() : weekly ? words.spans[1] : `WEEK ${source.period}`}</span>
                    </button>
                  );
                })}
              </div>
              )}
              <span className={dk.spacer} />
              <span className={s.muLegend}>
                <span className={s.muSwatchYou} /> {source.you.name}
                <span className={s.muSwatchOpp} style={{ marginLeft: 14 }} /> {source.opp.name}
              </span>
            </div>
            {bars.length === 0 ? (
              <div className={dk.sub} style={{ padding: "6px 0 4px" }}>
                Nothing to compare yet.
              </div>
            ) : (
              bars.map((b) => <Bar key={b.key} bar={b} />)
            )}
            {barScope === "week" && source.format !== "categories" ? (
              <div className={dk.sub} style={{ paddingTop: 8 }}>
                Stats sum the counted box scores of the days played so far
                {days.some((x) => x.kind === "past" && (x.spotsAsToday.you || x.spotsAsToday.opp)) ? " (a past day with no lineup on record in today's spots)" : ""}.
              </div>
            ) : null}
          </section>
          <Credit under />
        </>
      )}
    </div>
  );
}

/** What stands over a side's points, or on a category league's phone over his line in short. */
function PointsHead({ byStats }: { byStats: boolean }) {
  const { box } = useSport();
  return <span className={byStats ? `${s.muHeadCell} ${s.muShort}` : s.muHeadCell}>{byStats ? box.short?.label : "FPTS"}</span>;
}

/** Day or week: one day spot against spot, or the week so far player by player. */
function ScopeRail({ scope, byStats, onScope }: { scope: MatchupScope; byStats: boolean; onScope: (scope: MatchupScope) => void }) {
  const { spans } = useSport().words;
  return (
    <div className={`${dk.rail} ${s.muScope}`} role="radiogroup" aria-label="Matchup view">
      {(["day", "week"] as const).map((x) => {
        const on = scope === x;
        return (
          <button
            key={x}
            type="button"
            role="radio"
            aria-checked={on}
            className={`${dk.seg} ${on ? dk.segOn : ""}`}
            onClick={() => !on && onScope(x)}
            title={x === "day" ? "One day, your lineup against theirs, spot by spot (W)" : weekScopeTitle(byStats)}
          >
            {on ? <motion.span layoutId="mu-scope-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
            <span className={dk.segLabel}>{x === "day" ? spans[0] : spans[1]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A side's score for the week: ESPN's so far, and where it is headed. */
function WeekScoreSide({ name, now, byStats, facts, mirror = false }: { name: string; now: number; byStats: boolean; facts: string; mirror?: boolean }) {
  return (
    <div className={s.muSide} data-mirror={mirror}>
      <span className={dk.label}>{name}</span>
      <span className={s.muBig}>
        {byStats ? Math.round(now) : pts(now)}
        {byStats ? <span className={s.muBigSub}>cats</span> : null}
      </span>
      <span className={dk.sub}>{facts}</span>
    </div>
  );
}

/** The week so far: your players down the left, theirs down the right, each side best first. */
function WeekBoard({
  summary,
  source,
  now,
  playerDoor,
}: {
  summary: WeekSummary;
  source: DeskSource;
  now: { you: number; opp: number };
  playerDoor?: PlayerDoor;
}) {
  const sport = useSport();
  if (!summary.started) {
    const first = source.days[0];
    return <div className={s.muNote}>{first ? `The week starts ${sport.dayName(first)}: nothing has scored yet.` : "Nothing has scored yet."}</div>;
  }
  // Every bar is a share of the week's best counted total, on either side.
  const top = Math.max(1, ...summary.you.players.map((p) => p.counted), ...summary.opp.players.map((p) => p.counted));
  const note = weekNote(summary, source, now, sport.dayName);
  return (
    <>
      <div className={s.mwBox}>
        <div className={s.mw}>
          {source.format === "categories" ? (
            <>
              <StatList name={source.you.name} side={summary.you} who="you" playerDoor={playerDoor} />
              <StatList name={source.opp.name} side={summary.opp} who="opp" playerDoor={playerDoor} />
            </>
          ) : (
            <>
              <WeekList name={source.you.name} side={summary.you} top={top} who="you" playerDoor={playerDoor} />
              <WeekList name={source.opp.name} side={summary.opp} top={top} who="opp" playerDoor={playerDoor} />
            </>
          )}
        </div>
      </div>
      {note ? <div className={s.muNote}>{note}</div> : null}
    </>
  );
}

function WeekList({ name, side, top, who, playerDoor }: { name: string; side: WeekSide; top: number; who: "you" | "opp"; playerDoor?: PlayerDoor }) {
  return (
    <section className={s.mwList} data-side={who} aria-label={`${name}: players by points this week`}>
      <div className={`${s.mwRow} ${s.mwHead}`}>
        <span className={s.mwRank}>#</span>
        <span className={s.mwHeadName}>{name}</span>
        <span className={s.mwNum} title="Counted points per game that counted">
          /G
        </span>
        <span className={s.mwNum} title="Points scored on the bench or IR: they didn't count">
          BENCH
        </span>
        <span className={s.mwNum}>FPTS</span>
      </div>
      {side.players.map((p, i) => (
        <WeekRow key={p.id} p={p} rank={i + 1} top={top} playerDoor={playerDoor} />
      ))}
      <div className={`${s.mwRow} ${s.mwTotal}`}>
        <span className={s.mwRank} />
        <span className={s.mwName}>
          <span className={dk.label}>Counted</span>
        </span>
        <span className={s.mwAvg} />
        <span className={s.mwBench}>{side.benched !== 0 ? pts(side.benched) : ""}</span>
        <span className={s.mwFpts}>{pts(side.counted)}</span>
      </div>
    </section>
  );
}

/** The same in a category league: each player's stats in the games that counted. Where there is no room for them all, his line in short. */
function StatList({ name, side, who, playerDoor }: { name: string; side: WeekSide; who: "you" | "opp"; playerDoor?: PlayerDoor }) {
  const { box } = useSport();
  const columns = box.matchup;
  return (
    <section className={s.mwList} data-side={who} data-stats aria-label={`${name}: players' stats this week`} style={{ ["--mw-stats" as string]: columns.map((c) => `${c.width + 6}px`).join(" ") }}>
      <div className={`${s.mwRow} ${s.mwHead}`}>
        <span className={s.mwHeadName}>{name}</span>
        {columns.map((c) => (
          <span key={c.key} className={`${s.mwNum} ${s.mwStat}`}>
            {c.label}
          </span>
        ))}
        <span className={`${s.mwNum} ${s.mwShort}`}>{box.short?.label}</span>
      </div>
      {side.players.map((p) => (
        <div key={p.id} className={s.mwRow} data-played={p.games + p.benchGames > 0} data-gone={p.gone || undefined}>
          <Scorer p={p} playerDoor={playerDoor} />
          {columns.map((c) => (
            <span key={c.key} className={`${s.mwAvg} ${s.mwStat}`} data-live={p.live}>
              {p.games && p.line ? c.get(p.line) : ""}
            </span>
          ))}
          <span className={`${s.mwAvg} ${s.mwShort}`} data-live={p.live}>
            {p.games ? inShort(p.line, box) : ""}
          </span>
        </div>
      ))}
    </section>
  );
}

function WeekRow({ p, rank, top, playerDoor }: { p: WeekScorer; rank: number; top: number; playerDoor?: PlayerDoor }) {
  const played = p.games + p.benchGames > 0;
  return (
    <div className={s.mwRow} data-played={played} data-gone={p.gone || undefined}>
      <span className={s.mwRank}>{played ? rank : ""}</span>
      <Scorer p={p} playerDoor={playerDoor} />
      <span className={s.mwAvg}>{p.games ? pts(p.counted / p.games) : ""}</span>
      <span className={s.mwBench} title={p.benchGames ? `${pts(p.benched)} on the bench or IR: didn't count` : undefined}>
        {p.benchGames ? pts(p.benched) : ""}
      </span>
      <span className={s.mwFpts} data-live={p.live}>
        {p.games ? pts(p.counted) : "—"}
      </span>
      {p.counted > 0 ? <span className={s.mwShare} style={{ width: `${(p.counted / top) * 100}%` }} aria-hidden /> : null}
    </div>
  );
}

/** Who he is, and what he had of the week. */
function Scorer({ p, playerDoor }: { p: WeekScorer; playerDoor?: PlayerDoor }) {
  return (
    <span className={s.mwName}>
      <Headshot nbaId={p.nbaId} name={p.name} size={28} />
      <span className={s.muWho}>
        <PlayerLink nbaId={p.nbaId} onOpen={playerDoor?.(p.id) ?? null} className={s.muPlayer} title={`${p.name}'s stats`}>
          {p.name}
        </PlayerLink>
        <span className={s.muMeta}>
          {p.team || "—"}
          {" · "}
          {scorerFacts(p)}
          {p.live ? <span className={s.mwLive}>live</span> : null}
          {p.gone ? <span className={s.mwGone}>dropped</span> : null}
        </span>
      </span>
    </span>
  );
}

/** A side's day. `led`: a category league's, the categories it leads. */
function ScoreSide({ name, side, kind, led, mirror = false }: { name: string; side: DuelDay["you"]; kind: DuelDay["kind"]; led?: number; mirror?: boolean }) {
  const byStats = led != null;
  const { points, projected, facts } = daySide(side, kind, byStats);
  return (
    <div className={s.muSide} data-mirror={mirror}>
      <span className={dk.label}>{name}</span>
      <span className={s.muBig}>
        {byStats ? led : pts(points)}
        {projected || byStats ? <span className={s.muBigSub}>{[byStats && "cats", projected && "proj"].filter(Boolean).join(" ")}</span> : null}
      </span>
      <span className={dk.sub}>{facts || " "}</span>
    </div>
  );
}

function GroupRow({ label, note, tone }: { label: string; note?: string; tone?: string }) {
  return (
    <div className={s.muGroup}>
      <span className={dk.label} style={tone ? { color: tone } : undefined}>
        {label}
      </span>
      {note ? <span className={dk.sub}>{note}</span> : null}
    </div>
  );
}

function Duel({ row, past, date, byStats, onPlayer }: { row: DuelRow; past: boolean; date?: string; byStats: boolean; onPlayer?: (id: number) => void }) {
  return (
    <div className={s.muRow} data-group={row.group}>
      <Side side={row.you} edge={row.edge === "you"} past={past} date={date} byStats={byStats} onPlayer={onPlayer} />
      <span className={s.muSpine}>
        <span className={s.slotChip} data-group={row.group} data-in={row.you?.incoming}>
          {row.slot}
        </span>
      </span>
      <Side side={row.opp} edge={row.edge === "opp"} past={past} date={date} byStats={byStats} mirror blank={row.group === "drop"} onPlayer={onPlayer} />
    </div>
  );
}

/** A side's cells, built left to right as your side reads; the opponent's are the same, reversed. */
function Side({
  side,
  edge,
  past,
  date,
  byStats,
  mirror = false,
  blank: quiet = false,
  onPlayer,
}: {
  side: Fighter | null;
  edge: boolean;
  past: boolean;
  /** The lineup day's date, which a game is on where it carries none of its own. */
  date?: string;
  /** A category league: his stats, projected ones too, and no points to lead a spot by. */
  byStats: boolean;
  mirror?: boolean;
  /** No spot to fill on this side (the drop row's opponent side): leave it unlabelled. */
  blank?: boolean;
  onPlayer?: (id: number) => void;
}) {
  const sport = useSport();
  const { weekly, box } = sport;
  const columns = box.matchup;
  const gameTime = useGameTime();
  if (!side) {
    const blank = [
      <span key="name" className={s.muName} data-mirror={mirror}>
        {quiet ? null : <span className={dk.sub}>empty</span>}
      </span>,
      <span key="stats" className={s.muSpan} style={{ gridColumn: `span ${columns.length}` }} />,
      <span key="fpts" className={byStats ? `${s.muFpts} ${s.muShort}` : s.muFpts} />,
    ];
    return <>{mirror ? blank.reverse() : blank}</>;
  }
  const g = side.game;
  // Injury status is today's: on a day already played it would misdescribe the game.
  const health = past ? "ok" : healthOf(side.injury);
  const status = gameState(g);
  // Its start says the day too where a lineup covers a week: a phone leaves his own team out to make room
  const dated = weekly && status === "upcoming";
  const name = (
    <span
      key="name"
      className={s.muName}
      data-mirror={mirror}
      data-health={health}
      data-staged={side.staged}
      data-incoming={side.incoming}
      data-shifted={side.shifted || undefined}
      data-outgoing={side.outgoing || undefined}
      title={side.shifted ? `${side.name} moves here to make room for the free agent` : side.outgoing ? `${side.name} is dropped for the free agent` : onPlayer ? `${side.name}'s stats` : undefined}
      {...(onPlayer
        ? {
            role: "button",
            tabIndex: 0,
            "data-clickable": true,
            onClick: () => onPlayer(side.id),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onPlayer(side.id);
            },
          }
        : {})}
    >
      <Headshot nbaId={side.nbaId} name={side.name} size={28} onCourt={g?.onCourt ?? false} />
      <span className={s.muWho}>
        <span className={s.muPlayer}>{side.name}</span>
        <span className={s.muMeta} data-dated={dated || undefined}>
          <span className={s.muOwn}>
            {side.team || "—"}
            {" ·"}
          </span>
          <span data-status={status} className={s.muGameNote}>
            {dated && !g?.opp?.startsWith("@") ? <span className={s.muVs}>vs </span> : null}
            {gameNote(g, sport, gameTime, date)}
          </span>
          {(g?.out && !past) || health === "out" ? <span className={`${s.inj}`}>OUT</span> : health === "dtd" ? <span className={`${s.inj} ${s.injSoft}`}>DTD</span> : null}
        </span>
      </span>
    </span>
  );
  const ahead = byStats && status === "upcoming";
  const line = (ahead ? g?.expected : g?.line) ?? null;
  const stats = line ? (
    columns.map((c) => (
      <span key={c.key} className={ahead ? `${s.muStat} ${s.muProj}` : s.muStat} data-words={c.words} data-mirror={mirror} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
        {c.get(line)}
      </span>
    ))
  ) : (
    <span key="span" className={s.muSpan} style={{ gridColumn: `span ${columns.length}` }} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {status === "dnp" ? "did not play" : status === "out" ? "ruled out" : ""}
    </span>
  );
  const fpts = (
    <span key="fpts" className={byStats ? `${s.muFpts} ${s.muShort}` : s.muFpts} data-edge={edge && !byStats} data-counts={side.counts} data-status={status} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {byStats ? <span className={ahead ? s.muProj : undefined}>{inShort(line, box)}</span> : side.fpts == null ? "—" : side.projected ? <span className={s.muProj}>{pts(side.fpts)}</span> : pts(side.fpts)}
    </span>
  );
  const cells = [name, ...(Array.isArray(stats) ? stats : [stats]), fpts];
  return <>{mirror ? cells.reverse() : cells}</>;
}

/** `score`: a category league's day, the categories each side leads. */
function TotalRow({ md, score }: { md: DuelDay; score: CategoryScore | null }) {
  const columns = useSport().box.matchup;
  const future = md.kind === "future";
  const side = (x: DuelDay["you"], mirror: boolean) => {
    const line = x.hasLine ? x.line : score && future ? x.expected : null;
    const cells = [
      <span key="name" className={`${s.muName} ${s.muTotalName}`} data-mirror={mirror}>
        <span className={dk.label}>{future ? "Projected" : "Counted"}</span>
      </span>,
      ...(line
        ? columns.map((c) => (
            <span key={c.key} className={s.muStat} data-total>
              {c.words ? null : c.get(line)}
            </span>
          ))
        : [<span key="span" className={s.muSpan} style={{ gridColumn: `span ${columns.length}` }} />]),
      <span key="fpts" className={`${s.muFpts} ${s.muFptsTotal} ${score ? s.muShort : ""}`}>
        {score ? score[mirror ? "opp" : "you"] : pts(future ? x.projected : x.actual)}
      </span>,
    ];
    return mirror ? cells.reverse() : cells;
  };
  const lead = score?.you ?? (future ? md.you.projected : md.you.actual) ?? 0;
  const trail = score?.opp ?? (future ? md.opp.projected : md.opp.actual) ?? 0;
  return (
    <div className={`${s.muRow} ${s.muTotal}`}>
      {side(md.you, false)}
      <span className={s.muSpine}>
        <span className={`${dk.chip} ${lead > trail ? dk.up : lead < trail ? dk.down : dk.flat}`} style={{ padding: "0 4px" }}>
          {score ? marginText(lead - trail, 0) : lead === trail ? "even" : lead > trail ? "+" + (lead - trail).toFixed(1) : (lead - trail).toFixed(1).replace("-", "−")}
        </span>
      </span>
      {side(md.opp, true)}
    </div>
  );
}

/** One stat: your share from the left, theirs from the right; the longer side is winning. */
function Bar({ bar }: { bar: StatBar }) {
  return (
    <div className={s.muBar} data-headline={bar.headline}>
      <span className={s.muBarLabel}>
        {bar.label}
        {bar.lowerIsBetter ? <span className={dk.sub}> ↓</span> : null}
        {bar.projected ? <span className={dk.sub}> proj</span> : null}
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "you"}>
        {barText(bar, bar.you)}
      </span>
      <span className={s.muTrack}>
        <motion.span className={s.muFillYou} initial={false} animate={{ width: `${barShare(bar) * 100}%` }} transition={{ type: "spring", stiffness: 260, damping: 32 }} />
        <span className={s.muFillOpp} />
        <span className={s.muMid} />
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "opp"} data-side="opp">
        {barText(bar, bar.opp)}
      </span>
      <span className={s.muBarEdge} data-leader={bar.leader ?? "even"}>
        {bar.leader === "you" ? "you" : bar.leader === "opp" ? "them" : "even"}
      </span>
    </div>
  );
}
