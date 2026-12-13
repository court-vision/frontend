"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink, type PlayerDoor } from "@/components/desk/PlayerLink";
import dk from "@/components/desk/desk.module.css";
import { buildMatchupDay, dayBars, weekBars, type DuelRow, type DuelSide, type MatchupDay, type StatBar } from "@/lib/matchup-day";
import { weekSummary, type WeekScorer, type WeekSide, type WeekSummary } from "@/lib/matchup-week";
import { healthOf, type StatLine, type WeekGrid, type WeekSource } from "@/lib/week-grid";
import { useViewerZone } from "@/hooks/useViewerZone";
import { monthDay, oppShort, periodRange, pts, tip } from "./format";
import s from "./week.module.css";

/** The box score columns, read outward from the middle on the opponent's side. */
const STATS: Array<{ key: string; label: string; width: number; get: (l: StatLine) => string }> = [
  { key: "min", label: "MIN", width: 36, get: (l) => (l.min != null ? String(l.min) : "—") },
  { key: "pts", label: "P", width: 32, get: (l) => String(l.pts) },
  { key: "reb", label: "R", width: 32, get: (l) => String(l.reb) },
  { key: "ast", label: "A", width: 32, get: (l) => String(l.ast) },
  { key: "stl", label: "STL", width: 34, get: (l) => String(l.stl) },
  { key: "blk", label: "BLK", width: 34, get: (l) => String(l.blk) },
  { key: "fg", label: "FG", width: 46, get: (l) => `${l.fgm}/${l.fga}` },
  { key: "ft", label: "FT", width: 42, get: (l) => `${l.ftm}/${l.fta}` },
  { key: "3pm", label: "3PM", width: 36, get: (l) => String(l.fg3m) },
  { key: "tov", label: "TO", width: 32, get: (l) => String(l.tov) },
];
const NAME = "minmax(190px, 1fr)";
const FPTS = 60;
const SPINE = 54;
const statTracks = (cols: typeof STATS) => cols.map((c) => `minmax(${c.width}px, ${c.width / 34}fr)`).join(" ");
const MIRROR = [...STATS].reverse();
const TEMPLATE = [NAME, statTracks(STATS), `${FPTS}px`, `${SPINE}px`, `${FPTS}px`, statTracks(MIRROR), NAME].join(" ");
const MIN_WIDTH = 2 * (190 + STATS.reduce((a, c) => a + c.width, 0) + FPTS) + SPINE;
/** The table's tracks for its rows. A phone keeps only the duel: name, points, the spot, points, name. */
const TABLE_VARS = { ["--mu-cols" as string]: TEMPLATE, ["--mu-min" as string]: `${MIN_WIDTH}px` } as React.CSSProperties;

/** One day, spot against spot; or the week so far, each side's players ranked by the points that counted. */
export type MatchupScope = "day" | "week";

