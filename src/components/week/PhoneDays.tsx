"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { menuSeated, peaksOf } from "@cv/core/lib/week-grid";
import type { SlotRowDef, WeekGrid as Grid } from "@cv/core/types/week-desk";
import type { PickupView } from "@cv/core/lib/pickups";
import type { TeamHold } from "@cv/core/types/team-hold";
import { pinsByDay, rowHolds } from "@cv/core/lib/steering";
import type { PlayerDoor } from "@/components/desk/PlayerLink";
import type { LineupState } from "@cv/core/types/lineup-editor";
import { Credit } from "@/components/desk/Credit";
import { useSport } from "@cv/core/desks/desk/useSport";
import { HoldRow, PickupRow, SeatPair, parseId, type SeatDragApi } from "./DailyGrid";
import type { DropTarget } from "./WeekGrid";
import { LaneGroupRow, LaneRow, type LaneRowModel } from "./LaneRow";
import { useReducedMotion } from "./TickBox";
import { gainText, ledMargin, ledText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName, signed } from "@cv/core/desks/week/format";
import { GROUP_SAY, playingText } from "@cv/core/desks/week/say";
import { ADJUSTED } from "@cv/core/lib/week-grid";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

/** A player's drawer: open under his row on his day, holding his moves or the free agents to replace him. */
export interface PhoneDrawer {
  day: number;
  playerId: number;
  /** The spot he was tapped in: the drawer stays under it while a preview moves him. */
  slotKey: string | null;
  /** What it holds ("move", "replace"): a change brings it into view again. */
  kind: string;
  node: React.ReactNode;
}

/** The market, opened in place above the day (its button sits beside the view switch). */
export interface PhoneMarket {
  open: boolean;
  node: React.ReactNode;
}

interface PhoneDaysProps {
  /** The week's score and the view switch: they scroll away with the lineup, so it gets the screen. */
  head?: React.ReactNode;
  grid: Grid;
  todayIndex: number | null;
  /** Each day's ESPN lineup (locks are per day). */
  boards: ReadonlyArray<LineupState | null>;
  /** The day on screen. */
  day: number;
  /** A swipe, or a tap on a day, brought this day on screen. */
  onDay: (day: number) => void;
  heat: boolean;
  onSeat: (playerId: number, day: number, el: HTMLElement) => void;
  pickups?: PickupView[];
  onPreviewPickup?: (id: number | null) => void;
  onCancelPickup?: (id: number) => void;
  cancelling?: number | null;
  lanes?: ReadonlyArray<LaneRowModel>;
  holds?: ReadonlyArray<TeamHold>;
  onClearHold?: (holdId: number) => void;
  clearingHold?: number | null;
  protectedIds?: ReadonlySet<number>;
  /** Opens a pickup's or a hold's player in the stats pane; one it doesn't know links to Scout. */
  playerDoor?: PlayerDoor;
  drawer: PhoneDrawer | null;
  market: PhoneMarket | null;
  /** Rearranging a day's lineup: a player held still is picked up and dropped on another spot. */
  drag?: SeatDragApi | null;
  /** A drop staged a move (an open drawer belongs to the lineup as it was). */
  onMoved?: () => void;
}

const NO_LANES: ReadonlyArray<LaneRowModel> = [];
const NO_HOLDS: ReadonlyArray<TeamHold> = [];
const NO_PROTECTED: ReadonlySet<number> = new Set();
const NO_PICKUPS: PickupView[] = [];
const noop = () => {};
/** The slot, the player and his game, and his points. */
const PHONE_COLS = "52px minmax(0, 1fr) 74px";
/** The same in a category league: his line in short ("31/12/10", "6.2 10K") takes more. */
const PHONE_COLS_STATS = "52px minmax(0, 1fr) 90px";
const OPEN = { type: "spring", stiffness: 520, damping: 46, mass: 0.8 } as const;

// ---- hold and drag ----
/** How long a finger stays still on a player before he's picked up; one that moves first scrolls. */
const HOLD_MS = 260;
/** How far a finger may drift while it's held and still pick him up. */
const HOLD_SLOP = 8;

