"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import type { LaneNotify, StreamLanePlan } from "@cv/core/types/stream-lane";
import { Headshot } from "@/components/desk/Headshot";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { gainText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName } from "@cv/core/desks/week/format";
import { LANE_SAY, laneDow, useLanePlan } from "@cv/core/desks/week/lane-plan";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

interface LaneSheetProps {
  /** The spot's player; null keeps the sheet closed. */
  player: { id: number; name: string } | null;
  container: HTMLElement | null;
  demo: boolean;
  /** A category league: what the lane adds is value over its categories. */
  byStats: boolean;
  onClose: () => void;
  /** The projection for his spot (a dry run). */
  load: (player: number) => Promise<StreamLanePlan>;
  onStart: (notify: LaneNotify, plan: StreamLanePlan) => Promise<"ok" | "refused">;
  starting: boolean;
  /** Why none can be started here, where one can only be looked at. */
  shut?: string | null;
  error: string | null;
}

/**
 * Setting up a stream lane: what the lane would do with the spot if nobody else
 * touched the market, said plainly to be a projection, and how it tells you.
 * When the team's other lanes decide the same days, it is planned with them
 * (they share the adds), and their projections then are shown too.
 */
export function LaneSheet({ player, container, demo, byStats, onClose, load, onStart, starting, shut = null, error }: LaneSheetProps) {
  const open = player != null;
  const tz = useViewerZone();
  const [notify, setNotify] = useState<LaneNotify>("email");

  // A fresh projection each time the sheet opens on a player.
  const { plan, error: loadError } = useLanePlan(player?.id ?? null, load);
  const proj = plan?.projection ?? null;
  // Older servers don't send `others`.
  const others = plan?.others ?? [];

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className={dk.overlay} />
        <Dialog.Content className={`${dk.dialog} ${dk.dialogWide}`}>
          <div className={dk.dialogBody}>
            <Dialog.Title className={dk.dialogTitle}>
              {LANE_SAY.title(player?.name ?? "", proj)}
            </Dialog.Title>
            <Dialog.Description className={dk.dialogText}>{LANE_SAY.how}</Dialog.Description>

            {loadError ? <span className={dk.error}>{loadError}</span> : null}
            {!proj && !loadError ? <div className={s.laneSheetEmpty}>{LANE_SAY.planning}</div> : null}
            {proj ? (
              <>
                <div className={s.laneSheetDays} role="table" aria-label="The projection, day by day">
                  {proj.days.map((d) => (
                    <div key={d.nba_date} className={s.laneSheetDay} role="row" data-switch={d.switch}>
                      <span className={s.laneSheetDow} role="cell">
                        {laneDow(d.nba_date).toUpperCase()} {monthDay(d.nba_date)}
                      </span>
                      <span className={s.laneSheetWho} role="cell">
                        <Headshot nbaId={d.player.nba_player_id ?? null} name={d.player.name} size={22} />
                        <span className={s.name}>{d.player.name}</span>
                        <span className={dk.sub}>{d.player.team}</span>
                      </span>
                      <span className={s.laneSheetTag} role="cell">
                        {LANE_SAY.tag(plan!, d)}
                      </span>
                      <span className={`${s.laneSheetValue} ${dk.mono}`} role="cell">
                        {d.value > 0 ? `+${pts(d.value)}` : "—"}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={s.laneSheetSum}>
                  <span className={`${dk.chip} ${proj.gain > 0.05 ? dk.up : dk.flat}`}>{gainText(proj.gain, byStats)}</span>
                  <span className={dk.sub}>
                    {LANE_SAY.sum(plan!, player?.name ?? "", tz)}
                    {demo ? " · demo: planned on a sample week" : ""}
                  </span>
                </div>
                {others.length ? (
                  <div className={s.laneSheetOthers}>
                    <span className={dk.sub}>{LANE_SAY.others(others.length)}</span>
                    {others.map((o) => (
                      <div key={o.lane_id} className={s.laneSheetOther}>
                        <span className={s.name}>{shortName(o.holder.name)}&apos;s spot</span>
                        <span className={dk.sub}>
                          {LANE_SAY.adds(o.projection.adds)}
                        </span>
                        <span className={`${dk.chip} ${o.projection.gain > 0.05 ? dk.up : dk.flat}`}>{gainText(o.projection.gain, byStats)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {shut ? (
                  <span className={dk.sub}>{shut}</span>
                ) : (
                  <fieldset className={s.laneNotify}>
                    <legend className={dk.label}>Tell me</legend>
                    {LANE_SAY.notify.map(([to, say]) => (
                      <label key={to}>
                        <input type="radio" name="lane-notify" checked={notify === to} onChange={() => setNotify(to)} />
                        {say}
                      </label>
                    ))}
                  </fieldset>
                )}
              </>
            ) : null}
            {error ? <span className={dk.error}>{error}</span> : null}
          </div>
          <div className={dk.dialogFoot}>
            <Dialog.Close asChild>
              <button type="button" className={dk.btn}>
                {shut ? "Close" : "Cancel"}
              </button>
            </Dialog.Close>
            {shut ? null : (
              <button
                type="button"
                className={`${dk.btn} ${dk.btnPrimary}`}
                disabled={!plan || starting}
                onClick={() => {
                  if (!plan) return;
                  void onStart(notify, plan).then((outcome) => outcome === "ok" && onClose());
                }}
              >
                {starting ? "Starting…" : "Start streaming"}
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
