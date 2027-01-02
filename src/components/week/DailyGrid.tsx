"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Lock, Pin, Shield, X } from "lucide-react";
import { ADJUSTED, chanceOf, healthOf, isNamed, isUnlikely, menuSeated, ownValue, peaksOf, playSay, startSay, whenSay } from "@cv/core/lib/week-grid";
import type { GridCell, Seat, SlotRowDef, WeekGrid as Grid } from "@cv/core/types/week-desk";
import type { PickupView } from "@cv/core/lib/pickups";
import { daySpan, holdDays, holdTag, pinTitle, pinsByDay, rowHolds } from "@cv/core/lib/steering";
import type { TeamHold } from "@cv/core/types/team-hold";
import { LaneGroupRow, LaneRow, type LaneRowModel } from "./LaneRow";
import type { LineupState } from "@cv/core/types/lineup-editor";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink, type PlayerDoor } from "@/components/desk/PlayerLink";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { gridCellTitle } from "@cv/core/lib/availability";
import type { BoxScore, Sport, StatColumn } from "@cv/core/lib/sports";
import { type Cursor, type DropTarget } from "./WeekGrid";
import { monthDay, oppShort, pts, shortName, signed, weekdayTime } from "@cv/core/desks/week/format";
import { columnEdge, columnTotal, gainText, ledMargin, ledText, lineOf, lineTitle, shortLine } from "@cv/core/desks/week/categories";
import { PICKUP_TAG, isIdle, lineSay, pickupFor, seatSay } from "@cv/core/desks/week/say";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

/** Rearranging a day's ESPN lineup: every editable day column takes drags and drops. */
export interface SeatDragApi {
  /** Per day index: whether that day's lineup can be changed. */
  editable: boolean[];
  /** Valid drop spots (slot row keys) on `day` for the player in `rowKey`. */
  targetsFor: (day: number, rowKey: string) => Map<string, DropTarget> | null;
  onDrop: (day: number, fromKey: string, toKey: string) => void;
  /** Shows the move to `toKey` in the lineup before the drop (a phone's drag); null takes it back. */
  preview?: (day: number, fromKey: string, toKey: string | null) => void;
}

interface DailyGridProps {
  grid: Grid;
  todayIndex: number | null;
  /** Each day's ESPN lineup (locks are per day). */
  boards: ReadonlyArray<LineupState | null>;
  /** The day shown in full (whole names and the box score); null = every day collapsed. */
  focusDay: number | null;
  onFocusDay: (day: number) => void;
  /** `key` is a slot row, `col` a day index. */
  cursor: Cursor | null;
  onCursor: (c: Cursor) => void;
  heat: boolean;
  youName: string;
  oppName: string;
  onSeat: (playerId: number, day: number, el: HTMLElement) => void;
  drag: SeatDragApi | null;
  /** A free agent is picked: clicking a roster player makes him the drop. */
  /** Scheduled pickups: a row each above the lineup, the free agent from his day on. */
  pickups?: PickupView[];
  /** Hovering a pending pickup previews it in the grid. */
  onPreviewPickup?: (id: number | null) => void;
  onCancelPickup?: (id: number) => void;
  /** The open stream lanes, oldest first: a row each above the scheduled pickups, the spot's holder each day. */
  lanes?: ReadonlyArray<LaneRowModel>;
  /** The pickup being cancelled, while that request is out. */
  cancelling?: number | null;
  /**
   * Dime's holds: keep, block and override get a row each under the pickups, marking the days each
   * covers; a pin shows on the player's own row instead, beside his name.
   */
  holds?: ReadonlyArray<TeamHold>;
  onClearHold?: (holdId: number) => void;
  /** The hold being cleared, while that request is out. */
  clearingHold?: number | null;
  /** The players the user protected (the roster lock): a shield beside each name. */
  protectedIds?: ReadonlySet<number>;
  /** Opens a pickup's or a hold's player in the stats pane; one it doesn't know links to Scout. */
  playerDoor?: PlayerDoor;
}

const NO_LANES: ReadonlyArray<LaneRowModel> = [];
const NO_HOLDS: ReadonlyArray<TeamHold> = [];
const NO_PROTECTED: ReadonlySet<number> = new Set();
// The focused day's box score, FPTS after it: equal cells, so the spacing is even, unless one says the line in words.
// A category league has no FPTS: its stats share the same width.
const STAT_CELL = 34;
const WORDS_WIDTH = 340;
const inWords = (columns: readonly StatColumn[]) => columns.some((c) => c.words);
/** How many cells they take. */
const cellsOf = (columns: readonly StatColumn[], byStats: boolean) => columns.reduce((n, c) => n + (c.share ?? 1), byStats ? 0 : 1);
const statTracks = (columns: readonly StatColumn[], byStats: boolean) =>
  inWords(columns)
    ? `minmax(0, 1fr)${byStats ? "" : ` ${STAT_CELL}px`}`
    : [...columns.map((c) => c.share ?? 1), ...(byStats ? [] : [1])].map((share) => `minmax(0, ${share}fr)`).join(" ");
/** The most categories the foot has room for, where it needs a column for each of both kinds of player. */
const FOOT_MOST = 12;
/** From this many on they stand closer, so that a week with eleven fits a 1440 screen. */
const FOOT_MANY = 11;
const FOOT_CELL = 33;

/** The focused day's columns: a spot's own (`of`), where hitters and pitchers have theirs, and the totals' under them all. */
interface DayBox {
  of: (def: SlotRowDef) => readonly StatColumn[];
  foot: readonly StatColumn[];
  width: number;
}

