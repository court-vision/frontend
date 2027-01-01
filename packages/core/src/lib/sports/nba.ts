/** Basketball: a lineup a day, and a box score every player shares. */
import { teamLogoUrl } from "@cv/core/lib/nbaTeams";
import { monthDay } from "@cv/core/lib/calendar-day";
import { sportFrom, type PhoneColumn, type StatColumn } from "@cv/core/lib/sports/base";

/** A stat as counted, "28", or as expected of him, "28.1": a tenth is dropped where three digits leave no room for it. */
const count = (n: number) => (Number.isInteger(n) || n >= 100 ? String(Math.round(n)) : n.toFixed(1));
const shots = (made: number, tried: number) => `${Math.round(made)}/${Math.round(tried)}`;
const rate = (made: number, tried: number) => (tried > 0 ? made / tried : null);

const COLUMNS = {
  min: { label: "MIN", width: 36, get: (l) => (l.min != null ? count(l.min) : "—") },
  pts: { label: "P", width: 32, get: (l) => count(l.pts), category: { key: "pts", of: (l) => l.pts } },
  reb: { label: "R", width: 32, get: (l) => count(l.reb), category: { key: "reb", of: (l) => l.reb } },
  ast: { label: "A", width: 32, get: (l) => count(l.ast), category: { key: "ast", of: (l) => l.ast } },
  stl: { label: "STL", width: 34, get: (l) => count(l.stl), category: { key: "stl", of: (l) => l.stl } },
  blk: { label: "BLK", width: 34, get: (l) => count(l.blk), category: { key: "blk", of: (l) => l.blk } },
  fg: { label: "FG", width: 46, get: (l) => shots(l.fgm, l.fga), category: { key: "fg_pct", of: (l) => rate(l.fgm, l.fga) } },
  ft: { label: "FT", width: 42, get: (l) => shots(l.ftm, l.fta), category: { key: "ft_pct", of: (l) => rate(l.ftm, l.fta) } },
  "3pm": { label: "3PM", width: 36, get: (l) => count(l.fg3m), category: { key: "fg3m", of: (l) => l.fg3m } },
  tov: { label: "TO", width: 32, get: (l) => count(l.tov), category: { key: "tov", of: (l) => l.tov } },
} satisfies Record<string, Omit<StatColumn, "key">>;

const columns = (...keys: Array<keyof typeof COLUMNS>): StatColumn[] => keys.map((key) => ({ key, ...COLUMNS[key] }));

/** A column of the app's table: narrower, and headed so that nobody has to know a box score's letters. */
const narrow = (key: keyof typeof COLUMNS, label: string, width: number, under?: keyof typeof COLUMNS): PhoneColumn => ({ key, ...COLUMNS[key], label, width, under: under && { key: under, ...COLUMNS[under] } });

export const NBA = sportFrom("nba", {
  words: {
    now: "Tonight",
    during: "tonight",
    day: "Today",
    tag: "TODAY",
    start: "tip",
    starts: "tips",
    started: "tipped",
    toStart: "to tip",
    spots: "Starts",
    lineups: ["DAILY", " LINEUPS"],
    spans: ["DAY", "WEEK"],
  },
  box: {
    grid: columns("min", "pts", "reb", "ast", "blk", "stl", "fg", "ft", "3pm", "tov"),
    matchup: columns("min", "pts", "reb", "ast", "stl", "blk", "fg", "ft", "3pm", "tov"),
    phone: [narrow("min", "MIN", 22), narrow("pts", "PTS", 21), narrow("reb", "REB", 20), narrow("ast", "AST", 19), narrow("stl", "ST", 14), narrow("blk", "BK", 15), narrow("3pm", "3P", 17), narrow("tov", "TO", 17), narrow("fg", "FG/FT", 39, "ft")],
    brief: (l) => (l.min != null ? `${l.min} min` : null),
    short: { label: "P/R/A", get: (l) => [l.pts, l.reb, l.ast].map(Math.round).join("/") },
  },
  dayName: (d) => `${d.dow} ${monthDay(d.date)}`,
  dayTab: (d) => `${d.dow.toUpperCase()} ${monthDay(d.date).split("/")[1]}`,
  // The CDN answers an id it doesn't know with its own silhouette.
  headshot: (id) => `https://cdn.nba.com/headshots/nba/latest/260x190/${id}.png`,
  logo: teamLogoUrl,
  credit: null,
  twoYearSeason: true,
  does: { scout: true, slate: true, stats: true, market: true, autoslot: true, weeks: true, team: true, draft: true, dime: true, terminal: true, preview: true, automation: true },
});
