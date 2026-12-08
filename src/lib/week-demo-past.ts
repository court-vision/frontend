/**
 * The demo's finished weeks (`/week?demo`, the week picker): weeks 1 to 3 of
 * the made-up season before the demo's week 4, in the shape the server sends
 * them (`GET /matchups/past-weeks/{team}` and `/matchups/week/{team}?matchup_period=N`),
 * so the demo reads them the way a real team does.
 *
 * Every player's points here are sample data, made up the same way on every load.
 */
import type { PastWeek, WeekFinal, WeeklyMatchupData } from "@/types/matchup";
import { DEMO_ROSTER } from "./week-demo";
import { SLOT_NAMES } from "./lineup-editor";

const PG = 0, SG = 1, SF = 2, PF = 3, C = 4, G = 5, F = 6, UT = 11, BE = 12;

const YOU = "Paint Beasts";

interface Spec {
  id: number;
  nbaId: number;
  name: string;
  team: string;
  pos: string;
  avg: number;
  slot: number;
}

const p = (id: number, nbaId: number, name: string, team: string, pos: string, avg: number, slot: number): Spec => ({
  id, nbaId, name, team, pos, avg, slot,
});

interface WeekSpec {
  period: number;
  start: string;
  days: number;
  opp: string;
  roster: Spec[];
  /** Days this side's lineup was never stored (a missing nightly record): the picker says so. */
  missing?: number;
}

const WEEKS: WeekSpec[] = [
  {
    period: 3,
    start: "2026-11-02",
    days: 7,
    opp: "Glass Cleaners",
    roster: [
      p(5104157, 1641705, "Victor Wembanyama", "SAS", "C", 56.0, C),
      p(4594268, 1630162, "Anthony Edwards", "MIN", "SG", 50.0, SG),
      p(4432166, 1630595, "Cade Cunningham", "DET", "PG", 47.0, PG),
      p(4432573, 1631094, "Paolo Banchero", "ORL", "SF", 44.5, SF),
      p(4433255, 1631096, "Chet Holmgren", "OKC", "PF", 38.0, PF),
      p(4066457, 1630559, "Austin Reaves", "LAL", "SG", 36.0, G),
      p(4683749, 1641739, "Toumani Camara", "POR", "SF", 30.2, F),
      p(4869342, 1630700, "Dyson Daniels", "ATL", "PG", 33.0, UT),
      p(4431785, 1641718, "Keyonte George", "UTA", "PG", 31.5, UT),
      p(4433139, 1631106, "Tari Eason", "HOU", "PF", 27.0, UT),
      p(4683745, 1641731, "Bilal Coulibaly", "WAS", "SG", 25.0, BE),
      p(4432816, 1631217, "Moussa Diabaté", "CHA", "C", 24.0, BE),
      p(4278080, 1630174, "Aaron Nesmith", "IND", "SF", 20.0, BE),
    ],
  },
  {
    period: 2,
    start: "2026-10-26",
    days: 7,
    opp: "Fast Break Co.",
    roster: [
      p(4066261, 1628389, "Bam Adebayo", "MIA", "C", 40.5, C),
      p(4395725, 1629639, "Tyler Herro", "MIA", "SG", 33.0, SG),
      p(3155942, 1627734, "Domantas Sabonis", "SAC", "C", 47.5, UT),
      p(4278049, 1629627, "Zion Williamson", "NOP", "PF", 41.5, PF),
      p(4066336, 1628374, "Lauri Markkanen", "UTA", "PF", 35.5, F),
      p(4683021, 1642276, "Kel'el Ware", "MIA", "C", 29.0, UT),
      p(4397077, 1630590, "Scotty Pippen Jr.", "MEM", "PG", 27.5, PG),
      p(4683686, 1641711, "Gradey Dick", "TOR", "SG", 24.5, SF),
      p(4432907, 1631157, "Ryan Rollins", "MIL", "PG", 26.5, G),
      p(4431685, 1631212, "Peyton Watson", "DEN", "SF", 23.5, UT),
      p(4278104, 1630541, "Moses Moody", "GSW", "SG", 21.0, BE),
      p(4278052, 1630643, "Jay Huff", "IND", "C", 27.5, BE),
      p(4278591, 1630208, "Nick Richards", "PHX", "C", 22.0, BE),
    ],
  },
  {
    period: 1,
    start: "2026-10-20",
    days: 6,
    opp: "Corner Three Club",
    missing: 1,
    roster: [
      p(9100001, 203507, "Giannis Antetokounmpo", "MIL", "PF", 58.0, PF),
      p(9100002, 1629029, "Luka Dončić", "LAL", "PG", 55.0, PG),
      p(9100003, 1626157, "Karl-Anthony Towns", "NYK", "C", 46.0, C),
      p(9100004, 1628378, "Donovan Mitchell", "CLE", "SG", 42.0, SG),
      p(9100005, 1630532, "Franz Wagner", "ORL", "SF", 39.0, SF),
      p(9100006, 1629027, "Trae Young", "ATL", "PG", 43.0, G),
      p(9100007, 1630596, "Evan Mobley", "CLE", "PF", 38.0, F),
      p(9100008, 1631105, "Jalen Duren", "DET", "C", 33.0, UT),
      p(9100009, 1641708, "Amen Thompson", "HOU", "SF", 34.0, UT),
      p(9100010, 1628368, "De'Aaron Fox", "SAS", "PG", 38.0, UT),
      p(9100011, 1627783, "Pascal Siakam", "IND", "PF", 37.0, BE),
    ],
  },
];

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A number in [0, 1) that is the same for the same key on every load. */
function unit(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10007) / 10007;
}

