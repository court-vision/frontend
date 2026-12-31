import { describe, expect, test } from "bun:test";
import { weekAddress, weekHref, withoutWeekAddress } from "@cv/core/lib/week-address";

const read = (query: string, mine = [21, 24]) => weekAddress(new URLSearchParams(query), mine);

describe("the Week desk's address with a team on it", () => {
  test("names a team of yours, and a day of its week", () => {
    expect(read("team=21")).toEqual({ teamId: 21, day: null });
    expect(read("team=24&day=tue-11-10")).toEqual({ teamId: 24, day: "tue-11-10" });
    expect(read("view=matchup&team=24&day=Tue")).toEqual({ teamId: 24, day: "tue" });
    expect(read("team=21&day=")).toEqual({ teamId: 21, day: null });
  });

  test("a link to one team opens on it", () => {
    const url = new URL(weekHref(24), "https://www.courtvision.dev");
    expect(url.pathname).toBe("/week");
    expect(weekAddress(url.searchParams, [21, 24])).toEqual({ teamId: 24, day: null });
  });

  test("a team that isn't yours is said, never opened", () => {
    for (const query of ["team=23", "team=", "team=021", "team=21abc", "team=2.1e1"]) expect(read(query)).toBe("unknown");
    expect(read("team=21", [])).toBe("unknown");
  });

  test("with no team it is the desk's plain address", () => {
    expect(read("")).toBeNull();
    expect(read("day=tue")).toBeNull();
  });

  test("the rest of the address stays", () => {
    expect(withoutWeekAddress(new URLSearchParams("view=matchup&team=24&day=tue&market=day")).toString()).toBe("view=matchup&market=day");
  });
});
