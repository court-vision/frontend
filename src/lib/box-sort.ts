/**
 * A box score's columns and the order its lines stand in: any column, the most
 * first, a second click the other way round. The same order as the terminal's
 * game view (features/terminal/src/shell/game_view.rs, `Col`).
 */

/** What of a line its table shows. */
export interface BoxNumbers {
  player_id: number;
  player_name: string;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  fpts: number;
}

/** The extra columns of the night's table. */
export interface NightNumbers extends BoxNumbers {
  fg3m: number;
  ftm: number;
  fta: number;
}

export type BoxCol = "name" | "min" | "pts" | "reb" | "ast" | "stl" | "blk" | "tov" | "fg3m" | "fg" | "ft" | "fpts";

/** A table's order: its column, and whether it is turned round (the fewest first, or Z to A). */
export interface BoxSort {
  col: BoxCol;
  turned: boolean;
}

export const BY_FPTS: BoxSort = { col: "fpts", turned: false };

export const BOX_HEADS: Record<BoxCol, { head: string; title: string }> = {
  name: { head: "PLAYER", title: "Player" },
  min: { head: "MIN", title: "Minutes" },
  pts: { head: "PTS", title: "Points" },
  reb: { head: "REB", title: "Rebounds" },
  ast: { head: "AST", title: "Assists" },
  stl: { head: "STL", title: "Steals" },
  blk: { head: "BLK", title: "Blocks" },
  tov: { head: "TO", title: "Turnovers" },
  fg3m: { head: "3PM", title: "Threes made" },
  fg: { head: "FG", title: "Field goals made" },
  ft: { head: "FT", title: "Free throws made" },
  fpts: { head: "FPTS", title: "Fantasy points" },
};

/** The order after a click on a column's head: that column, or the same one turned round. */
export function sortBy(sort: BoxSort, col: BoxCol): BoxSort {
  return { col, turned: sort.col === col && !sort.turned };
}

/** How a column's head says it is sorted, for `aria-sort`. */
export function sortSays(sort: BoxSort, col: BoxCol): "ascending" | "descending" | undefined {
  if (sort.col !== col) return undefined;
  return (col === "name") === sort.turned ? "descending" : "ascending";
}

/** The number a column orders by, and for the shooting ones the tries (the same makes on fewer is better). */
function numbers(line: BoxNumbers & Partial<NightNumbers>, col: Exclude<BoxCol, "name">): [n: number, tries: number] {
  switch (col) {
    case "fg":
      return [line.fgm, line.fga];
    case "ft":
      return [line.ftm ?? 0, line.fta ?? 0];
    default:
      return [line[col] ?? 0, 0];
  }
}

/** The lines in order. Level ones stand by fantasy points, then by name. */
export function sortLines<T extends BoxNumbers & Partial<NightNumbers>>(lines: readonly T[], { col, turned }: BoxSort): T[] {
  const byName = (a: T, b: T) => a.player_name.localeCompare(b.player_name);
  const sorted = [...lines].sort((a, b) => {
    if (col === "name") return byName(a, b);
    const [x, xTries] = numbers(a, col);
    const [y, yTries] = numbers(b, col);
    return y - x || xTries - yTries || b.fpts - a.fpts || byName(a, b);
  });
  return turned ? sorted.reverse() : sorted;
}
