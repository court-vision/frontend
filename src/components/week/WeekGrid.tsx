"use client";

import { Fragment, memo, useCallback, useEffect, useRef, useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArrowLeftRight, BarChart3, Lock, Repeat2, Shield } from "lucide-react";
import { ADJUSTED, chanceOf, healthOf, isUnlikely, ownValue, peaksOf, whenSay } from "@cv/core/lib/week-grid";
import type { GridCell, GridRow, LineupMode, WeekGrid as Grid } from "@cv/core/types/week-desk";
import type { LineupPlayer } from "@cv/core/types/lineup-editor";
import { Headshot } from "@/components/desk/Headshot";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { gridCellTitle } from "@cv/core/lib/availability";
import type { Sport } from "@cv/core/lib/sports";
import { gainText, ledMargin, ledText, lineTitle, scoreAtEnd, shortLine } from "@cv/core/desks/week/categories";
import { marginText, oppShort, pts, signed } from "@cv/core/desks/week/format";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

export interface Cursor {
  key: string;
  /** 0 = roster column, 1…n = days, n + 1 = week total. */
  col: number;
}

/** Where a dragged player may land: the row's slot, who swaps back, and the change to today. */
export interface DropTarget {
  slotId: number;
  swapWith: string | null;
  delta: number;
}

export interface DragApi {
  /** Valid drop rows for the player in `rowKey`, or null when he can't be dragged. Every row is a
   * drop zone (measured when the drag starts); validity is checked against this map. */
  targetsFor: (rowKey: string) => Map<string, DropTarget> | null;
  onDrop: (fromKey: string, toKey: string) => void;
}

interface WeekGridProps {
  grid: Grid;
  todayIndex: number | null;
  viewable: ReadonlySet<number>;
  boardById: ReadonlyMap<number, LineupPlayer>;
  cursor: Cursor | null;
  onCursor: (c: Cursor) => void;
  heat: boolean;
  youName: string;
  oppName: string;
  onViewDay: (day: number) => void;
  onMove: (rowKey: string, el: HTMLElement) => void;
  /** Offer a free agent in his place; omitted where the market isn't (a later week). */
  onReplace?: (rowKey: string, el: HTMLElement) => void;
  /** Present when the lineup on screen can be rearranged (today, ESPN board). */
  drag: DragApi | null;
  mode: LineupMode;
  /** Open (or close) a player's stats. */
  onStats?: (playerId: number) => void;
  /** The players the user protected (the roster lock): a shield beside each name. */
  protectedIds?: ReadonlySet<number>;
  /** A finished week: no move or replace buttons on the rows (a name opens the player's stats). */
  readOnly?: boolean;
}

const NO_PROTECTED: ReadonlySet<number> = new Set();

type Group = "active" | "bench" | "ir" | "drop" | "later";

const ROW_SPRING = { type: "spring", stiffness: 520, damping: 44, mass: 0.7 } as const;

function slotGroup(slotId: number | null, sport: Sport): Group {
  if (slotId === sport.bench) return "bench";
  if (slotId === sport.ir) return "ir";
  return "active";
}

/**
 * Each row's group: by its slot on the selected day; players leaving (a
 * previewed add's drop, staged drops) have their own, last; on a past day,
 * players added since sit in theirs, below its lineup.
 */
function rowGroups(rows: GridRow[], sport: Sport): Group[] {
  return rows.map((r) => (r.outgoing ? "drop" : r.later ? "later" : slotGroup(r.slotId, sport)));
}

