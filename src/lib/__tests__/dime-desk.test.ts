import { describe, expect, test } from "bun:test";
import { bareClock, chatRows } from "@cv/core/desks/dime/chats";
import { dayLine, dayRows, dayWord, daysTo, leftOf, mayLine, nowOf } from "@cv/core/desks/dime/day";
import { noteGroups } from "@cv/core/desks/dime/notes";
import { offerOf } from "@cv/core/desks/dime/offer";
import { stagedOffers } from "@cv/core/desks/dime/staged";
import { narrowTable } from "@cv/core/desks/dime/table";
import { wentOf } from "@cv/core/desks/dime/went";
import { CHECKING, trayDaysOf, type StagedChip } from "@cv/core/lib/ai-proposals";
import type { AiConversationSummary, AiNote, AiProposalChip, AiProposalMove, AiTimeline, AiTimelineCheckin, MoveOutcome } from "@cv/core/types/ai";

const TZ = "America/Chicago";
const TODAY = "2026-11-19";
/** Thursday, 6:40 PM in Chicago. */
const NOW = Date.parse("2026-11-20T00:40:00Z");

const CLINGAN = { espn_id: 1, nba_player_id: 11, name: "Donovan Clingan", team: "POR" };
const IRVING = { espn_id: 2, nba_player_id: 12, name: "Kyrie Irving", team: "DAL" };
const DANIELS = { espn_id: 3, nba_player_id: 13, name: "Dyson Daniels", team: "ATL" };
const HART = { espn_id: 4, nba_player_id: 14, name: "Josh Hart", team: "NYK" };

const starts = (p: typeof CLINGAN): AiProposalMove => ({ ...p, from_slot: "BE", from_slot_id: 12, to_slot: "UT", to_slot_id: 11, role: "start", note: "vs LAC 10:00 PM ET" });
const sits = (p: typeof CLINGAN): AiProposalMove => ({ ...p, from_slot: "UT", from_slot_id: 11, to_slot: "BE", to_slot_id: 12, role: "bench", note: "OUT" });

const chip = (over: Partial<AiProposalChip> = {}): AiProposalChip => ({
  proposal_id: 51, state: "proposed", kind: "lineup", team_id: 25, day: 3, date: TODAY, dow: "Thu", scoring_period_id: 30, add: null, drop: null,
  moves: [starts(CLINGAN), sits(IRVING)], start: null, summary: "Start Clingan", reason: "Irving is out.", change: 29, scoring: "points",
  expires_at: "2026-11-20T03:00:00Z", sent_at: null, steer: null, lane: null, pickup: null, ...over,
});
const swap = (over: Partial<AiProposalChip> = {}) => chip({ proposal_id: 52, kind: "scheduled", day: 4, date: "2026-11-20", dow: "Fri", moves: [], add: DANIELS, drop: HART, change: 37.5, expires_at: "2026-11-21T00:00:00Z", ...over });
const staged = (c: AiProposalChip, over: Partial<StagedChip> = {}): StagedChip => ({ chip: c, problems: [], error: null, checking: false, ...over });

describe("a move on one bar", () => {
  test("it names who comes in for whom, both ways, and what its button does", () => {
    expect(offerOf(chip(), NOW)).toMatchObject({ title: "D. Clingan for K. Irving", brief: "Clingan for Irving", door: "Start Clingan", gain: "+29.0", tone: "up", when: "today", state: "proposed" });
    expect(offerOf(swap(), NOW)).toMatchObject({ title: "D. Daniels for J. Hart", door: "Add Daniels", when: "Fri 11/20" });
    expect(offerOf(swap({ add: null }), NOW)).toMatchObject({ title: "Drop J. Hart", door: "Drop Hart" });
    expect(offerOf(chip({ moves: [starts(CLINGAN), starts(DANIELS), sits(IRVING), sits(HART)] }), NOW)).toMatchObject({ title: "D. Clingan for K. Irving, 2 more", door: "Set lineup" });
  });

  test("a move of only one player to another spot says which, and one past its day is too late", () => {
    const shift: AiProposalMove = { ...starts(CLINGAN), from_slot: "C", role: "shift" };
    expect(offerOf(chip({ moves: [shift] }), NOW).title).toBe("D. Clingan to UT");
    expect(offerOf(chip(), Date.parse("2026-11-20T04:00:00Z")).state).toBe("expired");
  });
});