/** Where the lineup shows on screen: under the day's tabs, above the tray when it's open. */
type Band = () => { top: number; bottom: number } | null;

/**
 * A drop on a phone is picked by height alone: the spot level with the finger on
 * the day in hand, wherever the finger is across the screen (the slot, the name
 * or the points). Only where the lineup shows: a spot scrolled under the day's
 * tabs or the tray can't be seen, so a finger there (scrolling the lineup) picks none.
 * The day's spots are measured as the finger moves (a dozen or so), not when the
 * drag starts, so a lineup that shifts under the finger is still read right.
 */
function rowAt(band: Band): CollisionDetection {
  return ({ active, droppableContainers, pointerCoordinates }) => {
    if (!pointerCoordinates) return [];
    const y = pointerCoordinates.y;
    const shown = band();
    if (shown && (y < shown.top || y >= shown.bottom)) return [];
    const { day } = parseId(String(active.id));
    for (const c of droppableContainers) {
      const id = String(c.id);
      if (id.includes("#") || parseId(id).day !== day) continue;
      const r = c.node.current?.getBoundingClientRect();
      if (r && y >= r.top && y < r.bottom) return [{ id: c.id, data: { droppableContainer: c, value: 0 } }];
    }
    return [];
  };
}

/**
 * The daily lineups at phone width: one day fills the screen and a swipe turns
 * to the next. The days are pages side by side in a strip that snaps to one.
 * Above them, in the same column, the week's score, the view switch and the
 * market scroll away with the lineup; the day's tabs stay pinned at the top and
 * stay put while the pages move. A tap on a player opens his drawer under his row;
 * a finger held still on him picks him up, to drop on another spot that day.
 */
