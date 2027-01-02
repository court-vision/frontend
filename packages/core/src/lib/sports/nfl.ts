/**
 * Football: a lineup covers a week, whose games each have a date of their own, and what a player's
 * line holds goes by his position. A player's id is ESPN's, and a defense's is made of its team's.
 */
import type { StatLine } from "@cv/core/types/week-desk";
import { sportFrom, type StatColumn } from "@cv/core/lib/sports/base";

/** ESPN's number for each team, as in a defense's id (−16000 less it), and its code. */
const TEAMS: Readonly<Record<number, string>> = {
  1: "ATL", 2: "BUF", 3: "CHI", 4: "CIN", 5: "CLE", 6: "DAL", 7: "DEN", 8: "DET", 9: "GB", 10: "TEN", 11: "IND",
  12: "KC", 13: "LV", 14: "LAR", 15: "MIA", 16: "MIN", 17: "NE", 18: "NO", 19: "NYG", 20: "NYJ", 21: "PHI",
  22: "ARI", 23: "PIT", 24: "LAC", 25: "SF", 26: "SEA", 27: "TB", 28: "WSH", 29: "CAR", 30: "JAX", 33: "BAL",
  34: "HOU",
};
const CODES = new Set(Object.values(TEAMS));

/** One of ESPN's pictures at the size a desk shows it at most: as they are kept, a face is 230 KB. */
const picture = (path: string, width: number, height: number): string => `https://a.espncdn.com/combiner/i?img=/i/${path}&w=${width}&h=${height}`;

const logo = (team: string, ground: "dark" | "light"): string | null => {
  const code = team.toUpperCase();
  return CODES.has(code) ? picture(`teamlogos/nfl/500${ground === "dark" ? "-dark" : ""}/${code.toLowerCase()}.png`, 120, 120) : null;
};

const count = (n: number | undefined, label: string): string | null => (n ? `${Math.round(n)} ${label}` : null);
const words = (...parts: Array<string | null>): string => parts.filter(Boolean).join(" ");
/** "2/3 FG": made, of those tried. */
const madeOf = (made: number, missed: number, label: string): string | null => (made + missed ? `${made}/${made + missed} ${label}` : null);

/** "24/35 301 YD 2 TD 1 INT · 4 CAR 18 YD": each thing he did, in the order a box score lists them. */
export function sayLine(line: StatLine): string {
  const s = line.stats ?? {};
  const n = (key: string): number => s[key] ?? 0;
  const keys = Object.keys(s);
  // Only a defense has these, and one that allowed no points is sent without the count.
  const defense = keys.some((k) => k === "pts_allowed" || k === "yds_allowed" || k.startsWith("pa_") || k.startsWith("ya_"));
  return [
    words(
      n("pass_att") ? `${n("pass_cmp")}/${n("pass_att")}` : null,
      count(s.pass_yds, n("pass_att") ? "YD" : "PASS YD"),
      count(s.pass_td, "TD"),
      count(s.pass_int, "INT")
    ),
    words(count(s.rush_att, "CAR"), count(s.rush_yds, n("rush_att") ? "YD" : "RUSH YD"), count(s.rush_td, "TD")),
    words(
      n("rec") || n("targets") ? `${n("rec")}${n("targets") ? `/${n("targets")}` : ""} REC` : null,
      count(s.rec_yds, "YD"),
      count(s.rec_td, "TD")
    ),
    count(n("pass_2pt") + n("rush_2pt") + n("rec_2pt"), "2PT"),
    words(count(s.ret_td, "RET TD"), count(s.fum_td, "FUM TD")),
    count(s.fum_lost, "FUM"),
    madeOf(n("fg_0_39") + n("fg_40_49") + n("fg_50"), n("fg_miss"), "FG"),
    madeOf(n("pat"), n("pat_miss"), "XP"),
    words(
      count(s.def_sack, "SACK"),
      count(s.def_int, "INT"),
      count(s.def_fum_rec, "FR"),
      count(s.def_block, "BLK"),
      count(s.def_safety, "SFTY"),
      count(s.def_td, "TD")
    ),
    defense ? `${n("pts_allowed")} PA` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

const LINE: readonly StatColumn[] = [{ key: "line", label: "Line", width: 220, get: sayLine, words: true }];

export const NFL = sportFrom("nfl", {
  words: {
    now: "This week",
    during: "this week",
    day: "This week",
    tag: "NOW",
    start: "kick off",
    starts: "kicks off",
    started: "kicked off",
    toStart: "to kick off",
    spots: "Starts",
    lineups: ["LINEUP", ""],
    spans: ["WEEK", "ROUND"],
  },
  box: { grid: LINE, matchup: LINE, phone: [], brief: () => null },
  // "Wk 17", as the server names the lineup day.
  dayName: (d) => d.dow,
  dayTab: (d) => d.dow.toUpperCase(),
  headshot: (id, ground) => {
    if (id > 0) return picture(`headshots/nfl/players/full/${id}.png`, 260, 190);
    const team = TEAMS[-16000 - id];
    return team ? logo(team, ground) : null;
  },
  logo,
  credit: { name: "nflverse", href: "https://github.com/nflverse/nflverse-data", licence: "CC BY 4.0", licenceHref: "https://creativecommons.org/licenses/by/4.0/" },
  draft: { positions: ["QB", "RB", "WR", "TE", "K", "D/ST"], everyPosition: false, bySeason: true, rounds: 16, categories: "categories", lightDays: null },
  market: { breakouts: false, backToBacks: false },
  twoYearSeason: false,
  does: { scout: false, slate: false, stats: false, market: false, moves: false, autoslot: false, weeks: false, team: false, draft: false, dime: false, terminal: false, preview: false, automation: false },
});