describe("Dime's moves in the tray", () => {
  const of = (all: StagedChip[]) => stagedOffers(all, trayDaysOf(all, NOW), TODAY, (id) => ({ 11: "UT", 12: "BE" })[id] ?? "?");

  test("each is a stop of its day, with the faces and what all of it brings", () => {
    const { stops, brings, ready, checking } = of([staged(swap()), staged(chip())]);
    expect(stops.map((x) => [x.when, x.gain, x.lines.map((l) => [l.name, l.nbaId, l.to])])).toEqual([
      ["Today", 29, [["Donovan Clingan", 11, "UT"], ["Kyrie Irving", 12, "BE"]]],
      ["Fri 11/20", 37.5, [["Dyson Daniels", 13, "Add"], ["Josh Hart", 14, "Drop"]]],
    ]);
    expect([brings, ready, checking]).toEqual(["+66.5 to your week", [3, 4], false]);
  });

  test("one the server still looks at again holds the slide and is no fault of the move", () => {
    const all = [staged(chip(), { checking: true })];
    expect(trayDaysOf(all, NOW)[0]!.problems).toEqual([CHECKING]);
    expect(of(all)).toMatchObject({ checking: true, ready: [3], stops: [{ wrong: null }] });
  });

  test("one the server refuses keeps its day back and says why", () => {
    expect(of([staged(chip(), { problems: ["Clingan's game has started."] }), staged(swap())])).toMatchObject({ ready: [4], stops: [{ wrong: "Clingan's game has started." }, { wrong: null }] });
  });

  test("categories are won, not scored", () => {
    const { stops, brings } = of([staged(swap({ scoring: "categories", change: 1 }))]);
    expect([stops[0]!.gain, brings]).toEqual([null, "+1 cat to your week"]);
  });

  test("what isn't known isn't claimed", () => {
    expect(of([staged(chip({ change: null }))]).brings).toBeNull();
  });
});

const checkin = (over: Partial<AiTimelineCheckin>): AiTimelineCheckin =>
  ({ checkin_id: 1, team_id: 25, kind: "morning", date: TODAY, title: "A quiet morning.", state: "done", reason: null, manual: false, due_at: "2026-11-19T11:00:00Z", started_at: "2026-11-19T11:00:00Z", finished_at: null, conversation_id: 9, cost_usd: 0, decisions: 0, changes: 0, sent: 0, agree: 0, disagree: 0, events: [], calls: [], notes: [], ask: null, ...over }) as AiTimelineCheckin;
const call = (id: number, over = {}) => ({ decision_id: id, proposal_id: null, verdict: null, result: null, action: null, area: "lineup", automation: "auto_lineup", call: "change", summary: "Start Clingan at UT for Irving", reason: "Irving is out.", ...over }) as AiTimelineCheckin["calls"][number];
const timeline = (over: Partial<AiTimeline>): AiTimeline =>
  ({ team_id: 25, date: TODAY, today: TODAY, starts_at: "2026-11-19T08:00:00Z", ends_at: "2026-11-20T08:00:00Z", first_tip: "2026-11-20T01:30:00Z", checkins_on: true, checkins: [], upcoming: [], asks: [], notes_due: [], ...over }) as AiTimeline;