function dayBox({ box, kinds, kindOf }: Sport, categories: Grid["categories"]): DayBox {
  const { grid } = box;
  if (!kinds) return { of: () => grid, foot: grid, width: (inWords(grid) ? WORDS_WIDTH + STAT_CELL : STAT_CELL * (grid.length + 1)) + 16 };
  const columns = new Map(kinds.map((kind) => [kind, kind.columns(categories)]));
  const scored = [...columns.values()].flat().filter((c) => c.category);
  const foot = scored.length <= FOOT_MOST ? scored.map((c) => ({ ...c, share: 1 })) : [];
  const most = Math.max(...[...columns.values()].map((c) => cellsOf(c, !!categories)));
  // The bench takes both kinds: its lines are in words
  const of = (def: SlotRowDef) => {
    const kind = def.group === "active" ? kindOf(def.slot) : null;
    return (kind && columns.get(kind)) ?? grid;
  };
  const under = foot.length * (foot.length < FOOT_MANY ? STAT_CELL : FOOT_CELL);
  return { of, foot, width: Math.max(STAT_CELL * most, under) + 16 };
}
const FOCUS_NAME = "minmax(140px, 168px)";
const FOCUS_NAME_MIN = 140;
/** The only lineup day of a matchup has the grid to itself. */
const ONLY_NAME = "minmax(140px, 1fr)";
const DAY_NAME_MIN = 76;
const DAY_VALUE = 58;
/** The same in a category league: a played game is its line in short, "31/12/10". */
const DAY_VALUE_STATS = 68;
/** The same where a game's start carries its weekday ("Sun 12:00P"). */
const DAY_VALUE_WEEKLY = 84;

const SEAT_SPRING = { type: "spring", stiffness: 520, damping: 44, mass: 0.7 } as const;
/** A seat's drag and drop id: its day and its lineup spot. */
export const dndId = (day: number, rowKey: string) => `${day}:${rowKey}`;
export const parseId = (id: string) => {
  const [day, rest] = id.split(":");
  return { day: Number(day), key: rest.split("#")[0] };
};

