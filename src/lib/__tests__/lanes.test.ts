import { describe, expect, test } from "bun:test";
import { eventLine, laneMarks, laneMovedRoster, laneReason } from "@cv/core/lib/lanes";
import type { LanePlayer, LaneProjection, StreamLane, StreamLaneEvent } from "@cv/core/types/stream-lane";
import type { WeekDay } from "@cv/core/types/week-desk";

const DATES = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"];
const DAYS: WeekDay[] = DATES.map((date, index) => ({
  index,
  date,
  dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index],
  kind: index < 1 ? "past" : index === 1 ? "today" : "future",
}));
const P = (id: number, name: string): LanePlayer => ({ player_id: id, name, team: "LAL", nba_player_id: null });
const HOLDER = P(1, "Holder");
const A = P(2, "Alpha");
const B = P(3, "Bravo");

function projection(from: number, players: LanePlayer[]): LaneProjection {
  let prev = HOLDER.player_id;
  return {
    as_of: "2026-11-17T23:00:00Z",
    value: 100,
    hold_value: 60,
    gain: 40,
    adds: 2,
    adds_left: 3,
    rehold_after: 2,
    lanes: 1,
    days: players.map((player, i) => {
      const day = { scoring_period_id: 28 + from + i, nba_date: DATES[from + i], player, value: 20, switch: player.player_id !== prev };
      prev = player.player_id;
      return day;
    }),
  };
}

let nextId = 1;
function event(action: StreamLaneEvent["action"], date: string | null, over: Partial<StreamLaneEvent> = {}): StreamLaneEvent {
  return {
    id: nextId++,
    action,
    nba_date: date,
    scoring_period_id: null,
    add: null,
    drop: null,
    projected: null,
    reason: null,
    detail: null,
    pickup_id: null,
    pickup_status: null,
    created_at: "2026-11-17T23:00:00Z",
    ...over,
  };
}

function lane(events: StreamLaneEvent[], proj: LaneProjection | null): StreamLane {
  return {
    id: 7,
    team_id: 21,
    status: "active",
    notify: "email",
    holder: HOLDER,
    original: HOLDER,
    start_period: 29,
    end_period: 34,
    end_date: DATES[6],
    next_period: 31,
    next_decision_at: null,
    reason: null,
    detail: null,
    projection: proj,
    events,
    created_at: "2026-11-16T20:00:00Z",
    ended_at: null,
  };
}

describe("between reads", () => {
  const read = (open: StreamLane[], recent: StreamLane[] = []) => laneMarks({ open, recent });
  const started = event("started", DATES[1]);
  const first = read([lane([started], projection(2, [A, A, A]))]);

  test("a pickup a lane made between two reads changed the roster, though no read saw it pending", () => {
    // The run that decided Wednesday also made its pickup: the next read finds it done.
    const made = event("switch", DATES[2], { add: A, drop: HOLDER, pickup_id: 5, pickup_status: "executed" });
    const next = read([{ ...lane([started, made], projection(2, [A, A, A])), holder: A }]);
    expect(next.newest).toBeGreaterThan(first.newest);
    expect(laneMovedRoster(first, next)).toBe(true);
    expect(laneMovedRoster(next, next)).toBe(false);
  });

  test("a pickup seen pending changes the roster once made; pending or failed, it doesn't", () => {
    const at = (status: string) =>
      read([lane([started, { ...event("switch", DATES[2], { add: A, pickup_id: 6 }), id: 900, pickup_status: status }], null)]);
    expect(laneMovedRoster(first, at("pending"))).toBe(false);
    expect(laneMovedRoster(at("pending"), at("failed"))).toBe(false);
    expect(laneMovedRoster(at("pending"), at("executed"))).toBe(true);
  });

  test("a spot that changed hands, or a lane that ended with its last pickup made, changed the roster", () => {
    expect(laneMovedRoster(first, read([{ ...lane([started], null), holder: B }]))).toBe(true);
    const last = event("switch", DATES[6], { add: B, pickup_id: 7, pickup_status: "executed" });
    const ended = { ...lane([started, last, event("ended", null, { reason: "matchup_over" })], null), status: "ended" as const, holder: B };
    expect(laneMovedRoster(first, read([], [ended]))).toBe(true);
    // A lane that has only just started has done nothing yet.
    expect(laneMovedRoster(read([]), first)).toBe(false);
  });
});

describe("in words", () => {
  const label = (date: string) => DAYS.find((d) => d.date === date)?.dow ?? date;

  test("each event", () => {
    expect(eventLine(event("switch", DATES[2], { add: A, drop: HOLDER, pickup_status: "executed", reason: "projected_gone" }), label)).toBe(
      "Wed: picked up Alpha for Holder (the projected player was gone)"
    );
    expect(eventLine(event("switch", DATES[2], { add: A, pickup_status: "pending" }), label)).toBe("Wed: picking up Alpha");
    expect(eventLine(event("keep", DATES[3], { reason: "as_projected" }), label)).toBe("Thu: kept the spot as it was (as projected)");
    expect(eventLine(event("blocked", DATES[4], { reason: "missed" }), label)).toBe("Fri: couldn't act: no decision was made in time");
    expect(eventLine(event("paused", null, { reason: "holder_gone" }), label)).toBe("Paused: the spot's player left the roster");
    expect(eventLine(event("ended", null, { reason: "stopped" }), label)).toBe("Ended: you stopped it");
  });

  test("a step Dime proposed and you applied carries Dime's reason", () => {
    const why = "Holder sits the back-to-back";
    expect(eventLine(event("started", DATES[1], { reason: "dime", detail: why }), label)).toBe(`Started, from Tue. Dime: ${why}`);
    expect(eventLine(event("paused", null, { reason: "paused_by_dime", detail: why }), label)).toBe(
      `Paused: you applied Dime's pause. Dime: ${why}`
    );
    expect(eventLine(event("resumed", null, { reason: "dime", detail: null }), label)).toBe("Resumed (Dime's)");
    // Dime sending its own chip, on a team where streaming acts
    expect(eventLine(event("ended", null, { reason: "stopped_by_autopilot", detail: why }), label)).toBe(
      `Ended: Dime stopped it. Dime, on its own: ${why}`
    );
    expect(eventLine(event("started", DATES[1], { reason: "autopilot", detail: null }), label)).toBe(
      "Started, from Tue (Dime, on its own)"
    );
    expect(eventLine(event("ended", null, { reason: "stopped_by_dime", detail: why }), label)).toBe(
      `Ended: you applied Dime's stop. Dime: ${why}`
    );
    // The user's own steps say nothing of Dime
    expect(eventLine(event("resumed", null, {}), label)).toBe("Resumed");
  });

  test("reasons", () => {
    expect(laneReason("can_write:not_team_owner")).toBe("ESPN won't take changes for this team right now");
    expect(laneReason("something_new")).toBe("something new");
    expect(laneReason(null)).toBeNull();
    // The roster lock
    expect(laneReason("stopped_for_protected")).toBe("you protected the spot's player");
    expect(laneReason("protections_unread")).toBe("your protected players couldn't be read");
  });
});
