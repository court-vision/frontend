/**
 * How often a player is expected to play, in a sport whose players take turns: a pitcher starts one game in five, a
 * hitter rests now and then. The server sends it beside what one of his turns is worth, and it is said here in the
 * same words on every screen.
 */
import type { FreeAgentTurns } from "typestry/features";

/** What he is counted in: starts, when he starts all but every game he is expected to play. One who relieves too is
 * counted in games, as his chances and his worth are. */
export const turnOf = ({ games, starts }: FreeAgentTurns): "start" | "game" => (starts > games * 0.9 ? "start" : "game");

/** "1.4 starts", "1 start", "4.6 games". */
export function turnsSay(turns: FreeAgentTurns): string {
  const turn = turnOf(turns);
  const n = Math.round((turn === "start" ? turns.starts : turns.games) * 10) / 10;
  return `${n} ${turn}${n === 1 ? "" : "s"}`;
}

/** His chance of one on a day: "62% to start", "93% to play". */
export const chanceSay = (turns: FreeAgentTurns, day: number): string =>
  `${Math.round((turns.days[day] ?? 0) * 100)}% to ${turnOf(turns) === "start" ? "start" : "play"}`;

/** The same with the day's name, "Sat: 62% to start". None on a day that isn't his, or where players don't take turns. */
export const daySay = (turns: FreeAgentTurns | null | undefined, day: number, dow: string): string | undefined =>
  turns?.days[day] ? `${dow}: ${chanceSay(turns, day)}` : undefined;

/** Whether he may play on a day his team does: a starter surely rests on most of them. */
export const mayPlay = (turns: FreeAgentTurns | null | undefined, day: number): boolean => turns == null || (turns.days[day] ?? 0) > 0;

/** A day he likelier sits out: the second of the two his next start may fall on. */
export const unlikely = (turns: FreeAgentTurns | null | undefined, day: number): boolean => turns != null && (turns.days[day] ?? 0) < 0.5;
