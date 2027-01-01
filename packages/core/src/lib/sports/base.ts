/**
 * What a desk asks of a league's sport, so that one set of components draws them all.
 *
 * Two things make a `Sport`: the table the server keeps (slots, positions, stats, how long a lineup
 * counts for: `packages/core/src/lib/generated/sports.ts`), and what only a screen needs (`Look`: its words, how a
 * box score reads, where faces and logos come from, which desks do it yet). A component never names a
 * sport. It asks `useSport()` (packages/core/src/desks/desk/useSport.tsx), and a new sport is one more file
 * beside `nba.ts` and `nfl.ts`.
 */
import { SPORT_TABLES, type SportTable } from "@cv/core/lib/generated/sports";
import { addDays } from "@cv/core/lib/calendar-day";
import { statLabel } from "@cv/core/lib/category-format";
import type { StatLine } from "@cv/core/types/week-desk";

/**
 * The sports the app can draw. The server may know one more (`SportTable["key"]`), because its facts and prices
 * are built before its screens. Until it is added here the app reads it as a sport it has never heard of, which is
 * on no screen (`isOpen`). Once it is, the compiler lists what it still needs: a look, and a team for the demo.
 */
export type SportKey = "nba" | "nfl";

/** The words a desk says of the lineup day under way and of a game starting. */
export interface SportWords {
  /** The lineup day under way, as a label: "Tonight". */
  now: string;
  /** The same inside a sentence: "no games tonight". */
  during: string;
  /** The same as a day among others: "Today", "no game today". */
  day: string;
  /** Marks its column in a grid: "TODAY". */
  tag: string;
  /** A game starting: "3 tip later", "it tips then", "every game has tipped", "2 to tip". */
  start: string;
  starts: string;
  started: string;
  toStart: string;
  /** The Week desk's first view: every lineup day, spot by spot. The second part is left out where there is little room. */
  lineups: readonly [string, string];
  /** The lineup day on screen, and the whole matchup: what a switch between the two says, and Autoslot's buttons. */
  spans: readonly [string, string];
}

/** One column of a box score. `width` is the column's in the matchup's table. */
export interface StatColumn {
  key: string;
  label: string;
  width: number;
  get: (line: StatLine) => string;
  /** It says the whole line in words, not one stat of it: read from the left, and nothing to total. */
  words?: boolean;
  /** The category a league may score by this column, and its number there; null with nothing to work it out from. */
  category?: { key: string; of: (line: StatLine) => number | null };
}

/**
 * A column of the app's table, on a phone 390 wide. `under` shares the column, on a second line. `wide`: in a category
 * league, where no column of points stands beside them and a game to come has its stats too.
 */
export interface PhoneColumn extends StatColumn {
  wide: number;
  under?: StatColumn;
}

/**
 * How a player's line is laid out. A sport whose players all share the same stats has a column for
 * each. One whose positions don't (a quarterback, a kicker, a defense) has a single one, in words.
 */
export interface BoxScore {
  /** The lineup grid's columns, and the matchup table's, read outward from the middle. */
  grid: readonly StatColumn[];
  matchup: readonly StatColumn[];
  /** The app's table of a lineup. None where the line is in words: they go under his name. */
  phone: readonly PhoneColumn[];
  /** The one thing a phone's narrow column adds under his points: "34 min". */
  brief: (line: StatLine) => string | null;
  /** The line where there is room for one number, in a category league, which has no points to show. None in a sport without such leagues. */
  short?: { label: string; get: (line: StatLine) => string };
}

/** What the app does for the sport yet. A desk that doesn't do it says so instead of guessing. */
export interface Coverage {
  /** Scout's sheets: a player's name is a door to his. */
  scout: boolean;
  /** A day's games with their scores and clocks (`GET /games/{date}`). */
  slate: boolean;
  /** A player's averages and games beside the week. */
  stats: boolean;
  /** Free agents, and what is made of them: pickups, lanes, drops, protections. */
  market: boolean;
  /** The server's best lineup for a day, staged with one press. */
  autoslot: boolean;
  /** Another week of the season on the Week desk: a finished one, or one to come. */
  weeks: boolean;
  /** The Team desk, the draft room, Dime and the terminal. */
  team: boolean;
  draft: boolean;
  dime: boolean;
  terminal: boolean;
  /** A league shown as the other format, points or categories, whatever its own. */
  preview: boolean;
  /** What runs by itself: the lineup before the first game, late scratches, daily actions. */
  automation: boolean;
}

/** What a picture is drawn on. */
export type Ground = "dark" | "light";

export interface Look {
  words: SportWords;
  box: BoxScore;
  /** A lineup day by name, where it stands alone: "Tue 11/10". */
  dayName: (day: { dow: string; date: string }) => string;
  /** A lineup day in a row of them: "TUE 10". */
  dayTab: (day: { dow: string; date: string }) => string;
  /** The picture of a player by our id for him, and a team's mark for a dark or light ground. Null: none to show. */
  headshot: (id: number, ground: Ground) => string | null;
  logo: (team: string, ground: Ground) => string | null;
  /** Whose data the numbers are, where its licence asks for that to be said beside them. */
  credit: { name: string; href: string; licence: string; licenceHref: string } | null;
  /** A season is named by two years ("2026–27") and ESPN numbers it by the second, rather than by one ("2026"). */
  twoYearSeason: boolean;
  does: Coverage;
}

export interface Sport extends Look {
  key: SportKey;
  /** "Basketball", "NBA". */
  name: string;
  league: string;
  /** One lineup covers a week of games, each on a date of its own, rather than a day of them. */
  weekly: boolean;
  /** The last date a lineup day's games can be on. */
  lastDate: (day: string) => string;
  /** The slots a benched and an injured player sit in. */
  bench: number;
  ir: number;
  slotName: (id: number) => string;
  /** A slot whose player counts. */
  isActiveSlot: (id: number) => boolean;
  /** A position a player is listed at, not a slot several share ("PG", never "UT"). */
  isPosition: (name: string) => boolean;
  /** A stat as a league's settings name it: "REC YDS". */
  statLabel: (key: string) => string;
}

export function sportFrom(key: SportKey, look: Look): Sport {
  const table: SportTable = SPORT_TABLES[key];
  const slots = new Map(table.slots.map((s) => [s.id, s]));
  const only = (kind: "bench" | "ir") => table.slots.find((s) => s.kind === kind)!.id;
  const positions = new Set(table.positions);
  const stats = new Map(table.stats.map((s) => [s.key, s.label]));
  return {
    ...look,
    key,
    name: table.name,
    league: table.league,
    weekly: table.lineup_period === "week",
    lastDate: (day) => (table.lineup_period === "week" ? addDays(day, 6) : day),
    bench: only("bench"),
    ir: only("ir"),
    slotName: (id) => slots.get(id)?.name || `Slot ${id}`,
    isActiveSlot: (id) => slots.get(id)?.kind === "start",
    isPosition: (name) => positions.has(name),
    statLabel: (key) => stats.get(key) ?? statLabel(key),
  };
}
