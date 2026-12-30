"use client";

import { Fragment } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Bell, History, MonitorSmartphone, Pause, Play, Square } from "lucide-react";
import { laneNote } from "@cv/core/lib/week-desk";
import type { LaneCell, WeekDay } from "@cv/core/types/week-desk";
import type { StreamLane } from "@cv/core/types/stream-lane";
import { Headshot } from "@/components/desk/Headshot";
import { PlayerLink, type PlayerDoor } from "@/components/desk/PlayerLink";
import { pts, shortName } from "@cv/core/desks/week/format";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

/** What the daily view needs to draw an open lane and act on it. */
export interface LaneRowModel {
  lane: StreamLane;
  /** Per day of the week (null outside the lane's days). */
  cells: Array<LaneCell | null>;
  /** "+18.4 projected · 3 adds left · as of Tue 3:05 PM", or why it's paused. */
  summary: string;
  /** History, newest first, in words. */
  history: string[];
  busy: boolean;
  container: HTMLElement | null;
  /** Hovering the lane previews its projection in the grid. */
  onPreview: (on: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onNotify: (mode: StreamLane["notify"]) => void;
  onStop: () => void;
  /** Opens a day's player in the stats pane; one it doesn't know links to Scout. */
  playerDoor?: PlayerDoor;
}

const TAG: Record<LaneCell["state"], string> = {
  made: "ADDED",
  scheduled: "PICKING UP",
  failed: "NOT MADE",
  kept: "KEPT",
  missed: "MISSED",
  projected: "",
};

/** A lane's head: its spot, its summary and its controls. The first lane's carries the group's label. */
export function LaneGroupRow({ model, first = true }: { model: LaneRowModel; first?: boolean }) {
  const { lane, busy } = model;
  const active = lane.status === "active";
  return (
    <div className={s.groupRow} role="presentation" data-group="lane" data-first={first}>
      <div className={s.groupLabel}>
        {first ? (
          <span className={dk.label} style={{ color: "var(--accent)" }}>
            Stream
          </span>
        ) : null}
      </div>
      <div className={`${s.groupFill} ${s.laneHead}`}>
        <span className={`${dk.sub} ${s.laneSummary}`}>
          {shortName(lane.holder.name)}&apos;s spot · {model.summary}
        </span>
        <span className={s.laneControls}>
          <button
            type="button"
            className={s.laneBtn}
            disabled={busy}
            onClick={() => model.onNotify(lane.notify === "email" ? "desk" : "email")}
            title={lane.notify === "email" ? "Sends you an alert each move, the way Notifications says; click for desk only" : "Desk only; click to get alerts"}
          >
            {lane.notify === "email" ? <Bell size={12} /> : <MonitorSmartphone size={12} />}
            {lane.notify === "email" ? "Alerts" : "Desk only"}
          </button>
          <Popover.Root>
            <Popover.Trigger asChild>
              <button type="button" className={s.laneBtn} title="What the lane has done">
                <History size={12} />
                History
              </button>
            </Popover.Trigger>
            <Popover.Portal container={model.container}>
              <Popover.Content className={`${dk.menu} ${dk.menuWide}`} side="bottom" align="end" sideOffset={6} collisionPadding={12}>
                <div className={dk.menuHead}>
                  <span className={dk.menuTitle}>Stream lane history</span>
                </div>
                <div className={s.laneHistory}>
                  {model.history.length === 0 ? <div className={dk.menuEmpty}>Nothing yet.</div> : null}
                  {model.history.map((line, i) => (
                    <div key={i} className={s.laneHistoryLine}>
                      {line}
                    </div>
                  ))}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          {active ? (
            <button type="button" className={s.laneBtn} disabled={busy} onClick={model.onPause} title="Stop deciding until you resume">
              <Pause size={12} />
              Pause
            </button>
          ) : (
            <button type="button" className={s.laneBtn} disabled={busy} onClick={model.onResume} title="Decide again from the next open day">
              <Play size={12} />
              Resume
            </button>
          )}
          <button type="button" className={`${s.laneBtn} ${s.laneStop}`} disabled={busy} onClick={model.onStop} title="End the lane">
            <Square size={11} />
            Stop
          </button>
        </span>
      </div>
    </div>
  );
}

export function LaneRow({
  model,
  days,
  focusDay,
  todayIndex,
  only = null,
  narrow = false,
}: {
  model: LaneRowModel;
  days: WeekDay[];
  focusDay: number | null;
  todayIndex: number | null;
  /** Draw this day alone (a phone's one day). */
  only?: number | null;
  /** The focused day's value column is narrow too (a phone): the tag, not the note. */
  narrow?: boolean;
}) {
  const { lane, cells } = model;
  const previewable = lane.status === "active" && !!lane.projection;
  return (
    <div
      className={s.row}
      role="row"
      data-group="lane"
      data-status={lane.status}
      onMouseEnter={() => previewable && model.onPreview(true)}
      onMouseLeave={() => previewable && model.onPreview(false)}
    >
      <div className={s.slotCell} role="rowheader">
        <span className={s.slotChip} data-group="lane">
          LANE
        </span>
      </div>
      {days.map((d, i) => {
        if (only != null && i !== only) return null;
        const cell = cells[i];
        const note = cell ? laneNote(cell) : null;
        const focused = i === focusDay;
        const wide = focused && !narrow;
        const today = d.index === todayIndex;
        const title = cell
          ? [cell.player.name, cell.state === "projected" ? "projected" : TAG[cell.state].toLowerCase(), note].filter(Boolean).join(" · ")
          : undefined;
        return (
          <Fragment key={d.date}>
            <div
              className={s.laneCell}
              role="gridcell"
              data-state={cell?.state}
              data-switch={cell?.switch ?? false}
              data-today={today}
              title={title}
            >
              {cell ? (
                <>
                  {focused ? <Headshot nbaId={cell.player.nba_player_id ?? null} name={cell.player.name} size={22} /> : null}
                  <PlayerLink nbaId={cell.player.nba_player_id} onOpen={model.playerDoor?.(cell.player.player_id)} className={s.laneName}>
                    {focused ? cell.player.name : shortName(cell.player.name)}
                  </PlayerLink>
                </>
              ) : null}
            </div>
            <div className={wide ? s.pickupStat : s.pickupValue} role="gridcell" data-today={today}>
              {cell ? (
                cell.state === "projected" ? (
                  <span className={s.laneValue}>{cell.value != null && cell.value > 0 ? `+${pts(cell.value)}` : ""}</span>
                ) : (
                  <span className={s.laneTag} data-state={cell.state}>
                    {wide && note ? note : TAG[cell.state]}
                  </span>
                )
              ) : null}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
