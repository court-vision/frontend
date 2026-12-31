/** What is inside a game's row once it is open: each side's players, who is missing, and the baskets. */
import { clockText, periodName } from "@cv/core/lib/scout";
import { printedName, type PrintedName } from "@cv/core/lib/names";
import type { GamePlay } from "@cv/core/types/games";
import type { components } from "@cv/core/types/generated/api";
import { hurtOf, type People, type SeasonPlayer } from "./people";
import type { Counted } from "./rows";
import type { GameRow } from "./slate";

type LiveLine = components["schemas"]["LivePlayerItem"];
type GameLine = components["schemas"]["GameLine"];

export interface BoxLine {
  id: number;
  name: string;
  line: Counted;
  onCourt: boolean;
}

/**
 * A side's players with what they did. While the game is on the newest lines are the pushed ones (`live`), which don't say
 * the team: that is on the game's own lines, or else his team this season. Who is on the court comes first, then the most points.
 */
export function boxOf(game: GameRow, side: 0 | 1, live: readonly LiveLine[], lines: readonly GameLine[], people: People): BoxLine[] {
  const abbrev = side ? game.home : game.away;
  const team = new Map(lines.map((l) => [l.player_id, l.team]));
  const pushed = game.state === "live" ? live.filter((l) => l.game_id === game.id) : [];
  const on = new Map(pushed.map((l) => [l.player_id, l.on_court]));
  return (pushed.length ? pushed : lines)
    .filter((l) => (team.get(l.player_id) ?? people.byId.get(l.player_id)?.team) === abbrev)
    .map((l) => ({ id: l.player_id, name: l.player_name, line: l, onCourt: on.get(l.player_id) ?? false }))
    .sort((a, b) => Number(b.onCourt) - Number(a.onCourt) || b.line.fpts - a.line.fpts || b.line.min - a.line.min);
}

/** A side's players before the tip, those who play the most of it: whoever is out comes after them. */
export function toCome(people: People, abbrev: string, most: number = 10): { play: SeasonPlayer[]; out: SeasonPlayer[] } {
  const all = (people.ofTeam.get(abbrev) ?? []).filter((p) => p.gp > 0);
  const isOut = (p: SeasonPlayer) => hurtOf(p.injury_status)?.out === true;
  return { play: all.filter((p) => !isOut(p)).slice(0, most), out: all.filter(isOut).slice(0, 6) };
}

/** Who of a side is missing tonight's game: out, and without a line in it. */
export const missing = (people: People, abbrev: string, played: ReadonlySet<number>): SeasonPlayer[] => toCome(people, abbrev).out.filter((p) => !played.has(p.nba_player_id));

export interface Basket {
  key: number;
  side: 0 | 1;
  id: number;
  name: PrintedName;
  /** "Three, assist Castle", "2 free throws". */
  say: string;
  /** "Q3 6:40". */
  clock: string;
  score: readonly [number, number];
}

const WORDS = [["alley-oop", "Alley-oop"], ["dunk", "Dunk"], ["layup", "Layup"], ["three", "Three"], ["hook", "Hook shot"], ["jumper", "Jumper"], ["fadeaway", "Jumper"], ["shot", "Jumper"]] as const;
const family = (name: string) => name.replace(/^\S+\.\s+/, "");
const assist = (note: string | null) => /(?:^|, )([^,]+) assist$/.exec(note ?? "")?.[1];

/** The plays that put points on the board, the newest first. The free throws of one trip are one line. `names`: as the page has them, for two of one family name. */
export function basketsOf(plays: readonly GamePlay[], away: string, names?: ReadonlyMap<number, PrintedName>): Basket[] {
  const out: (Basket & { free: number })[] = [];
  for (const p of plays) {
    if (p.points <= 0 || p.player_id == null || !p.player) continue;
    const clock = `${periodName(p.period)} ${clockText(p.clock)}`;
    const free = p.kind === "freethrow" ? 1 : 0;
    const last = out[out.length - 1];
    const score = [p.away_score, p.home_score] as const;
    if (free && last?.free && last.clock === clock && last.id === p.player_id) {
      out[out.length - 1] = { ...last, key: p.play_id, free: last.free + 1, score, say: `${last.free + 1} free throws` };
      continue;
    }
    const by = assist(p.note);
    const what = free ? "Free throw" : (WORDS.find(([k]) => p.words.includes(k))?.[1] ?? "Basket");
    out.push({ key: p.play_id, side: p.team === away ? 0 : 1, id: p.player_id, name: names?.get(p.player_id) ?? printedName(p.player), say: by ? `${what}, assist ${family(by)}` : what, clock, score, free });
  }
  return out.reverse().map(({ free: _, ...b }) => b);
}
