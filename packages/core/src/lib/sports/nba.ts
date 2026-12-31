/** Basketball: a lineup a day, and a box score every player shares. */
import { teamLogoUrl } from "@cv/core/lib/nbaTeams";
import { monthDay } from "@cv/core/lib/calendar-day";
import { sportFrom, type PhoneColumn, type StatColumn } from "@cv/core/lib/sports/base";

const COLUMNS = {
  min: { label: "MIN", width: 36, get: (l) => (l.min != null ? String(l.min) : "—") },
  pts: { label: "P", width: 32, get: (l) => String(l.pts) },
  reb: { label: "R", width: 32, get: (l) => String(l.reb) },
  ast: { label: "A", width: 32, get: (l) => String(l.ast) },
  stl: { label: "STL", width: 34, get: (l) => String(l.stl) },
  blk: { label: "BLK", width: 34, get: (l) => String(l.blk) },
  fg: { label: "FG", width: 46, get: (l) => `${l.fgm}/${l.fga}` },
  ft: { label: "FT", width: 42, get: (l) => `${l.ftm}/${l.fta}` },
  "3pm": { label: "3PM", width: 36, get: (l) => String(l.fg3m) },
  tov: { label: "TO", width: 32, get: (l) => String(l.tov) },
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
    lineups: ["DAILY", " LINEUPS"],
    spans: ["DAY", "WEEK"],
  },
  box: {
    grid: columns("min", "pts", "reb", "ast", "blk", "stl", "fg", "ft", "3pm", "tov"),
    matchup: columns("min", "pts", "reb", "ast", "stl", "blk", "fg", "ft", "3pm", "tov"),
    phone: [narrow("min", "MIN", 22), narrow("pts", "PTS", 21), narrow("reb", "REB", 20), narrow("ast", "AST", 19), narrow("stl", "ST", 14), narrow("blk", "BK", 15), narrow("3pm", "3P", 17), narrow("tov", "TO", 17), narrow("fg", "FG/FT", 39, "ft")],
    brief: (l) => (l.min != null ? `${l.min} min` : null),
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
