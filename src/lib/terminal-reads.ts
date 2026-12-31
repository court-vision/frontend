/**
 * Where the terminal's team commands are asked. The shell says what it wants (`{teamId, what, query}`,
 * the `terminal` call of features/terminal/src/shell/mod.rs) and the server lays the answer out; this
 * only picks the route: a team's, everyone's (no team), or in the demo the sample week's.
 */
import type { SampleSent } from "@cv/core/types/week-desk";
import {
  getTerminalFreeAgents,
  getTerminalGames,
  getTerminalLog,
  getTerminalMatchup,
  getTerminalNews,
  getTerminalPickups,
  getTerminalPublicGames,
  getTerminalPublicNews,
  getTerminalRoster,
  getTerminalToday,
  getTerminalWhereis,
  postSampleTerminalRead,
} from "@cv/core/lib/generated/calls";
import type { GetTokenFn } from "@cv/core/lib/http";

/** Every command the shell may ask for of a team, and the ones that need none. */
const READS = {
  today: getTerminalToday,
  matchup: getTerminalMatchup,
  fa: getTerminalFreeAgents,
  roster: getTerminalRoster,
  games: getTerminalGames,
  pickups: getTerminalPickups,
  news: getTerminalNews,
  log: getTerminalLog,
  whereis: getTerminalWhereis,
};
const PUBLIC_READS = { games: getTerminalPublicGames, news: getTerminalPublicNews };
type Read = keyof typeof READS;

/** What a made-up team in no league of ESPN's can't answer. */
const DEMO_HAS_NONE = {
  log: "the demo's team has no history: git log lists the moves made on a team of yours",
  whereis: "the demo's team is in no league: whereis reads who has a player in yours",
};

/** What the shell asked with goes as it is: the server says what a read doesn't take. */
type Query = Record<string, unknown>;
type Asked =
  | { from: "api"; teamId: number; what: Read; query: Query }
  | { from: "api"; teamId: null; what: keyof typeof PUBLIC_READS; query: Query }
  | { from: "sample"; what: Exclude<Read, "news" | keyof typeof DEMO_HAS_NONE>; query: Query };
export type TerminalAsk = Asked | { refused: string };

export function terminalAsk(args: Record<string, unknown>, zone: string, demo: boolean): TerminalAsk {
  const what = (Object.keys(READS) as Read[]).find((r) => r === args.what);
  if (!what) return { refused: `the app doesn't answer ${String(args.what)}` };
  const teamId = typeof args.teamId === "number" ? args.teamId : null;
  const given = Object.entries((args.query as Record<string, unknown> | null) ?? {}).filter(([, v]) => v != null);
  const asked = { ...Object.fromEntries(given), tz: zone };
  // The demo's team is made up, so no news is about it; a player's news and the league's are real.
  if (demo && what !== "news") {
    if (what === "log" || what === "whereis") return { refused: DEMO_HAS_NONE[what] };
    return { from: "sample", what, query: asked };
  }
  if (demo && teamId != null) return { refused: "the demo's team has no news: news <player>, or news --league" };
  const query = Object.fromEntries(Object.entries(asked).map(([k, v]) => [k, String(v)]));
  if (teamId != null) return { from: "api", teamId, what, query };
  if (what !== "games" && what !== "news") return { refused: `${what} needs a team` };
  return { from: "api", teamId, what, query };
}

/** Reads it, laid out by the server for the shell (its types are the shell's own). `sent`: what the demo has sent. */
export async function readTerminal(asked: Asked, getToken: GetTokenFn, sent: SampleSent[]): Promise<unknown> {
  const { from, what, query } = asked;
  if (from === "sample") return postSampleTerminalRead({ path: { what }, body: { ...query, sent } });
  if (asked.teamId == null) {
    const read: (of: { query: Query }) => Promise<unknown> = PUBLIC_READS[asked.what];
    return read({ query });
  }
  const read: (of: { getToken: GetTokenFn; path: { team_id: number }; query: Query }) => Promise<unknown> = READS[what];
  return read({ getToken, path: { team_id: asked.teamId }, query });
}
