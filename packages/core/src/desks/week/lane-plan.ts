"use client";

/** Setting up a stream lane: its plan for the rest of the matchup, a dry run, and what is said of it before it is started. */
import { useEffect, useState } from "react";
import { userMessage } from "@cv/core/lib/api-error";
import { shortName, whenTime } from "@cv/core/desks/week/format";
import type { LaneNotify, LaneProjection, StreamLanePlan } from "@cv/core/types/stream-lane";

export interface LanePlanRead {
  /** Null while it is worked out. */
  plan: StreamLanePlan | null;
  error: string | null;
}

const READING: LanePlanRead = { plan: null, error: null };

/** What a lane on `player`'s spot would do (`load`), worked out anew each time one is asked about. Null asks nothing. */
export function useLanePlan(player: number | null, load: (player: number) => Promise<StreamLanePlan>): LanePlanRead {
  const [read, setRead] = useState(READING);
  useEffect(() => {
    if (player == null) return;
    let live = true;
    setRead(READING);
    load(player).then(
      (plan) => live && setRead({ plan, error: null }),
      (err) => live && setRead({ plan: null, error: userMessage(err, "Couldn't plan this spot") })
    );
    return () => {
      live = false;
    };
    // `load` is rebuilt every render upstream; the player is what asks for a new plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);
  return read;
}

// ---- in words ----

export const laneDow = (date: string): string => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

const adds = (n: number) => `${n} add${n === 1 ? "" : "s"}`;

export const LANE_SAY = {
  title: (name: string, proj: LaneProjection | null) => {
    const last = proj?.days[proj.days.length - 1];
    return `Stream ${shortName(name)}'s spot${last ? ` through ${laneDow(last.nba_date)}` : ""}`;
  },
  how: "Before each day's games the lane re-checks the free agents and your adds, and makes the best move for the rest of the matchup: it brings in a free agent on days one adds more than whoever holds the spot, and keeps him otherwise. Below is the plan if nobody else touched the market. It will change as the market does.",
  /** The same where there is little room. */
  brief: "Each day the lane picks up the best free agent for this spot, or keeps who is in it. This is the plan as the market stands now.",
  planning: "Planning the rest of the matchup…",
  /** What it does on a day: brings him in, or keeps whose spot it is. */
  tag: ({ holder }: StreamLanePlan, d: LaneProjection["days"][number]) => (d.switch ? "PICK UP" : d.player.player_id === holder.player_id ? "KEEP" : ""),
  /** Beside the gain: what it is over, the adds it takes, and when it first decides. */
  sum: ({ projection: { adds: n, adds_left: left }, first_decision_at: at }: StreamLanePlan, name: string, tz: string) =>
    `over keeping ${shortName(name)} · ${adds(n)}${left != null ? ` of ${left} left` : ""} · first decision ${whenTime(at, undefined, { tz, label: true })}`,
  others: (n: number) =>
    `Planned with your ${n === 1 ? "lane" : "lanes"} deciding the same days, which share the adds left. With this one, ${n === 1 ? "its projection becomes" : "theirs become"}:`,
  adds,
  /** What each tells you; the last is that where there is little room. */
  notify: [
    ["email", "Tell me each move it makes, and if it can't act (by email, push or both, as Notifications says)", "Tell me each move it makes"],
    ["desk", "Desk only: no alerts", "Don't tell me"],
  ] as const satisfies ReadonlyArray<readonly [LaneNotify, string, string]>,
};
