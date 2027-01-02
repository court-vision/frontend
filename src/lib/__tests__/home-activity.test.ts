import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { activityKeys } from "@cv/core/hooks/useTeamActivity";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { ACTIVITY_DAYS_OPEN, activityDays, activityLine, dowOf, linesIn, listed, namerOf, sentence, surname } from "@cv/core/lib/home-activity";
import { demoActivity } from "@cv/core/lib/home-activity-demo";
import { HOME_DEMO, HOME_DEMO_NOW } from "@cv/core/lib/home-demo";
import { localDate } from "@cv/core/lib/local-time";
import type { ActivityCheckin, ActivityEmail, ActivityEntry, ActivityEspn, ActivityMove, ActivityWrite } from "@cv/core/types/team-activity";
import type { ScheduledPickup } from "@cv/core/types/scheduled-pickup";
import type { StreamLaneEvent } from "@cv/core/types/stream-lane";

const ET = "America/New_York";
const PT = "America/Los_Angeles";
const DAY = "2026-11-19"; // a Thursday
/** 6:15 PM ET that Thursday. */
const AT = "2026-11-19T23:15:00Z";

function entry(rest: Partial<ActivityEntry>): ActivityEntry {
  return { id: "x:1", at: AT, nba_date: DAY, by: "you", kind: "write", conversation_id: null, spot: null, write: null, pickup: null, lane_event: null, checkin: null, email: null, espn: null, ...rest };
}

const move = (name: string, action: ActivityMove["action"], from: string | null = null, to: string | null = null, note: string | null = null): ActivityMove => ({
  player_id: 1,
  nba_player_id: null,
  name,
  action,
  from_slot: from,
  to_slot: to,
  note,
});
const start = (name: string) => move(name, "start", "BE", "UT", "vs LAL · 7:30 PM");
const sit = (name: string, note: string | null = "no game today") => move(name, "bench", "UT", "BE", note);

function write(moves: ActivityMove[], rest: Partial<ActivityWrite> = {}, on: Partial<ActivityEntry> = {}): ActivityEntry {
  const kind = moves.some((m) => m.action === "add" || m.action === "drop") ? "transaction" : "lineup";
  return entry({ by: "auto_lineup", write: { audit_id: 1, kind, status: "applied", moves, error: null, emailed: false, trigger: null, ...rest }, ...on });
}

function pickup(rest: Partial<ScheduledPickup> = {}, on: Partial<ActivityEntry> = {}): ActivityEntry {
  return entry({
    by: "scheduled_pickup",
    kind: "pickup",
    pickup: {
      id: 4,
      team_id: 7,
      scoring_period_id: 31,
      nba_date: DAY,
      status: "executed",
      reason: null,
      detail: null,
      add: { player_id: 501, name: "Ayo Dosunmu", team: "CHI", nba_player_id: null },
      drop: { player_id: 502, name: "Kyle Anderson", team: "MIA", nba_player_id: null },
      not_before_at: AT,
      deadline_at: null,
      start_over_idle: false,
      claim_on_waivers: false,
      next_attempt_at: null,
      attempts: 1,
      audit_id: null,
      lineup_audit_id: null,
      seated_slot_id: 11,
      seated_slot: "UT",
      created_at: AT,
      executed_at: AT,
      lane_id: null,
      ...rest,
    },
    ...on,
  });
}

function lane(action: StreamLaneEvent["action"], rest: Partial<StreamLaneEvent> = {}, on: Partial<ActivityEntry> = {}): ActivityEntry {
  return entry({
    by: "stream_lane",
    kind: "lane",
    spot: "Kyle Anderson",
    lane_event: { id: 9, scoring_period_id: 31, nba_date: DAY, action, add: null, drop: null, projected: null, reason: null, detail: null, pickup_id: null, pickup_status: null, created_at: AT, ...rest },
    ...on,
  });
}

function checkin(rest: Partial<ActivityCheckin> = {}, on: Partial<ActivityEntry> = {}): ActivityEntry {
  return entry({
    by: "dime",
    kind: "checkin",
    conversation_id: 91,
    checkin: { checkin_id: 31, kind: "morning", state: "done", manual: false, reason: null, decisions: 0, changes: 0, sent: 0, ...rest },
    ...on,
  });
}