interface MatchupViewProps {
  grid: WeekGrid;
  /** The week as ESPN holds it (no staged moves, no previewed add): what the week's summary counts. */
  heldGrid?: WeekGrid | null;
  source: WeekSource;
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

export function MatchupView({ grid, heldGrid, source, day, todayIndex, onDay, scope = "day", onScope, onPlayer, playerDoor }: MatchupViewProps) {
  const days = useMemo(() => source.days.map((d) => buildMatchupDay(source, grid, d.index)), [source, grid]);
  const md = days[day] ?? days[0];
  const [barScope, setBarScope] = useState<"day" | "week">("day");
  const bars = useMemo(() => (barScope === "day" ? dayBars(md, source) : weekBars(days, source, grid)), [barScope, md, days, source, grid]);
  // The week's summary, its scoreboard included, reads what ESPN holds: the days built above carry
  // any staging or preview.
  const held = heldGrid ?? grid;
  const summary = useMemo(
    () => (scope === "week" ? weekSummary(source, held, held !== grid ? undefined : days) : null),
    [scope, source, held, grid, days]
  );
  if (!md) return null;
  const d = source.days[md.day];
  // A spot neither side fills (an empty IR) is not worth a row.
  const filled = md.rows.filter((r) => r.you || r.opp);
  const active = filled.filter((r) => r.group === "active");
  const bench = filled.filter((r) => r.group === "bench");
  const ir = filled.filter((r) => r.group === "ir");
  const drop = filled.filter((r) => r.group === "drop");
  const label = d.kind === "today" ? "Today" : d.kind === "past" ? "Final" : "Ahead";
  // A finished week (every day played): its scores are finals, with nothing left to project.
  const over = source.days.length > 0 && source.days.every((x) => x.kind === "past");

  return (
    <div className={s.mu}>
      <div className={s.muScore}>
        {summary ? (
          <WeekScoreSide name={source.you.name} now={held.now.you} projected={over ? null : held.projected.you} live={liveCount(summary.you)} />
        ) : (
          <ScoreSide name={source.you.name} side={md.you} kind={md.kind} />
        )}
        <div className={s.muCenter}>
          {/* A phone's toolbar scrolls its day picker out of sight; elsewhere the picker carries WEEK. */}
          {onScope ? <ScopeRail scope={scope} onScope={onScope} /> : null}
          {summary ? (
            <span className={s.muDayText}>
              <span className={s.muDayName}>Week {source.period}</span>
              <span className={dk.label}>{source.days.length ? periodRange(source.days[0].date, source.days[source.days.length - 1].date) : ""}</span>
            </span>
          ) : (
            <div className={s.muDay}>
              <button type="button" className={dk.iconBtn} disabled={md.day === 0} onClick={() => onDay(md.day - 1)} aria-label="Previous day" title="Previous day ([)">
                <ChevronLeft size={15} />
              </button>
              <span className={s.muDayText}>
                <span className={s.muDayName}>
                  {d.dow} {monthDay(d.date)}
                </span>
                <span className={dk.label} style={d.kind === "today" ? { color: "var(--accent)" } : undefined}>
                  {d.index === todayIndex && d.kind === "today" ? "Live · today" : label}
                </span>
              </span>
              <button type="button" className={dk.iconBtn} disabled={md.day === source.days.length - 1} onClick={() => onDay(md.day + 1)} aria-label="Next day" title="Next day (])">
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
        {summary ? (
          <WeekScoreSide name={source.opp.name} now={held.now.opp} projected={over ? null : held.projected.opp} live={liveCount(summary.opp)} mirror />
        ) : (
          <ScoreSide name={source.opp.name} side={md.opp} kind={md.kind} mirror />
        )}
      </div>

      {summary ? (
        <WeekBoard summary={summary} source={source} now={held.now} playerDoor={playerDoor} />
      ) : (
        <>
          <div className={s.muTable} style={TABLE_VARS}>
            <div className={`${s.muRow} ${s.muHead}`}>
              <span className={s.muHeadName}>{source.you.name}</span>
              {STATS.map((c) => (
                <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`}>
                  {c.label}
                </span>
              ))}
              <span className={s.muHeadCell}>FPTS</span>
              <span className={s.muHeadCell} />
              <span className={s.muHeadCell}>FPTS</span>
              {MIRROR.map((c) => (
                <span key={c.key} className={`${s.muHeadCell} ${s.muHeadStat}`}>
                  {c.label}
                </span>
              ))}
              <span className={s.muHeadName} style={{ textAlign: "right" }}>
                {source.opp.name}
              </span>
            </div>
            {active.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} onPlayer={onPlayer} />
            ))}
            <TotalRow md={md} />
            {bench.length ? <GroupRow label="Bench" note="games here don't count" /> : null}
            {bench.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} onPlayer={onPlayer} />
            ))}
            {ir.length ? <GroupRow label="IR" /> : null}
            {ir.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} onPlayer={onPlayer} />
            ))}
            {drop.length ? <GroupRow label="Dropping" note="leaves the roster for the free agent: his games stop counting" tone="var(--down)" /> : null}
            {drop.map((r) => (
              <Duel key={r.key} row={r} past={md.kind === "past"} date={d?.date} onPlayer={onPlayer} />
            ))}
          </div>

          {md.spotsAsToday.you || md.spotsAsToday.opp ? (
            <div className={s.muNote}>
              {md.kind !== "past"
                ? "The opponent's spots are today's, carried forward as ESPN does unless they set this day themselves."
                : md.spotsAsToday.you && md.spotsAsToday.opp
                  ? "No lineup is on record for this day: both sides sit in today's spots, so stat totals are approximate. Point totals are ESPN's."
                  : `No lineup is on record for ${md.spotsAsToday.you ? "your side" : "their side"} this day: it sits in today's spots, so its stat totals are approximate. Point totals are ESPN's.`}
            </div>
          ) : null}

          <section className={s.muBars} aria-label="Who's winning">
            <div className={s.muBarsHead}>
              <span className={dk.label}>Who&apos;s winning</span>
              <div className={dk.rail} role="radiogroup" aria-label="Scope">
                {(["day", "week"] as const).map((x) => {
                  const on = barScope === x;
                  return (
                    <button key={x} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setBarScope(x)}>
                      {on ? <motion.span layoutId="scope-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                      <span className={dk.segLabel}>{x === "day" ? `${d.dow.toUpperCase()} ${monthDay(d.date)}` : `WEEK ${source.period}`}</span>
                    </button>
                  );
                })}
              </div>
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
        </>
      )}
    </div>
  );
}

/** Day or week: one day spot against spot, or the week so far player by player. */
function ScopeRail({ scope, onScope }: { scope: MatchupScope; onScope: (scope: MatchupScope) => void }) {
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
            title={x === "day" ? "One day, your lineup against theirs, spot by spot (W)" : "The week so far: each side's players ranked by the points that counted (W)"}
          >
            {on ? <motion.span layoutId="mu-scope-pill" className={dk.segPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
            <span className={dk.segLabel}>{x === "day" ? "DAY" : "WEEK"}</span>
          </button>
        );
      })}
    </div>
  );
}

const liveCount = (side: WeekSide) => side.players.filter((p) => p.live).length;

/** A side's score for the week: ESPN's so far, and where it is headed (`projected` null: the week is over). */
function WeekScoreSide({ name, now, projected, live, mirror = false }: { name: string; now: number; projected: number | null; live: number; mirror?: boolean }) {
  const parts = [projected == null ? "final" : `proj ${pts(projected)}`, live ? `${live} live` : null].filter(Boolean);
  return (
    <div className={s.muSide} data-mirror={mirror}>
      <span className={dk.label}>{name}</span>
      <span className={s.muBig}>{pts(now)}</span>
      <span className={dk.sub}>{parts.join(" · ")}</span>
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
  source: WeekSource;
  now: { you: number; opp: number };
  playerDoor?: PlayerDoor;
}) {
  if (!summary.started) {
    const first = source.days[0];
    return <div className={s.muNote}>{first ? `The week starts ${first.dow} ${monthDay(first.date)}: nothing has scored yet.` : "Nothing has scored yet."}</div>;
  }
  // Every bar is a share of the week's best counted total, on either side.
  const top = Math.max(1, ...summary.you.players.map((p) => p.counted), ...summary.opp.players.map((p) => p.counted));
  const cats = source.format === "categories";
  const dayName = (i: number) => {
    const x = source.days[i];
    return x ? `${x.dow} ${monthDay(x.date)}` : "";
  };
  // Points the players add up to that aren't ESPN's score: a day with no lineup on record, or a stat correction.
  const off = (side: WeekSide, espn: number) => !cats && Math.abs(side.counted - espn) >= 0.5;
  return (
    <>
      <div className={s.mw}>
        <WeekList name={source.you.name} side={summary.you} top={top} who="you" playerDoor={playerDoor} />
        <WeekList name={source.opp.name} side={summary.opp} top={top} who="opp" playerDoor={playerDoor} />
      </div>
      {summary.approximate.length || cats || off(summary.you, now.you) || off(summary.opp, now.opp) ? (
        <div className={s.muNote}>
          {[
            cats ? "Your league scores categories: players are ranked by fantasy points." : null,
            summary.approximate.length
              ? `No lineup is on record for ${summary.approximate.map(dayName).join(", ")}, so who counted ${summary.approximate.length > 1 ? "those days" : "that day"} is approximate.`
              : null,
            off(summary.you, now.you) || off(summary.opp, now.opp)
              ? `Players' counted points add up to ${pts(summary.you.counted)} and ${pts(summary.opp.counted)}; ESPN's score is ${pts(now.you)} to ${pts(now.opp)}.`
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </div>
      ) : null}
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

function WeekRow({ p, rank, top, playerDoor }: { p: WeekScorer; rank: number; top: number; playerDoor?: PlayerDoor }) {
  const played = p.games + p.benchGames > 0;
  const meta = [
    p.games ? `${p.games} ${p.games === 1 ? "game" : "games"}` : null,
    p.benchGames ? `${p.benchGames} on bench` : null,
    played ? null : "no games",
  ].filter(Boolean);
  return (
    <div className={s.mwRow} data-played={played} data-gone={p.gone || undefined}>
      <span className={s.mwRank}>{played ? rank : ""}</span>
      <span className={s.mwName}>
        <Headshot nbaId={p.nbaId} name={p.name} size={28} />
        <span className={s.muWho}>
          <PlayerLink nbaId={p.nbaId} onOpen={playerDoor?.(p.id) ?? null} className={s.muPlayer} title={`${p.name}'s stats`}>
            {p.name}
          </PlayerLink>
          <span className={s.muMeta}>
            {p.team || "—"}
            {" · "}
            {meta.join(" · ")}
            {p.live ? <span className={s.mwLive}>live</span> : null}
            {p.gone ? <span className={s.mwGone}>dropped</span> : null}
          </span>
        </span>
      </span>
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

function ScoreSide({ name, side, kind, mirror = false }: { name: string; side: MatchupDay["you"]; kind: MatchupDay["kind"]; mirror?: boolean }) {
  const main = kind === "future" ? side.projected : side.actual;
  const parts = [
    kind === "today" && side.projected != null ? `proj ${pts(side.projected)}` : null,
    side.live ? `${side.live} live` : null,
    side.done && kind === "today" ? `${side.done} final` : null,
    side.toPlay ? `${side.toPlay} to play` : null,
  ].filter(Boolean);
  return (
    <div className={s.muSide} data-mirror={mirror}>
      <span className={dk.label}>{name}</span>
      <span className={s.muBig}>
        {pts(main)}
        {kind === "future" ? <span className={s.muBigSub}>proj</span> : null}
      </span>
      <span className={dk.sub}>{parts.join(" · ") || (kind === "past" ? "final" : " ")}</span>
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

function Duel({ row, past, date, onPlayer }: { row: DuelRow; past: boolean; date?: string; onPlayer?: (id: number) => void }) {
  return (
    <div className={s.muRow} data-group={row.group}>
      <Side side={row.you} edge={row.edge === "you"} past={past} date={date} onPlayer={onPlayer} />
      <span className={s.muSpine}>
        <span className={s.slotChip} data-group={row.group} data-in={row.you?.incoming}>
          {row.slot}
        </span>
      </span>
      <Side side={row.opp} edge={row.edge === "opp"} past={past} date={date} mirror blank={row.group === "drop"} onPlayer={onPlayer} />
    </div>
  );
}

/** A side's cells, built left to right as your side reads; the opponent's are the same, reversed. */
function Side({
  side,
  edge,
  past,
  date,
  mirror = false,
  blank: quiet = false,
  onPlayer,
}: {
  side: DuelSide | null;
  edge: boolean;
  past: boolean;
  /** The day's NBA date, which a tip is on. */
  date?: string;
  mirror?: boolean;
  /** No spot to fill on this side (the drop row's opponent side): leave it unlabelled. */
  blank?: boolean;
  onPlayer?: (id: number) => void;
}) {
  const tz = useViewerZone();
  if (!side) {
    const blank = [
      <span key="name" className={s.muName} data-mirror={mirror}>
        {quiet ? null : <span className={dk.sub}>empty</span>}
      </span>,
      <span key="stats" className={s.muSpan} style={{ gridColumn: `span ${STATS.length}` }} />,
      <span key="fpts" className={s.muFpts} />,
    ];
    return <>{mirror ? blank.reverse() : blank}</>;
  }
  const g = side.game;
  // Injury status is today's: on a day already played it would misdescribe the game.
  const health = past ? "ok" : healthOf(side.injury);
  const status = !g
    ? "none"
    : g.out
      ? "out"
      : g.status === "live"
        ? "live"
        : g.status === "final"
          ? g.fpts == null
            ? "dnp"
            : "final"
          : "upcoming";
  const gameNote = !g
    ? "no game"
    : g.status === "live"
      ? g.clock ?? "live"
      : g.status === "final"
        ? `final ${oppShort(g.opp)}`.trim()
        : `${oppShort(g.opp)}${g.time ? ` · ${tip(g.time, date, { tz })}` : ""}`;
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
      <Headshot nbaId={side.nbaId} name={side.name} size={28} />
      <span className={s.muWho}>
        <span className={s.muPlayer}>{side.name}</span>
        <span className={s.muMeta}>
          {side.team || "—"}
          {" · "}
          <span data-status={status} className={s.muGameNote}>
            {gameNote}
          </span>
          {(g?.out && !past) || health === "out" ? <span className={`${s.inj}`}>OUT</span> : health === "dtd" ? <span className={`${s.inj} ${s.injSoft}`}>DTD</span> : null}
        </span>
      </span>
    </span>
  );
  const line = g?.line ?? null;
  const stats = line ? (
    STATS.map((c) => (
      <span key={c.key} className={s.muStat} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
        {c.get(line)}
      </span>
    ))
  ) : (
    <span key="span" className={s.muSpan} style={{ gridColumn: `span ${STATS.length}` }} data-counts={side.counts} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {status === "dnp" ? "did not play" : status === "out" ? "ruled out" : ""}
    </span>
  );
  const fpts = (
    <span key="fpts" className={s.muFpts} data-edge={edge} data-counts={side.counts} data-status={status} data-incoming={side.incoming} data-outgoing={side.outgoing || undefined}>
      {side.fpts == null ? "—" : side.projected ? <span className={s.muProj}>{pts(side.fpts)}</span> : pts(side.fpts)}
    </span>
  );
  const cells = [name, ...(Array.isArray(stats) ? stats : [stats]), fpts];
  return <>{mirror ? cells.reverse() : cells}</>;
}

function TotalRow({ md }: { md: MatchupDay }) {
  const future = md.kind === "future";
  const side = (x: MatchupDay["you"], mirror: boolean) => {
    const cells = [
      <span key="name" className={`${s.muName} ${s.muTotalName}`} data-mirror={mirror}>
        <span className={dk.label}>{future ? "Projected" : "Counted"}</span>
      </span>,
      ...(x.hasLine
        ? STATS.map((c) => (
            <span key={c.key} className={s.muStat} data-total>
              {c.get(x.line)}
            </span>
          ))
        : [<span key="span" className={s.muSpan} style={{ gridColumn: `span ${STATS.length}` }} />]),
      <span key="fpts" className={`${s.muFpts} ${s.muFptsTotal}`}>
        {pts(future ? x.projected : x.actual)}
      </span>,
    ];
    return mirror ? cells.reverse() : cells;
  };
  const lead = (future ? md.you.projected : md.you.actual) ?? 0;
  const trail = (future ? md.opp.projected : md.opp.actual) ?? 0;
  return (
    <div className={`${s.muRow} ${s.muTotal}`}>
      {side(md.you, false)}
      <span className={s.muSpine}>
        <span className={`${dk.chip} ${lead > trail ? dk.up : lead < trail ? dk.down : dk.flat}`} style={{ padding: "0 4px" }}>
          {lead === trail ? "even" : lead > trail ? "+" + (lead - trail).toFixed(1) : (lead - trail).toFixed(1).replace("-", "−")}
        </span>
      </span>
      {side(md.opp, true)}
    </div>
  );
}

function fmt(b: StatBar, v: number): string {
  if (b.isRate) return v.toFixed(3).replace(/^0/, "");
  if (b.headline) return pts(v);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** One stat: your share from the left, theirs from the right; the longer side is winning. */
function Bar({ bar }: { bar: StatBar }) {
  const total = bar.you + bar.opp;
  // Lower is better (turnovers): the bar shows the share of the *other* side's count.
  const youShare = total <= 0 ? 0.5 : bar.lowerIsBetter ? bar.opp / total : bar.you / total;
  return (
    <div className={s.muBar} data-headline={bar.headline ?? false}>
      <span className={s.muBarLabel}>
        {bar.label}
        {bar.lowerIsBetter ? <span className={dk.sub}> ↓</span> : null}
        {bar.projected ? <span className={dk.sub}> proj</span> : null}
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "you"}>
        {fmt(bar, bar.you)}
      </span>
      <span className={s.muTrack}>
        <motion.span className={s.muFillYou} initial={false} animate={{ width: `${youShare * 100}%` }} transition={{ type: "spring", stiffness: 260, damping: 32 }} />
        <span className={s.muFillOpp} />
        <span className={s.muMid} />
      </span>
      <span className={s.muBarValue} data-lead={bar.leader === "opp"} data-side="opp">
        {fmt(bar, bar.opp)}
      </span>
      <span className={s.muBarEdge} data-leader={bar.leader ?? "even"}>
        {bar.leader === "you" ? "you" : bar.leader === "opp" ? "them" : "even"}
      </span>
    </div>
  );
}
