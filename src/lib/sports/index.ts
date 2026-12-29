import type { SportKey } from "@/lib/generated/sports";
import type { Sport, SportWords } from "./base";
import { NBA } from "./nba";
import { NFL } from "./nfl";

export type { SportKey } from "@/lib/generated/sports";
export type { BoxScore, Coverage, Sport, SportWords, StatColumn } from "./base";

export const SPORTS: Readonly<Record<SportKey, Sport>> = { nba: NBA, nfl: NFL };

export const SPORT_KEYS = Object.keys(SPORTS) as SportKey[];

/** A league's sport by the word on it. What says none was saved before there were two: basketball. */
export const sportOf = (key: string | null | undefined): Sport => (key != null && Object.hasOwn(SPORTS, key) ? SPORTS[key as SportKey] : NBA);

/** The sport's league, for what stands for a team among others ("NFL"). Basketball, which most teams are, goes without saying. */
export function leagueTag(key: string | null | undefined): string | null {
  const sport = sportOf(key);
  return sport === NBA ? null : sport.league;
}

/** "basketball or football": every sport a team can be of. */
export const SPORT_NAMES = Object.values(SPORTS)
  .map((s) => s.name.toLowerCase())
  .join(" or ");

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