function email(rest: Partial<ActivityEmail> = {}, on: Partial<ActivityEntry> = {}): ActivityEntry {
  return entry({ by: "alerts", kind: "email", email: { type: "lineup_alert", moves: 0, unfilled: 0, outcome: null, reason: null, ...rest }, ...on });
}

const line = (e: ActivityEntry, tz = ET) => activityLine(e, tz)!;

describe("small words", () => {
  test("a surname drops the first name and a suffix, and one word stays", () => {
    expect(surname("Jayson Tatum")).toBe("Tatum");
    expect(surname("Jaren Jackson Jr.")).toBe("Jackson");
    expect(surname("Shai Gilgeous-Alexander")).toBe("Gilgeous-Alexander");
    expect(surname("Nenê")).toBe("Nenê");
  });

  test("names are listed in words, and a long list is counted", () => {
    expect(listed([])).toBe("");
    expect(listed(["A"])).toBe("A");
    expect(listed(["A", "B"])).toBe("A and B");
    expect(listed(["A", "B", "C"])).toBe("A, B and C");
    expect(listed(["A", "B", "C", "D", "E"])).toBe("A, B and 3 more");
  });

  test("a sentence starts with a capital and ends once", () => {
    expect(sentence("kept the spot")).toBe("Kept the spot.");
    expect(sentence("Thu: kept the spot.")).toBe("Thu: kept the spot.");
    expect(sentence("")).toBe("");
  });

  test("a date's weekday", () => {
    expect(dowOf("2026-11-19")).toBe("Thu");
    expect(dowOf("2026-11-22")).toBe("Sun");
  });
});

