import { describe, expect, test } from "bun:test";
import { countsOf } from "@cv/core/desks/home/bands";
import { dismissKey, ofDemo, sortOut, stillAway } from "@cv/core/desks/home/dismissed";
import { HOME_DEMO, HOME_DEMO_NOW } from "@cv/core/lib/home-demo";

const DAY = 86_400_000;
const NOW = HOME_DEMO_NOW;
const [BEASTS] = HOME_DEMO.teams;
const LINEUP = BEASTS!.items.find((i) => i.standing === "needs_you")!;
const PICKUP = BEASTS!.items.find((i) => i.action.kind.startsWith("add"))!;
const labels = (data: typeof HOME_DEMO) => countsOf(data, NOW, "America/New_York").map((c) => `${c.n} ${c.label}`);

describe("a suggested move that was put away", () => {
  test("is gone from its team and from the counts, and is kept to bring back", () => {
    const key = dismissKey(BEASTS!, LINEUP, false);
    const { data, away, n } = sortOut(HOME_DEMO, { [key]: NOW }, NOW, false);
    expect(n).toBe(1);
    expect(data.teams[0]!.items).toEqual(BEASTS!.items.filter((i) => i !== LINEUP));
    expect(away.get(BEASTS!.team_id)!.items).toEqual([LINEUP]);
    expect(labels(HOME_DEMO)).toContain("1 Lineup");
    expect(labels(data).some((l) => l.endsWith("Lineup"))).toBe(false);
  });

  test("leaves everything as read when there is none", () => {
    expect(sortOut(HOME_DEMO, {}, NOW, false).data).toBe(HOME_DEMO);
  });

  test("comes back the next day when it is a lineup move, or when somebody else would go out", () => {
    const key = dismissKey(BEASTS!, LINEUP, false);
    expect(dismissKey({ ...BEASTS!, nba_date: "2099-01-01" }, LINEUP, false)).not.toBe(key);
    const other = { ...LINEUP, action: { ...LINEUP.action, counterpart: { ...LINEUP.action.player, player_id: 1 } } };
    expect(dismissKey(BEASTS!, other, false)).not.toBe(key);
  });

  test("stays away for a week when it is a pickup, whatever the day", () => {
    const key = dismissKey(BEASTS!, PICKUP, false);
    expect(dismissKey({ ...BEASTS!, nba_date: "2099-01-01" }, PICKUP, false)).toBe(key);
    expect(sortOut(HOME_DEMO, { [key]: NOW }, NOW + 6 * DAY, false).n).toBe(1);
    expect(sortOut(HOME_DEMO, { [key]: NOW }, NOW + 7 * DAY, false).n).toBe(0);
    expect(stillAway({ [key]: NOW }, NOW + 7 * DAY)).toEqual({});
  });

  test("is shown all the same once something is set to make it", () => {
    const covered = { ...PICKUP, standing: "covered" as const, covered_by: "dime" as const };
    const data = { ...HOME_DEMO, teams: [{ ...BEASTS!, items: [covered] }] };
    expect(sortOut(data, { [dismissKey(BEASTS!, PICKUP, false)]: NOW }, NOW, false).n).toBe(0);
  });

  test("of a sample team is never one of a real team with its number", () => {
    const demo = dismissKey(BEASTS!, PICKUP, true);
    expect(ofDemo(demo)).toBe(true);
    expect(ofDemo(dismissKey(BEASTS!, PICKUP, false))).toBe(false);
    expect(sortOut(HOME_DEMO, { [demo]: NOW }, NOW, false).n).toBe(0);
  });
});
