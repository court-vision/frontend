import { describe, expect, test } from "bun:test";
import { BOX_HEADS, BY_FPTS, sortBy, sortLines, sortSays, type BoxCol, type NightNumbers } from "@cv/core/lib/box-sort";

const line = (player_name: string, n: Partial<NightNumbers>): NightNumbers => ({
  player_id: 0,
  player_name,
  min: 0,
  pts: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  tov: 0,
  fgm: 0,
  fga: 0,
  fg3m: 0,
  ftm: 0,
  fta: 0,
  fpts: 0,
  ...n,
});

const wemby = line("Victor Wembanyama", { min: 28, pts: 24, reb: 11, blk: 4, fgm: 9, fga: 14, ftm: 5, fta: 6, fpts: 52 });
const castle = line("Stephon Castle", { min: 30, pts: 15, ast: 8, fgm: 9, fga: 11, ftm: 5, fta: 5, fpts: 33 });
const vassell = line("Devin Vassell", { min: 26, pts: 15, reb: 3, fg3m: 4, fgm: 4, fga: 9, fpts: 21 });
const lines = [vassell, wemby, castle];

const names = (col: BoxCol, turned = false) => sortLines(lines, { col, turned }).map((l) => l.player_name.split(" ")[1]);

describe("a box score in any order", () => {
  test("starts by fantasy points, the most first", () => {
    expect(sortLines(lines, BY_FPTS)).toEqual([wemby, castle, vassell]);
    expect(lines).toEqual([vassell, wemby, castle]);
  });

  test("each column by its own number, level lines by fantasy points", () => {
    expect(names("min")).toEqual(["Castle", "Wembanyama", "Vassell"]);
    expect(names("pts")).toEqual(["Wembanyama", "Castle", "Vassell"]);
    expect(names("ast")).toEqual(["Castle", "Wembanyama", "Vassell"]);
    expect(names("fg3m")).toEqual(["Vassell", "Wembanyama", "Castle"]);
  });

  test("shooting by makes, and the same makes by fewer tries", () => {
    expect(names("fg")).toEqual(["Castle", "Wembanyama", "Vassell"]);
    expect(names("ft")).toEqual(["Castle", "Wembanyama", "Vassell"]);
  });

  test("names from A, and any column turned round", () => {
    expect(names("name")).toEqual(["Vassell", "Castle", "Wembanyama"]);
    for (const col of Object.keys(BOX_HEADS) as BoxCol[]) expect(names(col, true)).toEqual(names(col).reverse());
  });

  test("a head sorts by its column, and again turns it round", () => {
    const reb = sortBy(BY_FPTS, "reb");
    expect(reb).toEqual({ col: "reb", turned: false });
    expect(sortBy(reb, "reb")).toEqual({ col: "reb", turned: true });
    expect(sortBy(sortBy(reb, "reb"), "reb")).toEqual(reb);
    expect(sortBy({ col: "reb", turned: true }, "ast")).toEqual({ col: "ast", turned: false });
  });

  test("a head says which way it is sorted", () => {
    expect(sortSays(BY_FPTS, "fpts")).toBe("descending");
    expect(sortSays({ col: "fpts", turned: true }, "fpts")).toBe("ascending");
    expect(sortSays({ col: "name", turned: false }, "name")).toBe("ascending");
    expect(sortSays({ col: "name", turned: true }, "name")).toBe("descending");
    expect(sortSays(BY_FPTS, "pts")).toBeUndefined();
  });
});