describe("a roster write", () => {
  test("a fill says who started and who sat, with why he sat", () => {
    const l = line(write([start("Cameron Boozer"), start("Aday Mara"), sit("Fred VanVleet")]));
    expect(l.who).toBe("Auto-lineup");
    expect(l.say).toBe("Started Boozer and Mara, sat VanVleet (no game).");
    expect([l.tone, l.why]).toEqual(["done", null]);
  });

  test("one reason for everyone who sat is said once, different ones each", () => {
    expect(line(write([sit("Fred VanVleet"), sit("Keyonte George")])).say).toBe("Sat VanVleet and George (no game).");
    expect(line(write([sit("Fred VanVleet"), sit("Kyrie Irving", "OUT"), sit("Josh Giddey", null)])).say).toBe("Sat VanVleet (no game), Irving (out) and Giddey.");
  });

  test("a start's own note (his game) is not a reason and stays out", () => {
    expect(line(write([start("Aday Mara")])).say).toBe("Started Mara.");
  });

  test("IR moves lead, and say which way", () => {
    const toIr = move("Tobias Harris", "shift", "BE", "IR", "OUT");
    const back = move("Kyrie Irving", "shift", "IR", "BE", "healthy");
    expect(line(write([start("Aday Mara"), toIr], {}, { by: "daily_actions" })).say).toBe("Moved Harris to IR, started Mara.");
    expect(line(write([back])).say).toBe("Brought Irving back from IR.");
  });

  test("slot shuffles are said only when they are all there is", () => {
    const shuffle = move("Tyrese Maxey", "shift", "UT", "G");
    expect(line(write([start("Donovan Clingan"), shuffle])).say).toBe("Started Clingan.");
    expect(line(write([shuffle])).say).toBe("Moved Maxey to G.");
  });

  test("a lineup sent from the desk or by Dime stores no roles: the slots say who started and who sat", () => {
    // Rows as production keeps them: every move a "shift", no note
    const mine = [
      move("Tyrese Maxey", "shift", "BE", "PG"),
      move("Josh Giddey", "shift", "BE", "G"),
      move("Daniss Jenkins", "shift", "G", "BE"),
      move("Davion Mitchell", "shift", "PG", "UT"),
      move("Cameron Boozer", "shift", "PF", "BE"),
    ];
    expect(line(write(mine, {}, { by: "you" })).say).toBe("Started Maxey and Giddey, sat Jenkins and Boozer.");
    const dimes = [move("RJ Barrett", "shift", "BE", "IR"), move("Austin Reaves", "shift", "IR", "UT"), move("Jalen Smith", "shift", "UT", "BE")];
    expect(line(write(dimes, {}, { by: "dime" })).say).toBe("Moved Barrett to IR, brought Reaves back from IR, sat Smith.");
    // Seats traded among starters, nobody on or off the bench
    const seats = [move("Walker Kessler", "shift", "UT", "C"), move("Jusuf Nurkić", "shift", "C", "UT")];
    expect(line(write(seats, {}, { by: "you" })).say).toBe("Moved Kessler to C and Nurkić to UT.");
  });

  test("a row without slots falls back on its stored role", () => {
    expect(line(write([move("Aday Mara", "start"), move("Fred VanVleet", "bench", null, null, "OUT")])).say).toBe("Started Mara, sat VanVleet (out).");
  });

  test("two players with one surname in a team's log go by their full names", () => {
    const fill = write([move("Kyshawn George", "start", "BE", "SG"), move("Dylan Harper", "bench", "SG", "BE", "no game today")], {}, { id: "w:1" });
    const other = write([move("Keyonte George", "bench", "UT", "BE", "no game today")], {}, { id: "w:2", at: "2026-11-18T23:15:00Z", nba_date: "2026-11-18" });
    const short = namerOf([fill, other]);
    expect([short("Kyshawn George"), short("Keyonte George"), short("Dylan Harper")]).toEqual(["Kyshawn George", "Keyonte George", "Harper"]);
    const says = activityDays([fill, other], DAY, ET).flatMap((d) => d.lines.map((l) => l.say));
    expect(says).toEqual(["Started Kyshawn George, sat Harper (no game).", "Sat Keyonte George (no game)."]);
    // One spelling seen twice is one player
    expect(namerOf([fill, fill])("Kyshawn George")).toBe("George");
  });

  test("an add and a drop keep full names", () => {
    const add = move("Ayo Dosunmu", "add");
    const drop = move("Kyle Anderson", "drop");
    expect(line(write([add, drop], {}, { by: "you" })).say).toBe("Added Ayo Dosunmu for Kyle Anderson.");
    expect(line(write([add])).say).toBe("Added Ayo Dosunmu.");
    expect(line(write([drop])).say).toBe("Dropped Kyle Anderson.");
    expect(line(write([add, move("Naz Reid", "add"), drop])).say).toBe("Added Ayo Dosunmu and Naz Reid, dropped Kyle Anderson.");
  });

  test("a write with no moves the log can word still says what it was", () => {
    expect(line(write([])).say).toBe("Set the lineup.");
    expect(line(write([], { kind: "transaction" })).say).toBe("Made a roster move.");
  });

  test("nothing to change is quiet", () => {
    const l = line(write([], { status: "noop" }));
    expect([l.tone, l.say, l.why]).toEqual(["quiet", "Nothing to change in the lineup.", null]);
  });

  test("a refusal says what was tried and ESPN's reason", () => {
    const l = line(write([move("Naz Reid", "add"), move("Coby White", "drop")], { status: "rejected", error: "The player to drop is locked" }, { by: "you" }));
    expect([l.tone, l.say, l.why]).toEqual(["down", "Tried to add Naz Reid for Coby White.", "ESPN refused it: the player to drop is locked."]);
    // A name or ESPN keeps its capital after the colon
    expect(line(write([], { status: "rejected", error: "ESPN is down for maintenance" })).why).toBe("ESPN refused it: ESPN is down for maintenance.");
    expect(line(write([], { status: "rejected", error: "Coby White has already played" })).why).toBe("ESPN refused it: Coby White has already played.");
    expect(line(write([start("Aday Mara"), sit("Fred VanVleet")], { status: "rejected", error: null })).say).toBe("Tried to start Mara and sit VanVleet (no game).");
    expect(line(write([], { status: "rejected", error: "ROSTER_LOCKED" })).why).toBe("ESPN refused it: roster locked.");
  });

  test("a failure says why in words, and one that never finished says where to look", () => {
    expect(line(write([start("Aday Mara")], { status: "failed", error: "not_sent: ESPN could not be reached" })).why).toBe("It failed: ESPN could not be reached.");
    expect(line(write([start("Aday Mara")], { status: "failed", error: "Timed out waiting for the writer" })).why).toBe("It failed: timed out waiting for the writer.");
    expect(line(write([start("Aday Mara")], { status: "failed", error: "provider_auth_rejected" })).why).toBe("It failed: your ESPN connection was refused.");
    expect(line(write([start("Aday Mara")], { status: "failed", error: null })).why).toBe("It failed.");
    const stuck = line(write([start("Aday Mara")], { status: "failed", error: "in_flight" }));
    expect([stuck.tone, stuck.say, stuck.why]).toEqual(["down", "Tried to start Mara.", "It never finished. Check the team in the Week desk."]);
  });

  test("a long error is cut to a line", () => {
    const l = line(write([], { status: "failed", error: "x".repeat(400) }));
    expect(l.why!.length).toBeLessThan(160);
    expect(l.why!.endsWith("….")).toBe(true);
  });

  test("what else came of it rides on a second line", () => {
    expect(line(write([start("Aday Mara")], { emailed: true })).why).toBe("Emailed you the summary.");
    expect(line(write([start("Aday Mara")], { status: "applied_unverified" })).why).toBe("ESPN hasn't confirmed it yet.");
    const late = line(write([start("Donovan Clingan"), sit("Kyrie Irving", "OUT")], { trigger: "Kyrie Irving" }, { by: "late_scratch" }));
    expect([late.who, late.say, late.why]).toEqual(["Late scratches", "Started Clingan, sat Irving (out).", "After Irving's status changed."]);
  });

  test("a lineup for another day than the one it is filed under names its day", () => {
    // Set Thursday evening for Friday
    const friday = write([start("Aday Mara")], {}, { nba_date: "2026-11-20" });
    expect(line(friday).say).toBe("Fri's lineup: started Mara.");
    expect(line(write([], { status: "noop" }, { nba_date: "2026-11-20" })).say).toBe("Fri's lineup: nothing to change.");
    // An add is not a day's lineup
    expect(line(write([move("Ayo Dosunmu", "add")], {}, { nba_date: "2026-11-20" })).say).toBe("Added Ayo Dosunmu.");
  });

  test("the day it is filed under is the viewer's", () => {
    // 12:30 AM ET Friday is still Thursday evening in Los Angeles
    const late = write([start("Aday Mara")], {}, { at: "2026-11-20T05:30:00Z", nba_date: DAY });
    expect(line(late, PT).say).toBe("Started Mara.");
    expect(line(late, ET).say).toBe("Thu's lineup: started Mara.");
  });

  test("Dime's write opens the check-in that made it", () => {
    const l = line(write([start("Isaiah Hartenstein")], {}, { by: "dime", conversation_id: 91 }));
    expect([l.who, l.conversationId]).toEqual(["Dime", 91]);
  });
});

