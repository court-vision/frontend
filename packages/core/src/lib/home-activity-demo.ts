/**
 * The Home demo's activity logs: the last few days on each of its five made-up teams, written
 * to fit what the demo's rows say tonight (auto-lineup set the lineups at 6:15, a lane keeps a
 * spot, Dime started Hartenstein for Antetokounmpo). Only what the real log can show is here:
 * roster writes, settled pickups, lane history, Dime's check-ins, the lineup alert email and
 * the moves made on ESPN itself. Nothing is real and nothing is sent anywhere.
 */
import type { ActivityBy, ActivityCheckin, ActivityEntry, ActivityEspn, ActivityMove, ActivityWrite, TeamActivityData } from "@cv/core/types/team-activity";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneEvent } from "@cv/core/types/stream-lane";
import { HOME_DEMO_DATE, HOME_DEMO_NOW } from "@cv/core/lib/home-demo";
import { etInstant } from "@cv/core/lib/local-time";

const THU = HOME_DEMO_DATE;
const WED = "2026-11-18";
const TUE = "2026-11-17";
const MON = "2026-11-16";

const at = (date: string, hhmm: string) => new Date(etInstant(date, hhmm)!).toISOString();

let nextId = 0;

function entry(by: ActivityBy, kind: ActivityEntry["kind"], date: string, hhmm: string, rest: Partial<ActivityEntry>): ActivityEntry {
  nextId += 1;
  return {
    id: `demo:${nextId}`,
    at: at(date, hhmm),
    nba_date: date,
    by,
    kind,
    conversation_id: null,
    spot: null,
    write: null,
    pickup: null,
    lane_event: null,
    checkin: null,
    email: null,
    espn: null,
    ...rest,
  };
}

const move = (name: string, action: ActivityMove["action"], from: string | null, to: string | null, note: string | null = null): ActivityMove => ({
  player_id: null,
  nba_player_id: null,
  name,
  action,
  from_slot: from,
  to_slot: to,
  note,
});
const start = (name: string, slot = "UT") => move(name, "start", "BE", slot);
const sit = (name: string, note: string) => move(name, "bench", "UT", "BE", note);
const add = (name: string) => move(name, "add", null, null);
const drop = (name: string) => move(name, "drop", null, null);

function write(by: ActivityBy, date: string, hhmm: string, moves: ActivityMove[], rest: Partial<ActivityWrite> = {}, conversationId: number | null = null): ActivityEntry {
  const kind = moves.some((m) => m.action === "add" || m.action === "drop") ? "transaction" : "lineup";
  // Only the automations' planner stores a role and a reason: a lineup sent from the desk or by
  // Dime arrives with every move a "shift" and no note, and the slots say who started and who sat
  const planned = by !== "you" && by !== "dime";
  const stored = kind === "lineup" && !planned ? moves.map((m) => ({ ...m, action: "shift" as const, note: null })) : moves;
  return entry(by, "write", date, hhmm, {
    conversation_id: conversationId,
    write: { audit_id: nextId + 1, kind, status: "applied", moves: stored, error: null, emailed: false, trigger: null, ...rest },
  });
}

type Who = [name: string, team: string];

function pickup(by: ActivityBy, date: string, hhmm: string, added: Who, dropped: Who | null, rest: Partial<ScheduledPickup> = {}, spot: string | null = null): ActivityEntry {
  const when = at(date, hhmm);
  const status = rest.status ?? "executed";
  return entry(by, "pickup", date, hhmm, {
    spot,
    pickup: {
      id: nextId + 1,
      team_id: 0,
      scoring_period_id: 31,
      nba_date: date,
      status,
      reason: null,
      detail: null,
      add: { player_id: 0, name: added[0], team: added[1], nba_player_id: null },
      drop: dropped ? { player_id: 0, name: dropped[0], team: dropped[1], nba_player_id: null } : null,
      not_before_at: when,
      deadline_at: null,
      next_attempt_at: null,
      attempts: 1,
      audit_id: null,
      lineup_audit_id: null,
      seated_slot_id: null,
      seated_slot: null,
      created_at: when,
      executed_at: status === "executed" ? when : null,
      start_over_idle: false,
      claim_on_waivers: false,
      lane_id: spot ? 1 : null,
      ...rest,
    },
  });
}