export function DailyGrid({
  grid,
  todayIndex,
  boards,
  focusDay,
  onFocusDay,
  cursor,
  onCursor,
  heat,
  youName,
  oppName,
  onSeat,
  drag,
  pickups = [],
  onPreviewPickup,
  onCancelPickup,
  cancelling = null,
  lanes = NO_LANES,
  holds = NO_HOLDS,
  onClearHold,
  clearingHold = null,
  protectedIds = NO_PROTECTED,
  playerDoor,
}: DailyGridProps) {
  const { slots, seats, asItStood } = grid.lineups;
  const days = grid.days;
  const byStats = !!grid.categories;
  const sport = useSport();
  const wrapRef = useRef<HTMLDivElement>(null);
  // A pin is a mark on the player's row, like the Protect shield; the other holds keep their rows.
  const pins = useMemo(() => pinsByDay(holds, days.map((d) => d.date)), [holds, days]);
  const seated = useMemo(() => menuSeated(grid), [grid]);
  const listed = useMemo(() => rowHolds(holds, days.map((d) => d.date), seated), [holds, days, seated]);
  const [hotDay, setHotDay] = useState<number | null>(null);
  // A focused day gets a whole name and the box score; the other days share what's left.
  // With no focused day, every day is collapsed and they share the whole width.
  const dayBoxes = useMemo(() => dayBox(sport, grid.categories), [sport, grid.categories]);
  const boxWidth = dayBoxes.width;
  const dayValue = sport.weekly ? DAY_VALUE_WEEKLY : byStats ? DAY_VALUE_STATS : DAY_VALUE;
  const cols =
    focusDay == null
      ? `56px repeat(${days.length}, minmax(${DAY_NAME_MIN}px, 1.5fr) minmax(${dayValue}px, 1fr))`
      : `56px ${days
          .map((_, i) => (i !== focusDay ? `minmax(${DAY_NAME_MIN}px, 1fr) ${dayValue}px` : days.length > 1 ? `${FOCUS_NAME} ${boxWidth}px` : `${ONLY_NAME} minmax(${boxWidth}px, 2fr)`))
          .join(" ")}`;
  const minWidth =
    focusDay == null
      ? 56 + days.length * (DAY_NAME_MIN + dayValue)
      : 56 + (days.length - 1) * (DAY_NAME_MIN + dayValue) + FOCUS_NAME_MIN + boxWidth;
  const peakOf = peaksOf(seats.flatMap((day) => day.map((st) => st?.cell)), byStats);

  // ---- drag ----
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [dragAt, setDragAt] = useState<{ day: number; key: string } | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [targets, setTargets] = useState<Map<string, DropTarget> | null>(null);
  const dragSeat = dragAt ? seats[dragAt.day]?.[slots.findIndex((r) => r.key === dragAt.key)] ?? null : null;
  const overTarget = overKey && targets ? targets.get(overKey) ?? null : null;

  const onDragStart = (e: DragStartEvent) => {
    const at = parseId(String(e.active.id));
    setDragAt(at);
    setTargets(drag?.targetsFor(at.day, at.key) ?? new Map());
  };
  const onDragOver = (e: DragOverEvent) => {
    const over = e.over ? parseId(String(e.over.id)) : null;
    setOverKey(over && dragAt && over.day === dragAt.day ? over.key : null);
  };
  const endDrag = () => {
    setDragAt(null);
    setOverKey(null);
    setTargets(null);
  };
  const onDragEnd = (e: DragEndEvent) => {
    const over = e.over ? parseId(String(e.over.id)) : null;
    if (dragAt && over && over.day === dragAt.day && targets?.has(over.key)) drag?.onDrop(dragAt.day, dragAt.key, over.key);
    endDrag();
  };
  const dropState = (day: number, key: string) => {
    if (!dragAt || day !== dragAt.day) return undefined;
    if (key === dragAt.key) return "source";
    if (!targets?.has(key)) return "invalid";
    return key === overKey ? "over" : "valid";
  };

  useEffect(() => {
    if (!cursor) return;
    wrapRef.current
      ?.querySelector<HTMLElement>(`[data-slotkey="${cursor.key}"] [data-day="${cursor.col}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

  // Per day: who plays in a lineup spot, and spots where nobody plays.
  const dayStats = days.map((d, i) => {
    let playing = 0;
    let idle = 0;
    slots.forEach((def, r) => {
      if (def.group !== "active") return;
      const st = seats[i][r];
      if (st && !isIdle(st.cell)) playing++;
      else idle++;
    });
    return { playing, idle, past: d.kind === "past" };
  });

  // One lineup spot across the week (the group's label first when it starts a group).
  const renderRow = (def: SlotRowDef, r: number) => {
    const starts = def.group !== "active" && (r === 0 || slots[r - 1].group !== def.group);
    // The pitchers' spots follow the hitters', with columns of their own
    const kind = def.group === "active" ? sport.kindOf(def.slot) : null;
    const turns = kind && r > 0 && sport.kindOf(slots[r - 1].slot) !== kind;
    return (
      <Fragment key={def.key}>
        {turns ? (
          <div className={s.groupRow} role="presentation">
            <div className={s.groupLabel} data-kind>
              <span className={dk.label} style={{ color: "var(--text-2)" }}>{kind.label}</span>
            </div>
            {days.map((d, i) => (
              <Fragment key={d.date}>
                <span className={s.kindFill} data-half={i === focusDay || undefined} data-today={d.index === todayIndex} />
                {i === focusDay ? <StatHead columns={dayBoxes.of(def)} byStats={byStats} today={d.index === todayIndex} /> : null}
              </Fragment>
            ))}
          </div>
        ) : null}
        {starts ? (
          <div className={s.groupRow} role="presentation">
            <div className={s.groupLabel}>
              <span className={dk.label} style={{ color: def.group === "drop" ? "var(--down)" : "var(--text-2)" }}>
                {def.group === "bench" ? "Bench" : def.group === "ir" ? "IR" : "Dropping"}
              </span>
            </div>
            <div className={s.groupFill}>
              <span className={dk.sub} style={{ paddingLeft: 10 }}>
                {def.group === "bench"
                  ? "games here don't count"
                  : def.group === "ir"
                    ? "doesn't score"
                    : "leaves the roster: his games stop counting"}
              </span>
            </div>
          </div>
        ) : null}
        <div className={s.row} role="row" data-group={def.group} data-slotkey={def.key}>
          <div className={s.slotCell} role="rowheader">
            <span className={s.slotChip} data-group={def.group}>
              {def.slot}
            </span>
          </div>
          {days.map((d, i) => (
            <SeatPair
              key={d.date}
              def={def}
              seat={seats[i][r]}
              day={i}
              focused={i === focusDay}
              today={d.index === todayIndex}
              hot={hotDay === i}
              cursor={cursor?.key === def.key && cursor.col === i}
              heat={heat}
              peak={peakOf(seats[i][r]?.cell)}
              byStats={byStats}
              columns={dayBoxes.of(def)}
              locked={!!seats[i][r] && !!boards[i]?.players.find((p) => p.player_id === seats[i][r]!.player.id)?.locked}
              shielded={!!seats[i][r] && !seats[i][r]!.incoming && protectedIds.has(seats[i][r]!.player.id)}
              pin={seats[i][r] && !seats[i][r]!.incoming ? pins[i]?.get(seats[i][r]!.player.id) ?? null : null}
              dnd={!!drag?.editable[i] && def.group !== "drop"}
              drop={dropState(i, def.key)}
              onHot={setHotDay}
              onCursor={onCursor}
              onSeat={onSeat}
            />
          ))}
        </div>
      </Fragment>
    );
  };

  return (
    <DndContext
      id="daily-grid" // a fixed id keeps its aria ids the same on the server and the client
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
        aria-label="Daily lineups for the week"
        onMouseLeave={() => setHotDay(null)}
      >
        <div className={s.grid} style={{ ["--cols" as string]: cols, minWidth }}>
          <div className={s.head} role="row">
            <div className={s.slotCell} role="columnheader">
              <span className={dk.label}>Slot</span>
            </div>
            {days.map((d, i) => {
              const focused = i === focusDay;
              const stats = dayStats[i];
              const sub = stats.past
                ? `${stats.playing} played`
                : focused
                  ? `${stats.playing} playing${stats.idle ? ` · ${stats.idle} idle` : ""}`
                  : `${stats.playing} on${stats.idle ? ` · ${stats.idle} idle` : ""}`;
              return (
                <Fragment key={d.date}>
                  <button
                    type="button"
                    className={s.dayHead}
                    data-focus={focused}
                    data-today={d.index === todayIndex}
                    data-hotcol={hotDay === i}
                    data-editable={!!drag?.editable[i]}
                    onMouseEnter={() => setHotDay(i)}
                    onClick={() => onFocusDay(i)}
                    title={
                      stats.past
                        ? asItStood[i]
                          ? "The lineup as it stood that day: only its active spots counted"
                          : "No lineup is on record for this day, so the spots show today's lineup"
                        : drag?.editable[i]
                          ? "Drag players to change this day's ESPN lineup; it carries into later days until one has its own edit"
                          : undefined
                    }
                  >
                    <span className={s.headDow}>
                      {d.index === todayIndex ? <span className={s.todayTag}>{sport.words.tag} </span> : null}
                      {sport.dayName(d).toUpperCase()}
                    </span>
                    <span className={s.headSub}>{sub}</span>
                  </button>
                  {focused ? <StatHead columns={dayBoxes.of(slots[0])} byStats={byStats} today={d.index === todayIndex} /> : null}
                </Fragment>
              );
            })}
          </div>

          {/* The stream lanes and scheduled pickups lead, like a calendar's all-day lane: a preview below never moves them. */}
          {pickups.length || lanes.length || listed.length ? (
            <div className={s.pickupLane}>
              {lanes.map((lane, i) => (
                <Fragment key={lane.lane.id}>
                  <LaneGroupRow model={lane} first={i === 0} />
                  <LaneRow model={lane} days={days} focusDay={focusDay} todayIndex={todayIndex} />
                </Fragment>
              ))}
              {pickups.length ? (
              <>
              <div className={s.groupRow} role="presentation">
                <div className={s.groupLabel}>
                  <span className={dk.label} style={{ color: "var(--preview)" }}>
                    Scheduled
                  </span>
                </div>
                <div className={s.groupFill}>
                  <span className={dk.sub} style={{ paddingLeft: 10 }}>
                    pickups made for you before that day&apos;s games · hover one to see it below
                  </span>
                </div>
              </div>
              {pickups.map((pk) => (
                <PickupRow
                  key={pk.id}
                  pickup={pk}
                  days={days}
                  focusDay={focusDay}
                  todayIndex={todayIndex}
                  cancelling={cancelling === pk.id}
                  onPreview={onPreviewPickup}
                  onCancel={onCancelPickup}
                  playerDoor={playerDoor}
                />
              ))}
              </>
              ) : null}
              {listed.length ? (
                <>
                  <div className={s.groupRow} role="presentation">
                    <div className={s.groupLabel}>
                      <span className={dk.label} style={{ color: "var(--accent)" }}>
                        Dime
                      </span>
                    </div>
                    <div className={s.groupFill}>
                      <span className={dk.sub} style={{ paddingLeft: 10 }}>
                        holds auto-lineup and the lanes plan with · your own moves are never held · × clears one
                      </span>
                    </div>
                  </div>
                  {listed.map((h) => (
                    <HoldRow
                      key={h.hold_id}
                      hold={h}
                      days={days}
                      focusDay={focusDay}
                      todayIndex={todayIndex}
                      clearing={clearingHold === h.hold_id}
                      onClear={onClearHold}
                      playerDoor={playerDoor}
                    />
                  ))}
                </>
              ) : null}
            </div>
          ) : null}

          <LayoutGroup>
            {slots.map((def, r) => (def.group === "drop" ? null : renderRow(def, r)))}
          </LayoutGroup>

          <div className={s.foot}>
            {/* Players leaving the roster stay in view, pinned above the totals. */}
            {slots.map((def, r) => (def.group === "drop" ? renderRow(def, r) : null))}
            {byStats && sport.kinds && focusDay != null && dayBoxes.foot.length ? (
              // Both kinds' categories under each other's columns: the totals name theirs themselves
              <div className={s.footRow} data-head role="presentation">
                <div className={s.slotCell} />
                {days.map((d, i) => (
                  <Fragment key={d.date}>
                    <span className={s.kindFill} data-half={i === focusDay || undefined} data-today={d.index === todayIndex} />
                    {i === focusDay ? <StatHead columns={dayBoxes.foot} byStats today={d.index === todayIndex} /> : null}
                  </Fragment>
                ))}
              </div>
            ) : null}
            {(["you", "opp", "edge"] as const).map((line) => (
              <div key={line} className={s.footRow} role="row">
                <div className={s.slotCell} role="rowheader" title={line === "you" ? youName : line === "opp" ? oppName : "You minus them"}>
                  <span className={s.footLabel}>{line === "you" ? "YOU" : line === "opp" ? "OPP" : "EDGE"}</span>
                </div>
                {days.map((d, i) => {
                  if (grid.categories) return <CategoryFoot key={d.date} grid={grid} columns={dayBoxes.foot} day={i} line={line} focused={i === focusDay} today={d.index === todayIndex} />;
                  if (line === "edge") {
                    const m = (grid.you[i].projected ?? 0) - (grid.opp[i].projected ?? 0);
                    return (
                      <div key={d.date} className={s.footPair} data-today={d.index === todayIndex} role="gridcell">
                        <span className={`${s.footMain} ${m > 0.05 ? s.pos : m < -0.05 ? s.neg : ""}`}>{signed(m)}</span>
                      </div>
                    );
                  }
                  const t = line === "you" ? grid.you[i] : grid.opp[i];
                  const now = d.index === todayIndex && t.actual != null ? `now ${pts(t.actual)}` : null;
                  const sub = [i === focusDay && d.kind !== "past" && ADJUSTED, now].filter(Boolean).join(" · ");
                  return (
                    <div key={d.date} className={s.footPair} data-today={d.index === todayIndex} role="gridcell">
                      <span className={s.footMain}>{pts(t.projected)}</span>
                      {sub ? <span className={s.footSub}>{sub}</span> : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragSeat ? <DragChip seat={dragSeat} target={overTarget} targets={targets} byStats={byStats} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

/**
 * A category league's day at the foot of the grid: the categories each side leads, and on the day in full both
 * sides' stats that say so, with your lead in each the league scores.
 */
function CategoryFoot({ grid, columns, day, line, focused, today }: { grid: Grid; columns: readonly StatColumn[]; day: number; line: "you" | "opp" | "edge"; focused: boolean; today: boolean }) {
  const { you, opp, days } = grid;
  const over = days[day].kind === "past";
  const lead = ledMargin(you[day], opp[day]);
  const total = line === "edge" ? null : grid[line][day];
  const said = total ? ledText(total) : lead.text;
  const head = (
    <>
      <span className={`${s.footMain} ${total || lead.margin === 0 ? "" : lead.margin > 0 ? s.pos : s.neg}`}>{said}</span>
      {total && total.led != null ? <span className={s.footSub}>{over ? "cats" : "cats proj"}</span> : null}
    </>
  );
  const title = said === "—" ? undefined : `${over ? "" : "Projected: "}${total ? "the categories led that day" : "your lead that day, in categories"}`;
  const pair = { className: s.footPair, "data-today": today, role: "gridcell", title } as const;
  if (!focused) return <div {...pair}>{head}</div>;
  const [a, b] = [you[day].line, opp[day].line];
  return (
    <>
      <div {...pair} data-half>
        {head}
      </div>
      <div className={s.statCell} data-today={today} data-foot={columns.length < FOOT_MANY ? "" : "many"} role="gridcell">
        <StatRow
          columns={columns}
          projected={!over}
          cell={(x) => {
            if (total) return total.line ? columnTotal(x, total.line) : "—";
            const edge = a && b ? columnEdge(x, a, b, grid.categories ?? []) : null;
            return edge ? <span className={edge.leader === "you" ? s.pos : edge.leader === "opp" ? s.neg : undefined}>{edge.text}</span> : "";
          }}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// A scheduled pickup: empty before its day, the free agent from that day on
// ---------------------------------------------------------------------------

export function PickupRow({
  pickup,
  days,
  focusDay,
  todayIndex,
  cancelling,
  onPreview,
  onCancel,
  only = null,
  narrow = false,
  playerDoor,
}: {
  pickup: PickupView;
  days: Grid["days"];
  focusDay: number | null;
  todayIndex: number | null;
  cancelling: boolean;
  onPreview?: (id: number | null) => void;
  onCancel?: (id: number) => void;
  /** Draw this day alone (a phone's one day). */
  only?: number | null;
  /** The focused day's value column is narrow too (a phone): no room for the note. */
  narrow?: boolean;
  playerDoor?: PlayerDoor;
}) {
  const pending = pickup.status === "pending";
  const openAdd = playerDoor?.(pickup.add.player_id) ?? null;
  // A lane's pickup shows here when its lane has no row (it ended, or the lanes didn't load): say whose it is.
  const forWhom = pickupFor(pickup);
  const tz = useViewerZone();
  const first = pending && pickup.notBefore ? `first try ${weekdayTime(pickup.notBefore, { tz, label: true })}` : null;
  const title = [
    `${pickup.add.name}${pickup.drop ? `, dropping ${pickup.drop.name}` : ""}`,
    pickup.lane ? "made for a stream lane" : null,
    first,
    pickup.note,
  ]
    .filter(Boolean)
    .join(" · ");
  const cancel = pending && onCancel ? (
    <button
      type="button"
      className={s.pickupCancel}
      onClick={(e) => {
        e.stopPropagation();
        onCancel(pickup.id);
      }}
      disabled={cancelling}
      aria-label={`Cancel the pickup of ${pickup.add.name}`}
      title="Cancel this pickup"
    >
      <X size={12} />
    </button>
  ) : null;
  const status = (
    <span className={s.pickupStatus} data-status={pickup.status}>
      {cancelling ? "CANCELLING" : PICKUP_TAG[pickup.status]}
    </span>
  );
  return (
    <div
      className={s.row}
      role="row"
      data-group="pickup"
      data-status={pickup.status}
      title={title}
      onMouseEnter={() => pending && onPreview?.(pickup.id)}
      onMouseLeave={() => pending && onPreview?.(null)}
    >
      <div className={s.slotCell} role="rowheader">
        <span className={s.slotChip} data-group="pickup">
          ADD
        </span>
      </div>
      {pickup.day == null ? (
        // Another week's day: one line across the days.
        <div className={s.pickupSpan} role="gridcell">
          <PlayerLink nbaId={pickup.add.nba_player_id} onOpen={openAdd} className={s.pickupName}>
            + {pickup.add.name}
          </PlayerLink>
          <span className={dk.sub}>
            {forWhom} · {monthDay(pickup.date)}
            {first ? ` · ${first}` : ""}
          </span>
          {status}
          {cancel}
        </div>
      ) : (
        days.map((d, i) => {
          if (only != null && i !== only) return null;
          const focused = i === focusDay;
          const wide = focused && !narrow;
          const at = i === pickup.day;
          const after = i > pickup.day!;
          return (
            <Fragment key={d.date}>
              <div
                className={s.pickupCell}
                role="gridcell"
                data-at={at}
                data-after={after}
                data-today={d.index === todayIndex}
                data-status={at ? pickup.status : undefined}
              >
                {at ? (
                  <>
                    {focused ? <Headshot nbaId={pickup.add.nba_player_id ?? null} name={pickup.add.name} size={24} /> : null}
                    <span className={s.who}>
                      <PlayerLink nbaId={pickup.add.nba_player_id} onOpen={openAdd} className={s.pickupName}>
                        {focused ? `+ ${pickup.add.name}` : shortName(pickup.add.name)}
                      </PlayerLink>
                      {focused ? <span className={s.seatSub}>{forWhom}</span> : null}
                    </span>
                  </>
                ) : after && pickup.status !== "skipped" && pickup.status !== "failed" && pickup.status !== "expired" ? (
                  <span className={s.pickupGhost}>{focused ? pickup.add.name : shortName(pickup.add.name)}</span>
                ) : null}
              </div>
              <div
                className={wide ? s.pickupStat : s.pickupValue}
                role="gridcell"
                data-at={at}
                data-today={d.index === todayIndex}
              >
                {at ? (
                  wide ? (
                    <>
                      {status}
                      <span className={s.pickupNote}>{pickup.note ?? first ?? ""}</span>
                      {cancel}
                    </>
                  ) : (
                    cancel ?? status
                  )
                ) : null}
              </div>
            </Fragment>
          );
        })
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One of Dime's holds: its player on the days it covers, with what it does and why
// ---------------------------------------------------------------------------

export function HoldRow({
  hold,
  days,
  focusDay,
  todayIndex,
  clearing,
  onClear,
  only = null,
  narrow = false,
  playerDoor,
}: {
  hold: TeamHold;
  days: Grid["days"];
  focusDay: number | null;
  todayIndex: number | null;
  clearing: boolean;
  onClear?: (holdId: number) => void;
  /** Draw this day alone (a phone's one day). */
  only?: number | null;
  /** The focused day's value column is narrow too (a phone): no room for the effect. */
  narrow?: boolean;
  playerDoor?: PlayerDoor;
}) {
  const covered = new Set(holdDays(hold, days.map((d) => d.date)));
  const openPlayer = playerDoor?.(hold.player.espn_id) ?? null;
  const first = Math.min(...covered);
  const title = `${hold.effect} · ${daySpan(hold.starts_on, hold.ends_on)} · Dime${hold.applied_by === "dime" ? ", on its own" : ""}: ${hold.reason}`;
  const clear = onClear ? (
    <button
      type="button"
      className={s.pickupCancel}
      onClick={(e) => {
        e.stopPropagation();
        onClear(hold.hold_id);
      }}
      disabled={clearing}
      aria-label={`Clear the ${hold.kind} hold on ${hold.player.name}`}
      title="Clear this hold: auto-lineup and the lanes stop reading it"
    >
      <X size={12} />
    </button>
  ) : null;
  return (
    <div className={s.row} role="row" data-group="hold" data-kind={hold.kind} title={title}>
      <div className={s.slotCell} role="rowheader">
        <span className={s.slotChip} data-group="hold">
          {holdTag(hold.kind, hold.share)}
        </span>
      </div>
      {covered.size === 0 ? (
        // Its days are another week's: one line across the days.
        <div className={s.pickupSpan} role="gridcell">
          <PlayerLink nbaId={hold.player.nba_player_id} onOpen={openPlayer} className={s.holdName}>
            {hold.player.name}
          </PlayerLink>
          <span className={dk.sub}>
            {daySpan(hold.starts_on, hold.ends_on)} · {hold.reason}
          </span>
          {clearing ? <span className={s.pickupStatus}>CLEARING</span> : null}
          {clear}
        </div>
      ) : (
        days.map((d, i) => {
          if (only != null && i !== only) return null;
          const focused = i === focusDay;
          const on = covered.has(i);
          return (
            <Fragment key={d.date}>
              <div className={s.holdCell} role="gridcell" data-on={on} data-today={d.index === todayIndex}>
                {on ? (
                  <span className={s.who}>
                    <PlayerLink nbaId={hold.player.nba_player_id} onOpen={openPlayer} className={s.holdName}>
                      {focused || i === first ? hold.player.name : shortName(hold.player.name)}
                    </PlayerLink>
                    {focused ? <span className={s.seatSub}>{hold.reason}</span> : null}
                  </span>
                ) : null}
              </div>
              <div className={focused && !narrow ? s.pickupStat : s.pickupValue} role="gridcell" data-today={d.index === todayIndex}>
                {on && (focused || i === first) ? (
                  <>
                    {focused && !narrow ? <span className={s.pickupNote}>{hold.effect}</span> : null}
                    {clearing ? <span className={s.pickupStatus}>CLEARING</span> : clear}
                  </>
                ) : null}
              </div>
            </Fragment>
          );
        })
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One day's spot: who sits there, and his game
// ---------------------------------------------------------------------------

interface SeatPairProps {
  def: SlotRowDef;
  seat: Seat | null;
  day: number;
  focused: boolean;
  today: boolean;
  hot: boolean;
  cursor: boolean;
  heat: boolean;
  /** The best number he is shaded against. */
  peak: number;
  /** A category league: his game is its stats, with no fantasy points. */
  byStats: boolean;
  /** The focused day's columns of his spot; the sport's own when left out. */
  columns?: readonly StatColumn[];
  locked: boolean;
  /** He is protected (the roster lock). */
  shielded: boolean;
  /** Dime's pin on him this day (auto-lineup leaves him in his slot), if any. */
  pin?: TeamHold | null;
  /** This day's lineup takes drags and drops. */
  dnd: boolean;
  drop: string | undefined;
  onHot: (day: number) => void;
  onCursor: (c: Cursor) => void;
  onSeat: (playerId: number, day: number, el: HTMLElement) => void;
  /** A phone's one day: the whole name and his game, and the points in a narrow column (no box score). */
  phone?: boolean;
}

/** The player in hand while he's dragged: the spot under the pointer, whom he'd swap with, and what it adds. */
function DragChip({
  seat,
  target,
  targets,
  byStats,
  className,
  style,
}: {
  seat: Seat;
  target: DropTarget | null;
  targets: Map<string, DropTarget> | null;
  byStats: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { slotName } = useSport();
  return (
    <div className={className ? `${s.dragChip} ${className}` : s.dragChip} style={style}>
      <Headshot nbaId={seat.player.nbaId} name={seat.player.name} size={32} />
      <span className={s.who}>
        <span className={s.name}>{seat.player.name}</span>
        <span className={s.dropHint}>
          {target
            ? `→ ${slotName(target.slotId)}${target.swapWith ? ` · swap with ${shortName(target.swapWith)}` : ""}`
            : targets && targets.size > 0
              ? `${targets.size} spot${targets.size === 1 ? "" : "s"} he can take`
              : "nowhere he can go"}
        </span>
      </span>
      {target ? (
        <span className={`${dk.chip} ${target.delta > 0.05 ? dk.up : target.delta < -0.05 ? dk.down : dk.flat}`}>
          {gainText(target.delta, byStats, "wk")}
        </span>
      ) : null}
    </div>
  );
}

const EMPTY_CELL: GridCell = { state: "none", value: null, opp: null, note: null, counts: false, tag: null };

export const SeatPair = memo(function SeatPair({
  def,
  seat,
  day,
  focused,
  today,
  hot,
  cursor,
  heat,
  peak,
  byStats,
  columns,
  locked,
  shielded,
  pin = null,
  dnd,
  drop,
  onHot,
  onCursor,
  onSeat,
  phone = false,
}: SeatPairProps) {
  const p = seat?.player ?? null;
  // The whole name and his game: the focused day's, and a phone's one day.
  const full = focused || phone;
  const canDrag = dnd && !!p && !locked && !seat?.incoming && !seat?.outgoing;
  const nameRef = useRef<HTMLDivElement | null>(null);
  const tz = useViewerZone();
  const gameTime = useGameTime();
  const { boxOf, kindOf } = useSport();
  const box = boxOf(kindOf(def.slot));
  const dragger = useDraggable({
    id: dndId(day, def.key),
    disabled: !canDrag,
    attributes: { role: "gridcell", tabIndex: -1, roleDescription: "draggable player" },
  });
  const dropName = useDroppable({ id: dndId(day, def.key), disabled: !dnd });
  const dropValue = useDroppable({ id: `${dndId(day, def.key)}#v`, disabled: !dnd });
  const { setNodeRef: setDragRef } = dragger;
  const { setNodeRef: setDropRef } = dropName;
  // Stable refs: a new callback each render would hand the drag library null mid-drag.
  const nameRefCb = useCallback(
    (el: HTMLDivElement | null) => {
      nameRef.current = el;
      setDragRef(el);
      setDropRef(el);
    },
    [setDragRef, setDropRef]
  );
  const cell = seat?.cell ?? EMPTY_CELL;
  // A phone has no box score: a line in words goes under his name, where whom he played was.
  const said = phone ? lineSay(cell, box) : null;
  const health = p ? healthOf(p.injury) : undefined;
  const chance = cell.state === "upcoming" ? chanceOf(cell, p?.injury) : null;
  const cellTitle = [gridCellTitle(cell, { tz, injury: p?.injury, byStats }), byStats && lineTitle(cell, box)].filter(Boolean).join(" · ") || undefined;
  const statusTitle = p?.injury ? p.injury.replace(/_/g, " ").toLowerCase() : "active";
  const heatLevel = heat && cell.counts && cell.value != null ? Math.min(0.32, (cell.value / peak) * 0.32) : 0;

  return (
    <>
      <div
        ref={nameRefCb}
        {...dragger.attributes}
        {...(canDrag ? dragger.listeners : {})}
        className={s.seatName}
        data-day={day}
        data-focus={focused}
        data-today={today}
        data-hotcol={hot}
        data-cursor={cursor}
        data-staged={seat?.staged}
        data-incoming={seat?.incoming}
        data-shifted={seat?.shifted || undefined}
        data-outgoing={seat?.outgoing || undefined}
        data-draggable={canDrag}
        data-drop={drop}
        data-health={health}
        onMouseEnter={() => onHot(day)}
        onClick={() => {
          onCursor({ key: def.key, col: day });
          // A player staged to drop opens his menu too: it takes the drop back.
          if (p && nameRef.current && !seat?.incoming && (!seat?.outgoing || seat.dropped)) onSeat(p.id, day, nameRef.current);
        }}
        title={
          p
            ? seat?.shifted
              ? `${p.name} moves here to make room for the free agent`
              : seat?.dropped
                ? `${p.name} is staged to drop`
                : seat?.outgoing
                ? `${p.name} is dropped for the free agent`
                : `${p.name} · ${p.team} · ${statusTitle}`
            : undefined
        }
      >
        {p ? (
          // Keyed by day and player, so a move slides him to his new spot in that day's column. Keyed by
          // him in React too: a spot that changes hands mounts its new player fresh, rather than handing
          // him the old one's span midway through its slide (it was left faded out, the spot looking empty).
          <motion.span key={p.id} layoutId={`seat-${day}-${p.id}`} transition={SEAT_SPRING} className={s.seatWho}>
            {full ? <Headshot nbaId={p.nbaId} name={p.name} size={phone ? 28 : 24} onCourt={cell.onCourt ?? false} /> : null}
            <span className={s.who}>
              <span className={s.seatNameText}>{full ? p.name : shortName(p.name)}</span>
              {full ? (
                <span className={s.seatSub}>
                  <span>{p.team}</span>
                  {cell.opp && !said ? <span>{oppShort(cell.opp)}</span> : null}
                  {cell.state === "live" ? <span style={{ color: "var(--live)" }}>{cell.note}</span> : null}
                  {said ? <span className={s.seatSaid}>{said}</span> : null}
                  {cell.state === "upcoming" && cell.note ? <span>{gameTime(cell.note, cell.date)}</span> : null}
                  {cell.state === "upcoming" && (phone || byStats) ? <span data-doubt={chance != null || undefined}>{startSay(cell.starts) ?? playSay(chance)}</span> : null}
                  {seat?.incoming ? <span style={{ color: "var(--preview)" }}>FREE AGENT</span> : null}
                  {seat?.shifted ? <span style={{ color: "var(--preview)" }}>MOVES</span> : null}
                  {seat?.outgoing ? <span style={{ color: "var(--down)" }}>DROPPED</span> : null}
                </span>
              ) : null}
            </span>
            {shielded ? (
              <Shield size={11} className={s.shield} aria-label="Protected: never dropped or suggested as a drop" />
            ) : null}
            {pin ? (
              <span className={s.shield} title={pinTitle(pin)}>
                <Pin size={11} aria-label={pinTitle(pin)} />
              </span>
            ) : null}
            {locked ? <Lock size={11} className={s.lock} aria-label="Locked: his game has started" /> : null}
          </motion.span>
        ) : def.group === "active" ? (
          <span className={s.openSlot}>OPEN</span>
        ) : (
          <span className={dk.sub}>—</span>
        )}
      </div>
      {phone ? (
        <div
          // A finger held on his points picks him up too.
          {...(canDrag ? dragger.listeners : {})}
          className={`${s.cell} ${s.seatValue} ${s.phoneValue}`}
          role="gridcell"
          data-day={day}
          data-state={cell.state}
          data-unlikely={isUnlikely(chance) || undefined}
          data-counts={cell.counts}
          data-tag={cell.tag ?? undefined}
          data-today={today}
          data-incoming={seat?.incoming || undefined}
          onClick={() => {
            // The points are his too: a tap anywhere on his row opens him.
            if (p && nameRef.current && !seat?.incoming && (!seat?.outgoing || seat.dropped)) onSeat(p.id, day, nameRef.current);
          }}
        >
          {heatLevel > 0 ? <span className={s.heat} style={{ opacity: heatLevel }} /> : null}
          <PhoneValue cell={cell} box={box} hasPlayer={!!p} byStats={byStats} />
        </div>
      ) : focused ? (
        <div
          ref={dropValue.setNodeRef}
          className={s.statCell}
          data-day={day}
          data-today={today}
          data-hotcol={hot}
          data-state={cell.state}
          data-unlikely={isUnlikely(chance) || undefined}
          data-counts={cell.counts}
          data-tag={cell.tag ?? undefined}
          data-stats={byStats || undefined}
          data-drop={drop}
          data-incoming={seat?.incoming}
          onMouseEnter={() => onHot(day)}
          onClick={() => onCursor({ key: def.key, col: day })}
          title={cellTitle}
        >
          {heatLevel > 0 ? <span className={s.heat} style={{ opacity: heatLevel }} /> : null}
          <FocusStats cell={cell} chance={chance} hasPlayer={!!p} byStats={byStats} columns={columns ?? box.grid} />
        </div>
      ) : (
        <div
          ref={dropValue.setNodeRef}
          className={`${s.cell} ${s.seatValue}`}
          role="gridcell"
          data-day={day}
          data-state={cell.state}
          data-unlikely={isUnlikely(chance) || undefined}
          data-counts={cell.counts}
          data-tag={cell.tag ?? undefined}
          data-today={today}
          data-hotcol={hot}
          data-drop={drop}
          onMouseEnter={() => onHot(day)}
          onClick={() => onCursor({ key: def.key, col: day })}
          title={cellTitle}
        >
          {heatLevel > 0 ? <span className={s.heat} style={{ opacity: heatLevel }} /> : null}
          <CompactValue cell={cell} chance={chance} box={box} byStats={byStats} />
        </div>
      )}
    </>
  );
});

/** A narrow day: points if the game has started (a category league: his line in short), else the opponent and tip. */
function CompactValue({ cell, chance, box, byStats }: { cell: GridCell; chance: number | null; box: BoxScore; byStats: boolean }) {
  const gameTime = useGameTime();
  const said = byStats ? shortLine(cell, box) : pts(cell.value);
  const main = byStats ? `${s.cellMain} ${s.cellLine}` : s.cellMain;
  switch (cell.state) {
    case "none":
      return <span className={s.cellMain} style={{ textAlign: "center", opacity: 0.5 }}>·</span>;
    case "out":
    case "dnp":
      return <span className={s.cellMain} style={{ color: "var(--text-3)" }}>—</span>;
    case "rests":
      return <span className={s.cellMain}>–</span>;
    case "upcoming":
      return (
        <span className={s.upcoming} data-starts={isNamed(cell.starts) || undefined}>
          <span>{oppShort(cell.opp)}</span>
          <span className={dk.sub} data-doubt={chance != null || undefined}>{whenSay(cell, gameTime, chance)}</span>
        </span>
      );
    case "live":
      return (
        <span className={main} style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 5 }}>
          <span className={dk.liveDot} style={{ width: 5, height: 5 }} />
          {said}
        </span>
      );
    default:
      return <span className={main}>{said}</span>;
  }
}