describe("a scheduled pickup", () => {
  test("one that ran says who came, who left and where he sits", () => {
    const l = line(pickup());
    expect([l.who, l.tone, l.say, l.why]).toEqual(["Scheduled pickup", "done", "Added Ayo Dosunmu for Kyle Anderson, starting at UT.", null]);
    expect(line(pickup({ seated_slot: null, drop: null })).say).toBe("Added Ayo Dosunmu, on the bench.");
  });

  test("made the evening before, it says the day it is for", () => {
    expect(line(pickup({ nba_date: "2026-11-20" })).say).toBe("Added Ayo Dosunmu for Kyle Anderson, starting at UT on Fri.");
  });

  test("an add made without its drop says nothing was dropped", () => {
    const l = line(pickup({ reason: "drop_protected" }));
    expect([l.say, l.why]).toEqual(["Added Ayo Dosunmu, starting at UT.", "Nothing dropped: the player to drop is protected."]);
  });

  test("one that didn't go through says why, in the Week desk's words", () => {
    const skipped = line(pickup({ status: "skipped", reason: "unavailable", seated_slot: null }));
    expect([skipped.tone, skipped.say, skipped.why]).toEqual(["warn", "Didn't add Ayo Dosunmu for Kyle Anderson.", "He was no longer available."]);
    const failed = line(pickup({ status: "failed", reason: "espn_rejected", detail: "Roster limit exceeded", seated_slot: null }));
    expect([failed.tone, failed.say, failed.why]).toEqual(["down", "Couldn't add Ayo Dosunmu for Kyle Anderson.", "Roster limit exceeded."]);
    expect(line(pickup({ status: "expired", seated_slot: null })).why).toBe("That day's games started first.");
  });

  test("one that came on a waiver claim says so, and one that didn't says what became of the claim", () => {
    expect(line(pickup({ reason: "claim_won", claim_on_waivers: true })).say).toBe("Claimed Ayo Dosunmu off waivers for Kyle Anderson, starting at UT.");
    expect(line(pickup({ reason: "claim_won", claim_on_waivers: true, drop: null, seated_slot: null })).say).toBe("Claimed Ayo Dosunmu off waivers, on the bench.");
    const lost = line(pickup({ status: "skipped", reason: "claim_lost", claim_on_waivers: true, seated_slot: null }));
    expect([lost.say, lost.why]).toEqual(["Didn't add Ayo Dosunmu for Kyle Anderson.", "Another team's claim got him."]);
  });

  test("a lane's pickup names the lane's spot, and Dime's is Dime's", () => {
    expect(line(pickup({ lane_id: 3 }, { by: "stream_lane", spot: "Kyle Anderson" })).who).toBe("Stream lane · Anderson's spot");
    expect(line(pickup({}, { by: "dime" })).who).toBe("Dime");
  });
});

