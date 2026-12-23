/**
 * Where the terminal's team commands are asked. The shell says what it wants (`{teamId, what, query}`,
 * the `terminal` call of features/terminal/src/shell/mod.rs) and the server lays the answer out; this
 * only picks the route: a team's, everyone's (no team), or in the demo the sample week's.
 */

/** Every command the shell may ask for: each is a path of the API's, so nothing else goes in one. */
const READS = ["today", "matchup", "fa", "roster", "games", "pickups", "news", "log", "whereis"] as const;
type Read = (typeof READS)[number];

/** What a made-up team in no league of ESPN's can't answer. */
const DEMO_HAS_NONE = {
  log: "the demo's team has no history: git log lists the moves made on a team of yours",
  whereis: "the demo's team is in no league: whereis reads who has a player in yours",
};

export type TerminalAsk =
  | { from: "api"; teamId: number | null; what: Read; query: Record<string, string> }
  | { from: "sample"; what: Read; query: Record<string, unknown> }
  | { refused: string };

export function terminalAsk(args: Record<string, unknown>, zone: string, demo: boolean): TerminalAsk {
  const what = READS.find((r) => r === args.what);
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
  if (teamId == null && what !== "games" && what !== "news") return { refused: `${what} needs a team` };
  const query = Object.fromEntries(Object.entries(asked).map(([k, v]) => [k, String(v)]));
  return { from: "api", teamId, what, query };
}