function lane(date: string, hhmm: string, action: StreamLaneEvent["action"], spot: string, reason: string | null = null): ActivityEntry {
  return entry("stream_lane", "lane", date, hhmm, {
    spot,
    lane_event: {
      id: nextId + 1,
      scoring_period_id: 31,
      nba_date: date,
      action,
      add: null,
      drop: null,
      projected: null,
      reason,
      detail: null,
      pickup_id: null,
      pickup_status: null,
      created_at: at(date, hhmm),
    },
  });
}

/** A move made on ESPN itself, for `day` when it was set ahead. */
function onEspn(date: string, hhmm: string, how: ActivityEspn["how"], moves: ActivityMove[], day: string = date): ActivityEntry {
  // ESPN stores no role: the slots say who started and who sat
  const plain = moves.map((m) => (m.action === "add" || m.action === "drop" ? m : { ...m, note: null }));
  return entry("espn", "espn", date, hhmm, { nba_date: day, espn: { transaction_id: `demo-${nextId + 1}`, how, moves: plain } });
}

function checkin(date: string, hhmm: string, kind: ActivityCheckin["kind"], rest: Partial<ActivityCheckin> = {}): ActivityEntry {
  const state = rest.state ?? "done";
  return entry("dime", "checkin", date, hhmm, {
    conversation_id: state === "done" ? 1 : null,
    checkin: { checkin_id: nextId + 1, kind, state, manual: false, reason: null, decisions: 0, changes: 0, sent: 0, ...rest },
  });
}