describe("Dime's day", () => {
  const left = call(7, { proposal_id: 51 });
  const day = timeline({
    checkins: [checkin({}), checkin({ checkin_id: 2, started_at: "2026-11-19T23:00:00Z", sent: 1, calls: [call(6, { summary: "Add Daniels, drop Hart", action: { outcome: "sent", at: "2026-11-19T23:01:00Z", message: "", rule: null } }), left] })],
    upcoming: [{ kind: "pre_lock", date: TODAY, due_at: "2026-11-20T01:00:00Z" }],
  });

  test("what it did, now, and what is to come, in the order it goes", () => {
    const rows = dayRows(day, { now: NOW, chips: new Map([[51, chip()]]), tz: TZ });
    expect(rows.map((r) => [r.kind, r.title, r.mark?.say ?? null])).toEqual([
      ["quiet", "A quiet morning.", null],
      ["did", "Add Daniels, drop Hart", "Sent"],
      ["did", "D. Clingan for K. Irving", null],
      ["now", "Now", null],
      ["later", "Last look", null],
    ]);
    expect(rows[2]!.waits?.proposal_id).toBe(51);
    expect(rows[4]!.sub).toBe("Before the 7:30 games lock");
  });

  test("the clock times in Dime's words are the viewer's own, a move's too", () => {
    const late = timeline({ checkins: [checkin({ title: "First tip 7:30 PM ET." }), checkin({ checkin_id: 2, calls: [call(6, { summary: "Start Clingan, 10:00 PM ET", reason: "He plays at 10:00 PM ET." })] })] });
    const said = dayRows(late, { now: NOW, tz: TZ }).flatMap((r) => [r.title, r.sub ?? ""]).join(" ");
    expect(said).toContain("6:30 PM");
    expect(said).toContain("He plays at 9:00 PM");
    expect(said).not.toContain("ET");
    const offer = offerOf(chip({ reason: "Irving's game is at 10:00 PM ET.", moves: [{ ...starts(CLINGAN), note: "vs LAC 10:00 PM ET" }, sits(IRVING)] }), NOW, TZ);
    expect([offer.why, offer.lines[0]!.say]).toEqual(["Irving's game is at 9:00 PM CT.", "vs LAC 9:00 PM CT"]);
  });

  test("an ask that names a move says who sends it, and opens the chat it was asked in", () => {
    const named = { summary: "Add Victor Wembanyama, drop Zach Edey, for Thu 11/19", date: TODAY, approved: false, automatic: false };
    const asked = (move: typeof named | null, over = {}) =>
      dayRows(timeline({ asks: [{ ask_id: 5, team_id: 25, what: "At 8:30 PM ET add Wemby if he isn't out", due_at: "2026-11-20T01:30:00Z", state: "pending", reason: null, created_at: "2026-11-19T20:00:00Z", asked_in: 40, checkin_id: null, conversation_id: null, move, ...over }] }), { now: NOW, tz: TZ }).find((r) => r.key === "a5")!;
    expect(asked(null)).toMatchObject({ title: "At 7:30 PM CT add Wemby if he isn't out", sub: "You asked for this", chat: null, askId: 5 });
    expect(asked(named)).toMatchObject({ sub: "Its move waits for your OK in the chat", chat: 40, askId: 5 });
    expect(asked({ ...named, approved: true })).toMatchObject({ sub: "Dime sends its move then", chat: 40, askId: 5 });
    expect(asked({ ...named, automatic: true })).toMatchObject({ sub: "Dime sends its move then" });
    expect(asked({ ...named, approved: true }, { state: "cancelled", reason: "user" })).toMatchObject({ sub: "Cancelled", chat: null, askId: null });
  });

  test("one that the user sent since says so, and one nobody knows of any more isn't waited for", () => {
    const row = (chips: Map<number, AiProposalChip>) => dayRows(day, { now: NOW, chips, tz: TZ })[2]!;
    expect(row(new Map([[51, chip({ state: "sent" })]]))).toMatchObject({ waits: null, mark: { say: "Sent" } });
    expect(row(new Map())).toMatchObject({ waits: null, mark: { say: "Not sent" } });
    expect(leftOf(day)).toEqual([51]);
  });

  test("a day in a word, and the sidebar's line", () => {
    expect([dayWord(day), dayWord(timeline({}))]).toEqual(["1 move", "quiet"]);
    expect([dayLine(day, 1), dayLine(day, 0), dayLine(timeline({}), 0), dayLine(undefined, 0)]).toEqual(["1 move sent, 1 waits for you", "1 move sent today", "No moves sent today", null]);
    expect(daysTo(TODAY)).toEqual(["2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", TODAY]);
  });

  test("when it looks again, and what it does by itself", () => {
    const row = (name: string, level: string) => ({ row: name, level });
    const team = (rows: object[], over = {}) => ({ team_id: 25, on: true, autopilot: false, paused_at: null, paused_by: null, paused_reason: null, next: { kind: "pre_lock", date: TODAY, due_at: "2026-11-20T01:00:00Z" }, rows, ...over }) as never;
    const looks = row("checkins", "ai");
    expect(nowOf(team([looks]), day, NOW, TZ)).toEqual({ running: false, say: "Looks again at 7:00" });
    expect(nowOf(team([looks]), timeline({ checkins: [checkin({ state: "running" })] }), NOW, TZ)).toEqual({ running: true, say: "Looking now" });
    expect(mayLine(undefined)).toBe("Nothing by itself");
    expect(mayLine(team([looks, row("lineup", "act")]))).toBe("Nothing by itself");
    expect(mayLine(team([looks, row("lineup", "ai"), row("late_scratch", "ai")]))).toBe("Sets lineups, answers late news");
    expect(mayLine(team([looks], { autopilot: true }))).toBe("Runs the whole team");
    expect(mayLine(team([row("checkins", "off"), row("lineup", "ai")]))).toBe("Paused");
  });
});

