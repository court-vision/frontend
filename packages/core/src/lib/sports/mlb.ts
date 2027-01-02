/**
 * Baseball: a lineup a day, as in basketball, and two kinds of player, whose box scores have nothing in common. A
 * table with rows of one kind gives it its columns (`kinds`); where there is no room for them, or both kinds stand
 * together as on the bench, a line is in words. A player's id is ESPN's, and innings are counted in outs.
 */
import { monthDay } from "@cv/core/lib/calendar-day";
import { sportFrom, type PlayerKind, type StatColumn } from "@cv/core/lib/sports/base";
import type { MatchupCategory, StatLine } from "@cv/core/types/week-desk";

const TEAMS = new Set([
  "BAL", "BOS", "LAA", "CHW", "CLE", "DET", "KC", "MIL", "MIN", "NYY", "ATH", "SEA", "TEX", "TOR", "ATL", "CHC",
  "CIN", "HOU", "LAD", "WSH", "NYM", "PHI", "PIT", "STL", "SD", "SF", "COL", "MIA", "ARI", "TB",
]);

/** One of ESPN's pictures at the size a desk shows it at most. */
const picture = (path: string, width: number, height: number): string => `https://a.espncdn.com/combiner/i?img=/i/${path}&w=${width}&h=${height}`;

type Counts = (key: string) => number;
/** What a line holds of a stat. What he had none of isn't sent. */
const countsOf = (line: StatLine): Counts => (key) => line.stats?.[key] ?? 0;

/** A stat as counted, "2", or as expected of him, "0.3". */
const count = (n: number): string => (Number.isInteger(n) || n >= 100 ? String(Math.round(n)) : n.toFixed(1));
/** Outs as innings: 20 are "6.2", six and two thirds. */
export function innings(outs: number): string {
  const whole = Math.round(outs);
  return `${Math.floor(whole / 3)}.${whole % 3}`;
}
/** "2-4": hits of the times at bat. */
const hitting = (n: Counts): string => `${count(n("h"))}-${count(n("ab"))}`;

// ---- the rates a league can score ----

const over = (made: number, of: number, per = 1): number | null => (of > 0 ? (made / of) * per : null);

/** Worked out from a line's counts, as the server does; null with nothing to divide by. */
const RATES: Readonly<Record<string, (n: Counts) => number | null>> = {
  avg: (n) => over(n("h"), n("ab")),
  obp: (n) => over(n("on_base"), n("on_base_pa")),
  slg: (n) => over(n("tb"), n("ab")),
  ops: (n) => {
    const [obp, slg] = [RATES.obp(n), RATES.slg(n)];
    return obp == null && slg == null ? null : (obp ?? 0) + (slg ?? 0);
  },
  era: (n) => over(n("er"), n("outs"), 27),
  whip: (n) => over(n("p_wh"), n("outs"), 3),
  k9: (n) => over(n("k"), n("outs"), 27),
  kbb: (n) => over(n("k"), n("p_bb")),
  p_obp: (n) => over(n("p_on_base"), n("tbf")),
  wpct: (n) => over(n("w"), n("decisions")),
  svpct: (n) => over(n("sv"), n("svo")),
};

const twoPlaces = { text: (n: number) => n.toFixed(2) };
const FIGURES = { outs: { label: "IP", text: innings }, era: twoPlaces, whip: twoPlaces, k9: twoPlaces, kbb: twoPlaces };
const share = (n: number): string => n.toFixed(3).replace(/^0/, "");

/** The pitchers' stats. The others are the hitters'; what both have, a strikeout or a walk, has a key for each. */
const PITCHING = new Set([
  "gs", "outs", "tbf", "pitches", "k", "er", "wp", "balk", "pko", "w", "l", "svo", "sv", "bs", "hld", "svhd", "cg",
  "qs", "nh", "pg", "decisions", "era", "whip", "k9", "kbb", "wpct", "svpct",
]);
const isPitching = (key: string): boolean => PITCHING.has(key) || key.startsWith("p_");
const isHitting = (key: string): boolean => !isPitching(key);

// ---- the columns ----

/** A category as a column: his number in it, which for a rate is the day's own. */
function scored({ key, label, higherIsBetter }: MatchupCategory): StatColumn {
  const figure: { label?: string; text: (n: number) => string } | undefined = FIGURES[key as keyof typeof FIGURES];
  const rate = Object.hasOwn(RATES, key) ? RATES[key] : null;
  const text = figure?.text ?? (rate ? share : count);
  const of = (line: StatLine) => (rate ? rate(countsOf(line)) : countsOf(line)(key));
  return {
    key,
    label: figure?.label ?? label,
    width: rate ? 42 : 36,
    share: rate ? 1.25 : 1,
    get: (line) => {
      const value = of(line);
      return value == null ? "—" : text(value);
    },
    // A side that hasn't batted is last in average; one that hasn't pitched has no ERA to compare
    category: { key, of: (line) => of(line) ?? (higherIsBetter ? 0 : null), text },
  };
}

const counted = (key: string, label: string): StatColumn => ({ key, label, width: 36, get: (line) => count(countsOf(line)(key)) });
const AT_BAT: StatColumn = { key: "h_ab", label: "H-AB", width: 60, share: 1.75, get: (line) => hitting(countsOf(line)) };
const INNINGS: StatColumn = { key: "ip", label: "IP", width: 40, get: (line) => innings(countsOf(line)("outs")) };