describe("a stream lane", () => {
  test("its history reads as the Week desk writes it", () => {
    const kept = line(lane("keep"));
    // Under its own day's band the day is already said
    expect([kept.who, kept.tone, kept.say]).toEqual(["Stream lane · Anderson's spot", "quiet", "Kept the spot as it was."]);
    // Decided the evening before for the next day: the line says which day
    expect(line(lane("keep", { nba_date: "2026-11-20" }, { nba_date: "2026-11-20" })).say).toBe("Fri: kept the spot as it was.");
    expect(line(lane("blocked", { reason: "missed", nba_date: "2026-11-20" }, { nba_date: "2026-11-20" })).say.startsWith("Fri: couldn't act: ")).toBe(true);
    expect(line(lane("started")).say).toBe("Started, from Thu.");
    const paused = line(lane("paused", { reason: "paused_by_user" }));
    expect(paused.tone).toBe("warn");
    expect(paused.say.startsWith("Paused: ")).toBe(true);
    expect(line(lane("blocked", { reason: "missed" })).tone).toBe("warn");
    expect(line(lane("resumed")).tone).toBe("done");
    expect(line(lane("ended", { reason: "matchup_over" })).tone).toBe("quiet");
  });

  test("a lane with no spot named is still a lane", () => {
    expect(line(lane("keep", {}, { spot: null })).who).toBe("Stream lane");
  });

  test("a step Dime took reads its Eastern clock in the viewer's zone", () => {
    const e = lane("paused", { reason: "paused_by_autopilot", detail: "Holding the add until the 7:30 PM ET tip" });
    expect(line(e, ET).say).toContain("7:30 PM ET");
    expect(line(e, PT).say).toContain("4:30 PM PT");
  });
});

describe("one of Dime's check-ins", () => {
  test("a finished one counts its calls", () => {
    const l = line(checkin({ decisions: 4, changes: 1, sent: 1 }));
    expect([l.who, l.tone, l.say, l.conversationId]).toEqual(["Dime", "done", "Morning check-in: 4 calls, 1 move sent.", 91]);
    const held = line(checkin({ kind: "pre_lock", decisions: 1 }));
    expect([held.tone, held.say]).toEqual(["quiet", "Pre-lock check-in: 1 call, no changes."]);
    expect(line(checkin({ kind: "night" })).say).toBe("Night follow-up: no calls logged.");
  });

  test("a change it didn't send is never said as done", () => {
    // A review on a row below AI and a send that was held or refused read the same: not sent
    const review = line(checkin({ decisions: 4, changes: 1 }));
    expect([review.tone, review.say]).toEqual(["quiet", "Morning check-in: 4 calls, 1 change not sent."]);
    const some = line(checkin({ decisions: 6, changes: 3, sent: 1 }));
    expect([some.tone, some.say]).toEqual(["done", "Morning check-in: 6 calls, 1 move sent, 2 changes not sent."]);
    const ask = line(checkin({ kind: "ask", decisions: 2, changes: 2 }));
    expect([ask.tone, ask.say]).toEqual(["quiet", "Your ask: 2 calls, 2 changes left for you to send."]);
  });

  test("one still going says so, without a count", () => {
    const l = line(checkin({ state: "running", kind: "pre_lock" }));
    expect([l.tone, l.say, l.why]).toEqual(["quiet", "Pre-lock check-in is running.", null]);
  });

  test("one that didn't run says why", () => {
    const missed = line(checkin({ kind: "event", state: "missed", reason: "window_closed" }, { conversation_id: null }));
    expect([missed.tone, missed.say, missed.why, missed.conversationId]).toEqual(["warn", "Event check-in missed.", "Its window closed before it could run.", null]);
    expect(line(checkin({ state: "failed", reason: "AI_TIMEOUT" })).tone).toBe("down");
    const skipped = line(checkin({ state: "skipped", reason: null }));
    expect([skipped.tone, skipped.say, skipped.why]).toEqual(["quiet", "Morning check-in skipped.", null]);
    const quiet = line(checkin({ kind: "pre_lock", state: "skipped", reason: "nothing_new" }));
    expect([quiet.tone, quiet.say, quiet.why]).toEqual(["quiet", "Pre-lock check-in: nothing new to decide.", null]);
  });

  test("one run from the AI desk says so", () => {
    expect(line(checkin({ manual: true })).who).toBe("Dime · you ran it");
    expect(line(checkin({ manual: true, kind: "ask" })).who).toBe("Dime");
  });
});