export function WeekGrid({
  grid,
  todayIndex,
  viewable,
  boardById,
  cursor,
  onCursor,
  heat,
  youName,
  oppName,
  onViewDay,
  onMove,
  onReplace,
  drag,
  mode,
  onStats,
  protectedIds = NO_PROTECTED,
  readOnly = false,
}: WeekGridProps) {
  const [hotCol, setHotCol] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const n = grid.days.length;
  const cols = `minmax(272px, 304px) repeat(${n}, minmax(88px, 1fr)) minmax(92px, 104px)`;
  // A phone: a narrow name column (no portrait), so two or three days show beside it.
  const phoneCols = `136px repeat(${n}, 72px) 76px`;
  const byStats = !!grid.categories;
  const peakOf = peaksOf(grid.rows.flatMap((r) => r.cells), byStats);
  const sport = useSport();
  const groups = rowGroups(grid.rows, sport);
  const isToday = grid.viewDay === todayIndex;
  const viewing = grid.days[grid.viewDay];
  // A played day sits as it stood when it's on record; without one it shows today's spots, every game counted.
  const played: Played = viewing?.kind !== "past" ? null : grid.lineups.asItStood[grid.viewDay] ? "stood" : "unrecorded";
  // Rows follow the ESPN board in the as-set view, and on today in either view.
  const onBoard = mode === "espn" || isToday;

  // ---- drag ----
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [targets, setTargets] = useState<Map<string, DropTarget> | null>(null);
  const dragRow = dragKey ? grid.rows.find((r) => r.key === dragKey) ?? null : null;
  const overTarget = overKey && targets ? targets.get(overKey) ?? null : null;

  const onDragStart = (e: DragStartEvent) => {
    const key = String(e.active.id);
    setDragKey(key);
    setTargets(drag?.targetsFor(key) ?? new Map());
  };
  const onDragOver = (e: DragOverEvent) => setOverKey(e.over ? String(e.over.id) : null);
  const endDrag = () => {
    setDragKey(null);
    setOverKey(null);
    setTargets(null);
  };
  const onDragEnd = (e: DragEndEvent) => {
    const to = e.over ? String(e.over.id) : null;
    if (dragKey && to && targets?.has(to)) drag?.onDrop(dragKey, to);
    endDrag();
  };

  const dropState = (key: string): "source" | "over" | "valid" | "invalid" | undefined => {
    if (!dragKey) return undefined;
    if (key === dragKey) return "source";
    if (!targets?.has(key)) return "invalid";
    return key === overKey ? "over" : "valid";
  };

  // Keep the cursor cell on screen as it moves.
  useEffect(() => {
    if (!cursor) return;
    const el = wrapRef.current?.querySelector<HTMLElement>(
      `[data-rowkey="${cursor.key}"] [data-col="${cursor.col}"]`
    );
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

  // One row (with its group's label when it starts a group).
  const renderRow = (row: GridRow, i: number) => {
    const group = groups[i];
    const starts = group !== "active" && (i === 0 || groups[i - 1] !== group);
    const count = groups.filter((g, j) => g === group && grid.rows[j].player && grid.rows[j].kind !== "incoming").length;
    return (
      <Fragment key={row.key}>
        {starts ? <GroupRow group={group} count={count} onBoard={onBoard} played={played} /> : null}
        <GridRowView
          row={row}
          group={group}
          drop={dropState(row.key)}
          droppable={!!drag && group !== "drop"}
          draggable={!!drag && group !== "drop" && row.kind === "player" && !!row.player && !boardById.get(row.player.id)?.locked}
          board={row.player ? boardById.get(row.player.id) : undefined}
          shielded={!!row.player && row.kind === "player" && protectedIds.has(row.player.id)}
          isToday={isToday}
          todayIndex={todayIndex}
          cursor={cursor?.key === row.key ? cursor.col : null}
          hotCol={hotCol}
          heat={heat}
          peakOf={peakOf}
          byStats={byStats}
          lastCol={n + 1}
          onCursor={onCursor}
          onHotCol={setHotCol}
          onMove={onMove}
          onReplace={onReplace}
          onStats={onStats}
          readOnly={readOnly}
        />
      </Fragment>
    );
  };

  return (
    <DndContext
      id="week-grid" // a fixed id keeps its aria ids the same on the server and the client
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={endDrag}
    >
      <div
        ref={wrapRef}
        className={s.gridWrap}
        role="grid"
        aria-label="Your week, player by day"
        aria-rowcount={grid.rows.length + 4}
        onMouseLeave={() => setHotCol(null)}
      >
        <div className={s.grid} style={{ ["--cols" as string]: cols, ["--cols-phone" as string]: phoneCols }}>
          <div className={s.head} role="row">
            <div className={s.rosterCell} role="columnheader">
              <span className={dk.label}>
                {played
                  ? `${grid.lineups.asItStood[grid.viewDay] ? "As it stood" : "Today's spots"} · ${sport.dayName(viewing)}`
                  : onBoard
                    ? "ESPN lineup"
                    : `Best lineup · ${viewing ? `${sport.dayName(viewing)}` : ""}`}
              </span>
              {drag ? <span className={`${dk.sub} ${dk.wideOnly}`} style={{ marginLeft: "auto" }}>drag to rearrange</span> : null}
            </div>
            {grid.days.map((d, i) => {
              const canView = viewable.has(d.index);
              const games = grid.rows.filter((r) => r.player && r.cells[i].state !== "none").length;
              const inner = (
                <>
                  <span className={s.headDow}>
                    {d.index === todayIndex ? <span className={s.todayTag}>{sport.words.tag} </span> : null}
                    {sport.dayName(d).toUpperCase()}
                  </span>
                  <span className={s.headSub}>
                    {d.kind === "past"
                      ? `${games} played`
                      : d.kind === "today" || grid.you[i].starts === games
                        ? `${games} game${games === 1 ? "" : "s"}`
                        : (
                            <>
                              <span className={dk.wideOnly}>{`${grid.you[i].starts} of ${games} start`}</span>
                              <span className={dk.phoneOnly}>{`${grid.you[i].starts}/${games} start`}</span>
                            </>
                          )}
                  </span>
                </>
              );
              const common = {
                className: s.headCell,
                role: "columnheader",
                "data-today": d.index === todayIndex,
                "data-view": d.index === grid.viewDay,
                "data-hotcol": hotCol === i + 1,
                onMouseEnter: () => setHotCol(i + 1),
              };
              return canView ? (
                <button
                  key={d.date}
                  type="button"
                  {...common}
                  title={`Show the lineup for ${sport.dayName(d)}${d.kind === "past" ? " (played, read-only)" : ""}`}
                  onClick={() => onViewDay(d.index)}
                >
                  {inner}
                </button>
              ) : (
                <div key={d.date} {...common}>
                  {inner}
                </div>
              );
            })}
            <div className={s.weekCell} role="columnheader" onMouseEnter={() => setHotCol(n + 1)}>
              <span className={s.headDow} style={{ color: "var(--text-2)" }}>WEEK</span>
              <span className={s.headSub}>{byStats ? sport.box.short?.label : ADJUSTED}</span>
            </div>
          </div>

          <LayoutGroup>
            {grid.rows.map((row, i) => (groups[i] === "drop" ? null : renderRow(row, i)))}
          </LayoutGroup>

          <div className={s.foot}>
            {/* Players leaving the roster stay in view, pinned above the totals. */}
            {grid.rows.map((row, i) => (groups[i] === "drop" ? renderRow(row, i) : null))}
            <FootRow label={youName} sub="you" grid={grid} todayIndex={todayIndex} />
            <FootRow label={oppName} sub="opponent" grid={grid} todayIndex={todayIndex} />
            <div className={s.footRow} role="row">
              <div className={s.rosterCell} role="rowheader">
                <span className={s.footLabel}>EDGE</span>
              </div>
              {grid.days.map((d, i) => {
                const points = (grid.you[i].projected ?? 0) - (grid.opp[i].projected ?? 0);
                const { margin: m, text } = byStats ? ledMargin(grid.you[i], grid.opp[i]) : { margin: points, text: signed(points) };
                return (
                  <div key={d.date} className={s.footCell} data-today={i === todayIndex} role="gridcell">
                    <span className={`${s.footMain} ${m > 0.05 ? s.pos : m < -0.05 ? s.neg : ""}`}>{text}</span>
                  </div>
                );
              })}
              <div className={s.weekCell} role="gridcell">
                {(() => {
                  const end = scoreAtEnd(grid);
                  const m = byStats ? (end ? end.you - end.opp : 0) : grid.projected.you - grid.projected.opp;
                  return <span className={m > 0 ? s.pos : m < 0 ? s.neg : ""}>{!byStats ? signed(m) : end ? marginText(m, 0) : "—"}</span>;
                })()}
              </div>
            </div>
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragRow?.player ? (
          <div className={s.dragChip}>
            <Headshot nbaId={dragRow.player.nbaId} name={dragRow.player.name} size={32} />
            <span className={s.who}>
              <span className={s.name}>{dragRow.player.name}</span>
              <span className={s.dropHint}>
                {overTarget
                  ? `→ ${sport.slotName(overTarget.slotId)}${overTarget.swapWith ? ` · swap with ${overTarget.swapWith}` : ""}`
                  : targets && targets.size > 0
                    ? `${targets.size} place${targets.size === 1 ? "" : "s"} he can go`
                    : "nowhere he can go today"}
              </span>
            </span>
            {overTarget ? (
              <span className={`${dk.chip} ${overTarget.delta > 0.05 ? dk.up : overTarget.delta < -0.05 ? dk.down : dk.flat}`}>
                {gainText(overTarget.delta, byStats, "wk")}
              </span>
            ) : null}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

type Played = "stood" | "unrecorded" | null;

function GroupRow({ group, count, onBoard, played }: { group: Group; count: number; onBoard: boolean; played: Played }) {
  // Off the roster that day: added since a day played, or (an unplayed day) joining after it or gone by then.
  const later = played ? "Added since" : "Off the roster";
  const label = group === "bench" ? "Bench" : group === "drop" ? "Dropping" : group === "later" ? later : "Injured reserve";
  const note =
    played === "unrecorded" && (group === "bench" || group === "ir")
      ? "today's spot; every game that day counted"
      : group === "bench"
        ? played
          ? "games here didn't count"
          : onBoard
            ? "games here don't count"
            : "no game, or no room that day"
        : group === "drop"
          ? "leaves the roster"
          : group === "later"
            ? "not on the roster that day"
            : played
              ? "didn't score"
              : "doesn't score";
  return (
    <motion.div layout="position" transition={ROW_SPRING} className={s.groupRow} role="presentation">
      <div className={s.groupLabel}>
        <span className={dk.label} style={{ color: "var(--text-2)" }}>{label}</span>
        <span className={dk.sub}>{count === 0 ? "empty" : `${count} · ${note}`}</span>
      </div>
      <div className={s.groupFill} />
    </motion.div>
  );
}

interface GridRowViewProps {
  row: GridRow;
  group: Group;
  drop: "source" | "over" | "valid" | "invalid" | undefined;
  droppable: boolean;
  draggable: boolean;
  board: LineupPlayer | undefined;
  /** He is protected (the roster lock). */
  shielded: boolean;
  isToday: boolean;
  todayIndex: number | null;
  /** The cursor's column when it is on this row. */
  cursor: number | null;
  hotCol: number | null;
  heat: boolean;
  peakOf: (cell: GridCell) => number;
  /** A category league: a game is its stats, with no fantasy points. */
  byStats: boolean;
  lastCol: number;
  onCursor: (c: Cursor) => void;
  onHotCol: (col: number) => void;
  onMove: (rowKey: string, el: HTMLElement) => void;
  onReplace?: (rowKey: string, el: HTMLElement) => void;
  onStats?: (playerId: number) => void;
  readOnly: boolean;
}

function GridRowView({
  row,
  group,
  drop,
  droppable,
  draggable,
  board,
  shielded,
  isToday,
  todayIndex,
  cursor,
  hotCol,
  heat,
  peakOf,
  byStats,
  lastCol,
  onCursor,
  onHotCol,
  onMove,
  onReplace,
  onStats,
  readOnly,
}: GridRowViewProps) {
  const { setNodeRef } = useDroppable({ id: row.key, disabled: !droppable });
  const sport = useSport();
  return (
    <motion.div
      ref={setNodeRef}
      layout="position"
      transition={ROW_SPRING}
      className={s.row}
      role="row"
      data-rowkey={row.key}
      data-kind={row.kind}
      data-group={group}
      data-drop={drop}
    >
      <RosterCell
        row={row}
        group={group}
        board={board}
        shielded={shielded}
        isToday={isToday}
        draggable={draggable}
        cursor={cursor === 0}
        onFocus={() => onCursor({ key: row.key, col: 0 })}
        onMove={(el) => onMove(row.key, el)}
        onReplace={onReplace && ((el) => onReplace(row.key, el))}
        onStats={onStats && row.player ? () => onStats(row.player!.id) : undefined}
        readOnly={readOnly}
      />
      {row.cells.map((cell, i) => (
        <DayCell
          key={i}
          cell={cell}
          injury={row.player?.injury}
          col={i + 1}
          incoming={row.kind === "incoming"}
          today={i === todayIndex}
          hot={hotCol === i + 1}
          cursor={cursor === i + 1}
          byStats={byStats}
          heat={heat && cell.counts && cell.value != null ? Math.min(0.32, (cell.value / peakOf(cell)) * 0.32) : 0}
          onEnter={onHotCol}
          onClick={() => onCursor({ key: row.key, col: i + 1 })}
        />
      ))}
      <div
        className={byStats ? `${s.weekCell} ${s.cellLine}` : s.weekCell}
        role="gridcell"
        data-col={lastCol}
        data-cursor={cursor === lastCol}
        onMouseEnter={() => onHotCol(lastCol)}
        onClick={() => onCursor({ key: row.key, col: lastCol })}
        style={row.outgoing ? { color: "var(--text-3)", textDecoration: "line-through" } : row.kind === "incoming" ? { color: "var(--preview)" } : undefined}
      >
        {!row.player ? "" : byStats ? weekLine(row, sport) : pts(row.total)}
      </div>
    </motion.div>
  );
}

/** A category league: his games that count, added up. */
const weekLine = (row: GridRow, { box }: Sport): string => (row.line && row.cells.some((c) => c.counts) && box.short?.get(row.line)) || "—";

function FootRow({ label, sub, grid, todayIndex }: { label: string; sub: "you" | "opponent"; grid: Grid; todayIndex: number | null }) {
  const side = sub === "you" ? "you" : "opp";
  const end = scoreAtEnd(grid);
  return (
    <div className={s.footRow} role="row">
      <div className={s.rosterCell} role="rowheader">
        <span className={s.footLabel}>{sub === "you" ? "YOU" : "OPP"}</span>
        <span className={s.name} style={{ color: "var(--text-2)", fontSize: 12 }}>{label}</span>
      </div>
      {grid[side].map((t, i) =>
        grid.categories ? (
          <div key={i} className={s.footCell} data-today={i === todayIndex} role="gridcell">
            <span className={s.footMain}>{ledText(t)}</span>
            {t.led != null ? <span className={s.footSub}>{grid.days[i].kind === "past" ? "cats" : "cats proj"}</span> : null}
          </div>
        ) : (
          <div key={i} className={s.footCell} data-today={i === todayIndex} role="gridcell">
            <span className={s.footMain}>{pts(t.projected)}</span>
            {i === todayIndex && t.actual != null ? <span className={s.footSub}>now {pts(t.actual)}</span> : null}
          </div>
        )
      )}
      <div className={s.weekCell} role="gridcell">
        {grid.categories ? end?.[side] ?? "—" : pts(grid.projected[side])}
        {grid.categories && end ? <span className={s.footSub}>{grid.days.every((d) => d.kind === "past") ? "cats" : "cats proj"}</span> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------

interface RosterCellProps {
  row: GridRow;
  group: Group;
  board: LineupPlayer | undefined;
  shielded: boolean;
  isToday: boolean;
  draggable: boolean;
  cursor: boolean;
  onFocus: () => void;
  onMove: (el: HTMLElement) => void;
  onReplace?: (el: HTMLElement) => void;
  onStats?: () => void;
  readOnly: boolean;
}

const RosterCell = memo(function RosterCell({ row, group, board, shielded, isToday, draggable, cursor, onFocus, onMove, onReplace, onStats, readOnly }: RosterCellProps) {
  const p = row.player;
  const sport = useSport();
  const cellRef = useRef<HTMLDivElement | null>(null);
  const { setNodeRef, listeners, attributes } = useDraggable({
    id: row.key,
    disabled: !draggable,
    attributes: { role: "rowheader", tabIndex: -1, roleDescription: "draggable player" },
  });
  // A stable ref: a new callback each render would hand the drag library null mid-drag.
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      cellRef.current = el;
      setNodeRef(el);
    },
    [setNodeRef]
  );
  const chip = (
    <span
      className={s.slotChip}
      data-group={group}
      data-staged={row.staged}
      data-in={row.kind === "incoming"}
    >
      {row.slot}
    </span>
  );

  if (!p) {
    const ir = row.slotId === sport.ir;
    return (
      <div ref={ref} {...attributes} className={s.rosterCell} data-col={0} data-cursor={cursor} onClick={onFocus}>
        {chip}
        {ir ? (
          <span className={dk.sub}>an OUT player can go here</span>
        ) : (
          <>
            <span className={s.openSlot}>OPEN</span>
            <span className={dk.sub}>nobody eligible plays · room to stream</span>
          </>
        )}
      </div>
    );
  }

  const positions = (board ? board.eligible_slot_ids : p.eligible).map(sport.slotName).filter(sport.isPosition).join("/");
  const locked = isToday && !!board?.locked;

  return (
    <div
      ref={ref}
      {...attributes}
      {...(draggable ? listeners : {})}
      className={s.rosterCell}
      data-col={0}
      data-cursor={cursor}
      data-draggable={draggable}
      data-health={healthOf(p.injury)}
      title={`${p.name} · ${p.injury ? p.injury.replace(/_/g, " ").toLowerCase() : "active"}`}
      onClick={(e) => {
        onFocus();
        if ((e.target as HTMLElement).closest("button")) return;
        if (cellRef.current && row.kind !== "incoming") onMove(cellRef.current);
      }}
    >
      {chip}
      <Headshot nbaId={p.nbaId} name={p.name} onCourt={row.cells.some((c) => c.onCourt)} />
      <span className={s.who}>
        <span className={`${s.name} ${row.outgoing ? s.nameOut : ""}`}>{p.name}</span>
        <span className={s.meta}>
          <span>{p.team}</span>
          {positions ? <span>{positions}</span> : null}
          {row.kind === "incoming" ? <span style={{ color: "var(--preview)" }}>FREE AGENT</span> : null}
        </span>
      </span>
      {shielded ? (
        <span className={s.shield} title="Protected: never dropped or suggested as a drop">
          <Shield size={12} aria-label="Protected" />
        </span>
      ) : null}
      {locked ? (
        <span className={s.lock} title="Locked: his game has started">
          <Lock size={12} />
        </span>
      ) : null}
      {row.kind === "player" ? (
        <span className={s.rowActions}>
          {onStats ? (
            <button
              type="button"
              className={dk.iconBtn}
              style={{ width: 26, height: 26 }}
              aria-label={`${p.name}'s stats`}
              title="Stats (I)"
              data-stats
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onStats}
            >
              <BarChart3 size={13} />
            </button>
          ) : null}
          {readOnly ? null : (
          <>
          <button
            type="button"
            className={dk.iconBtn}
            style={{ width: 26, height: 26 }}
            aria-label={`Move ${p.name}`}
            title="Move (M)"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => cellRef.current && onMove(cellRef.current)}
          >
            <ArrowLeftRight size={13} />
          </button>
          {onReplace ? (
            <button
              type="button"
              className={dk.iconBtn}
              style={{ width: 26, height: 26 }}
              aria-label={`Replace ${p.name} with a free agent`}
              title="Replace (R)"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => cellRef.current && onReplace(cellRef.current)}
            >
              <Repeat2 size={13} />
            </button>
          ) : null}
          </>
          )}
        </span>
      ) : null}
    </div>
  );
});

interface DayCellProps {
  cell: GridCell;
  /** His status: with his chance to play it says whether a game is in doubt. */
  injury?: string | null;
  /** A category league: his stats, not his points. */
  byStats?: boolean;
  col: number;
  incoming: boolean;
  today: boolean;
  hot: boolean;
  cursor: boolean;
  heat: number;
  onEnter: (col: number) => void;
  onClick: () => void;
  className?: string;
  /** Drag state for the daily view's drop targets. */
  drop?: string;
  cellRef?: (el: HTMLDivElement | null) => void;
  /** Leave the opponent out of the top line (the daily view shows it beside the name). */
  hideOpp?: boolean;
}

export const DayCell = memo(function DayCell({
  cell,
  injury,
  byStats = false,
  col,
  incoming,
  today,
  hot,
  cursor,
  heat,
  onEnter,
  onClick,
  className,
  drop,
  cellRef,
  hideOpp,
}: DayCellProps) {
  // A live value that moves flashes once.
  const prev = useRef(cell.value);
  const [flash, setFlash] = useState(0);
  const tz = useViewerZone();
  const gameTime = useGameTime();
  const { box } = useSport();
  useEffect(() => {
    if (cell.state === "live" && prev.current != null && cell.value != null && cell.value !== prev.current) {
      setFlash((f) => f + 1);
    }
    prev.current = cell.value;
  }, [cell.value, cell.state]);

  const chance = cell.state === "upcoming" ? chanceOf(cell, injury) : null;
  let main: string;
  switch (cell.state) {
    case "none":
      main = "·";
      break;
    case "out":
    case "dnp":
      main = "—";
      break;
    case "rests":
      main = "–";
      break;
    default:
      main = byStats ? shortLine(cell, box) : pts(ownValue(cell));
  }

  // Status is carried by styling (the bench outline, strike-throughs, the row's strip), not words.
  let right: React.ReactNode = null;
  if (cell.state === "live")
    right = (
      <span className={s.clock}>
        <span className={dk.liveDot} style={{ width: 5, height: 5 }} />
        {cell.note}
      </span>
    );
  else if (cell.state === "upcoming") right = <span data-doubt={chance != null || undefined}>{whenSay(cell, gameTime, chance)}</span>;
  else if (cell.state === "final" && today) right = <span>F</span>;

  return (
    <div
      ref={cellRef}
      className={`${s.cell} ${incoming ? s.incomingCell : ""} ${className ?? ""}`}
      role="gridcell"
      data-col={col}
      data-drop={drop}
      data-state={cell.state}
      data-counts={cell.counts}
      data-tag={cell.tag ?? undefined}
      data-today={today}
      data-hotcol={hot}
      data-cursor={cursor}
      data-unlikely={isUnlikely(chance) || undefined}
      title={[gridCellTitle(cell, { tz, injury, byStats }), chance != null && gameTime(cell.note, cell.date), byStats && lineTitle(cell, box)].filter(Boolean).join(" · ") || undefined}
      onMouseEnter={() => onEnter(col)}
      onClick={onClick}
    >
      {heat > 0 ? <span className={s.heat} style={{ opacity: heat }} /> : null}
      {cell.state !== "none" ? (
        <span className={s.cellTop} style={{ position: "relative" }}>
          <span>{hideOpp ? "" : oppShort(cell.opp)}</span>
          {right}
        </span>
      ) : null}
      <span key={flash} className={`${s.cellMain} ${byStats ? s.cellLine : ""} ${flash ? s.flash : ""}`} style={{ position: "relative" }}>
        {main}
      </span>
    </div>
  );
});