/** His points on a day, or null with no game (about half the days, like a real slate). */
function pointsOn(id: number, team: string, avg: number, date: string): number | null {
  if (unit(`${team}:${date}`) >= 0.52) return null;
  return Math.round(avg * (0.55 + 0.9 * unit(`${id}:${date}`)) * 2) / 2;
}

/** A plausible box score for `fpts` (shares of the total, rounded). */
function boxLine(fpts: number) {
  const pts = Math.round(fpts * 0.52);
  const fga = Math.max(1, Math.round(pts / 2.15));
  const fta = Math.round(pts * 0.22);
  return {
    min: 33, pts, reb: Math.round(fpts * 0.21), ast: Math.round(fpts * 0.12), stl: Math.round(fpts / 30),
    blk: Math.round(fpts / 38), tov: Math.max(0, Math.round(fpts / 22)), fgm: Math.round(fga * 0.49), fga,
    ftm: Math.round(fta * 0.8), fta, fg3m: Math.round(pts * 0.09), fg3a: Math.round(pts * 0.24),
  };
}

const MINE: Spec[] = DEMO_ROSTER.map((s) =>
  p(s.id, s.nbaId, s.name, s.team, SLOT_NAMES[s.eligible[0]] ?? "UT", s.avg, s.slot)
);

const counts = (slot: number) => slot !== BE && slot !== 13;
const r1 = (n: number) => Math.round(n * 10) / 10;

function side(name: string, teamId: number, roster: Spec[], date: string) {
  const rows = roster.map((s) => {
    const fpts = pointsOn(s.id, s.team, s.avg, date);
    const box = fpts != null ? boxLine(fpts) : null;
    return {
      player_id: s.id, name: s.name, team: s.team, position: s.pos, nba_player_id: s.nbaId, injury_status: null,
      had_game: fpts != null, fpts, lineup_slot: SLOT_NAMES[s.slot] ?? null, lineup_slot_id: s.slot,
      min: box?.min ?? null, pts: box?.pts ?? null, reb: box?.reb ?? null, ast: box?.ast ?? null, stl: box?.stl ?? null,
      blk: box?.blk ?? null, tov: box?.tov ?? null, fgm: box?.fgm ?? null, fga: box?.fga ?? null, ftm: box?.ftm ?? null,
      fta: box?.fta ?? null, fg3m: box?.fg3m ?? null, fg3a: box?.fg3a ?? null,
    };
  });
  const total = r1(rows.reduce((n, r) => n + (counts(r.lineup_slot_id) ? r.fpts ?? 0 : 0), 0));
  return {
    team_id: teamId, team_name: name, total_fpts: total, roster: rows, categories: null,
    roster_source: "snapshot" as const, lineup_captured_at: null,
  };
}

function build(spec: WeekSpec): { week: WeeklyMatchupData; listed: PastWeek } {
  const end = addDays(spec.start, spec.days - 1);
  const days = Array.from({ length: spec.days }, (_, i) => {
    const date = addDays(spec.start, i);
    return {
      date,
      day_type: "past" as const,
      day_of_week: DOW[new Date(`${date}T12:00:00Z`).getUTCDay()],
      day_index: i,
      matchup_period: spec.period,
      matchup_period_start: spec.start,
      matchup_period_end: end,
      scoring_format: "points" as const,
      category_comparison: null,
      your_team: side(YOU, 1, MINE, date),
      opponent_team: side(spec.opp, 2, spec.roster, date),
    };
  });
  const you = r1(days.reduce((n, d) => n + (d.your_team.total_fpts ?? 0), 0));
  const opp = r1(days.reduce((n, d) => n + (d.opponent_team.total_fpts ?? 0), 0));
  const final: WeekFinal = {
    your_team_name: YOU, opponent_team_name: spec.opp, your_score: you, opponent_score: opp,
    result: you > opp ? "win" : you < opp ? "loss" : "tie", scoring_format: "points", category_comparison: null,
    score_source: "provider",
  };
  return {
    week: { matchup_period: spec.period, final, days } as unknown as WeeklyMatchupData,
    listed: {
      matchup_period: spec.period, start_date: spec.start, end_date: end, opponent_team_name: spec.opp,
      days: spec.days, stored_days: spec.days - (spec.missing ?? 0), final,
    },
  };
}

const BUILT = new Map(WEEKS.map((w) => [w.period, build(w)] as const));

/** The finished weeks the demo's picker lists, as the server lists them (oldest first). */
export const DEMO_PAST_WEEKS: PastWeek[] = [...BUILT.values()].map((b) => b.listed).sort((a, b) => a.matchup_period - b.matchup_period);

/** One finished week, as `/matchups/week/{team}?matchup_period=N` sends it. */
export function demoPastWeek(period: number): WeeklyMatchupData | null {
  return BUILT.get(period)?.week ?? null;
}