describe("an email that went out", () => {
  test("a lineup alert counts what it named", () => {
    const l = line(email({ moves: 2, unfilled: 1 }));
    expect([l.who, l.tone, l.say]).toEqual(["Lineup alert", "warn", "Emailed you about the lineup: 2 moves to make, 1 with a game and no seat."]);
    expect(line(email({ moves: 1 })).say).toBe("Emailed you about the lineup: 1 move to make.");
    expect(line(email()).say).toBe("Emailed you about the lineup.");
    expect(line(email({ moves: 1 }, { nba_date: "2026-11-20" })).say).toBe("Emailed you about Fri's lineup: 1 move to make.");
  });

  test("one about moves auto-lineup couldn't make says that, and why", () => {
    const l = line(email({ moves: 2, outcome: "rejected", reason: "ESPN took too long to answer" }));
    expect([l.tone, l.say, l.why]).toEqual(["down", "Emailed you: auto-lineup couldn't make 2 moves in the lineup.", "ESPN took too long to answer."]);
    expect(line(email({ outcome: "failed", reason: "Roster is locked" })).why).toBe("Roster is locked.");
  });

  test("auto-lineup's summary with no write to ride on is its own quiet line", () => {
    const l = line(email({ type: "auto_lineup", moves: 3 }, { by: "auto_lineup" }));
    expect([l.who, l.tone, l.say]).toEqual(["Auto-lineup", "quiet", "Emailed you its summary of the lineup: 3 moves made."]);
  });
});