/** A phone's one day: his points or, in a category league, his line in short (or the projection ahead), and the minutes he played. */
function PhoneValue({ cell, box, hasPlayer, byStats }: { cell: GridCell; box: BoxScore; hasPlayer: boolean; byStats: boolean }) {
  if (!hasPlayer) return null;
  const say = seatSay(cell, box, byStats);
  if (say.points == null) return <span className={s.statNote}>{say.why}</span>;
  return (
    <span className={s.phonePts}>
      <span className={s.phonePtsMain} data-stats={byStats || undefined}>
        {say.live ? <span className={dk.liveDot} style={{ width: 5, height: 5 }} /> : null}
        {say.points}
      </span>
      <span className={s.phonePtsSub}>{say.under}</span>
    </span>
  );
}

/** The names over the focused day's columns. */
function StatHead({ columns, byStats, today }: { columns: readonly StatColumn[]; byStats: boolean; today: boolean }) {
  return (
    <div className={s.statHead} role="columnheader" data-today={today}>
      <span className={s.statRow} style={{ gridTemplateColumns: statTracks(columns, byStats) }}>
        {columns.map((x) => (
          <span key={x.key} data-words={x.words}>
            {x.label}
          </span>
        ))}
        {byStats ? null : <span>FPTS</span>}
      </span>
    </div>
  );
}

