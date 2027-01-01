import type { SportKey } from "@cv/core/lib/sports/base";

/**
 * The desks: full-screen workspaces that share one frame. Each owns one
 * subject end to end — Home every team you have at a glance, Week your team's matchup week, Draft a draft room, Scout
 * one player, NBA team or night of games, Team your team against the league's other rosters,
 * AI a conversation with the agent,
 * Developer the API and the data behind the app, Account your teams and
 * alerts — and anything about that
 * subject is a pane, mode or overlay inside it rather than a page of its own.
 */
export const HOME_DESK = "/home";
export const WEEK_DESK = "/week";
export const DRAFT_DESK = "/draft";
export const SCOUT_DESK = "/scout";
export const TEAM_DESK = "/team";
export const AI_DESK = "/ai";
export const DEVELOPER_DESK = "/developer";
export const ACCOUNT_DESK = "/account";

/** A player's sheet on the Scout desk, by his NBA id (`nba.players.id`). */
export const scoutPlayerHref = (nbaId: number) => `${SCOUT_DESK}?p=${nbaId}`;

/**
 * The desks a tab is shown for: where fantasy work happens, the Scout, and the agent.
 * `note` and `keywords` are how the command palette (⌘K) lists and finds each.
 */
export const DESKS = [
  { id: "home", label: "Home", href: HOME_DESK, key: "0", note: "Every team you have, at a glance", keywords: ["teams", "all", "hub", "overview", "needs", "glance", "board"] },
  { id: "week", label: "Week", href: WEEK_DESK, key: "1", note: "Your team's matchup week", keywords: ["matchup", "lineup", "roster", "streamers", "market", "moves"] },
  { id: "draft", label: "Draft", href: DRAFT_DESK, key: "2", note: "A draft room, live or mock", keywords: ["draft", "room", "board", "mock", "lab", "picks"] },
  { id: "scout", label: "Scout", href: SCOUT_DESK, key: "3", note: "One player, NBA team or night of games", keywords: ["players", "rankings", "standings", "tonight", "terminal"] },
  { id: "team", label: "Team", href: TEAM_DESK, key: "5", note: "Your team against the league's rosters", keywords: ["team", "analysis", "league", "benchmark", "tiers", "playoff odds", "projections", "streaming line", "depth"] },
  { id: "ai", label: "AI", href: AI_DESK, key: "4", note: "Ask Dime about your team", keywords: ["ai", "dime", "assistant", "chat", "ask", "agent", "question"] },
] as const;

/** The Developer desk sits behind an icon at the bar's far end, not among the tabs. */
export const DEVELOPER = {
  id: "developer",
  label: "Developer",
  href: DEVELOPER_DESK,
  note: "The API, keys, the query builder and the CLI docs",
  keywords: ["api", "keys", "sql", "query", "playground", "reference", "dev", "docs", "cli", "cv", "command line", "commands"],
} as const;

/** The Account desk sits behind your avatar, last on the bar. */
export const ACCOUNT = {
  id: "account",
  label: "Account",
  href: ACCOUNT_DESK,
  note: "Your teams, the accounts they read through, alerts",
  keywords: ["teams", "connections", "espn", "yahoo", "alerts", "notifications", "automation", "auto-lineup", "settings", "profile", "me"],
} as const;

export const ALL_DESKS = [...DESKS, DEVELOPER, ACCOUNT] as const;

export type DeskId = (typeof ALL_DESKS)[number]["id"];

/** The desk a path belongs to, whatever is under it (`/draft/12/recap` is the Draft desk's). */
export function deskOf(pathname: string | null | undefined): DeskId | undefined {
  if (!pathname) return undefined;
  return ALL_DESKS.find((d) => pathname === d.href || pathname.startsWith(`${d.href}/`))?.id;
}

export function isDeskPath(pathname: string | null | undefined): boolean {
  return deskOf(pathname) !== undefined;
}

/**
 * A desk demo's URL, which runs on sample data in the browser and so opens
 * signed out. Only these: a desk's own page with `?demo` (`/week?demo`, `/team?demo`,
 * `/draft?demo`, `/account?demo`) and the Draft desk's demo rooms
 * (`/draft/demo-3`, `/draft/demo-3/recap`). `?demo` anywhere else, a live room
 * included, leaves that route's sign-in as it is.
 */
export function isDeskDemo(pathname: string, search: URLSearchParams): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (search.has("demo") && ALL_DESKS.some((d) => d.href === path)) return true;
  return path.startsWith(`${DRAFT_DESK}/`) && /^demo-\d+(\/recap)?$/.test(path.slice(DRAFT_DESK.length + 1));
}

/**
 * A desk's address, on the sample data when `demo` says so. The demo keeps the sport it was opened on
 * (`?demo=nfl`); plain `?demo` is basketball's.
 */
export function deskHref(href: string, demo: boolean | SportKey | null | undefined): string {
  if (!demo) return href;
  return `${href}${href.includes("?") ? "&" : "?"}demo${demo === true || demo === "nba" ? "" : `=${demo}`}`;
}

/**
 * Query flags a desk page reads by presence alone: `?demo` (every desk),
 * `?add` (Account opens the add-team flow) and `?market` (Week opens the
 * market on its default list).
 */
export const DESK_FLAGS = ["demo", "add", "market"] as const;

/**
 * The query with every bare flag given a value (`?demo` → `?demo=1`), or null
 * when none is bare. Vercel drops a query parameter with no value before the
 * page renders (the proxy still sees it), so the proxy rewrites with this.
 */
export function withFlagValues(search: URLSearchParams): URLSearchParams | null {
  const bare = DESK_FLAGS.filter((f) => search.has(f) && search.getAll(f).every((v) => v === ""));
  if (bare.length === 0) return null;
  const out = new URLSearchParams(search);
  for (const f of bare) out.set(f, "1");
  return out;
}
