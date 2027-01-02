/**
 * What the app's search finds for what is typed: its own commands, players and NBA teams, in one list with the best
 * first. Players are matched on the phone, so they are there with the letter; the server's list adds those who haven't
 * played this season. Pure.
 */
import { scoreCommands, type PaletteEntry } from "@cv/core/lib/palette";
import { NBA_TEAM_BY_ABBREV, type NBATeamInfo } from "@cv/core/lib/nbaTeams";
import { fold, matchTeams } from "@cv/core/lib/scout";
import type { SeasonPlayer } from "@cv/core/desks/scout/people";

export interface FoundPlayer {
  id: number;
  name: string;
  team: string | null;
  position: string | null;
  /** His line this season; null for one who hasn't played in it. */
  season: SeasonPlayer | null;
}

export type Found<C extends PaletteEntry> =
  | { kind: "command"; command: C }
  | { kind: "player"; player: FoundPlayer }
  | { kind: "team"; team: NBATeamInfo };

/** What is asked of the server's list, and the least that a player or a team is looked for by. */
export const LEAST = 2;
const [PLAYERS, TEAMS] = [6, 4];

/** What goes first. Among equals: as each list has them. */
const RANK = { named: 0, abbrev: 1, player: 2, team: 3, command: 4, inside: 5 } as const;

/** Names that people go by and that no word of their own starts with. */
const NICKNAMES: Record<string, string> = { wemby: "victor wembanyama", joker: "nikola jokic", dame: "damian lillard", bron: "lebron james" };

/** "Shai Gilgeous-Alexander" → shai, gilgeous, alexander; "C.J. McCollum" → cj, mccollum. */
const wordsOf = (s: string): string[] => fold(s).replace(/[.'’]/g, "").split(/[\s-]+/).filter(Boolean);

/** How well a name answers what was typed, lower is better: 0 by whole words, 1 by their starts, 2 somewhere inside it; null for not at all. */
export function nameScore(q: string, name: string): 0 | 1 | 2 | null {
  const typed = wordsOf(q);
  if (!typed.length) return null;
  const words = wordsOf(name);
  if (typed.every((t) => words.includes(t))) return 0;
  if (typed.every((t) => words.some((w) => w.startsWith(t)))) return 1;
  const all = typed.join(" ");
  // "SGA", "KD"
  if (all.length > 1 && all === words.map((w) => w[0]).join("")) return 1;
  if (all.length > 2 && Object.entries(NICKNAMES).some(([nick, of]) => nick.startsWith(all) && of === words.join(" "))) return 1;
  return all.length > 2 && words.join(" ").includes(all) ? 2 : null;
}

interface Listed {
  id: number;
  name: string;
  team: string | null;
  position: string | null;
}

/** The players a name keeps, the best season first among those it fits as well. */
export function findPlayers(q: string, season: Iterable<SeasonPlayer>, listed: readonly Listed[]): { player: FoundPlayer; inside: boolean }[] {
  if (fold(q).length < LEAST) return [];
  const all = new Map<number, FoundPlayer>();
  for (const p of season) all.set(p.nba_player_id, { id: p.nba_player_id, name: p.name, team: p.team, position: p.position, season: p });
  for (const { id, name, team, position } of listed) if (!all.has(id)) all.set(id, { id, name, team, position, season: null });
  const worth = (p: FoundPlayer) => p.season?.fpts ?? -1;
  return [...all.values()]
    .flatMap((player) => {
      const score = nameScore(q, player.name);
      return score == null ? [] : [{ player, score }];
    })
    .sort((a, b) => a.score - b.score || worth(b.player) - worth(a.player) || a.player.name.localeCompare(b.player.name))
    .slice(0, PLAYERS)
    .map(({ player, score }) => ({ player, inside: score === 2 }));
}

/** Everything that is found, in the order it is shown. Nothing typed finds nothing. */
export function find<C extends PaletteEntry>(q: string, { commands, season, listed }: { commands: readonly C[]; season: Iterable<SeasonPlayer>; listed: readonly Listed[] }): Found<C>[] {
  if (!q.trim()) return [];
  const abbrev = NBA_TEAM_BY_ABBREV[q.trim().toUpperCase()]?.abbrev;
  const found: { rank: number; of: Found<C> }[] = [
    ...scoreCommands(q, commands).map(({ entry, score }) => ({ rank: score === 0 ? RANK.named : RANK.command, of: { kind: "command" as const, command: entry } })),
    ...findPlayers(q, season, listed).map(({ player, inside }) => ({ rank: inside ? RANK.inside : RANK.player, of: { kind: "player" as const, player } })),
    ...matchTeams(q, TEAMS).map((team) => ({ rank: team.abbrev === abbrev ? RANK.abbrev : RANK.team, of: { kind: "team" as const, team } })),
  ];
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.of);
}
