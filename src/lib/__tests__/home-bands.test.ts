import { describe, expect, test } from "bun:test";
import { bandOf, bandWords, countsOf, needsOf, noBandSay, quietSay } from "@cv/core/desks/home/bands";
import { HOME_DEMO, HOME_DEMO_NOW, HOME_DEMO_SLATE } from "@cv/core/lib/home-demo";
import { gamesOf } from "@cv/core/lib/home-moves";
import { localGameTime } from "@cv/core/lib/local-time";
import type { OverviewItem, TeamOverview } from "@cv/core/types/team-overview";

const ET = "America/New_York";
const gameTime = (hhmm: string | null | undefined, date?: string | null) => localGameTime(hhmm, date, { tz: ET, compact: true });
const team = (id: number): TeamOverview => HOME_DEMO.teams.find((t) => t.team_id === id)!;
const [BEASTS, LIVES, CLEANERS, FORGET] = [team(25), team(21), team(23), team(30)];
const GAMES = gamesOf(HOME_DEMO_SLATE);
const rows = (on: TeamOverview) => needsOf(on, GAMES, gameTime);
const short = (n: ReturnType<typeof rows>["open"][number]) => [n.slot, n.soft, n.who?.short ?? null, n.flag?.say ?? null, n.rest, [n.act.say, n.act.who?.short].filter(Boolean).join(" "), n.ready];
const only = (on: TeamOverview, item: OverviewItem): TeamOverview => ({ ...on, items: [item] });

describe("a team's matchup as a band", () => {
  test("a points league has the week's score and, beside it, tonight's points", () => {
    expect(bandOf(BEASTS, true)).toEqual({ you: { name: "Paint Beasts", score: "596.5", small: "+41.5" }, opp: { name: "Splash Dept.", score: "641.0", small: "+38.0" }, chance: 0.54, live: true, dime: false });
    expect(bandWords(bandOf(BEASTS, true)!)).toBe("Paint Beasts 596.5 41.5 of it tonight, Splash Dept. 641.0 38.0 of it tonight, 54% to win");
  });
  test("before the night's first points nothing stands beside the score", () => {
    const week = BEASTS.week!.map((d) => (d.kind === "today" ? { ...d, your_points: 0, opponent_points: null } : d));
    const band = bandOf({ ...BEASTS, week }, false)!;
    expect([band.you.small, band.opp.small]).toEqual([null, null]);
  });
  test("a league of categories counts those, with the tied ones on your side", () => {
    expect(bandOf(LIVES, true)).toMatchObject({ you: { score: "3", small: "categories" }, opp: { score: "5", small: "categories" }, live: false });
    const tied = { ...LIVES, matchup: { ...LIVES.matchup!, categories: { ...LIVES.matchup!.categories!, ties: 1 } } };
    expect(bandOf(tied, true)!.you.small).toBe("categories · 1 tied");
  });
  test("a chance that isn't known is left out", () => {
    const band = bandOf({ ...BEASTS, matchup: { ...BEASTS.matchup!, win_chance: null } }, false)!;
    expect(band.chance).toBeNull();
    expect(bandWords(band)).not.toContain("to win");
  });
  test("Dime's own team is marked", () => expect(bandOf(FORGET, false)!.dime).toBe(true));
  test("no matchup, one that couldn't be read and a team that can't be read are three things", () => {
    const none = { ...BEASTS, matchup: null };
    expect([bandOf(none, false), noBandSay(none).say]).toEqual([null, "No matchup this week"]);
    expect(noBandSay({ ...none, missing: ["matchup"] }).say).toBe("The matchup could not be read");
    const lost: TeamOverview = { ...BEASTS, state: "cant_read", error: { code: "PROVIDER_AUTH_EXPIRED", message: "ESPN no longer accepts this sign-in." } };
    expect(bandOf(lost, false)).toBeNull();
    expect(noBandSay(lost)).toMatchObject({ say: "ESPN no longer accepts this sign-in.", signIn: true });
    expect(rows(lost).open).toEqual([]);
  });
});

describe("a team's moves as rows", () => {
  test("a move is told by who goes out, what needs its person before what is their call", () => {
    const { open, covered } = rows({ ...BEASTS, items: [...BEASTS.items].reverse() });
    expect(open.map(short)).toEqual([
      ["G", false, "K. Irving", "Ruled out", "@CHI 8:00P", "Start D. Clingan", true],
      ["BE", true, "F. VanVleet", null, "No game today", "Add I. Joe", true],
    ]);
    expect(covered).toEqual([]);
    expect(open[1]!.words).toBe("Fred VanVleet, No game today, Add I. Joe, drop Fred VanVleet");
  });
  test("a player for IR says where he goes, and one whose seat is taken can only be looked at", () => {
    expect(rows(LIVES).open.map(short)).toEqual([["BE", true, "T. Harris", "Out", "@ATL 7:00P", "Move to IR", true]]);
    const [item] = LIVES.items;
    const back = only(LIVES, { ...item!, action: { ...item!.action, kind: "ir_out", moves: [], blocked_reason: "roster_full", player: { ...item!.action.player, lineup_slot: "IR" } } });
    expect(rows(back).open.map(short)).toEqual([["IR", true, "T. Harris", "Out", "The roster is full", "Take off IR", false]]);
  });
  test("with nobody going out the spot is empty, and the line is about who comes in", () => {
    const [scratch, stream] = BEASTS.items;
    const seat = only(BEASTS, { ...scratch!, action: { ...scratch!.action, counterpart: null, moves: scratch!.action.moves.slice(0, 1) } });
    expect(rows(seat).open.map(short)).toEqual([["UT", false, null, null, "D. Clingan vs PHI 10:00P", "Start D. Clingan", true]]);
    const spare = only(BEASTS, { ...stream!, action: { ...stream!.action, kind: "add", counterpart: null } });
    expect(rows(spare).open.map(short)).toEqual([["BE", true, null, null, "I. Joe @LAL 10:00P", "Add I. Joe", true]]);
  });
  test("what is set to run without its person is apart, with what runs it", () => {
    const { open, covered } = rows(FORGET);
    expect(open).toEqual([]);
    expect(covered.map((n) => [n.who?.last, n.act.who?.last, n.by])).toEqual([["Ball", "Gobert", "Dime"]]);
  });
});

describe("over all the teams", () => {
  test("only the kinds there are, each in its number", () => {
    expect(countsOf(HOME_DEMO, HOME_DEMO_NOW, ET).map((t) => [t.n, t.label, t.sub])).toEqual([[1, "Lineup", "by 8:00 PM"], [1, "Pickup", null], [1, "IR move", null], [1, "Covered", null]]);
    const two = countsOf({ ...HOME_DEMO, teams: [LIVES, { ...LIVES, team_id: 99 }] }, HOME_DEMO_NOW, ET);
    expect(two.map((t) => [t.n, t.label])).toEqual([[2, "IR moves"]]);
  });
  test("with nothing to do, what is covered and the next lock", () => {
    const quiet = { ...HOME_DEMO, teams: [CLEANERS, FORGET] };
    expect(countsOf(quiet, HOME_DEMO_NOW, ET).map((t) => t.tier)).toEqual(["covered"]);
    expect(quietSay(quiet, HOME_DEMO_NOW, ET)).toMatch(/^1 covered · next lock \d+:\d\d PM$/);
  });
});
