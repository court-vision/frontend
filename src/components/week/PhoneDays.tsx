"use client";

import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { DndContext } from "@dnd-kit/core";
import { ChevronDown, Store } from "lucide-react";
import type { SlotRowDef, WeekGrid as Grid } from "@/lib/week-grid";
import type { PickupView } from "@/lib/pickups";
import type { TeamHold } from "@/types/team-hold";
import type { PlayerDoor } from "@/components/desk/PlayerLink";
import type { LineupState } from "@/types/lineup-editor";
import { HoldRow, PickupRow, SeatPair } from "./DailyGrid";
import { LaneGroupRow, LaneRow, type LaneRowModel } from "./LaneRow";
import { useReducedMotion } from "./TickBox";
import { monthDay, pts, signed } from "./format";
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

/** The market as a row of its own above the day: it opens downward like a player's drawer. */
export interface PhoneMarket {
  open: boolean;
  onToggle: () => void;
  /** "24 free agents · 1 open roster spot" */
  summary: string;
  node: React.ReactNode;
}

interface PhoneDaysProps {
  grid: Grid;
  todayIndex: number | null;
  /** Each day's ESPN lineup (locks are per day). */
  boards: ReadonlyArray<LineupState | undefined>;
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
}

const NO_LANES: ReadonlyArray<LaneRowModel> = [];
const NO_HOLDS: ReadonlyArray<TeamHold> = [];
const NO_PROTECTED: ReadonlySet<number> = new Set();
const NO_PICKUPS: PickupView[] = [];
const noop = () => {};
/** The slot, the player and his game, and his points. */
const PHONE_COLS = "52px minmax(0, 1fr) 74px";
const OPEN = { type: "spring", stiffness: 520, damping: 46, mass: 0.8 } as const;

/**
 * The daily lineups at phone width: one day fills the screen and a swipe turns
 * to the next. The days are pages side by side in a strip that snaps to one;
 * above them the market's row and the day's tabs, which stay put while the
 * pages move. A tap on a player opens his drawer under his row.
 */
export function PhoneDays({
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
}: PhoneDaysProps) {
  const { slots, seats } = grid.lineups;
  const days = grid.days;
  const wrapRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const peak = Math.max(1, ...seats.flatMap((d) => d.map((st) => (st?.cell.counts ? st.cell.value ?? 0 : 0))));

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

  const stats = (i: number) => {
    let playing = 0;
    let idle = 0;
    slots.forEach((def, r) => {
      if (def.group !== "active") return;
      const st = seats[i][r];
      if (st && st.cell.state !== "none" && st.cell.state !== "out" && st.cell.state !== "dnp") playing++;
      else idle++;
    });
    return days[i]?.kind === "past" ? `${playing} played` : `${playing} playing${idle ? ` · ${idle} idle` : ""}`;
  };
  const you = grid.you[day]?.projected ?? 0;
  const opp = grid.opp[day]?.projected ?? 0;
  const edge = you - opp;

  // One lineup spot on one day (the group's label first when it starts a group), and his drawer under it.
  const renderRow = (def: SlotRowDef, r: number, i: number) => {
    const starts = def.group !== "active" && (r === 0 || slots[r - 1].group !== def.group);
    const seat = seats[i][r];
    const open =
      !!drawer &&
      drawer.day === i &&
      (drawer.slotKey != null ? def.key === drawer.slotKey : !!seat && seat.player.id === drawer.playerId && !seat.incoming);
    return (
      <Fragment key={def.key}>
        {starts ? (
          <div className={s.groupRow} role="presentation">
            <div className={s.groupLabel}>
              <span className={dk.label} style={{ color: def.group === "drop" ? "var(--down)" : "var(--text-2)" }}>
                {def.group === "bench" ? "Bench" : def.group === "ir" ? "IR" : "Dropping"}
              </span>
            </div>
            <div className={s.groupFill}>
              <span className={dk.sub}>
                {def.group === "bench"
                  ? "games here don't count"
                  : def.group === "ir"
                    ? "doesn't score"
                    : "leaves the roster: his games stop counting"}
              </span>
            </div>
          </div>
        ) : null}
        <div className={s.row} role="row" data-group={def.group} data-slotkey={def.key} data-open={open || undefined}>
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
            peak={peak}
            locked={!!seat && !!boards[i]?.players.find((p) => p.player_id === seat.player.id)?.locked}
            shielded={!!seat && !seat.incoming && protectedIds.has(seat.player.id)}
            dnd={false}
            drop={undefined}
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
      {market ? (
        <>
          <button type="button" className={s.phoneMarketRow} aria-expanded={market.open} onClick={market.onToggle}>
            <Store size={14} className={s.phoneMarketIcon} />
            <span className={dk.label} style={{ color: "var(--text)" }}>
              Market
            </span>
            <span className={s.phoneMarketSub}>{market.summary}</span>
            <ChevronDown size={16} className={s.phoneChevron} data-open={market.open} />
          </button>
          <AnimatePresence initial={false}>
            {market.open ? (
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
        </>
      ) : null}

      <div ref={barRef} className={s.phoneDayBar}>
        <div className={s.phoneTabs} role="tablist" aria-label="Days of the matchup">
          {days.map((d, i) => {
            const on = i === day;
            return (
              <button
                key={d.date}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={`${d.dow} ${monthDay(d.date)}${d.index === todayIndex ? ", today" : ""}`}
                className={s.phoneTab}
                data-today={d.index === todayIndex}
                data-past={d.kind === "past"}
                onClick={() => onDay(i)}
              >
                {on ? <motion.span layoutId="phone-day" className={s.phoneTabPill} transition={{ type: "spring", stiffness: 600, damping: 45 }} /> : null}
                <span className={s.phoneTabDow}>{d.dow.slice(0, 3).toUpperCase()}</span>
                <span className={s.phoneTabDate}>{d.index === todayIndex ? "TODAY" : monthDay(d.date)}</span>
              </button>
            );
          })}
        </div>
        <div className={s.phoneDayLine}>
          <span className={`${s.headSub} ${s.phoneDayStats}`}>{stats(day)}</span>
          <span className={s.phoneScore} title="Projected for the day: you, then them">
            {pts(you)} <span className={s.vs}>vs</span> {pts(opp)}
          </span>
          <span className={`${dk.chip} ${edge > 0.05 ? dk.up : edge < -0.05 ? dk.down : dk.flat}`}>{signed(edge)}</span>
        </div>
      </div>

      <DndContext id="phone-days">
        <div
          ref={pagerRef}
          className={s.pager}
          style={{ ["--cols" as string]: PHONE_COLS }}
          onScroll={onScroll}
          onTouchStart={takeOver}
          onPointerDown={takeOver}
        >
          {days.map((d, i) => (
            <div key={d.date} className={s.page} role="grid" aria-label={`${d.dow} ${monthDay(d.date)}`} inert={i !== day}>
              {pickups.length || lanes.length || holds.length ? (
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
                  {holds.length ? (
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
                      {holds.map((h) => (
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
    </div>
  );
}
