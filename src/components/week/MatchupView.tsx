"use client";

import { Fragment, useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink, type PlayerDoor } from "@/components/desk/PlayerLink";
import { Credit } from "@/components/desk/Credit";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import dk from "@/components/desk/desk.module.css";
import { ADJUSTED, chanceOf, healthOf, isUnlikely, playSay } from "@cv/core/lib/week-grid";
import type { DeskSource, DuelDay, DuelRow, DuelView, Fighter, StatBar, StatLine, WeekScorer, WeekSide, WeekSummary } from "@cv/core/types/week-desk";
import type { BoxScore, PlayerKind, Sport, StatColumn } from "@cv/core/lib/sports";
import { columnTotal, scoreOf, type CategoryScore } from "@cv/core/desks/week/categories";
import { marginText, periodRange, pts } from "@cv/core/desks/week/format";
import { barLabel, barShare, barText, daySide, gameNote, gameState, scorerFacts, spotsNote, weekNote, weekScopeTitle, weekSide } from "@cv/core/desks/week/say";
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
  return { ["--mu-cols" as string]: [NAME, statTracks(cols), ...fpts, `${SPINE}px`, ...fpts, statTracks(mirrorOf(cols)), NAME].join(" ") } as React.CSSProperties;
};
/** The table's least width: its widest rows'. */
const tableMin = (rows: ReadonlyArray<readonly StatColumn[]>, byStats: boolean) =>
  `${2 * (190 + Math.max(...rows.map((cols) => cols.reduce((a, c) => a + c.width, 0))) + (byStats ? 0 : FPTS)) + SPINE}px`;

/** The starters' spots that share their columns: all of them, or the hitters' and then the pitchers'. */
interface Section {
  kind: PlayerKind | null;
  columns: readonly StatColumn[];
  rows: DuelRow[];
}

function sectionsOf({ box, kinds, kindOf }: Sport, categories: DeskSource["categories"] | null, active: DuelRow[]): Section[] {
  const whole: Section = { kind: null, columns: box.matchup, rows: active };
  if (!kinds) return [whole];
  const each = kinds.map((kind) => ({ kind, columns: kind.columns(categories), rows: active.filter((r) => kindOf(r.slot) === kind) }));
  return [...each, { ...whole, rows: active.filter((r) => !kindOf(r.slot)) }].filter((x) => x.rows.length);
}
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
  const sport = useSport();
  const { box, words, weekly, dayName } = sport;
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
  const sections = sectionsOf(sport, byStats ? source.categories : null, active);
  // A sport with kinds of player has no columns of all: its bench is in words, and each section has a total of its own
  const columns = box.matchup;
  const duel = (r: DuelRow, cols: readonly StatColumn[] = columns) => (
    <Duel key={r.key} row={r} columns={cols} past={md.kind === "past"} date={d?.date} byStats={byStats} onPlayer={onPlayer} />
  );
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
          <div className={s.muTable} style={{ ...tableVars(columns, byStats), ["--mu-min" as string]: tableMin([columns, ...sections.map((x) => x.columns)], byStats) }} data-stats={byStats || undefined}>
            {sections.map(({ kind, columns: cols, rows }) => {
              const part = (
                <Fragment key="all">
                  <div className={`${s.muRow} ${s.muHead}`}>
                    <HeadName name={source.you.name} kind={kind} />
                    {cols.map((c) => (
                      <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`} data-words={c.words}>
                        {c.label}
                      </span>
                    ))}
                    <PointsHead byStats={byStats} />
                    <span className={s.muHeadCell} />
                    <PointsHead byStats={byStats} />
                    {mirrorOf(cols).map((c) => (
                      <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`} data-words={c.words} data-mirror>
                        {c.label}
                      </span>
                    ))}
                    <HeadName name={source.opp.name} kind={kind} mirror />
                  </div>
                  {rows.map((r) => duel(r, cols))}
                  {kind ? <KindTotal md={md} label={kind.label} columns={cols} byStats={byStats} /> : null}
                </Fragment>
              );
              // In a box of its own, its head stays in view over its own rows alone
              return kind ? (
                <div key={kind.key} style={tableVars(cols, byStats)}>
                  {part}
                </div>
              ) : (
                part
              );
            })}
            <TotalRow md={md} score={score} columns={columns} />
            {bench.length ? <GroupRow label="Bench" note="games here don't count" /> : null}
            {bench.map((r) => duel(r))}
            {ir.length ? <GroupRow label="IR" /> : null}
            {ir.map((r) => duel(r))}
            {drop.length ? <GroupRow label="Dropping" note="leaves the roster for the free agent: his games stop counting" tone="var(--down)" /> : null}
            {drop.map((r) => duel(r))}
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

