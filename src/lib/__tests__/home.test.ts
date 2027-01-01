import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { teamsKeys } from "@cv/core/hooks/useTeams";
import { overviewKeys } from "@cv/core/hooks/useTeamsOverview";
import { insetOf } from "../desk-zoom";
import {
  benchPlaying,
  chanceText,
  coveredWords,
  duelOf,
  edgeColor,
  edgeOf,
  latestCheckins,
  leadItem,
  leadMove,
  moreItems,
  nextInTier,
  nextNeeding,
  ofOpenSports,
  overviewPollMs,
  rowHead,
  seatParts,
  seatsPlaying,
  seatsTotal,
  stageable,
  seasonSay,
  tapeOf,
  tierOf,
  tiersOf,
  tipsAfterLock,
  todayOf,
  untilText,
  weekCells,
} from "@cv/core/lib/home";
import { HOME_DEMO, HOME_DEMO_DATE, HOME_DEMO_NOW, HOME_DEMO_SLATE, demoLiveMatchup, homeDemo } from "@cv/core/lib/home-demo";
import { etInstant } from "@cv/core/lib/local-time";
import type { AiCheckin } from "@cv/core/types/ai";
import type { OverviewDay, OverviewItem, TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";

const MIN = 60_000;
const team = (id: number): TeamOverview => HOME_DEMO.teams.find((t) => t.team_id === id)!;
const NEEDS_YOU = team(25); // needs you: a starter is out, with a deadline, and one idea more
const YOUR_CALL = team(21); // your call, a categories league
const ALL_SET = team(23); // set
const AUTOPILOT = team(30); // autopilot

const item = (standing: OverviewItem["standing"], title: string, deadline: string | null = null, coveredBy: OverviewItem["covered_by"] = null): OverviewItem =>
  ({ ...NEEDS_YOU.items[0], standing, covered_by: coveredBy, deadline_at: deadline, action: { ...NEEDS_YOU.items[0].action, id: title, title, detail: `${title} detail` } }) as OverviewItem;

describe("untilText", () => {
  test("counts down in minutes, then hours and minutes", () => {
    expect(untilText(48 * MIN + 20_000)).toBe("in 48 min");
    expect(untilText(125 * MIN)).toBe("in 2 h 5 min");
    expect(untilText(120 * MIN)).toBe("in 2 h");
  });
  test("and in days once two of them are left", () => {
    expect(untilText(47 * 60 * MIN)).toBe("in 47 h");
    expect(untilText(48 * 60 * MIN)).toBe("in 2 days");
    expect(untilText(71 * 60 * MIN)).toBe("in 3 days");
  });
  test("is now inside the last minute and nothing once it has passed", () => {
    expect(untilText(30_000)).toBe("now");
    expect(untilText(-1)).toBeNull();
  });
});

describe("what a row leads with", () => {
  test("the move that needs the user comes before an idea, whatever the order", () => {
    const t = { ...NEEDS_YOU, items: [item("covered", "covered", null, "auto_lineup"), item("your_call", "idea"), item("needs_you", "needed")] };
    expect(leadItem(t)?.action.title).toBe("needed");
    expect(moreItems(t)).toBe(1);
  });
  test("a covered move leads only when nothing is open, and counts no more", () => {
    const t = { ...ALL_SET, items: [item("covered", "Start Mara for Irving", null, "late_scratch")] };
    const head = rowHead(t);
    expect(head.say).toBe("Start Mara for Irving");
    expect(head.detail).toBe("The late-scratch swap is set to make this move.");
    expect(moreItems(t)).toBe(0);
  });
  test("the lead move carries its copy and its deadline", () => {
    const head = rowHead(NEEDS_YOU);
    expect(head.say).toBe(NEEDS_YOU.items[0].action.title);
    expect(head.deadlineAt).toBe(Date.parse(NEEDS_YOU.items[0].deadline_at!));
    expect(moreItems(NEEDS_YOU)).toBe(NEEDS_YOU.items.filter((i) => i.standing !== "covered").length - 1);
  });
  test("a team with nothing to do says how its lineup stands", () => {
    expect(rowHead(ALL_SET).say).toBe("Lineup is set. 10 of 10 starters play tonight.");
    expect(rowHead({ ...AUTOPILOT, items: [] }).say).toStartWith("Dime is driving. Lineup is set.");
    const idle = { ...ALL_SET, tonight: { ...ALL_SET.tonight!, counts: { idle: 10 } } };
    expect(rowHead(idle).say).toBe("No games tonight.");
  });
  test("a team that can't be read says why and what to do", () => {
    const t = { ...ALL_SET, state: "cant_read", error: { code: "PROVIDER_AUTH_EXPIRED", message: "ESPN would not let us in." }, items: [], tonight: null } as TeamOverview;
    const head = rowHead(t);
    expect(head.say).toBe("ESPN would not let us in.");
    expect(head.detail).toContain("reconnect it in Account");
    expect(rowHead({ ...t, error: null }).say).toBe("This team's board could not be read.");
  });
});

describe("what stands across the teams, by severity", () => {
  const tiers = tiersOf(HOME_DEMO, HOME_DEMO_NOW);
  const of = (tier: string) => tiers.find((t) => t.tier === tier);

  test("a move is a lineup fix, a pickup or an IR move, unless something is set to make it", () => {
    const kind = (k: string, standing: OverviewItem["standing"] = "your_call", tip: string | null = null) =>
      ({ ...item(standing, k), action: { ...NEEDS_YOU.items[0].action, kind: k, game_time_et: tip } }) as OverviewItem;
    expect(["scratch", "start"].map((k) => tierOf(kind(k, "needs_you")))).toEqual(["lineup", "lineup"]);
    expect(["add", "add_drop"].map((k) => tierOf(kind(k)))).toEqual(["pickup", "pickup"]);
    expect(["ir_in", "ir_out"].map((k) => tierOf(kind(k)))).toEqual(["ir", "ir"]);
    expect(["scratch", "add", "ir_in"].map((k) => tierOf(kind(k, "covered")))).toEqual(["covered", "covered", "covered"]);
  });
  test("a healthy player on IR who plays tonight is a lineup fix, with his tip as its deadline", () => {
    const back = (tip: string | null, standing: OverviewItem["standing"] = "your_call") =>
      ({ ...item(standing, "back"), action: { ...NEEDS_YOU.items[0].action, kind: "ir_out", game_time_et: tip } }) as OverviewItem;
    expect(tierOf(back("22:00"))).toBe("lineup");
    // No game tonight: bringing him back is housekeeping. Set to be made: covered, like any other
    expect(tierOf(back(null))).toBe("ir");
    expect(tierOf(back("22:00", "covered"))).toBe("covered");
    // Going onto IR is never a lineup fix, whatever his night
    expect(tierOf({ ...back("22:00"), action: { ...back("22:00").action, kind: "ir_in" } } as OverviewItem)).toBe("ir");
    const [lineup, , ir] = tiersOf({ ...HOME_DEMO, teams: [{ ...YOUR_CALL, items: [back("22:00"), back(null)] }] }, HOME_DEMO_NOW);
    expect(lineup).toMatchObject({ n: 1, teamIds: [21], deadlineAt: etInstant(HOME_DEMO_DATE, "22:00") });
    expect(ir).toMatchObject({ n: 1, deadlineAt: null });
    // Once he has tipped there is no deadline left to show
    expect(tiersOf({ ...HOME_DEMO, teams: [{ ...YOUR_CALL, items: [back("19:00")] }] }, HOME_DEMO_NOW)[0]).toMatchObject({ n: 1, deadlineAt: null });
  });
  test("the tiers stand most severe first, each with its count and its teams", () => {
    expect(tiers.map((t) => [t.tier, t.n, t.teamIds])).toEqual([
      ["lineup", 1, [25]],
      ["pickup", 1, [25]],
      ["ir", 1, [21]],
      ["covered", 1, [30]],
    ]);
  });
  test("a lineup fix carries the soonest deadline still ahead", () => {
    const deadline = Date.parse(NEEDS_YOU.items[0].deadline_at!);
    expect(of("lineup")!.deadlineAt).toBe(deadline);
    expect(of("pickup")!.deadlineAt).toBeNull();
    expect(tiersOf(HOME_DEMO, deadline + MIN).find((t) => t.tier === "lineup")!.deadlineAt).toBeNull();
    const later = { ...YOUR_CALL, items: [item("needs_you", "later", new Date(deadline + 30 * MIN).toISOString())] };
    expect(tiersOf({ ...HOME_DEMO, teams: [later, NEEDS_YOU] }, HOME_DEMO_NOW)[0]).toMatchObject({ n: 2, teamIds: [21, 25], deadlineAt: deadline });
  });
  test("a tier with nothing in it stays, at zero; teams that can't be read have one only when there are any", () => {
    const quiet = tiersOf({ ...HOME_DEMO, teams: [ALL_SET] }, HOME_DEMO_NOW);
    expect(quiet.map((t) => [t.tier, t.n])).toEqual([["lineup", 0], ["pickup", 0], ["ir", 0], ["covered", 0]]);
    const unread = { ...ALL_SET, state: "cant_read", items: [], tonight: null } as TeamOverview;
    expect(tiersOf({ ...HOME_DEMO, teams: [NEEDS_YOU, unread] }, HOME_DEMO_NOW).map((t) => [t.tier, t.n])).toEqual([
      ["lineup", 1], ["cant_read", 1], ["pickup", 1], ["ir", 0], ["covered", 0],
    ]);
    // A move that came with a team that can't be read is not counted: its row shows only the error
    const stale = tiersOf({ ...HOME_DEMO, teams: [{ ...unread, items: NEEDS_YOU.items }] }, HOME_DEMO_NOW);
    expect(stale.map((t) => [t.tier, t.n, t.teamIds])).toEqual([["lineup", 0, []], ["cant_read", 1, [23]], ["pickup", 0, []], ["ir", 0, []], ["covered", 0, []]]);
  });
  test("a press on a tier picks the next team that has it, round and round", () => {
    const second = { ...YOUR_CALL, items: [item("needs_you", "also")] };
    const teams = [NEEDS_YOU, second, ALL_SET];
    const lineup = tiersOf({ ...HOME_DEMO, teams }, HOME_DEMO_NOW)[0];
    expect(nextInTier(lineup, teams, null)).toBe(25);
    expect(nextInTier(lineup, teams, 25)).toBe(21);
    expect(nextInTier(lineup, teams, 21)).toBe(25);
    expect(nextInTier(lineup, teams, 23)).toBe(25);
    expect(nextInTier(of("pickup")!, HOME_DEMO.teams, 25)).toBe(25);
    expect(nextInTier({ tier: "ir", n: 0, teamIds: [], deadlineAt: null }, teams, 25)).toBeNull();
  });
  test("a covered move names what is set to make it", () => {
    expect(coveredWords("auto_lineup")).toBe("covered by Auto-lineup");
    expect(coveredWords("late_scratch")).toBe("covered by the late-scratch swap");
    expect(coveredWords("dime")).toBe("covered by Dime");
    expect(coveredWords(null)).toBe("covered for you");
  });
});

describe("tonight's seats", () => {
  test("playing counts every seat with a game, and the words keep the board's order", () => {
    const counts = { live: 3, final: 2, later: 4, questionable: 1, out: 1, idle: 2, empty: 1 };
    expect(seatsPlaying(counts)).toBe(10);
    expect(seatsTotal(counts)).toBe(14);
    expect(seatParts(counts).map((p) => `${p.n} ${p.word}`)).toEqual(["3 live", "2 final", "4 to come", "1 Q", "1 out", "1 empty"]);
    expect(seatParts(counts).find((p) => p.word === "out")?.tone).toBe("down");
    expect(seatParts({ idle: 10 })).toEqual([]);
    expect(seatsPlaying(null)).toBe(0);
  });
});

describe("the week strip", () => {
  const day = (kind: OverviewDay["kind"], you: number | null, opp: number | null, yg = 5, og = 5): OverviewDay => ({
    date: `2026-11-1${kind === "past" ? 6 : kind === "today" ? 7 : 8}`, kind, your_points: you, opponent_points: opp, your_games: yg, opponent_games: og, estimated: false,
  });
  test("a day played shows its margin with a real minus", () => {
    const [won, lost, level] = weekCells([day("past", 214, 198.4), day("past", 150, 187), day("today", 40, 40)]);
    expect([won.text, won.tone]).toEqual(["+16", "up"]);
    expect([lost.text, lost.tone]).toEqual(["−37", "down"]);
    expect([level.text, level.tone]).toEqual(["0", null]);
  });
  test("a day ahead shows the games each side has, flagged when theirs outnumber yours by two", () => {
    const [more, fewer, close] = weekCells([day("future", null, null, 8, 5), day("future", null, null, 5, 8), day("future", null, null, 5, 6)]);
    expect([more.text, more.tone]).toEqual(["8v5", "hi"]);
    expect([fewer.text, fewer.tone]).toEqual(["5v8", "lo"]);
    expect([close.text, close.tone]).toEqual(["5v6", null]);
  });
  test("a categories league has no day margins: every day shows games", () => {
    expect(weekCells(YOUR_CALL.week).every((c) => /^\d+v\d+$/.test(c.text))).toBe(true);
  });
  test("today is found, and an empty week is empty", () => {
    expect(todayOf(NEEDS_YOU.week)?.kind).toBe("today");
    expect(todayOf([])).toBeNull();
    expect(weekCells(null)).toEqual([]);
  });
});

describe("a row's edge", () => {
  test("is yellow at a coin flip and leans green or red with the chance to win the week", () => {
    expect(edgeOf(0.5)).toEqual({ tone: "up", lean: 0 });
    expect(edgeOf(0.65)).toEqual({ tone: "up", lean: 50 });
    expect(edgeOf(0.35)).toEqual({ tone: "down", lean: 50 });
    expect(edgeColor(edgeOf(0.35))).toBe("color-mix(in oklab, var(--down) 50%, var(--warn))");
  });
  test("is one colour once the week is one-sided, and stays inside 0 to 1", () => {
    expect(edgeOf(0.8)).toEqual({ tone: "up", lean: 100 });
    expect(edgeOf(0.99)).toEqual(edgeOf(0.8));
    expect(edgeOf(0.01)).toEqual({ tone: "down", lean: 100 });
    expect(edgeOf(1.4)).toEqual({ tone: "up", lean: 100 });
    expect(edgeOf(-1)).toEqual({ tone: "down", lean: 100 });
  });
  test("a team with no chance to go on has no edge and nothing read aloud", () => {
    expect(edgeOf(null)).toBeNull();
    expect(edgeOf(undefined)).toBeNull();
    expect(edgeOf(Number.NaN)).toBeNull();
    expect(edgeColor(null)).toBeUndefined();
    expect(chanceText(null)).toBe("");
    expect(chanceText(0.536)).toBe("54% to win the week");
  });
  test("every demo team has a chance, and both ends of the spectrum are on show", () => {
    const leans = HOME_DEMO.teams.map((t) => edgeOf(t.matchup?.win_chance));
    expect(leans.every((e) => e !== null)).toBe(true);
    expect(new Set(leans.map((e) => e!.tone))).toEqual(new Set(["up", "down"]));
    expect(leans.some((e) => e!.lean < 40)).toBe(true);
  });
});

describe("the strip above the rows", () => {
  const tape = tapeOf(HOME_DEMO, HOME_DEMO_NOW);
  test("counts what stands across the teams", () => {
    expect(tape.needs).toBe(1);
    expect(tape.calls).toBe(2);
    expect(tape.quiet).toBe(3);
    expect(tape.cantRead).toBe(0);
    expect(tape.ahead + tape.behind + tape.level).toBe(5);
    expect(tape.leagues).toBe(HOME_DEMO.teams.filter((t) => t.season).length);
  });
  test("the season is being read only while a read is on its way", () => {
    const unread = (season_state: "pending" | "unavailable", scoring_format: "points" | "categories") => ({ ...NEEDS_YOU, season: null, season_state, scoring_format });
    const say = (...teams: ReturnType<typeof unread>[]) => seasonSay(tapeOf({ ...HOME_DEMO, teams }, HOME_DEMO_NOW));
    expect(say(unread("pending", "points"))).toBe("standings are being read");
    // A category league's season is never read, so its owner isn't told to wait for it
    expect(say(unread("unavailable", "categories"))).toBe("points leagues only for now");
    expect(say(unread("unavailable", "categories"), unread("pending", "points"))).toBe("standings are being read");
    expect(say(unread("unavailable", "categories"), unread("unavailable", "points"))).toBe("no standings just now");
    expect(seasonSay(tape)).toContain("first place");
  });
  test("the next lock is the soonest tip still ahead, with the starters it locks", () => {
    const locks = HOME_DEMO.teams.map((t) => Date.parse(t.tonight!.next_lock_at!)).filter((ms) => ms > HOME_DEMO_NOW);
    expect(tape.nextLockAt).toBe(Math.min(...locks));
    expect(tape.lockSeats).toBeGreaterThan(0);
    // Once every lock has passed there is none
    expect(tapeOf(HOME_DEMO, HOME_DEMO_NOW + 24 * 60 * MIN).nextLockAt).toBeNull();
  });
  test("a lock that has passed since the read does not mean every game has tipped", () => {
    const tonight = NEEDS_YOU.tonight!;
    const lock = Date.parse(tonight.next_lock_at!);
    const later = tonight.seats.filter((s) => (s.mark === "later" || s.mark === "questionable") && s.game_time_et !== tonight.next_lock_et);
    // The demo's team has starters tipping after its next lock
    expect(later.length).toBeGreaterThan(0);
    expect(tipsAfterLock(tonight, lock - MIN)).toBe(false);
    expect(tipsAfterLock(tonight, lock + MIN)).toBe(true);
    expect(tapeOf(HOME_DEMO, HOME_DEMO_NOW).lockPending).toBe(false);
    expect(tapeOf({ ...HOME_DEMO, teams: [NEEDS_YOU] }, lock + MIN)).toMatchObject({ nextLockAt: null, lockPending: true });
    // With every starter left tipping at that lock, all of them have tipped once it passes
    const atOnce = { ...tonight, seats: tonight.seats.filter((s) => !later.includes(s)) };
    expect(tipsAfterLock(atOnce, lock + MIN)).toBe(false);
    expect(tipsAfterLock(null, lock)).toBe(false);
  });
  test("a starter whose game has no tip time yet is still to tip", () => {
    const tonight = NEEDS_YOU.tonight!;
    const lock = Date.parse(tonight.next_lock_at!);
    const toCome = (s: (typeof tonight.seats)[number]) => s.mark === "later" || s.mark === "questionable";
    // One starter's game has no start time: the server marks him to come and sets no lock for him
    const first = tonight.seats.find((s) => toCome(s) && s.game_time_et === tonight.next_lock_et)!;
    const untimed = { ...first, game_time_et: null };
    const atLock = tonight.seats.filter((s) => !toCome(s) || s.game_time_et === tonight.next_lock_et);
    const withUntimed = { ...tonight, seats: atLock.map((s) => (s === first ? untimed : s)) };
    expect(tipsAfterLock({ ...tonight, seats: atLock }, lock + MIN)).toBe(false);
    expect(tipsAfterLock(withUntimed, lock - MIN)).toBe(false);
    expect(tipsAfterLock(withUntimed, lock + MIN)).toBe(true);
    // He is the only one left to come, so the read has no lock at all
    const noLock = { ...tonight, next_lock_at: null, next_lock_et: null, seats: tonight.seats.map((s) => (s === first ? untimed : toCome(s) ? { ...s, mark: "final" as const } : s)) };
    expect(tipsAfterLock(noLock, lock)).toBe(true);
    expect(tapeOf({ ...HOME_DEMO, teams: [{ ...NEEDS_YOU, tonight: noLock }] }, lock)).toMatchObject({ nextLockAt: null, lockPending: true });
    // No lock and nobody to come: every game has tipped
    expect(tipsAfterLock({ ...noLock, seats: noLock.seats.filter((s) => s !== untimed) }, lock)).toBe(false);
  });
  test("seats add up across the teams", () => {
    const total = HOME_DEMO.teams.reduce((a, t) => a + seatsTotal(t.tonight?.counts), 0);
    expect(tape.seats.total).toBe(total);
    expect(tape.seats.live + tape.seats.toCome + tape.seats.final).toBe(tape.seats.playing);
  });
});

describe("when the overview is read again", () => {
  const quiet: TeamsOverviewData = {
    ...HOME_DEMO,
    next_deadline_at: null,
    teams: HOME_DEMO.teams.map((t) => ({ ...t, tonight: { ...t.tonight!, counts: { idle: 10 }, next_lock_at: null } })),
  };
  test("every five minutes when nothing is on or near", () => {
    expect(overviewPollMs(quiet, HOME_DEMO_NOW)).toBe(5 * MIN);
    expect(overviewPollMs(undefined, HOME_DEMO_NOW)).toBe(5 * MIN);
  });
  test("every 90 seconds while a starter is live, or a lock or deadline is within the hour", () => {
    expect(overviewPollMs(HOME_DEMO, HOME_DEMO_NOW)).toBe(90_000);
    const lockSoon = { ...quiet, teams: [{ ...quiet.teams[0], tonight: { ...quiet.teams[0].tonight!, next_lock_at: new Date(HOME_DEMO_NOW + 40 * MIN).toISOString() } }] };
    expect(overviewPollMs(lockSoon, HOME_DEMO_NOW)).toBe(90_000);
    const lockLater = { ...quiet, teams: [{ ...quiet.teams[0], tonight: { ...quiet.teams[0].tonight!, next_lock_at: new Date(HOME_DEMO_NOW + 3 * 60 * MIN).toISOString() } }] };
    expect(overviewPollMs(lockLater, HOME_DEMO_NOW)).toBe(5 * MIN);
    expect(overviewPollMs({ ...quiet, next_deadline_at: new Date(HOME_DEMO_NOW + 10 * MIN).toISOString() }, HOME_DEMO_NOW)).toBe(90_000);
  });
  test("after 30 seconds while a league is still being projected", () => {
    const pending = { ...quiet, teams: [{ ...quiet.teams[0], season: null, season_state: "pending" as const }] };
    expect(overviewPollMs(pending, HOME_DEMO_NOW)).toBe(30_000);
  });
});

describe("tonight's matchup, seat against seat", () => {
  const live = demoLiveMatchup(25)!;
  const duel = duelOf(NEEDS_YOU, live, HOME_DEMO_SLATE)!;
  test("pairs each of your seats with theirs in the same slot, in the board's order", () => {
    expect(duel.rows.map((r) => r.slot)).toEqual(NEEDS_YOU.tonight!.seats.map((s) => s.slot));
    expect(duel.rows.every((r) => r.you != null)).toBe(true);
    // Their starter by row: the repeated slot (UT) takes them in the order their roster lists them
    expect(duel.rows.map((r) => r.opp?.name ?? null)).toEqual([
      "Cade Cunningham", "Devin Booker", "Franz Wagner", "Evan Mobley", "Alperen Sengun",
      "Jalen Brunson", "Jalen Johnson", "Deni Avdija", "Cam Thomas", "Brandon Miller",
    ]);
  });
  test("sums each side and counts the bench that still plays", () => {
    expect(duel.you.points).toBe(NEEDS_YOU.tonight!.points!);
    const theirs = duel.rows.reduce((a, r) => a + (r.opp?.points ?? 0), 0);
    expect(duel.opp?.points).toBe(theirs);
    expect(todayOf(NEEDS_YOU.week)?.opponent_points).toBe(theirs);
    expect(benchPlaying(duel.bench.you).length).toBeLessThanOrEqual(duel.bench.you.length);
  });
  test("your side is as new as theirs: its lines come off the live matchup once it is read", () => {
    const seat = NEEDS_YOU.tonight!.seats.find((s) => s.mark === "live")!;
    const later = (more: number, status = 2) => ({
      ...live,
      your_team: { ...live.your_team, roster: live.your_team.roster.map((p) => (p.player_id === seat.player_id ? { ...p, live: { ...p.live!, live_fpts: seat.points! + more, game_status: status } } : p)) },
    });
    const cellOf = (d: typeof duel) => d.rows.find((r) => r.you?.name === seat.name)!.you!;
    const now = duelOf(NEEDS_YOU, later(4.5), HOME_DEMO_SLATE)!;
    expect(cellOf(now)).toMatchObject({ mark: "live", points: seat.points! + 4.5 });
    expect(now.you.points).toBeCloseTo(duel.you.points + 4.5);
    expect(cellOf(duelOf(NEEDS_YOU, later(6, 3), HOME_DEMO_SLATE)!).mark).toBe("final");
    // The read of the lines fails while the board's goes on: the board is the newer of the two
    expect(duelOf(NEEDS_YOU, later(4.5), HOME_DEMO_SLATE, true)!.you).toEqual(duel.you);
    // Last night's lines move nothing, and a game the board has as over isn't on again
    expect(duelOf(NEEDS_YOU, { ...later(4.5), game_date: "2026-11-18" }, HOME_DEMO_SLATE)!.you.points).toBe(duel.you.points);
    const over = { ...NEEDS_YOU, tonight: { ...NEEDS_YOU.tonight!, seats: NEEDS_YOU.tonight!.seats.map((s) => (s === seat ? { ...s, mark: "final" as const } : s)) } };
    expect(cellOf(duelOf(over, later(0), HOME_DEMO_SLATE)!).mark).toBe("final");
  });
  test("an out starter of yours stays out; one of theirs with no game is idle", () => {
    expect(duel.rows.some((r) => r.you?.mark === "out")).toBe(true);
    const noGame = { ...live.opponent_team.roster[0], team: "XXX", live: null };
    const d = duelOf(NEEDS_YOU, { ...live, opponent_team: { ...live.opponent_team, roster: [noGame, ...live.opponent_team.roster.slice(1)] } }, HOME_DEMO_SLATE)!;
    expect(d.rows.find((r) => r.opp?.name === noGame.name)?.opp?.mark).toBe("idle");
  });
  test("one of theirs with no line in a game that is on or over is not still to come", () => {
    const p = live.opponent_team.roster.find((r) => r.live == null && HOME_DEMO_SLATE.games.some((g) => g.status === "scheduled" && (g.home_team === r.team || g.away_team === r.team)))!;
    const markOn = (status: string) => {
      const slate = { ...HOME_DEMO_SLATE, games: HOME_DEMO_SLATE.games.map((g) => (g.home_team === p.team || g.away_team === p.team ? { ...g, status } : g)) };
      const cells = duelOf(NEEDS_YOU, live, slate)!;
      return [...cells.rows.map((r) => r.opp), ...cells.bench.opp].find((c) => c?.name === p.name)!;
    };
    expect(markOn("scheduled")).toMatchObject({ mark: "later", points: null });
    expect(markOn("scheduled").tipEt).not.toBeNull();
    expect(markOn("in_progress")).toEqual({ name: p.name, nbaId: p.nba_player_id ?? null, mark: "live", points: null, tipEt: null });
    expect(markOn("final")).toEqual({ name: p.name, nbaId: p.nba_player_id ?? null, mark: "final", points: null, tipEt: null });
  });
  test("box scores read for another NBA date are not tonight's", () => {
    // From the 3 AM ET rollover until the post-game run, the live read is still last night's
    const stale = duelOf(NEEDS_YOU, { ...live, game_date: "2026-11-18" }, HOME_DEMO_SLATE)!;
    expect(duel.opp!.points).toBeGreaterThan(0);
    expect(stale.opp!.points).toBe(0);
    // Their lineup still stands, slot for slot
    expect(stale.rows.map((r) => r.opp?.name)).toEqual(duel.rows.map((r) => r.opp?.name));
    expect(stale.rows.every((r) => r.opp == null || r.opp.points == null)).toBe(true);
  });
  test("each player carries his NBA id, which opens him on the Scout desk", () => {
    const seats = new Map(NEEDS_YOU.tonight!.seats.map((s) => [s.name, s.nba_player_id ?? null]));
    const theirs = new Map(live.opponent_team.roster.map((p) => [p.name, p.nba_player_id ?? null]));
    for (const r of duel.rows) {
      if (r.you && r.you.mark !== "empty") expect(r.you.nbaId).toBe(seats.get(r.you.name) ?? null);
      if (r.opp) expect(r.opp.nbaId).toBe(theirs.get(r.opp.name) ?? null);
    }
    expect(duel.rows.some((r) => r.you?.nbaId != null && r.opp?.nbaId != null)).toBe(true);
  });
  test("without the opponent's roster the rows carry your side alone", () => {
    const alone = duelOf(NEEDS_YOU, null, HOME_DEMO_SLATE)!;
    expect(alone.opp).toBeNull();
    expect(alone.rows.every((r) => r.opp == null)).toBe(true);
    expect(alone.rows.length).toBe(NEEDS_YOU.tonight!.seats.length);
  });
  test("a starter of theirs in a slot yours has no seat for is still shown and counted", () => {
    const extra = { ...live, opponent_team: { ...live.opponent_team, roster: [...live.opponent_team.roster, { ...live.opponent_team.roster[0], player_id: 9999, name: "Extra Guard", lineup_slot: "PG" }] } };
    const d = duelOf(NEEDS_YOU, extra, HOME_DEMO_SLATE)!;
    expect(d.rows.length).toBe(NEEDS_YOU.tonight!.seats.length + 1);
    expect(d.rows.at(-1)).toMatchObject({ slot: "PG", you: null });
  });
  test("a team whose tonight could not be read has no matchup to show", () => {
    expect(duelOf({ ...NEEDS_YOU, tonight: null }, live, HOME_DEMO_SLATE)).toBeNull();
  });
});

describe("moving to the next team that needs you", () => {
  test("wraps around and skips teams that need nothing", () => {
    const teams = HOME_DEMO.teams;
    const needs = teams.findIndex((t) => t.state === "needs_you");
    expect(nextNeeding(teams, teams.length - 1)).toBe(needs);
    expect(nextNeeding(teams, needs)).toBe(needs);
    expect(nextNeeding(teams.filter((t) => t.state !== "needs_you"), 0)).toBeNull();
  });
});

describe("Dime's last check-in on each team", () => {
  const checkin = (teamId: number, state: AiCheckin["state"], started: string, finished: string | null, title: string, conversation: number | null = 7): AiCheckin =>
    ({ team_id: teamId, state, started_at: started, finished_at: finished, title, conversation_id: conversation }) as AiCheckin;
  test("keeps the newest finished one per team and where it leads", () => {
    const lasts = latestCheckins([
      checkin(1, "done", "2026-11-19T10:00:00Z", "2026-11-19T10:01:00Z", "morning", 11),
      checkin(1, "done", "2026-11-19T22:00:00Z", "2026-11-19T22:02:00Z", "evening", 12),
      checkin(1, "running", "2026-11-19T23:00:00Z", null, "still going", 13),
      checkin(2, "failed", "2026-11-19T22:00:00Z", "2026-11-19T22:02:00Z", "failed", 14),
    ]);
    expect(lasts.get(1)).toEqual({ title: "evening", conversationId: 12, at: "2026-11-19T22:02:00Z" });
    expect(lasts.has(2)).toBe(false);
    expect(latestCheckins(null).size).toBe(0);
  });
  test("orders them as instants, whatever precision each was written in", () => {
    const whole = checkin(1, "done", "2026-11-19T22:00:00Z", "2026-11-19T22:00:00Z", "on the second", 21);
    const fraction = checkin(1, "done", "2026-11-19T22:00:00Z", "2026-11-19T22:00:00.500Z", "half a second later", 22);
    expect(latestCheckins([whole, fraction]).get(1)?.conversationId).toBe(22);
    expect(latestCheckins([fraction, whole]).get(1)?.conversationId).toBe(22);
  });
});

describe("the box a desk grows out of", () => {
  test("is the row's box as an inset of the viewport", () => {
    expect(insetOf({ top: 300, left: 860, right: 1092, bottom: 318 }, 1512, 900)).toBe("inset(300px 420px 582px 860px round 6px)");
  });
  test("never reaches outside the viewport", () => {
    expect(insetOf({ top: -20, left: 0, right: 1600, bottom: 950 }, 1512, 900)).toBe("inset(0px 0px 0px 0px round 6px)");
  });
});

describe("the overview's place among the queries", () => {
  test("whatever reads the team list again (a team added, removed or re-synced) reads the overview again", async () => {
    const client = new QueryClient();
    client.setQueryData(overviewKeys.mine("user_1"), HOME_DEMO);
    client.setQueryData(teamsKeys.league(25), { team_id: 25 });
    await client.invalidateQueries({ queryKey: teamsKeys.lists() });
    expect(client.getQueryState(overviewKeys.mine("user_1"))?.isInvalidated).toBe(true);
    expect(client.getQueryState(teamsKeys.league(25))?.isInvalidated).toBe(false);
    client.clear();
  });
  test("one account's overview is never another's", () => {
    expect(overviewKeys.mine("user_1")).not.toEqual(overviewKeys.mine("user_2"));
  });
  test("a roster or lineup write reads every overview again, and nothing else under the team list", async () => {
    const client = new QueryClient();
    client.setQueryData(overviewKeys.mine("user_1"), HOME_DEMO);
    client.setQueryData(teamsKeys.lists(), []);
    await client.invalidateQueries({ queryKey: overviewKeys.all() });
    expect(client.getQueryState(overviewKeys.mine("user_1"))?.isInvalidated).toBe(true);
    expect(client.getQueryState(teamsKeys.lists())?.isInvalidated).toBe(false);
    client.clear();
  });
});

describe("the move a row offers to stage in the Week desk", () => {
  const blocked = (i: OverviewItem): OverviewItem => ({ ...i, action: { ...i.action, blocked_reason: "roster_full" } });
  test("is one still the user's to make that the Week desk can stage as it stands", () => {
    expect(stageable(NEEDS_YOU, item("needs_you", "a"))).toBe(true);
    expect(stageable(NEEDS_YOU, item("your_call", "b"))).toBe(true);
    expect(stageable(NEEDS_YOU, item("covered", "c", null, "auto_lineup"))).toBe(false);
    expect(stageable(NEEDS_YOU, blocked(item("your_call", "d")))).toBe(false);
  });
  test("is the one the row leads with", () => {
    expect(leadMove(NEEDS_YOU)?.action.id).toBe(NEEDS_YOU.items[0].action.id);
    expect(leadMove(YOUR_CALL)?.standing).toBe("your_call");
  });
  test("is none on a team with nothing open, or whose lead can't be staged", () => {
    expect(leadMove(ALL_SET)).toBeNull();
    expect(leadMove({ ...NEEDS_YOU, items: [item("covered", "c", null, "auto_lineup")] })).toBeNull();
    expect(leadMove({ ...NEEDS_YOU, items: [blocked(item("needs_you", "a")), item("your_call", "b")] })).toBeNull();
  });
});

describe("a football team among them", () => {
  const both = homeDemo("nfl");
  const football = both.teams.find((t) => t.sport === "nfl")!;
  const live = demoLiveMatchup(football.team_id)!;

  test("the plain demo has none, and the football one adds it to the same teams", () => {
    expect(HOME_DEMO.teams.some((t) => t.sport === "nfl")).toBe(false);
    expect(both.teams.filter((t) => t !== football)).toEqual(HOME_DEMO.teams);
  });

  test("none of it reaches a desk while football isn't open, not even in the counts", () => {
    expect(ofOpenSports(both)).toEqual(HOME_DEMO);
    expect(ofOpenSports(HOME_DEMO)).toBe(HOME_DEMO);
  });

  test("the strip above speaks of no sport once there are two, and counts the seats of the next lock alone", () => {
    const plain = tapeOf(HOME_DEMO, HOME_DEMO_NOW);
    const tape = tapeOf(both, HOME_DEMO_NOW);
    expect([plain.words.now, tape.words.now]).toEqual(["Tonight", "Now"]);
    // Basketball's 8:00 PM is sooner than Thursday's kickoff
    expect([tape.nextLockAt, tape.lockSeats]).toEqual([plain.nextLockAt, plain.lockSeats]);
    // On its own, the next kickoff locks one defense and not the players of the same clock on Monday
    const alone = tapeOf({ ...both, teams: [football] }, HOME_DEMO_NOW);
    expect(alone.nextLockAt).toBe(etInstant("2026-11-19", "20:15"));
    expect([alone.lockSeats, alone.words.now]).toEqual([1, "This week"]);
  });

  test("a kickoff on a later date is still to come after the lock at the same clock", () => {
    const after = etInstant("2026-11-19", "20:16")!;
    expect(tipsAfterLock(football.tonight, HOME_DEMO_NOW)).toBe(false);
    expect(tipsAfterLock(football.tonight, after)).toBe(true);
    const monday = football.tonight!.seats.map((s) => (s.mark === "later" ? { ...s, game_time_et: "20:15", game_date: "2026-11-23" } : s));
    expect(tipsAfterLock({ ...football.tonight!, seats: monday }, after)).toBe(true);
  });

  test("its move is looked at in Week, not staged", () => {
    expect(football.items.length).toBeGreaterThan(0);
    for (const i of football.items) expect(stageable(football, i)).toBe(false);
    expect(stageable({ ...football, sport: "nba" }, football.items[0])).toBe(true);
  });

  test("seat against seat, by each player's own game: no slate is read", () => {
    const duel = duelOf(football, live, HOME_DEMO_SLATE)!;
    expect(duel).toEqual(duelOf(football, live, null)!);
    const at = (name: string) => duel.rows.flatMap((r) => [r.you, r.opp]).find((c) => c?.name === name);
    expect(at("Josh Allen")).toMatchObject({ mark: "later", tipEt: "13:00", tipDate: "2026-11-22" });
    expect(at("Joe Burrow")).toMatchObject({ mark: "later", tipEt: "20:15", tipDate: "2026-11-23" });
    // Atlanta's bye
    expect(at("Bijan Robinson")).toMatchObject({ mark: "idle", tipEt: null });
  });
});

test("a baseball team among them: a seat for each of its 16 spots, and nobody's until baseball is open", () => {
  const both = homeDemo("mlb");
  const baseball = both.teams.find((t) => t.sport === "mlb")!;
  expect(baseball.tonight!.seats).toHaveLength(16);
  expect(baseball.week!.reduce((sum, d) => sum + (d.your_points ?? 0), 0)).toBe(baseball.matchup!.your_score!);
  expect(demoLiveMatchup(baseball.team_id)!.sport).toBe("mlb");
  expect(ofOpenSports(both)).toEqual(HOME_DEMO);
});