export function PhoneDays({
  head,
  grid,
  todayIndex,
  boards,
  day,
  onDay,
  heat,
  onSeat,
  pickups = NO_PICKUPS,
  onPreviewPickup,
  onCancelPickup,
  cancelling = null,
  lanes = NO_LANES,
  holds = NO_HOLDS,
  onClearHold,
  clearingHold = null,
  protectedIds = NO_PROTECTED,
  playerDoor,
  drawer,
  market,
  drag = null,
  onMoved,
}: PhoneDaysProps) {
  const sport = useSport();
  const { slots, seats } = grid.lineups;
  const days = grid.days;
  const wrapRef = useRef<HTMLDivElement>(null);
  // A pin is a mark on the player's row, like the Protect shield; the other holds keep their rows.
  const pins = useMemo(() => pinsByDay(holds, days.map((d) => d.date)), [holds, days]);
  const seated = useMemo(() => menuSeated(grid), [grid]);
  const listed = useMemo(() => rowHolds(holds, days.map((d) => d.date), seated), [holds, days, seated]);
  const barRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const byStats = !!grid.categories;
  const peakOf = peaksOf(seats.flatMap((d) => d.map((st) => st?.cell)), byStats);

  // ---- the pages follow the day, and a swipe moves the day ----
  const shown = useRef(day);
  // A day picked elsewhere (a tab, the market's day) is on its way: the pages passed meanwhile don't count.
  const goingTo = useRef<number | null>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const el = pagerRef.current;
    if (!el || !el.clientWidth) return;
    shown.current = day;
    const at = Math.round(el.scrollLeft / el.clientWidth);
    if (at !== day) {
      goingTo.current = day;
      el.scrollTo({ left: day * el.clientWidth, behavior: placed.current && !still ? "smooth" : "instant" });
    }
    placed.current = true;
  }, [day, still]);
  const onScroll = () => {
    const el = pagerRef.current;
    if (!el || !el.clientWidth) return;
    const at = Math.max(0, Math.min(days.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (goingTo.current != null) {
      if (at !== goingTo.current) return;
      goingTo.current = null;
    }
    if (at === shown.current) return;
    shown.current = at;
    onDay(at);
  };
  // A finger on the pages takes over from a scroll still on its way.
  const takeOver = () => {
    goingTo.current = null;
  };

  // ---- an opened drawer comes into view: his row, and as much of the drawer as fits under it ----
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const drawerKey = drawer ? `${drawer.day}-${drawer.playerId}-${drawer.kind}` : null;
  // Measured as it starts to open (its content is all there, its height still growing), so the page
  // moves while the drawer does, and is still by the time a finger comes back for an item.
  useEffect(() => {
    if (!drawerKey) return;
    const id = requestAnimationFrame(() => {
      const el = drawerRef.current;
      const wrap = wrapRef.current;
      const row = el?.previousElementSibling as HTMLElement | null | undefined;
      if (!el || !wrap || !row) return;
      const box = wrap.getBoundingClientRect();
      const top = box.top + (barRef.current?.offsetHeight ?? 0);
      // The tray covers the bottom of the pages; the wrap's padding keeps the last rows clear of it.
      const bottom = box.bottom - (parseFloat(getComputedStyle(wrap).paddingBottom) || 0);
      const r = row.getBoundingClientRect();
      const over = r.bottom + el.scrollHeight - bottom;
      if (over <= 0 && r.top >= top) return;
      const by = r.top < top ? r.top - top : Math.min(over, r.top - top);
      wrap.scrollBy({ top: by, behavior: still ? "instant" : "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [drawerKey, still]);

  // ---- hold and drag: a finger held still on a player picks him up, and his spots light up ----
  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: HOLD_MS, tolerance: HOLD_SLOP } }),
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } })
  );
  // Who is in hand: taken when the drag starts, since the preview moves others into his spot.
  const [dragAt, setDragAt] = useState<{ day: number; key: string; name: string; slot: string } | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [targets, setTargets] = useState<Map<string, DropTarget> | null>(null);
  const overTarget = overKey && targets ? targets.get(overKey) ?? null : null;
  const collision = useMemo(
    () =>
      rowAt(() => {
        const wrap = wrapRef.current;
        if (!wrap) return null;
        const box = wrap.getBoundingClientRect();
        const top = barRef.current?.getBoundingClientRect().bottom ?? box.top;
        // The open tray covers the bottom of the pages by the wrap's padding.
        return { top, bottom: box.bottom - (parseFloat(getComputedStyle(wrap).paddingBottom) || 0) };
      }),
    []
  );
  const onDragStart = (e: DragStartEvent) => {
    const at = parseId(String(e.active.id));
    const r = slots.findIndex((d) => d.key === at.key);
    setDragAt({ ...at, name: seats[at.day]?.[r]?.player.name ?? "", slot: slots[r]?.slot ?? "" });
    setTargets(drag?.targetsFor(at.day, at.key) ?? new Map());
  };
  // Over a spot he can take, the lineup shows the move; anywhere else, the lineup as it is.
  const onDragOver = (e: DragOverEvent) => {
    const over = e.over ? parseId(String(e.over.id)) : null;
    const key = over && dragAt && over.day === dragAt.day ? over.key : null;
    setOverKey(key);
    if (dragAt) drag?.preview?.(dragAt.day, dragAt.key, key && targets?.has(key) ? key : null);
  };
  const endDrag = () => {
    if (dragAt) drag?.preview?.(dragAt.day, dragAt.key, null);
    setDragAt(null);
    setOverKey(null);
    setTargets(null);
  };
  // A day picked mid-drag (a key in a narrow window) leaves his day off screen: the drag is off and
  // the lineup goes back. The pointer stays held until it lets go, but with nobody in hand its later
  // moves and its drop do nothing.
  useEffect(() => {
    if (!dragAt || dragAt.day === day) return;
    drag?.preview?.(dragAt.day, dragAt.key, null);
    setDragAt(null);
    setOverKey(null);
    setTargets(null);
  }, [day, dragAt, drag]);
  const onDragEnd = (e: DragEndEvent) => {
    const over = e.over ? parseId(String(e.over.id)) : null;
    if (drag && dragAt && over && over.day === dragAt.day && targets?.has(over.key)) {
      drag.onDrop(dragAt.day, dragAt.key, over.key);
      onMoved?.();
    }
    endDrag();
  };
  const dropState = (day: number, key: string) => {
    if (!dragAt || day !== dragAt.day) return undefined;
    // His own spot, faded; while a move is shown, it holds whoever the move puts there.
    if (key === dragAt.key) return overTarget ? "valid" : "source";
    if (!targets?.has(key)) return "invalid";
    return key === overKey ? "over" : "valid";
  };

  const [yours, theirs] = [grid.you[day], grid.opp[day]];
  const points = (yours?.projected ?? 0) - (theirs?.projected ?? 0);
  // The day's score: points, or in a category league the categories each side leads.
  const score = byStats
    ? { you: ledText(yours ?? {}), opp: ledText(theirs ?? {}), ...ledMargin(yours ?? {}, theirs ?? {}) }
    : { you: pts(yours?.projected ?? 0), opp: pts(theirs?.projected ?? 0), margin: points, text: signed(points) };

  // One lineup spot on one day (the group's label first when it starts a group), and his drawer under it.
  const renderRow = (def: SlotRowDef, r: number, i: number) => {
    const group = def.group !== "active" && (r === 0 || slots[r - 1].group !== def.group) ? GROUP_SAY[def.group] : null;
    const seat = seats[i][r];
    const open =
      !!drawer &&
      drawer.day === i &&
      (drawer.slotKey != null ? def.key === drawer.slotKey : !!seat && seat.player.id === drawer.playerId && !seat.incoming);
    return (
      <Fragment key={def.key}>
        {group ? (
          <div className={s.groupRow} role="presentation">
            <div className={s.groupLabel}>
              <span className={dk.label} style={{ color: def.group === "drop" ? "var(--down)" : "var(--text-2)" }}>
                {group.label}
              </span>
            </div>
            <div className={s.groupFill}>
              <span className={dk.sub}>{group.note}</span>
            </div>
          </div>
        ) : null}
        <div
          className={s.row}
          role="row"
          data-group={def.group}
          data-slotkey={def.key}
          data-open={open || undefined}
          data-drop={dropState(i, def.key)}
        >
          <div className={s.slotCell} role="rowheader">
            <span className={s.slotChip} data-group={def.group}>
              {def.slot}
            </span>
          </div>
          <SeatPair
            def={def}
            seat={seat}
            day={i}
            focused={false}
            today={days[i].index === todayIndex}
            hot={false}
            cursor={open}
            heat={heat}
            peak={peakOf(seat?.cell)}
            byStats={byStats}
            locked={!!seat && !!boards[i]?.players.find((p) => p.player_id === seat.player.id)?.locked}
            shielded={!!seat && !seat.incoming && protectedIds.has(seat.player.id)}
            pin={seat && !seat.incoming ? pins[i]?.get(seat.player.id) ?? null : null}
            dnd={!!drag?.editable[i] && def.group !== "drop"}
            drop={undefined} // the row carries it, so the whole spot lights up
            onHot={noop}
            onCursor={noop}
            onSeat={onSeat}
            phone
          />
        </div>
        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              key="drawer"
              ref={drawerRef}
              className={s.drawer}
              initial={{ height: 0 }}
              animate={{ height: "auto" }}
              exit={{ height: 0 }}
              transition={still ? { duration: 0 } : OPEN}
            >
              {drawer!.node}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Fragment>
    );
  };

  return (
    <div ref={wrapRef} className={s.phoneWrap}>
      {head}
      <AnimatePresence initial={false}>
        {market?.open ? (
          <motion.div
            key="market"
            className={s.phoneMarket}
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={still ? { duration: 0 } : OPEN}
          >
            {market.node}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div ref={barRef} className={s.phoneDayBar}>
        {/* A matchup of one lineup day has no other to turn to. */}
        {days.length > 1 ? (
          <div className={s.phoneTabs} role="tablist" aria-label="Days of the matchup">
            {days.map((d, i) => {
              const on = i === day;
              return (
                <button
                  key={d.date}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-label={`${sport.dayName(d)}${d.index === todayIndex ? `, ${sport.weekly ? sport.words.during : "today"}` : ""}`}
                  className={s.phoneTab}
                  data-today={d.index === todayIndex}
                  data-past={d.kind === "past"}
                  onClick={() => onDay(i)}
                >
                  {on ? <motion.span layoutId="phone-day" className={s.phoneTabPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                  <span className={s.phoneTabDow}>{(sport.weekly ? d.dow : d.dow.slice(0, 3)).toUpperCase()}</span>
                  <span className={s.phoneTabDate}>{d.index === todayIndex ? sport.words.tag : monthDay(d.date)}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        <div className={s.phoneDayLine} data-drag={dragAt ? true : undefined}>
          {/* A drag says here who is in hand and the move under the finger, and the move's change to the week. */}
          <span className={`${s.headSub} ${s.phoneDayStats}`}>
            {!dragAt
              ? playingText(grid, day)
              : overTarget
                ? `${shortName(dragAt.name)} → ${sport.slotName(overTarget.slotId)}${
                    overTarget.swapWith ? ` · ${shortName(overTarget.swapWith)} → ${dragAt.slot}` : ""
                  }`
                : `${shortName(dragAt.name)} · ${
                    targets?.size ? `${targets.size} spot${targets.size === 1 ? "" : "s"} he can take` : "nowhere he can go"
                  }`}
          </span>
          <span className={s.phoneScore} title={`${days[day]?.kind === "past" ? "The" : "Projected for the"} day${byStats ? "'s categories" : ""}: you, then them`}>
            {score.you} <span className={s.vs}>vs</span> {score.opp}
            {byStats || days[day]?.kind !== "past" ? <span className={s.vs}> {byStats ? "cats" : ADJUSTED}</span> : null}
          </span>
          {overTarget ? (
            <span
              className={`${dk.chip} ${overTarget.delta > 0.05 ? dk.up : overTarget.delta < -0.05 ? dk.down : dk.flat}`}
              title="The move's change to your week"
            >
              {gainText(overTarget.delta, byStats, "wk")}
            </span>
          ) : (
            <span className={`${dk.chip} ${score.margin > 0.05 ? dk.up : score.margin < -0.05 ? dk.down : dk.flat}`}>{score.text}</span>
          )}
        </div>
      </div>

      <DndContext
        id="phone-days"
        sensors={sensors}
        collisionDetection={collision}
        // Up and down only: the pages don't turn under a drag.
        autoScroll={{ threshold: { x: 0, y: 0.22 }, acceleration: 6 }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={endDrag}
      >
        <div
          ref={pagerRef}
          className={s.pager}
          style={{ ["--cols" as string]: grid.categories ? PHONE_COLS_STATS : PHONE_COLS }}
          onScroll={onScroll}
          onTouchStart={takeOver}
          onPointerDown={takeOver}
        >
          {days.map((d, i) => (
            <div key={d.date} className={s.page} role="grid" aria-label={sport.dayName(d)} inert={i !== day}>
              {pickups.length || lanes.length || listed.length ? (
                <div className={s.pickupLane}>
                  {lanes.map((lane, k) => (
                    <Fragment key={lane.lane.id}>
                      <LaneGroupRow model={lane} first={k === 0} />
                      <LaneRow model={lane} days={days} focusDay={i} todayIndex={todayIndex} only={i} narrow />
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
                          <span className={dk.sub}>pickups made for you before that day&apos;s games</span>
                        </div>
                      </div>
                      {pickups.map((pk) => (
                        <PickupRow
                          key={pk.id}
                          pickup={pk}
                          days={days}
                          focusDay={i}
                          todayIndex={todayIndex}
                          cancelling={cancelling === pk.id}
                          onPreview={onPreviewPickup}
                          onCancel={onCancelPickup}
                          only={i}
                          narrow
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
                          <span className={dk.sub}>holds auto-lineup and the lanes plan with · × clears one</span>
                        </div>
                      </div>
                      {listed.map((h) => (
                        <HoldRow
                          key={h.hold_id}
                          hold={h}
                          days={days}
                          focusDay={i}
                          todayIndex={todayIndex}
                          clearing={clearingHold === h.hold_id}
                          onClear={onClearHold}
                          only={i}
                          narrow
                          playerDoor={playerDoor}
                        />
                      ))}
                    </>
                  ) : null}
                </div>
              ) : null}
              {slots.map((def, r) => (def.group === "drop" ? null : renderRow(def, r, i)))}
              {slots.map((def, r) => (def.group === "drop" ? renderRow(def, r, i) : null))}
            </div>
          ))}
        </div>
      </DndContext>
      <Credit under />
    </div>
  );
}
