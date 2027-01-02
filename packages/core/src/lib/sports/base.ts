/**
 * What a desk asks of a league's sport, so that one set of components draws them all.
 *
 * Two things make a `Sport`: the table the server keeps (slots, positions, stats, how long a lineup
 * counts for: `packages/core/src/lib/generated/sports.ts`), and what only a screen needs (`Look`: its words, how a
 * box score reads, where faces and logos come from, which desks do it yet). A component never names a
 * sport. It asks `useSport()` (packages/core/src/desks/desk/useSport.tsx), and a new sport is one more file
 * beside `nba.ts`, `nfl.ts` and `mlb.ts`.
 */
import { SPORT_TABLES, type SportTable } from "@cv/core/lib/generated/sports";
import { addDays } from "@cv/core/lib/calendar-day";
import { statLabel } from "@cv/core/lib/category-format";
import type { MatchupCategory, StatLine } from "@cv/core/types/week-desk";

/**
 * The sports the app can draw. The server may know one more (`SportTable["key"]`), because its facts and prices
 * are built before its screens. Until it is added here the app reads it as a sport it has never heard of, which is
 * on no screen (`isOpen`). Once it is, the compiler lists what it still needs: a look, and a team for the demo.
 */
export type SportKey = "nba" | "nfl" | "mlb";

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
  /** The games of players in lineup spots, which each side has so many of left: "Starts", but for baseball, where a start is a pitcher's. */
  spots: string;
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
  /** Its part of the room where the columns share it, 1 when left out: "0.4-2.3" takes more than a count does. */
  share?: number;
  /**
   * The category a league may score by this column, and its number there; null with nothing to work it out from.
   * `text`: how the number is written, where it isn't as a count or a share.
   */
  category?: { key: string; of: (line: StatLine) => number | null; text?: (n: number) => string };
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
 * Baseball's is in words too, and its two kinds of player have columns where a table is one kind's (`PlayerKind`).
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

/**
 * One of the kinds a sport's players come in, each with a box score of its own: a hitter, a pitcher. A lineup's
 * slots are for one kind or the other (`Sport.kindOf`), so the rows of a kind share its columns.
 */
export interface PlayerKind {
  /** As the server's table of sports names it: "pitcher". */
  key: string;
  /** Over his kind's rows: "Pitchers". */
  label: string;
  /** His columns in a points league (null), or those a league that scores these categories has. */
  columns: (categories: readonly MatchupCategory[] | null) => readonly StatColumn[];
  /** Whether a line holds what his kind does: both kinds' may, for a pitcher who hits. */
  did: (line: StatLine) => boolean;
  /** `BoxScore.short` of what his kind does: a pitcher's innings, whatever he hit. */
  short: (line: StatLine) => string;
  /** Whether a stat is of what his kind does: an ERA is a pitcher's. */
  has: (stat: string) => boolean;
}

/** A stat with a name or a way of writing its number of its own: 20 outs are "6.2" innings. */
export interface Figure {
  label?: string;
  text: (n: number) => string;
}

/** How the sport's drafts are shown, where sports differ in it. */
export interface DraftLook {
  /** The positions a list of players can be cut to, the board's or the market's, in the order a lineup has them. */
  positions: readonly string[];
  /** A player counts at every one of them he may play, as ESPN seats him, rather than at the one he is listed at. */
  everyPosition: boolean;
  /**
   * What a player is worth is told by his season rather than by a game of his: a pitcher's start is worth five of a
   * hitter's games, and he has a fifth of them. The server sends both (`season_value`).
   */
  bySeason: boolean;
  /** Rounds in a draft that no league is behind. */
  rounds: number;
  /** A room that is scored by categories, in a line about it: "9-cat". */
  categories: string;
  /** Days so few teams play that whoever does can nearly always start: "light nights". None where that says little. */
  lightDays: string | null;
}

/** What the market shows beside its free agents, where that says something of the sport. */
export interface MarketLook {
  /** Starters who are out, and who gets their minutes. */
  breakouts: boolean;
  /** Who plays two days running: a hitter does nearly every day. */
  backToBacks: boolean;
}

/** What the app does for the sport yet. A desk that doesn't do it says so instead of guessing. */
export interface Coverage {
  /** Scout's sheets: a player's name is a door to his. */
  scout: boolean;
  /** A day's games with their scores and clocks (`GET /games/{date}`). */
  slate: boolean;
  /** A player's averages and games beside the week. */
  stats: boolean;
  /** Free agents, what each would add to the week, and whom to drop for him. */
  market: boolean;
  /** Adds and drops are sent to the league, and what is kept of them: scheduled pickups, lanes, protections, today's moves. */
  moves: boolean;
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
  /** The kinds of player, in the order a lineup has them. None where they all share `box`. */
  kinds?: readonly PlayerKind[];
  /** The stats that aren't written as a count or as a share ("31", ".482"), by key. */
  figures?: Readonly<Record<string, Figure>>;
  /** What a stat is called where a league says how much of it a side may have in a matchup, or must. Left out, its label. */
  quotas?: Readonly<Record<string, string>>;
  /** A lineup day by name, where it stands alone: "Tue 11/10". */
  dayName: (day: { dow: string; date: string }) => string;
  /** A lineup day in a row of them: "TUE 10". */
  dayTab: (day: { dow: string; date: string }) => string;
  /** The picture of a player by our id for him, and a team's mark for a dark or light ground. Null: none to show. */
  headshot: (id: number, ground: Ground) => string | null;
  logo: (team: string, ground: Ground) => string | null;
  /** Whose data the numbers are, where its licence asks for that to be said beside them. */
  credit: { name: string; href: string; licence: string; licenceHref: string } | null;
  draft: DraftLook;
  market: MarketLook;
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
  /** Its players take turns, as pitchers do: what one is worth over a season is a day's, the days he doesn't play counted, not a game's. */
  takesTurns: boolean;
  /** The kind of player a slot is for, by its name ("SP"); null where all share a box score, and for the bench. */
  kindOf: (slot: string) => PlayerKind | null;
  /** `box` in a row of one kind, where the line in short says what his kind does. */
  boxOf: (kind: PlayerKind | null) => BoxScore;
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
  const { box } = look;
  const boxes = new Map(look.kinds?.map((kind) => [kind, { ...box, short: box.short && { ...box.short, get: kind.short } }]));
  const kinds = new Map(table.slots.map((s) => [s.name, look.kinds?.find((kind) => kind.key === s.player) ?? null]));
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
    takesTurns: look.kinds != null,
    kindOf: (slot) => kinds.get(slot) ?? null,
    boxOf: (kind) => (kind && boxes.get(kind)) ?? box,
    isPosition: (name) => positions.has(name),
    statLabel: (key) => look.figures?.[key]?.label ?? stats.get(key) ?? statLabel(key),
  };
}
