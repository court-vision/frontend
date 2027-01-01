/** The teams ESPN lists on an account, as the app's "Add a team" shows them: what is ticked, and what is said. */
import { accountTeamAction, accountTeamKey, espnSeasonId, seasonLabel, sortAccountTeams } from "@cv/core/lib/account";
import { GUEST_LEAGUE_PRIVATE, PROVIDER_AUTH_EXPIRED, toApiError, userMessage } from "@cv/core/lib/api-error";
import type { EspnAccountTeam } from "@cv/core/types/connections";

export interface FoundTeam {
  key: string;
  team: EspnAccountTeam;
  /** The league's format in a chip's letters. */
  format: string | null;
  sub: string;
  /** Court Vision has it already. */
  here: boolean;
  /** Ticked before anybody touches it: a team of the season under way. */
  wanted: boolean;
}

/** ESPN's name for a format ("H2H_POINTS"), in a chip. */
export function formatChip(raw: string | null | undefined): string | null {
  const name = (raw ?? "").toUpperCase();
  return name.includes("CATEGOR") ? "CAT" : name.includes("ROTO") ? "ROTO" : name.includes("POINTS") ? "PTS" : null;
}

/** The ones to add first, the ones that are here after them, and last the teams of an earlier season that aren't here. */
export function foundTeams(teams: readonly EspnAccountTeam[], seasonKey: string): FoundTeam[] {
  const rows = sortAccountTeams(teams).map((team): FoundTeam => {
    const [here, moves] = [accountTeamAction(team) === "tracked", accountTeamAction(team) === "rollover"];
    const now = team.season >= espnSeasonId(seasonKey, team.sport);
    const league = team.league_name ?? `League ${team.league_id}`;
    const more = moves ? "moves on from last season" : !now ? seasonLabel("espn", team.season, team.sport) : !here && team.league_size ? `${team.league_size} teams` : null;
    return { key: `${accountTeamKey(team)}:${team.season}`, team, format: formatChip(team.scoring_type), sub: [league, more].filter(Boolean).join(", "), here, wanted: now && !here };
  });
  const place = (t: FoundTeam) => (t.wanted ? 0 : t.here ? 1 : 2);
  return rows.sort((a, b) => place(a) - place(b));
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const counted = (n: number): string => WORDS[n] ?? String(n);

/** What stands over them. */
export function foundSay(rows: readonly FoundTeam[]): { title: string; sub: string } {
  const here = rows.filter((r) => r.here).length;
  return {
    title: `${counted(rows.length)} ${rows.length === 1 ? "team" : "teams"} on ESPN`,
    sub: here === 0 ? "Tick the ones you want here" : here === rows.length ? (here === 1 ? "It is here already" : "All of them are here already") : `${counted(here)} ${here === 1 ? "is" : "are"} here already`,
  };
}

/** Why an ESPN sign-in made on ESPN's own page wasn't taken. The server's words are for somebody who pasted it. */
export function signInRefused(error: unknown): { say: string; again: boolean } {
  const { code } = toApiError(error);
  const refused = code === PROVIDER_AUTH_EXPIRED || code === "ESPN_ACCOUNT_NOT_FOUND";
  return { say: refused ? "ESPN didn't accept that sign-in. Sign in once more." : userMessage(error, "ESPN did not answer. Try again in a minute."), again: refused };
}

/** Why a league couldn't be opened by its number. `signIn`: signing in to ESPN is the way to it. */
export function leagueRefused(error: unknown): { say: string; signIn: boolean } {
  if (toApiError(error).code === GUEST_LEAGUE_PRIVATE) return { say: "ESPN shows this league only to its members. Sign in to ESPN and its teams are listed for you.", signIn: true };
  return { say: userMessage(error, "That league couldn't be opened."), signIn: false };
}