describe("a move made on ESPN itself", () => {
  /** As the server sends one: no roles beyond what the slots say, no notes. */
  function onEspn(moves: ActivityMove[], how: ActivityEspn["how"] = "roster", on: Partial<ActivityEntry> = {}): ActivityEntry {
    return entry({ id: "x:f63f2ee3", by: "espn", kind: "espn", espn: { transaction_id: "f63f2ee3", how, moves }, ...on });
  }
  const add = (name: string) => move(name, "add", null, "BE");
  const drop = (name: string) => move(name, "drop", "UT", null);
  const say = (e: ActivityEntry) => activityLine(e, ET)?.say;

  test("it is said to be ESPN's, as something that happened", () => {
    const line = activityLine(onEspn([add("Ayo Dosunmu"), drop("Kyle Anderson")], "free_agent"), ET)!;
    expect([line.who, line.by, line.tone, line.why, line.conversationId]).toEqual(["On ESPN", "espn", "done", null, null]);
    expect(line.say).toBe("Added Ayo Dosunmu for Kyle Anderson.");
  });

  test("an add alone, a drop alone and a waiver claim each read as what they were", () => {
    expect(say(onEspn([add("Ayo Dosunmu")], "free_agent"))).toBe("Added Ayo Dosunmu.");
    expect(say(onEspn([drop("Kyle Anderson")]))).toBe("Dropped Kyle Anderson.");
    expect(say(onEspn([add("Ayo Dosunmu"), drop("Kyle Anderson")], "waiver"))).toBe("Claimed Ayo Dosunmu off waivers for Kyle Anderson.");
    expect(say(onEspn([add("Ayo Dosunmu")], "waiver"))).toBe("Claimed Ayo Dosunmu off waivers.");
  });

  test("a lineup change says who started and who sat, by the slots", () => {
    const moves = [move("Tyrese Maxey", "start", "BE", "UT"), move("Daniss Jenkins", "bench", "PG", "BE"), move("Jayson Tatum", "shift", "UT", "PF")];
    expect(say(onEspn(moves))).toBe("Started Maxey, sat Jenkins.");
    expect(say(onEspn([move("Evan Mobley", "shift", "C", "IR")]))).toBe("Moved Mobley to IR.");
    expect(say(onEspn([move("Jayson Tatum", "shift", "UT", "PF")]))).toBe("Moved Tatum to PF.");
    expect(say(onEspn([move("Jayson Tatum", "shift", null, null)]))).toBe("Changed the lineup.");
  });

  test("a lineup set ahead names the day it is for", () => {
    const friday = onEspn([move("Tyrese Maxey", "start", "BE", "UT")], "roster", { nba_date: "2026-11-20" });
    expect(say(friday)).toBe("Fri's lineup: started Maxey.");
    // The same change for the day it was made on needs no day
    expect(say(onEspn([move("Tyrese Maxey", "start", "BE", "UT")]))).toBe("Started Maxey.");
  });

  test("a drop with the lineup move it made room for is one sentence, and a lineup move for another day says its day", () => {
    const moves = [move("Evan Mobley", "shift", "IR", "C"), drop("Kyle Anderson")];
    expect(say(onEspn(moves, "roster", { nba_date: "2026-11-20" }))).toBe("Dropped Kyle Anderson, brought Mobley back from IR for Fri.");
    // Made for the day it is filed under, the sentence needs no day
    expect(say(onEspn(moves))).toBe("Dropped Kyle Anderson, brought Mobley back from IR.");
  });

  test("a lineup change ESPN gave no seats for is still said beside a drop, with its day", () => {
    const moves = [move("Jayson Tatum", "shift", null, null), drop("Kyle Anderson")];
    expect(say(onEspn(moves, "roster", { nba_date: "2026-11-20" }))).toBe("Dropped Kyle Anderson, changed the lineup for Fri.");
    expect(say(onEspn(moves))).toBe("Dropped Kyle Anderson, changed the lineup.");
  });

  test("a transaction with no moves this build can word still gets a line", () => {
    expect(say(onEspn([]))).toBe("Made a roster move.");
  });

  test("its players count when two share a surname", () => {
    const entries = [onEspn([move("Keyonte George", "start", "BE", "UT")]), write([sit("Kyshawn George")], {}, { id: "w:2" })];
    const lines = activityDays(entries, DAY, ET).flatMap((d) => d.lines.map((l) => l.say));
    expect(lines).toEqual(["Started Keyonte George.", "Sat Kyshawn George (no game)."]);
  });

  test("it files under the day it was made, among the team's own lines", () => {
    const made = onEspn([add("Ayo Dosunmu")], "free_agent", { at: "2026-11-19T15:00:00Z" });
    const [day] = activityDays([write([start("Ayo Dosunmu")]), made], DAY, ET);
    expect(day.lines.map((l) => l.who)).toEqual(["Auto-lineup", "On ESPN"]);
  });
});