/** Whose side it is, and where the hitters and the pitchers have heads of their own, which they are. */
function HeadName({ name, kind, mirror = false }: { name: string; kind: PlayerKind | null; mirror?: boolean }) {
  return (
    <span className={s.muHeadName} style={mirror ? { textAlign: "right" } : undefined}>
      {kind ? <span className={s.muHeadTeam}>{name}</span> : name}
      {kind ? <span>{kind.label}</span> : null}
    </span>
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
              <StatList name={source.you.name} side={summary.you} categories={source.categories} who="you" playerDoor={playerDoor} />
              <StatList name={source.opp.name} side={summary.opp} categories={source.categories} who="opp" playerDoor={playerDoor} />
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
function StatList({ name, side, categories, who, playerDoor }: { name: string; side: WeekSide; categories: DeskSource["categories"]; who: "you" | "opp"; playerDoor?: PlayerDoor }) {
  const { box, kinds } = useSport();
  // Who did nothing that counted has no kind here, and no stats to show: he comes last
  const parts = kinds
    ? [
        ...kinds.map((kind) => ({ kind, columns: kind.columns(categories), players: side.players.filter((p) => p.line && kind.did(p.line)) })),
        { kind: null, columns: [], players: side.players.filter((p) => !p.line || !kinds.some((kind) => kind.did(p.line!))) },
      ].filter((part) => part.players.length)
    : [{ kind: null, columns: box.matchup, players: side.players }];
  return (
    <section className={s.mwList} data-side={who} data-stats aria-label={`${name}: players' stats this week`}>
      {parts.map((part) => (
        <StatPart key={part.kind?.key ?? "all"} name={name} {...part} playerDoor={playerDoor} />
      ))}
    </section>
  );
}

/** The players of it who share their columns. */
function StatPart({ name, kind, columns, players, playerDoor }: { name: string; kind: PlayerKind | null; columns: readonly StatColumn[]; players: WeekScorer[]; playerDoor?: PlayerDoor }) {
  const { boxOf, kinds } = useSport();
  const box = boxOf(kind);
  return (
    <div style={{ ["--mw-stats" as string]: columns.map((c) => `${c.width + 6}px`).join(" ") }}>
      <div className={`${s.mwRow} ${s.mwHead}`}>
        <span className={s.mwHeadName}>
          {kinds ? <span className={s.muHeadTeam}>{name}</span> : name}
          {kinds ? <span>{kind?.label ?? "Not counted"}</span> : null}
        </span>
        {columns.map((c) => (
          <span key={c.key} className={`${s.mwNum} ${s.mwStat}`}>
            {c.label}
          </span>
        ))}
        <span className={`${s.mwNum} ${s.mwShort}`}>{columns.length ? box.short?.label : null}</span>
      </div>
      {players.map((p) => (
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
    </div>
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
        {projected || byStats ? <span className={s.muBigSub}>{[byStats && "cats", projected && (byStats ? "proj" : ADJUSTED)].filter(Boolean).join(" ")}</span> : null}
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

function Duel({ row, columns, past, date, byStats, onPlayer }: { row: DuelRow; columns: readonly StatColumn[]; past: boolean; date?: string; byStats: boolean; onPlayer?: (id: number) => void }) {
  const { boxOf, kindOf } = useSport();
  const box = boxOf(kindOf(row.slot));
  return (
    <div className={s.muRow} data-group={row.group}>
      <Side side={row.you} box={box} columns={columns} edge={row.edge === "you"} past={past} date={date} byStats={byStats} onPlayer={onPlayer} />
      <span className={s.muSpine}>
        <span className={s.slotChip} data-group={row.group} data-in={row.you?.incoming}>
          {row.slot}
        </span>
      </span>
      <Side side={row.opp} box={box} columns={columns} edge={row.edge === "opp"} past={past} date={date} byStats={byStats} mirror blank={row.group === "drop"} onPlayer={onPlayer} />
    </div>
  );
}

/** A side's cells, built left to right as your side reads; the opponent's are the same, reversed. */
function Side({
  side,
  box,
  columns,
  edge,
  past,
  date,
  byStats,
  mirror = false,
  blank: quiet = false,
  onPlayer,
}: {
  side: Fighter | null;
  /** Both are his spot's. */
  box: BoxScore;
  columns: readonly StatColumn[];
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
  const { weekly } = sport;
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
  const ahead = status === "upcoming";
  const chance = ahead ? chanceOf(g, side.injury) : null;
  const points = (ahead ? g?.ifPlays : null) ?? side.fpts;
  // Its start says the day too where a lineup covers a week: a phone leaves his own team out to make room
  const dated = weekly && ahead;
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
          {(g?.out && !past) || health === "out" ? <span className={`${s.inj}`}>OUT</span> : chance != null ? <span className={`${s.inj} ${s.injSoft}`} title={playSay(chance)!}>{chance}%</span> : health === "dtd" ? <span className={`${s.inj} ${s.injSoft}`}>DTD</span> : null}
        </span>
      </span>
    </span>
  );
  const expected = byStats && ahead;
  const line = (expected ? g?.expected : g?.line) ?? null;
  const stats = line ? (
    columns.map((c) => (
      <span key={c.key} className={expected ? `${s.muStat} ${s.muProj}` : s.muStat} data-words={c.words} data-mirror={mirror} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
        {c.get(line)}
      </span>
    ))
  ) : (
    <span key="span" className={s.muSpan} style={{ gridColumn: `span ${columns.length}` }} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {status === "dnp" ? "did not play" : status === "out" ? "ruled out" : status === "rests" ? "not starting" : ""}
    </span>
  );
  const fpts = (
    <span key="fpts" className={byStats ? `${s.muFpts} ${s.muShort}` : s.muFpts} data-edge={edge && !byStats} data-counts={side.counts} data-status={status} data-unlikely={isUnlikely(chance) || undefined} title={chance != null && !byStats && points !== side.fpts ? `${playSay(chance)} · ${ADJUSTED} ${pts(side.fpts)}` : undefined} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {byStats ? <span className={expected ? s.muProj : undefined}>{inShort(line, box)}</span> : points == null ? "—" : side.projected ? <span className={s.muProj}>{pts(points)}</span> : pts(points)}
    </span>
  );
  const cells = [name, ...(Array.isArray(stats) ? stats : [stats]), fpts];
  return <>{mirror ? cells.reverse() : cells}</>;
}

/** What a side's starters did that day, or in a category league are to do. */
const lineOfDay = (x: DuelDay["you"], future: boolean, byStats: boolean): StatLine | null => (x.hasLine ? x.line : byStats && future ? x.expected : null) ?? null;

/** What the hitters did, or the pitchers, in their own columns. The day's points are both kinds' (`TotalRow`). A phone has no room for it. */
function KindTotal({ md, label, columns, byStats }: { md: DuelDay; label: string; columns: readonly StatColumn[]; byStats: boolean }) {
  const future = md.kind === "future";
  const lines = [lineOfDay(md.you, future, byStats), lineOfDay(md.opp, future, byStats)];
  if (!lines.some(Boolean)) return null;
  const side = (line: StatLine | null, mirror: boolean) => {
    const cells = [
      <span key="name" className={`${s.muName} ${s.muTotalName}`} data-mirror={mirror}>
        <span className={dk.label}>{label}</span>
      </span>,
      ...columns.map((c) => (
        <span key={c.key} className={s.muStat} data-total>
          {line ? columnTotal(c, line) : null}
        </span>
      )),
      <span key="fpts" className={byStats ? `${s.muFpts} ${s.muShort}` : s.muFpts} />,
    ];
    return <Fragment key={mirror ? "opp" : "you"}>{mirror ? cells.reverse() : cells}</Fragment>;
  };
  return (
    <div className={`${s.muRow} ${s.muTotal} ${s.muKindTotal}`}>
      {side(lines[0], false)}
      <span className={s.muSpine} />
      {side(lines[1], true)}
    </div>
  );
}

/** `score`: a category league's day, the categories each side leads. */
function TotalRow({ md, score, columns }: { md: DuelDay; score: CategoryScore | null; columns: readonly StatColumn[] }) {
  const future = md.kind === "future";
  const side = (x: DuelDay["you"], mirror: boolean) => {
    const line = lineOfDay(x, future, !!score);
    const cells = [
      <span key="name" className={`${s.muName} ${s.muTotalName}`} data-mirror={mirror}>
        <span className={dk.label}>{!future ? "Counted" : score ? "Projected" : ADJUSTED}</span>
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
  const sport = useSport();
  return (
    <div className={s.muBar} data-headline={bar.headline}>
      <span className={s.muBarLabel}>
        {barLabel(bar, sport)}
        {bar.lowerIsBetter ? <span className={dk.sub}> ↓</span> : null}
        {bar.projected ? <span className={dk.sub}> proj</span> : null}
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "you"}>
        {barText(bar, "you", sport)}
      </span>
      <span className={s.muTrack}>
        <motion.span className={s.muFillYou} initial={false} animate={{ width: `${barShare(bar) * 100}%` }} transition={{ type: "spring", stiffness: 260, damping: 32 }} />
        <span className={s.muFillOpp} />
        <span className={s.muMid} />
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "opp"} data-side="opp">
        {barText(bar, "opp", sport)}
      </span>
      <span className={s.muBarEdge} data-leader={bar.leader ?? "even"}>
        {bar.leader === "you" ? "you" : bar.leader === "opp" ? "them" : bar.without ? "—" : "even"}
      </span>
    </div>
  );
}