const ENTRIES: Record<number, ActivityEntry[]> = {
  // Paint Beasts: auto-lineup acts, a lane streams the spot Wiggins holds
  25: [
    write("auto_lineup", THU, "18:15", [start("Cameron Boozer", "PF"), start("Aday Mara", "C"), sit("Fred VanVleet", "no game today")], { emailed: true }),
    lane(THU, "03:02", "keep", "Kelly Oubre Jr."),
    write("auto_lineup", WED, "18:14", [start("Josh Giddey"), sit("Keyonte George", "no game today")], { emailed: true }),
    pickup("stream_lane", WED, "03:02", ["Andrew Wiggins", "MIA"], ["Kelly Oubre Jr.", "PHI"], { seated_slot: "F" }, "Kelly Oubre Jr."),
    write("you", TUE, "21:41", [add("Keyonte George"), drop("Bub Carrington")]),
    write("auto_lineup", TUE, "18:15", [], { status: "noop" }),
    lane(MON, "11:05", "started", "Kelly Oubre Jr."),
  ],
  // Nine Lives: a categories team; Monday's fill was refused and set by hand
  21: [
    write("auto_lineup", THU, "18:15", [start("Jaylen Brown", "SF"), sit("Tobias Harris", "OUT")], { emailed: true }),
    write("you", WED, "16:20", [start("Jarrett Allen", "C"), sit("LaMelo Ball", "no game today")]),
    write("auto_lineup", WED, "18:15", [], { status: "noop" }),
    // Thursday's lineup set from ESPN's app the night before
    onEspn(WED, "23:12", "roster", [start("Tobias Harris", "PF"), sit("Nic Claxton", "")], THU),
    write("auto_lineup", TUE, "18:15", [start("Jalen Suggs", "PG"), start("Nic Claxton", "C")], { emailed: true }),
    write("you", MON, "18:31", [start("Jaylen Brown", "SF"), start("Myles Turner", "C")]),
    entry("alerts", "email", MON, "18:16", { email: { type: "lineup_alert", moves: 2, unfilled: 0, outcome: "rejected", reason: "ESPN took too long to answer" } }),
  ],
  // Glass Cleaners: a lane on the spot Kessler holds, and a pickup that found its player gone
  23: [
    write("auto_lineup", THU, "18:15", [start("Cooper Flagg", "PF"), start("Shaedon Sharpe"), sit("LaMelo Ball", "no game today")], { emailed: true }),
    lane(THU, "03:02", "keep", "Jakob Poeltl"),
    write("auto_lineup", WED, "18:15", [start("Walker Kessler", "C"), sit("Cooper Flagg", "no game today")], { emailed: true }),
    pickup("stream_lane", WED, "03:02", ["Walker Kessler", "UTA"], ["Jakob Poeltl", "TOR"], { seated_slot: "C" }, "Jakob Poeltl"),
    pickup("scheduled_pickup", TUE, "19:02", ["Santi Aldama", "MEM"], ["LaMelo Ball", "CHA"], { status: "skipped", reason: "unavailable", nba_date: WED }),
    write("auto_lineup", TUE, "18:15", [], { status: "noop" }),
    lane(MON, "20:44", "started", "Jakob Poeltl"),
  ],
  // Bank Shots: a quiet week, and one add ESPN refused
  24: [
    write("auto_lineup", THU, "18:15", [], { status: "noop" }),
    write("you", WED, "22:12", [add("Naz Reid"), drop("Jalen Williams")], { status: "rejected", error: "The player to drop is locked until his game ends" }),
    write("auto_lineup", WED, "18:15", [start("Jarrett Allen", "C"), sit("OG Anunoby", "no game today")], { emailed: true }),
    write("auto_lineup", TUE, "18:15", [start("Joel Embiid", "C")], { emailed: true }),
    // A waiver claim ESPN ran overnight, and an add made in ESPN's app
    onEspn(TUE, "04:31", "waiver", [add("Jalen Williams"), drop("Royce O'Neale")]),
    write("you", MON, "12:03", [add("Ausar Thompson"), drop("Day'Ron Sharpe")]),
    onEspn(MON, "09:47", "free_agent", [add("Day'Ron Sharpe"), drop("Cason Wallace")]),
  ],
  // Set and Forget: Dime drives, so its check-ins and its own moves are the log
  30: [
    checkin(THU, "18:10", "pre_lock", { decisions: 4, changes: 1, sent: 1 }),
    write("dime", THU, "18:09", [start("Isaiah Hartenstein", "PF"), sit("Giannis Antetokounmpo", "OUT")], {}, 1),
    checkin(THU, "06:00", "morning", { decisions: 5 }),
    pickup("dime", THU, "03:02", ["Onyeka Okongwu", "ATL"], ["Jonas Valančiūnas", "DEN"], { seated_slot: "UT" }),
    checkin(WED, "23:40", "night", { decisions: 3 }),
    checkin(WED, "18:11", "pre_lock", { decisions: 4 }),
    write("dime", WED, "06:02", [start("Rudy Gobert", "C"), sit("Kevin Durant", "no game today")], {}, 1),
    checkin(WED, "06:00", "morning", { decisions: 6, changes: 2, sent: 1 }),
    checkin(TUE, "19:22", "event", { state: "missed", reason: "window_closed" }),
    checkin(TUE, "06:00", "morning", { decisions: 5 }),
  ],
};

/** One demo team's log, as the activity read returns it. */
export function demoActivity(teamId: number | null): TeamActivityData | null {
  if (teamId == null) return null;
  const entries = ENTRIES[teamId] ?? [];
  return {
    team_id: teamId,
    as_of: new Date(HOME_DEMO_NOW).toISOString(),
    since: new Date(HOME_DEMO_NOW - 7 * 86_400_000).toISOString(),
    entries: [...entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    more: false,
    espn_read: true,
  };
}