describe("the log by day", () => {
  const entries = [
    write([start("Aday Mara")], {}, { id: "w:3", at: "2026-11-19T23:15:00Z" }),
    lane("keep", {}, { id: "l:2", at: "2026-11-19T08:02:00Z" }),
    write([], { status: "noop" }, { id: "w:1", at: "2026-11-18T23:15:00Z", nba_date: "2026-11-18" }),
    checkin({}, { id: "c:0", at: "2026-11-16T11:00:00Z", nba_date: "2026-11-16" }),
  ];

  test("bands are the viewer's days, newest first, named from today", () => {
    const days = activityDays(entries, "2026-11-19", ET);
    expect(days.map((d) => [d.date, d.label, d.lines.map((l) => l.id)])).toEqual([
      ["2026-11-19", "Today · Thu 11/19", ["w:3", "l:2"]],
      ["2026-11-18", "Yesterday · Wed 11/18", ["w:1"]],
      ["2026-11-16", "Mon 11/16", ["c:0"]],
    ]);
    expect(linesIn(days)).toBe(4);
    expect(linesIn(days.slice(0, ACTIVITY_DAYS_OPEN))).toBe(3);
  });

  test("a day read the morning after has no today band", () => {
    expect(activityDays(entries, "2026-11-20", ET).map((d) => d.label)).toEqual(["Yesterday · Thu 11/19", "Wed 11/18", "Mon 11/16"]);
  });

  test("the same entries fall on other days for a viewer further west", () => {
    // 3:02 AM ET Thursday is just past midnight in Los Angeles; 12:30 AM ET is the evening before
    const night = [lane("keep", {}, { id: "l:a", at: "2026-11-19T08:02:00Z" }), write([start("Aday Mara")], {}, { id: "w:b", at: "2026-11-19T05:30:00Z", nba_date: "2026-11-18" })];
    expect(activityDays(night, "2026-11-19", ET).map((d) => [d.date, d.lines.length])).toEqual([["2026-11-19", 2]]);
    expect(activityDays(night, "2026-11-19", PT).map((d) => [d.date, d.lines.map((l) => l.id)])).toEqual([
      ["2026-11-19", ["l:a"]],
      ["2026-11-18", ["w:b"]],
    ]);
  });

  test("entries out of order are sorted, and ones the log can't word are dropped", () => {
    const odd = [entries[2], entry({ id: "bad", kind: "write", write: null }), entry({ id: "when", at: "not a time", write: entries[0].write }), entries[0]];
    expect(activityDays(odd, "2026-11-19", ET).flatMap((d) => d.lines.map((l) => l.id))).toEqual(["w:3", "w:1"]);
    expect(activityDays(null, "2026-11-19", ET)).toEqual([]);
  });
});

describe("the demo's logs", () => {
  const today = localDate(HOME_DEMO_NOW, ET);

  test("every demo team has a log, each entry words, and none is from the future", () => {
    for (const team of HOME_DEMO.teams) {
      const data = demoActivity(team.team_id)!;
      expect(data.team_id).toBe(team.team_id);
      expect(data.entries.length).toBeGreaterThan(3);
      const ids = new Set(data.entries.map((e) => e.id));
      expect(ids.size).toBe(data.entries.length);
      for (const e of data.entries) {
        expect(Date.parse(e.at)).toBeLessThanOrEqual(HOME_DEMO_NOW);
        expect(activityLine(e, ET)).not.toBeNull();
      }
      expect(data.entries.map((e) => Date.parse(e.at))).toEqual([...data.entries.map((e) => Date.parse(e.at))].sort((a, b) => b - a));
      expect(activityDays(data.entries, today, ET)[0].label.startsWith("Today")).toBe(true);
    }
    expect(demoActivity(null)).toBeNull();
    // A team nothing was done on has an empty log, not an unread one
    expect(demoActivity(999)!.entries).toEqual([]);
  });

  test("the autopilot team's log is Dime's, and its sent move opens its check-in", () => {
    const lines = activityDays(demoActivity(30)!.entries, today, ET).flatMap((d) => d.lines);
    expect(lines.every((l) => l.by === "dime")).toBe(true);
    expect(lines.find((l) => l.say.startsWith("Started Hartenstein"))?.conversationId).toBe(1);
  });

  test("only what the real log can show is in the demo", () => {
    for (const team of HOME_DEMO.teams) {
      for (const e of demoActivity(team.team_id)!.entries) {
        const set = [e.write, e.pickup, e.lane_event, e.checkin, e.email, e.espn].filter(Boolean);
        expect(set.length).toBe(1);
        if (e.email) expect(["lineup_alert", "auto_lineup"]).toContain(e.email.type);
      }
    }
  });
});

describe("the log's cache key", () => {
  test("a write on any team, which makes Home read again, reads the open log again too", async () => {
    const client = new QueryClient();
    client.setQueryData(activityKeys.team("user_1", 7), demoActivity(25));
    await client.invalidateQueries({ queryKey: overviewKeys.all() });
    expect(client.getQueryState(activityKeys.team("user_1", 7))?.isInvalidated).toBe(true);
  });

  test("it is one user's and one team's, and never the overview's own", () => {
    expect(activityKeys.team("user_1", 7)).not.toEqual(activityKeys.team("user_1", 8));
    expect(activityKeys.team("user_1", 7)).not.toEqual(activityKeys.team("user_2", 7));
    expect(activityKeys.team("user_1", 7)).not.toEqual(overviewKeys.mine("user_1"));
  });
});
