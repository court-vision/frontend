import { formatValue } from "@cv/core/lib/ai-chart";
import { shortNames } from "@cv/core/lib/scout";

/** A table of Dime's for a narrow screen: a row says who, what else is known of him under it, and a few numbers at its end. */
export interface NarrowTable {
  /** The numbers' headings. */
  heads: string[];
  rows: { title: string; sub: string; cells: string[] }[];
}

/** Columns that name a player. */
const PLAYERS = new Set(["player", "player_name", "name", "add", "drop"]);
/** This many numbers have room beside a name. */
const ROOM = 3;

const cell = (v: unknown): string => (v == null || v === "" ? "–" : typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "number" ? formatValue(v) : String(v));

/** One column's numbers, all to as many decimals: "62.0" over "57.5". */
function numbers(rows: ReadonlyArray<ReadonlyArray<unknown>>, c: number): string[] {
  const values = rows.map((r) => r[c]);
  const digits = Math.max(0, ...values.map((v) => (typeof v === "number" ? (formatValue(v).split(".")[1]?.length ?? 0) : 0)));
  return values.map((v) => (typeof v === "number" ? v.toFixed(digits) : cell(v)));
}

/**
 * The first column in words names the row, the others go under it, and the first numbers go to its end. Numbers there is
 * no room for go under it as well, each with its heading, so nothing of the table is left out and nothing scrolls sideways.
 */
export function narrowTable({ columns, rows }: { columns: ReadonlyArray<{ key: string; label: string }>; rows: ReadonlyArray<ReadonlyArray<unknown>> }): NarrowTable {
  const numeric = columns.map((_, c) => rows.some((r) => typeof r[c] === "number") && rows.every((r) => r[c] == null || typeof r[c] === "number"));
  const lead = Math.max(0, numeric.indexOf(false));
  const others = columns.map((_, i) => i).filter((i) => i !== lead);
  const ends = others.filter((i) => numeric[i]).slice(0, ROOM);
  const under = others.filter((i) => !ends.includes(i));
  const titles = rows.map((r) => cell(r[lead]));
  const named = PLAYERS.has(columns[lead]?.key ?? "") ? shortNames(titles) : titles;
  const cells = ends.map((i) => numbers(rows, i));
  return {
    heads: ends.map((i) => columns[i]!.label),
    rows: rows.map((r, n) => ({
      title: named[n]!,
      sub: under
        .filter((i) => r[i] != null && r[i] !== "")
        .map((i) => (numeric[i] ? `${columns[i]!.label} ${cell(r[i])}` : cell(r[i])))
        .join(" · "),
      cells: cells.map((col) => col[n]!),
    })),
  };
}
