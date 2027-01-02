import { describe, expect, test } from "bun:test";
import { MOST, acrossOf, besides, change, foundGains, foundIn, foundOver, gainUnit, gainWords, hurtSay, pickupsOf, seasonOf, shortSay, standSay, testedGains, toggled, tradesWith, triedOf, weeksIn, weeksOf, whole, tenths, windowsOf } from "@cv/core/desks/team/season";
import { TEAM_DEMO } from "@cv/core/lib/team-desk-demo";
import type { FreeAgentMove, LeagueMoveTestData, LeagueProjectionData, ValueWindowKey } from "@cv/core/types/team-desk";

const P = TEAM_DEMO.projections;
const season = (window: ValueWindowKey, p: LeagueProjectionData = P) => seasonOf(p, TEAM_DEMO.values(window));
const sum = (of: readonly number[]) => of.reduce((a, b) => a + b, 0);
const WINDOWS = ["next_4", "to_playoffs", "playoffs", "rest_of_season"] as const;

describe("the season table", () => {
  test("a team's players add up to its total, and the league's average is the teams'", () => {
    for (const key of ["this_week", ...WINDOWS] as const) {
      const { teams, average, you } = season(key);
      for (const t of teams) expect(sum(t.players.map((p) => p.week))).toBeCloseTo(t.week, 6);
      expect(sum(teams.map((t) => t.week)) / teams.length).toBeCloseTo(average, 6);
      expect(you?.name).toBe("Paint Beasts");
      expect(you!.players.map((p) => p.week)).toEqual(you!.players.map((p) => p.week).sort((a, b) => b - a));
    }
  });

  test("a total is what the matchups of its window average, as the bars have them", () => {
    for (const key of WINDOWS) {
      const { window } = TEAM_DEMO.values(key);
      const { weeks, you } = weeksOf(P, window, null);
      const left = sum(you.map((w, i) => (weeks[i]!.within ? w.all! - w.had : 0)));
      // The week under way is as much of one as it has days left
      const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
      const count = sum(P.matchups.filter((m) => weeks.some((w) => w.within && w.matchup === m.matchup)).map((m) => (m.status === "current" ? days(P.today, m.end!) / days(m.start!, m.end!) : 1)));
      expect(Math.abs(season(key).you!.week / (left / count) - 1)).toBeLessThan(0.005);
    }
  });

  test("a round played over two weeks is two of them, so its total stays a week's", () => {
    const { window } = TEAM_DEMO.values("playoffs");
    const [first, second, ...rest] = P.matchups.filter((m) => m.matchup >= window.first_matchup && m.matchup <= window.last_matchup);
    const round = { ...first!, end: second!.end, weeks: [first!.matchup, second!.matchup] };
    const two = { ...P, matchups: [...P.matchups.filter((m) => m.matchup < window.first_matchup), round, ...rest] };
    for (const key of WINDOWS) expect(season(key, two).you!.week).toBeCloseTo(season(key).you!.week, 6);
    // and half played, it is the one that is left
    expect(weeksIn(two, { today: second!.start!, window: { ...window, start: second!.start!, last_matchup: first!.matchup } })).toBeCloseTo(1, 6);
  });

  test("the week under way is what is still to come of it", () => {
    const { unit, you } = season("this_week");
    expect(unit).toBe("to come");
    const now = weeksOf(P, null, null).you[0]!;
    expect(Math.abs(you!.week - (now.all! - now.had))).toBeLessThan(1);
    expect(season("next_4").unit).toBe("a week");
  });

  test("anybody but you can be picked to stand across from you, the average team first", () => {
    const across = acrossOf(season("rest_of_season"));
    expect(across).toHaveLength(8);
    expect(across[0]).toEqual({ id: null, name: "League average", say: "1,347 a week" });
    expect(across[1]!.say).toMatch(/^1st · 5–0 · [\d,]+ a week$/);
    expect(across.map((t) => t.name)).not.toContain(season("rest_of_season").you!.name);
    expect(acrossOf(season("this_week"))[0]!.say).toMatch(/ to come$/);
  });

  test("the average team, place by place, adds up to the league's average", () => {
    const { nth, you, average } = season("rest_of_season");
    // where only some teams have a player that far down, the average is theirs alone
    expect(Math.abs(average - sum(nth.map((n) => (n.average * n.teams) / 8)))).toBeLessThan(0.5);
    nth.forEach((n, i) => n.by != null && expect(you!.players[i]!.week - n.average).toBeCloseTo(n.by, 0));
  });

  test("the standings are the league's, with yours among them", () => {
    const s = season("rest_of_season");
    expect(s.teams.map((t) => t.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([s.cut, standSay(s)]).toEqual([6, "3–2, 3rd of 8"]);
    expect(standSay({ you: null, teams: [] })).toBe("");
  });
});

describe("who is hurt", () => {
  const say = (injury_status: string | null, expected_return: string | null, end: string | null = "2027-04-04") => hurtSay({ injury_status, expected_return }, "2026-11-27", end);
  test("the day he is back, or his status", () => {
    expect(say("OUT", "2027-01-20")).toBe("back Jan 20");
    expect(say("OUT", null)).toBe("out");
    expect(say("OUT", "2026-11-27")).toBe("out");
    expect(say("OUT", "2027-06-01")).toBe("out for the season");
    expect(say("DAY_TO_DAY", "2026-11-29")).toBe("day to day");
    expect(say("ACTIVE", null)).toBeNull();
    expect(say(null, "2027-01-20")).toBeNull();
  });
});

describe("the matchups to come", () => {
  test("only those that aren't over, the window's marked, and a team's beside yours", () => {
    const { window } = TEAM_DEMO.values("playoffs");
    const { weeks, you, them } = weeksOf(P, window, 2);
    expect(weeks.map((w) => w.matchup)).toEqual(Array.from({ length: weeks.length }, (_, i) => P.current_matchup! + i));
    expect(weeks.filter((w) => w.now).map((w) => w.matchup)).toEqual([P.current_matchup!]);
    expect(weeks.filter((w) => w.within).map((w) => w.matchup)).toEqual(P.playoff_matchups);
    const m = P.matchups.find((x) => x.matchup === 9)!;
    const i = weeks.findIndex((w) => w.matchup === 9);
    expect(you[i]!.all).toBe(m.you);
    expect(them[i]!.all).toBe(m.scores.find((s) => s.league_team_id === 2)!.score);
    expect(weeksOf(P, window, null).them[i]!.all).toBe(m.average);
    for (const side of [you, them]) side.forEach((s, k) => expect(s.had > 0).toBe(weeks[k]!.now));
  });

  test("a week whose games aren't all on the calendar says so", () => {
    expect(shortSay(weeksOf(P, null, null).weeks)).toBe("Weeks 7 and 8 are low: not all of their games are on the calendar yet.");
    const week = { matchup: 7, now: false, playoffs: false, within: true, short: true };
    expect(shortSay([week])).toBe("Week 7 is low: not all of its games are on the calendar yet.");
    expect(shortSay([{ ...week, short: false }])).toBeNull();
  });
});

describe("trades and pickups", () => {
  const found = TEAM_DEMO.trades("rest_of_season", null);
  const one = found.trades[0]!;

  test("a tap puts a player in and takes him out, for one team at a time", () => {
    let t = toggled(null, 2, "give", 5);
    t = toggled(t, 2, "get", 20);
    expect(t).toEqual({ partner: 2, give: [5], get: [20] });
    expect(toggled(t, 3, "get", 31)).toEqual({ partner: 3, give: [], get: [31] });
    expect(toggled(toggled(t, 2, "give", 5), 2, "get", 20)).toBeNull();
    const full = { partner: 2, give: [1, 2, 3, 4], get: [20] };
    expect(full.give.length).toBe(MOST);
    expect(toggled(full, 2, "give", 5)).toEqual(full);
  });

  test("one the server found is known by who is in it, whatever the order", () => {
    const tried = triedOf(one);
    expect(foundIn(found.trades, { ...tried, give: [...tried.give].reverse() })).toBe(one);
    expect(foundIn(found.trades, { ...tried, get: [...tried.get, 99] })).toBeNull();
    expect(tradesWith(found, one.partner_league_team_id).every((t) => t.partner_league_team_id === one.partner_league_team_id)).toBe(true);
    expect(tradesWith(undefined, null)).toEqual([]);
  });

  test("who gains, and what else it takes", () => {
    expect([[3, 2], [3, -2], [-3, 2], [0, 0.04]].map(([you, them]) => gainWords({ you: you!, them: them! }))).toEqual(["Both teams gain", "Only you gain", "Only they gain", "Neither team gains"]);
    const [a, b] = [one.give[0]!, one.get[0]!];
    expect(besides({ add: [a], drop: [], partner_adds: [], partner_drops: [b] }, (n) => n.split(" ").at(-1)!)).toBe(`You add ${a.name.split(" ").at(-1)}, they drop ${b.name.split(" ").at(-1)}.`);
    expect(besides(one, (n) => n)).toBeNull();
  });

  test("a pickup stands by who would leave, and only where there is somebody", () => {
    const move = { add: one.get[0]!, drop: one.give[0]!, gain: 190, gain_week: 13.7 } as FreeAgentMove;
    const at = pickupsOf([move, { ...move, drop: null }, { ...move, gain: null }], 10);
    expect([...at]).toEqual([[one.give[0]!.espn_id!, { add: { espnId: one.get[0]!.espn_id!, name: one.get[0]!.name }, drop: one.give[0]!.espn_id!, gain: 19 }]]);
  });

  test("what a trade gains is spread over the table's own weeks, so it adds to the total", () => {
    for (const key of ["this_week", ...WINDOWS] as const) {
      const [v, d, s] = [TEAM_DEMO.values(key), TEAM_DEMO.trades(key, null), season(key)];
      expect(foundOver(P, v, d)).toBe(s.over);
      for (const t of d.trades) expect(foundGains(t, s.over).you * s.over).toBeCloseTo(t.you_gain!, 6);
    }
    // points still to come this week are not a rate
    expect([season("this_week").over, gainUnit("to come"), gainUnit("a week")]).toEqual([1, "this week", "a week"]);
    // the trades of the stretch before, while the table has the next one already
    expect(foundOver(P, TEAM_DEMO.values("this_week"), TEAM_DEMO.trades("rest_of_season", null))).toBeGreaterThan(5);
  });

  test("a trade that wasn't found gains what its matchups of the stretch do, for both", () => {
    const now = P.current_matchup!;
    const matchups = P.matchups.filter((m) => m.status !== "final").map(({ matchup }) => ({ matchup, before: { you: 1000, partner: 900 }, after: { you: matchup === now ? 1010 : 1030, partner: matchup === now ? 896 : 880 } }));
    const tested = { matchups } as unknown as LeagueMoveTestData;
    const of = (key: ValueWindowKey) => testedGains(tested, TEAM_DEMO.values(key), season(key).over)!;
    expect(of("this_week")).toEqual({ you: 10, them: -4 });
    expect(of("playoffs")).toEqual({ you: 30, them: -20 });
    const v = TEAM_DEMO.values("next_4");
    const count = v.window.last_matchup - v.window.first_matchup + 1;
    const first = v.window.first_matchup === now ? 10 : 30;
    expect(of("next_4").you * season("next_4").over).toBeCloseTo(first + (count - 1) * 30, 6);
    expect(testedGains({ matchups: [{ ...matchups[0]!, after: { you: 1, partner: null } }] } as unknown as LeagueMoveTestData, TEAM_DEMO.values("this_week"), 1)).toBeNull();
  });
});

test("numbers as they are printed", () => {
  expect([tenths(1398.64), tenths(-8.42), tenths(null), whole(1346.7), whole(null)]).toEqual(["1,398.6", "−8.4", "–", "1,347", "–"]);
  expect([change(14.84), change(-8.4), change(0.04), change(-0.04)]).toEqual(["+14.8", "−8.4", "0.0", "0.0"]);
});

test("in the playoffs there is nothing left up to them", () => {
  expect(windowsOf(P).some((w) => w.key === "to_playoffs")).toBe(true);
  expect(windowsOf({ ...P, in_playoffs: true }).some((w) => w.key === "to_playoffs")).toBe(false);
});