/** Something in each of the focused day's columns, with no points to follow: a category league's. */
function StatRow({ columns, projected, cell }: { columns: readonly StatColumn[]; projected: boolean; cell: (column: StatColumn) => React.ReactNode }) {
  return (
    <span className={s.statRow} data-projected={projected || undefined} style={{ gridTemplateColumns: statTracks(columns, true) }}>
      {columns.map((x) => (
        <span key={x.key} data-words={x.words}>
          {cell(x)}
        </span>
      ))}
    </span>
  );
}

/** The focused day: the box score so far, or the matchup and projection ahead. In a category league the projection is his stats. */
function FocusStats({ cell, chance, hasPlayer, byStats, columns }: { cell: GridCell; chance: number | null; hasPlayer: boolean; byStats: boolean; columns: readonly StatColumn[] }) {
  const gameTime = useGameTime();
  if (!hasPlayer) return null;
  if (cell.state === "none") return <span className={s.statNote}>no game</span>;
  if (cell.state === "out") return <span className={s.statNote}>out</span>;
  if (cell.state === "dnp") return <span className={s.statNote}>didn&apos;t play</span>;
  if (cell.state === "rests") return <span className={s.statNote}>not starting</span>;
  if (byStats) {
    const line = lineOf(cell);
    return <StatRow columns={columns} projected={cell.state === "upcoming"} cell={(x) => (line ? x.get(line) : "—")} />;
  }
  if (cell.state === "upcoming") {
    return (
      <span className={s.statRow} style={{ gridTemplateColumns: statTracks(columns, false) }}>
        <span className={s.statAhead} style={{ gridColumn: `1 / ${columns.length + 1}` }}>
          {cell.opp} · {gameTime(cell.note, cell.date)} · <span data-doubt={chance != null || undefined}>{startSay(cell.starts) ?? playSay(chance) ?? "projected"}</span>
        </span>
        <span className={s.statFpts}>{pts(ownValue(cell))}</span>
      </span>
    );
  }
  const line = cell.line;
  return (
    <span className={s.statRow} style={{ gridTemplateColumns: statTracks(columns, false) }}>
      {columns.map((x) => (
        <span key={x.key} data-words={x.words}>
          {line ? x.get(line) : "—"}
        </span>
      ))}
      <span className={s.statFpts}>{pts(cell.value)}</span>
    </span>
  );
}
