/** Everybody in the league as Scout names them: by id, by team, and which are yours. */
import { listNames, type PrintedName } from "@cv/core/lib/names";
import { fmtStat } from "@cv/core/lib/scout";
import type { components } from "@cv/core/types/generated/api";
import type { TeamsOverviewData } from "@cv/core/types/team-overview";

export type SeasonPlayer = components["schemas"]["SeasonPlayer"];

export interface People {
  byId: ReadonlyMap<number, SeasonPlayer>;
  /** Best first. */
  ofTeam: ReadonlyMap<string, readonly SeasonPlayer[]>;
}

export function peopleOf(players: readonly SeasonPlayer[]): People {
  const ofTeam = new Map<string, SeasonPlayer[]>();
  for (const p of players) if (p.team) ofTeam.set(p.team, [...(ofTeam.get(p.team) ?? []), p]);
  return { byId: new Map(players.map((p) => [p.nba_player_id, p])), ofTeam };
}

/** The players of one of your teams, those on its bench and its IR included. */
export function yoursOf(overview: TeamsOverviewData | null | undefined, picked: number | null): ReadonlySet<number> {
  const teams = (overview?.teams ?? []).filter((t) => t.sport === "nba");
  const tonight = (teams.find((t) => t.team_id === picked) ?? teams[0])?.tonight;
  return new Set([...(tonight?.seats ?? []), ...(tonight?.bench ?? []), ...(tonight?.ir ?? [])].flatMap((s) => (s.nba_player_id == null ? [] : [s.nba_player_id])));
}

/** "F-C" is an F: the first of his positions, for a chip as wide as a lineup slot's. */
export const spotOf = (position: string | null | undefined): string => position?.split(/[-/]/)[0]?.toUpperCase() || "–";

/** Their names, told apart within this list. */
export function namesOf(people: readonly { id: number; name: string }[]): ReadonlyMap<number, PrintedName> {
  const names = listNames(people.map((p) => p.name));
  return new Map(people.map((p, i) => [p.id, names[i]!]));
}

export interface Hurt {
  /** "Out", "Questionable". */
  word: string;
  /** He won't play. */
  out: boolean;
}

/** What is said of a player who is or may be missing; null for a healthy one. */
export function hurtOf(status: string | null | undefined): Hurt | null {
  const raw = (status ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (!raw || raw === "ACTIVE" || raw === "HEALTHY" || raw === "AVAILABLE") return null;
  if (raw.startsWith("OUT")) return { word: "Out", out: true };
  if (raw.includes("SUSP")) return { word: "Suspended", out: true };
  if (raw === "DTD" || raw === "DAY_TO_DAY") return { word: "Day to day", out: false };
  return { word: raw.charAt(0) + raw.slice(1).toLowerCase().replaceAll("_", " "), out: false };
}

/** 1 → "1st", 22 → "22nd". */
export function nth(n: number): string {
  const tens = n % 100;
  return `${n}${tens > 10 && tens < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

/** "+4", "−3", a word for no change, and a dash where it isn't known. */
export const signedOr = (n: number | null | undefined, digits: 0 | 1 = 0, same = "Same"): string => {
  if (n == null) return "–";
  if (Math.abs(n) < (digits ? 0.05 : 0.5)) return same;
  return `${n > 0 ? "+" : "−"}${fmtStat(Math.abs(n), digits)}`;
};