describe("how its moves went", () => {
  const side = (games: number, points: number) => ({ games, points });
  const move = (id: number, date: string, came: object | null, left: object | null, over: Partial<MoveOutcome> = {}): MoveOutcome =>
    ({ move_id: id, date, add: { player_id: 13, name: "Dyson Daniels" }, drop: { player_id: 14, name: "Josh Hart" }, source: "dime", mine: true, paired: true, reason: null, forecast: null, team_name: "", windows: { day: null, matchup: { add: came, drop: left, edge: null }, two_weeks: null, held_through: null }, ...over }) as unknown as MoveOutcome;

  test("a bar a day from what came in against what went out, and the sum of it", () => {
    const went = wentOf(
      { format: "points", moves: [move(1, "2026-11-17", side(2, 40), side(1, 10)), move(2, "2026-11-18", side(1, 10), side(1, 15)), move(3, TODAY, side(0, 0), side(0, 0)), move(4, "2026-11-18", side(1, 99), null, { source: "you" }), move(5, "2026-11-12", side(1, 99), null)] },
      "days",
      TODAY
    );
    expect(went.bars.map((b) => b.net)).toEqual([null, null, null, null, 30, -5, null]);
    expect(went.rows.map((r) => [r.day, r.came?.value, r.left?.value])).toEqual([["Thu", null, null], ["Wed", 10, 15], ["Tue", 40, 10]]);
    expect(went).toMatchObject({ came: 50, left: 25, net: 25, tone: "up", say: "1 of 2 moves paid off so far." });
  });

  test("weeks take seven days each", () => {
    const went = wentOf({ format: "points", moves: [move(1, "2026-11-13", side(1, 20), null), move(2, "2026-11-12", side(1, 5), null)] }, "weeks", TODAY);
    expect(went.bars.slice(-2).map((b) => b.net)).toEqual([5, 20]);
  });
});

describe("a chat on a narrow screen", () => {
  test("a table's row says who, the rest goes under him, and the numbers of a column are as long", () => {
    const t = narrowTable({
      columns: [{ key: "player", label: "Player" }, { key: "team", label: "Team" }, { key: "games", label: "Games" }, { key: "proj", label: "Proj" }, { key: "own", label: "Rostered %" }, { key: "l7", label: "7 days" }],
      rows: [["Dyson Daniels", "ATL", 2, 62, 40, 31.25], ["Ausar Thompson", "DET", 2, 57.5, null, 28]],
    });
    expect(t.heads).toEqual(["Games", "Proj", "Rostered %"]);
    expect(t.rows).toEqual([
      { title: "D. Daniels", sub: "ATL · 7 days 31.25", cells: ["2", "62.0", "40"] },
      { title: "A. Thompson", sub: "DET · 7 days 28", cells: ["2", "57.5", "–"] },
    ]);
  });

  test("the past chats, newest first, without its own check-ins, found by their words", () => {
    const chat = (id: number, title: string, updated_at: string, kind = "chat") => ({ id, kind, team_id: 25, title, created_at: updated_at, updated_at, turns: 1 }) as AiConversationSummary;
    const list = [chat(1, "Am I winning?", "2026-11-19T23:52:00Z"), chat(2, "Morning", "2026-11-19T12:00:00Z", "checkin"), chat(3, "Why did we drop Eason?", "2026-11-17T18:00:00Z")];
    const rows = (find: string) => chatRows(list, { find, open: null, now: NOW, tz: TZ }).map((r) => [r.id, r.at]);
    expect(rows("")).toEqual([[1, "5:52"], [3, "Tue"]]);
    expect(rows("eason")).toEqual([[3, "Tue"]]);
    expect(bareClock(Date.parse("2026-11-19T12:05:00Z"), TZ)).toBe("6:05");
  });

  test("its notes: the user's first, then the team's, and none of another team", () => {
    const note = (id: number, over: Partial<AiNote>): AiNote => ({ note_id: id, kind: "plan", team_id: 25, text: "", recheck_on: null, author: "dime", written_on: "2026-11-18", retired_on: null, retired_by: null, retired_reason: null, ...over });
    const groups = noteGroups([note(1, {}), note(2, { team_id: null, author: "user" }), note(3, { team_id: 24 }), note(4, { retired_on: TODAY })], 25, TODAY);
    expect(groups.map((g) => [g.teamId, g.rows.map((r) => [r.note.note_id, r.mine])])).toEqual([[null, [[2, true]]], [25, [[1, false]]]]);
  });
});