/** What a pitcher got out of the game: "W", "SV"; for several games or pitchers, "2-1". */
function decision(n: Counts): string {
  const had = ([["w", "W"], ["l", "L"], ["sv", "SV"], ["hld", "HD"]] as const).flatMap(([key, word]) => Array<string>(Math.round(n(key))).fill(word));
  if (had.length > 1) return `${Math.round(n("w"))}-${Math.round(n("l"))}`;
  return had[0] ?? (n("bs") >= 1 ? "BS" : "");
}

const HITTER = [
  AT_BAT, counted("r", "R"), counted("hr", "HR"), counted("rbi", "RBI"), counted("bb", "BB"), counted("so", "SO"), counted("sb", "SB"), counted("tb", "TB"),
];
const PITCHER: readonly StatColumn[] = [
  INNINGS, counted("p_h", "H"), counted("er", "ER"), counted("p_bb", "BB"), counted("k", "K"),
  { key: "dec", label: "DEC", width: 40, get: (line) => decision(countsOf(line)) },
];

const batted = (n: Counts): boolean => n("pa") + n("ab") + n("r") + n("sb") > 0;
const pitched = (n: Counts): boolean => n("outs") + n("tbf") + n("p_g") > 0;

const KINDS: readonly PlayerKind[] = [
  {
    key: "hitter",
    label: "Hitters",
    columns: (categories) => (categories ? [AT_BAT, ...categories.filter((c) => isHitting(c.key)).map(scored)] : HITTER),
    did: (line) => batted(countsOf(line)),
    short: shortHitting,
    has: isHitting,
  },
  {
    key: "pitcher",
    label: "Pitchers",
    columns: (categories) => {
      if (!categories) return PITCHER;
      const his = categories.filter((c) => isPitching(c.key)).map(scored);
      return his.some((c) => c.key === "outs") ? his : [INNINGS, ...his];
    },
    did: (line) => pitched(countsOf(line)),
    short: shortPitching,
    has: isPitching,
  },
];

// ---- the line in words ----

/** "HR", "2 RBI", "0.3 HR": what he had of a stat, if anything. */
const some = (n: number, word: string): string | null => (n <= 0 ? null : n === 1 ? word : `${count(n)} ${word}`);

/** "2-4 · HR · 2 RBI · R" or "W · 6.2 IP · 2 ER · 8 K · 5 H · 1 BB", what says most first; both, for who hit and pitched. */
export function sayLine(line: StatLine): string {
  const n = countsOf(line);
  const had = Object.keys(line.stats ?? {}).length > 0;
  return [
    ...(batted(n) || (had && !pitched(n))
      ? [hitting(n), some(n("hr"), "HR"), some(n("rbi"), "RBI"), some(n("r"), "R"), some(n("bb"), "BB"), some(n("sb"), "SB"), some(n("so"), "SO")]
      : []),
    ...(pitched(n)
      ? [decision(n), `${innings(n("outs"))} IP`, `${count(n("er"))} ER`, `${count(n("k"))} K`, `${count(n("p_h"))} H`, `${count(n("p_bb"))} BB`]
      : []),
  ]
    .filter(Boolean)
    .join(" · ");
}

// The same in little room, and a week's in whole numbers. A dash before he has done anything.

/** "6.2 8K". */
function shortPitching(line: StatLine): string {
  const n = countsOf(line);
  return pitched(n) ? `${innings(n("outs"))} ${n("k") < 10 ? count(n("k")) : Math.round(n("k"))}K` : "–";
}
/** "2-4 HR", a week's "5-22 HR". */
function shortHitting(line: StatLine): string {
  const n = countsOf(line);
  if (!batted(n)) return "–";
  const homers = n("hr");
  const atBat = n("ab") < 10 ? hitting(n) : `${Math.round(n("h"))}-${Math.round(n("ab"))}`;
  return `${atBat}${homers >= 1 ? ` ${homers >= 2 ? Math.round(homers) : ""}HR` : ""}`;
}
/** Where nothing says which of the two he stands there as: his bat, if he hit. */
const shortLine = (line: StatLine): string => (batted(countsOf(line)) ? shortHitting(line) : shortPitching(line));

const LINE: readonly StatColumn[] = [{ key: "line", label: "Line", width: 220, get: sayLine, words: true }];

export const MLB = sportFrom("mlb", {
  words: {
    now: "Today",
    during: "today",
    day: "Today",
    tag: "TODAY",
    start: "start",
    starts: "starts",
    started: "started",
    toStart: "to start",
    spots: "Games",
    lineups: ["DAILY", " LINEUPS"],
    spans: ["DAY", "WEEK"],
  },
  box: { grid: LINE, matchup: LINE, phone: [], brief: () => null, short: { label: "LINE", get: shortLine } },
  kinds: KINDS,
  figures: FIGURES,
  quotas: { gs: "Starts", outs: "Innings" },
  dayName: (d) => `${d.dow} ${monthDay(d.date)}`,
  dayTab: (d) => `${d.dow.toUpperCase()} ${monthDay(d.date).split("/")[1]}`,
  headshot: (id) => picture(`headshots/mlb/players/full/${id}.png`, 260, 190),
  logo: (team, ground) => {
    const code = team.toUpperCase();
    return TEAMS.has(code) ? picture(`teamlogos/mlb/500${ground === "dark" ? "-dark" : ""}/${code.toLowerCase()}.png`, 120, 120) : null;
  },
  credit: null,
  draft: { positions: ["C", "1B", "2B", "3B", "SS", "OF", "DH", "SP", "RP"], everyPosition: true, bySeason: true, rounds: 19, categories: "categories", lightDays: null },
  market: { breakouts: false, backToBacks: false },
  twoYearSeason: false,
  does: { scout: false, slate: false, stats: false, market: true, moves: false, autoslot: true, weeks: true, team: false, draft: true, dime: false, terminal: false, preview: false, automation: false },
});
