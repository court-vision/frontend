import type { Sport, SportKey, SportWords } from "@cv/core/lib/sports/base";
import { MLB } from "@cv/core/lib/sports/mlb";
import { NBA } from "@cv/core/lib/sports/nba";
import { NFL } from "@cv/core/lib/sports/nfl";

export type { BoxScore, Coverage, PlayerKind, Sport, SportKey, SportWords, StatColumn } from "@cv/core/lib/sports/base";

export const SPORTS: Readonly<Record<SportKey, Sport>> = { nba: NBA, nfl: NFL, mlb: MLB };

/**
 * The sports users see. One that isn't here is in the code and nowhere on screen: no team of it can be added,
 * a saved one is left out of every list, its demo opens basketball's, and nothing names it. Turning a sport on
 * is adding it here. To look at one before then, run the site with NEXT_PUBLIC_OPEN_SPORTS=mlb.
 */
const OPEN: readonly SportKey[] = ["nba"];

/** The open sports in the order of `SPORTS`, with those `also` names ("nfl,mlb"). */
export function openSports(also: string | undefined): Sport[] {
  const keys = new Set<string>([...OPEN, ...(also ?? "").split(",").map((key) => key.trim())]);
  return Object.values(SPORTS).filter((sport) => keys.has(sport.key));
}

export const OPEN_SPORTS: readonly Sport[] = openSports(process.env.NEXT_PUBLIC_OPEN_SPORTS);

/** Those a draft room can be opened for. */
export const DRAFT_SPORTS: readonly Sport[] = OPEN_SPORTS.filter((sport) => sport.does.draft);

/** What a new room with no league behind it starts on: the sport of the team somebody is on, where it has draft rooms. */
export const draftSportOf = (team: { sport: SportKey } | undefined): SportKey => (DRAFT_SPORTS.find((sport) => sport.key === team?.sport) ?? SPORTS.nba).key;

/** Whether users see the sport a league is of. One this build has never heard of is not open. */
export const isOpen = (key: string | null | undefined): boolean => !key || OPEN_SPORTS.some((sport) => sport.key === key);

/** A league's sport by the word on it. What says none was saved before there were two: basketball. */
export const sportOf = (key: string | null | undefined): Sport => (key != null && Object.hasOwn(SPORTS, key) ? SPORTS[key as SportKey] : NBA);

/** The sport's league, for what stands for a team among others ("NFL"). Basketball, which most teams are, goes without saying. */
export function leagueTag(key: string | null | undefined): string | null {
  const sport = sportOf(key);
  return sport === NBA ? null : sport.league;
}

/** "basketball", or "basketball or football": every sport a team can be of. */
export const SPORT_NAMES = OPEN_SPORTS.map((s) => s.name.toLowerCase()).join(" or ");

/** What a desk says of a team whose sport it doesn't do: "The Team desk does basketball for now. Football comes later." */
export const notYet = (who: string, sport: Sport): string => `${who} does basketball for now. ${sport.name} comes later.`;

/** Words that are true of a day and of a week of games, for a line that sums teams of more than one sport. */
const EITHER: SportWords = {
  ...NBA.words,
  now: "Now",
  during: "just now",
  day: "Now",
  tag: "NOW",
  start: "start",
  starts: "starts",
  started: "started",
  toStart: "to start",
};

/** The words for what sums several teams: their sport's own while they share one. */
export function wordsOf(keys: Iterable<string | null | undefined>): SportWords {
  const sports = new Set([...keys].map(sportOf));
  return sports.size > 1 ? EITHER : ([...sports][0] ?? NBA).words;
}
