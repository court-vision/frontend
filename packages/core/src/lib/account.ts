/**
 * The Account desk's pure model: what the URL points at, how a team and a
 * connection are described in a line, what is wrong and where to go to fix
 * it, and the steps of adding a team. No React, no fetching, so every rule
 * here is unit-tested on its own.
 */
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { components } from "@cv/core/types/generated/api";
import type { NotificationPreference, NotificationTeamPreference, NotificationTeamPreferenceRequest } from "@cv/core/types/notifications";
import { alertWay, cleanPicks, ownAlert, ownWaysLine, rowRuns, type AlertRowInfo } from "@cv/core/lib/alert-channels";
import type { FantasyProvider, LeagueInfoRequest, LeagueSummary, TeamResponseData } from "@cv/core/types/team";
import { formatRelativeTime } from "@cv/core/lib/relative-time";
import { leagueTag, sportOf } from "@cv/core/lib/sports";

export type Capabilities = components["schemas"]["ProviderCapabilitiesResp"];

// ---------------------------------------------------------------------------
// Focus: what the desk shows, and the URL that says so
// ---------------------------------------------------------------------------

export type AccountFocus =
  | { kind: "overview" }
  | { kind: "team"; id: number }
  | { kind: "connection"; id: number }
  | { kind: "alerts" }
  /** AI and automation, with `team` opened (the Week desk's autopilot mark, a team's page). */
  | { kind: "automation"; team?: number }
  | { kind: "account" };

export const OVERVIEW: AccountFocus = { kind: "overview" };

const ID = /^\d{1,9}$/;

/** `?t=<team>`, `?c=<connection>`, `?v=alerts|automation|account` (automation with `&team=<id>` opened); anything else is the overview. */
export function focusFromSearch(p: URLSearchParams): AccountFocus {
  const t = p.get("t");
  if (t && ID.test(t)) return { kind: "team", id: Number(t) };
  const c = p.get("c");
  if (c && ID.test(c)) return { kind: "connection", id: Number(c) };
  const v = p.get("v");
  if (v === "automation") {
    const team = p.get("team");
    return team && ID.test(team) ? { kind: v, team: Number(team) } : { kind: v };
  }
  if (v === "alerts" || v === "account") return { kind: v };
  return OVERVIEW;
}

/** The query that reopens `focus` (without the leading `?`); empty for the overview. */
export function focusToSearch(focus: AccountFocus): string {
  switch (focus.kind) {
    case "team":
      return `t=${focus.id}`;
    case "connection":
      return `c=${focus.id}`;
    case "automation":
      return focus.team != null ? `v=automation&team=${focus.team}` : "v=automation";
    case "alerts":
    case "account":
      return `v=${focus.kind}`;
    default:
      return "";
  }
}

export function focusKey(focus: AccountFocus): string {
  return focus.kind === "team" || focus.kind === "connection" ? `${focus.kind}:${focus.id}` : focus.kind;
}

export function sameFocus(a: AccountFocus, b: AccountFocus): boolean {
  return focusKey(a) === focusKey(b);
}

// ---------------------------------------------------------------------------
// Settings: notifications, and AI and automation
// ---------------------------------------------------------------------------

/** A setting a sheet edits, for the account or a team (how alerts go out by default is the account's alone). */
export type PrefField = Exclude<keyof NotificationPreference, "delivery">;

/**
 * The two kinds of setting, each on its own sheet. They share one stored
 * preference (the account's, and a team's own over it). Notifications has both
 * the account's settings and a team's own: how each kind of alert goes (the
 * table), how early before tip-off, and the address. AI and automation is set per
 * team only, so it writes only a team's own fields (since backend migration 0049 the
 * account's auto-lineup, Late scratches and Daily actions stay off, where a new team
 * starts). The tip-off alert and auto-lineup are one level on the server (off,
 * notify, act), and so is Late scratches': who does it is picked in AI and
 * automation, and whether you hear of what is due while nothing runs in
 * Notifications (lib/alert-channels.ts), which then writes these fields too.
 * A team without its own follows the account's.
 */
export const NOTIFICATION_FIELDS = ["alert_minutes_before", "email", "channels"] as const satisfies readonly PrefField[];

export const AUTOMATION_FIELDS = [
  "lineup_alerts_enabled",
  "auto_lineup_enabled",
  "late_scratch_level",
  "daily_actions_level",
] as const satisfies readonly PrefField[];

export type PrefFields = readonly PrefField[];

const PREF_FIELDS: PrefFields = [...new Set<PrefField>([...NOTIFICATION_FIELDS, ...AUTOMATION_FIELDS])];

/**
 * The team's own settings over the account's, field by field, as one complete set. Channels go kind
 * by kind: the team's pick for a kind over the account's.
 */
export function effectivePrefs(base: NotificationPreference, override: NotificationTeamPreference | null | undefined): NotificationPreference {
  if (!override?.has_override) return base;
  const out = { ...base } as Record<PrefField, unknown>;
  for (const f of PREF_FIELDS) out[f] = override[f] ?? base[f];
  out.channels = { ...cleanPicks(base.channels), ...cleanPicks(override.channels) };
  return out as unknown as NotificationPreference;
}

/** Whether the team holds its own value for any of `fields` (a channel pick counts; none is null). */
export function hasOwn(override: NotificationTeamPreference | null | undefined, fields: PrefFields): boolean {
  if (!override?.has_override) return false;
  return fields.some((f) => (f === "channels" ? Object.keys(cleanPicks(override.channels)).length > 0 : override[f] != null));
}

/**
 * A team whose own auto-lineup hangs on the account's lineup alert (rows from before migration 0049 took it
 * per team). While that alert is off nothing sets its lineup, and the alert coming on must not start it.
 */
export const fillsWithAccount = (override: NotificationTeamPreference): boolean =>
  override.has_override && override.auto_lineup_enabled === true && override.lineup_alerts_enabled == null;

/**
 * The write that hands a team's alerts back to the account: how they go, when and where to, and
 * whether one is asked for while its automation is off. Its automations stay. Null when nothing of its
 * own would be left, and the team's override can go altogether.
 */
export function alertsBack(base: NotificationPreference, override: NotificationTeamPreference | null | undefined): NotificationTeamPreferenceRequest | null {
  const inForce = effectivePrefs(base, override);
  const fields: PrefField[] = [...NOTIFICATION_FIELDS];
  if (!rowRuns("lineup", inForce)) fields.push("lineup_alerts_enabled", "auto_lineup_enabled");
  if (!rowRuns("late_scratch", inForce)) fields.push("late_scratch_level");
  const others = PREF_FIELDS.filter((f) => !fields.includes(f));
  return hasOwn(override, others) ? (Object.fromEntries(fields.map((f) => [f, null])) as NotificationTeamPreferenceRequest) : null;
}

/** Whether the team holds alerts of its own: a way, a time, an address, or one asked for unlike the account. */
export function ownAlerts(base: NotificationPreference, override: NotificationTeamPreference | null | undefined, rows: readonly AlertRowInfo[]): boolean {
  const inForce = effectivePrefs(base, override);
  return hasOwn(override, NOTIFICATION_FIELDS) || rows.some((r) => ownAlert(r.row, base, override, inForce));
}

/** How early the tip-off alert can be picked to go. */
export const EARLY_MINUTES: readonly number[] = [30, 60, 90, 120, 150];

/** How early the tip-off alert goes, in minutes, within what the pipeline honours. */
export function alertMinutes(prefs: Pick<NotificationPreference, "alert_minutes_before">): number {
  return Math.min(150, Math.max(15, prefs.alert_minutes_before));
}

/**
 * Whether Court Vision sets the lineup. It runs in the tip-off alert's pass,
 * at the alert's time, and the alert reports what it changed, so it needs the
 * tip-off alert on as well as its own switch.
 */
export function setsLineup(prefs: Pick<NotificationPreference, "lineup_alerts_enabled" | "auto_lineup_enabled">): boolean {
  return prefs.lineup_alerts_enabled && prefs.auto_lineup_enabled;
}

/** How many of the teams have the lineup set for them, each by its own settings over the account's. */
export function lineupTeams(base: NotificationPreference, overrides: readonly NotificationTeamPreference[], teamIds: readonly number[]): number {
  return teamIds.filter((id) => setsLineup(effectivePrefs(base, overrides.find((o) => o.team_id === id)))).length;
}

/**
 * A team's line on Notifications: "the account's settings" when it holds nothing of its own there,
 * else what it holds: its own alerts by way, its own timing, its own address.
 */
export function teamAlertsLine(
  base: NotificationPreference,
  override: NotificationTeamPreference | null | undefined,
  rows: readonly AlertRowInfo[]
): string {
  const inForce = effectivePrefs(base, override);
  const own = new Map(rows.filter((r) => ownAlert(r.row, base, override, inForce)).map((r) => [r.row, alertWay(r.row, inForce)]));
  const parts = ownWaysLine(own, rows);
  if (override?.has_override && override.alert_minutes_before != null) parts.push(`${alertMinutes(inForce)} min before`);
  if (override?.has_override && override.email) parts.push(`to ${override.email}`);
  return parts.length ? parts.join(" · ") : "the account's settings";
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

export function providerLabel(provider: FantasyProvider | null | undefined): string {
  return provider === "yahoo" ? "Yahoo" : "ESPN";
}

/**
 * Yahoo is off until Yahoo grants the developer access it is sitting on
 * (2026-10). The connect, the league picker and the reconnect stay built and
 * come back by flipping this; a Yahoo team already on the account still shows.
 */
export const YAHOO_ENABLED = false;

export const YAHOO_SOON = "Yahoo is coming. Yahoo is still reviewing Court Vision's developer access; Yahoo teams can be added once it lands.";

export function providerEnabled(provider: FantasyProvider): boolean {
  return provider === "yahoo" ? YAHOO_ENABLED : true;
}

/**
 * The season a provider's year means, as "2026–27". ESPN names a season by the
 * year it ends in (its `seasonId` 2027 is 2026–27); Yahoo by the year it
 * starts in (its `season` 2026 is the same one). Football's is one year to all.
 */
export function seasonLabel(provider: FantasyProvider | null | undefined, year: number | null | undefined, sport?: string | null): string | null {
  if (year == null || !Number.isFinite(year)) return null;
  if (!sportOf(sport).twoYearSeason) return String(year);
  const start = provider === "yahoo" ? year : year - 1;
  return `${start}–${String(start + 1).slice(-2)}`;
}

/** The compact format tag the team switcher shows: PTS, CATS, ROTO, or PTS with a question mark until the league is synced. */
export function formatTag(league: LeagueSummary | null | undefined): string {
  if (!league?.settings_synced) return "PTS?";
  switch (league.scoring_type) {
    case "categories":
      return "CATS";
    case "roto":
      return "ROTO";
    default:
      return "PTS";
  }
}

/** "H2H 9-cat", "H2H points", "Roto", or "Not synced"; with " · preview" when the view is overridden. */
export function formatLabel(league: LeagueSummary | null | undefined): string {
  if (!league) return "Not synced";
  if (!league.settings_synced) return "Points (not synced)";
  const suffix = league.scoring_preview ? " · preview" : "";
  switch (league.scoring_type) {
    case "categories": {
      const n = league.categories?.length ?? 0;
      return (n > 0 ? `H2H ${n}-cat` : "H2H categories") + suffix;
    }
    case "roto":
      return "Roto" + suffix;
    default:
      return "H2H points" + suffix;
  }
}

/** "ESPN · PTS", or "ESPN · NFL · PTS": the tag beside a team's name in the switcher. */
export function teamTag(team: TeamResponseData): string {
  return [providerLabel(team.league_info?.provider).toUpperCase(), leagueTag(team.league_info?.sport), formatTag(team.league)].filter(Boolean).join(" · ");
}

export function teamName(team: TeamResponseData): string {
  return team.league_info?.team_name?.trim() || `Team ${team.team_id}`;
}

/** A league's name, or "League <id>" when none was given (the backend stores "N/A" for none). */
export function leagueName(name: string | null | undefined, leagueId: number | null | undefined): string {
  const n = (name ?? "").trim();
  if (n && n.toUpperCase() !== "N/A") return n;
  return leagueId != null ? `League ${leagueId}` : "League";
}

/** "The Sunday Run · 2026–27 · ESPN", or "The Office · NFL 2026 · ESPN": the line under a team's name. */
export function teamLine(team: TeamResponseData): string {
  const info = team.league_info;
  const season = [leagueTag(info?.sport), seasonLabel(info?.provider, team.league?.season ?? info?.year, info?.sport)].filter(Boolean).join(" ");
  return [leagueName(team.league?.name ?? info?.league_name, info?.league_id), season, providerLabel(info?.provider)].filter(Boolean).join(" · ");
}

/** What stands for the alerts and the automations of a team whose sport has none yet, or null where they run. */
export function quietTeam(team: TeamResponseData): { automation: string; alerts: string } | null {
  const sport = sportOf(team.league_info?.sport);
  if (sport.does.automation) return null;
  const name = sport.name.toLowerCase();
  return { automation: `Nothing runs by itself on a ${name} team yet.`, alerts: `No alerts about a ${name} team yet.` };
}

export interface CapabilityRow {
  key: keyof Capabilities;
  label: string;
  on: boolean;
  /** Why it matters, in a few words. */
  note: string;
}

/** What this team's provider can do for it, in the order a manager cares. */
export function capabilityRows(caps: Capabilities | null | undefined): CapabilityRow[] {
  const c = caps ?? ({} as Partial<Capabilities>);
  const row = (key: keyof Capabilities, label: string, note: string): CapabilityRow => ({ key, label, on: !!c[key], note });
  return [
    row("lineup_read", "Read lineups", "Each day's lineup as the provider has it"),
    row("lineup_write", "Set lineups", "Moves sent from the Week desk"),
    row("transactions", "Adds and drops", "Pickups now, or scheduled for a later day"),
    row("daily_lineups", "Daily lineups", "A lineup per day, not per week"),
    row("live_totals", "Live totals", "The provider's own matchup score moves during games"),
    row("position_limits", "Position limits", "Per-position roster caps the provider enforces"),
    row("account_teams", "Account teams", "Every team on the account can be listed"),
    row("draft_import", "Draft import", "A finished draft can be pulled into the Draft desk"),
    row("draft_sync", "Draft sync", "A live draft follows along through the tap"),
    row("waiver_claims", "Waiver claims", "Claims on players still on waivers"),
    row("write_scope", "Write access granted", "The connection's grant allows writes"),
  ];
}

/** One line on what Court Vision can send: "Lineups, adds and drops", "Lineups only", or "Read only". */
export function writeSummary(caps: Capabilities | null | undefined): string {
  const lineups = !!caps?.lineup_write;
  const moves = !!caps?.transactions;
  if (lineups && moves) return "Lineups, adds and drops";
  if (lineups) return "Lineups only";
  if (moves) return "Adds and drops only";
  return "Read only";
}

// ---------------------------------------------------------------------------
// Describing a connection
// ---------------------------------------------------------------------------

export function connectionTitle(c: Pick<ProviderConnection, "provider" | "account_hint">): string {
  if (c.provider === "yahoo") return "Yahoo account";
  return c.account_hint ? `ESPN account ${c.account_hint}` : "ESPN account";
}

export type ConnectionTone = "ok" | "warn" | "muted";

export function connectionState(c: Pick<ProviderConnection, "status">): { label: string; tone: ConnectionTone } {
  switch (c.status) {
    case "ok":
      return { label: "Connected", tone: "ok" };
    case "expired":
      return { label: "Expired", tone: "warn" };
    default:
      return { label: "Not verified", tone: "muted" };
  }
}

/** The line under a connection: the provider's last verdict, or when it was saved. */
export function connectionLine(
  c: Pick<ProviderConnection, "provider" | "status" | "verified_at" | "auth_failed_at" | "updated_at">,
  nowMs: number
): string {
  const ago = (iso: string) => formatRelativeTime(Date.parse(iso), nowMs);
  if (c.status === "expired" && c.auth_failed_at) return `rejected by ${providerLabel(c.provider)} ${ago(c.auth_failed_at)}`;
  if (c.verified_at) return `checked ${ago(c.verified_at)}`;
  return `saved ${ago(c.updated_at)}`;
}

/** The connection a team's provider calls draw on, if one lists it. */
export function connectionForTeam(connections: readonly ProviderConnection[], teamId: number): ProviderConnection | null {
  return connections.find((c) => c.teams.some((t) => t.team_id === teamId)) ?? null;
}

export type Credentials =
  | { kind: "connection"; connection: ProviderConnection }
  /** Credentials saved on the team itself, before accounts existed. */
  | { kind: "inline" }
  | { kind: "none" };

export function teamCredentials(team: TeamResponseData, connections: readonly ProviderConnection[]): Credentials {
  const connection = connectionForTeam(connections, team.team_id);
  if (connection) return { kind: "connection", connection };
  const info = team.league_info;
  if (info?.has_espn_credentials || info?.has_yahoo_credentials) return { kind: "inline" };
  return { kind: "none" };
}

/** A usable connection for a provider: any that is not known to be expired, the verified ones first. */
export function usableConnections(connections: readonly ProviderConnection[], provider: FantasyProvider): ProviderConnection[] {
  return connections
    .filter((c) => c.provider === provider && c.status !== "expired")
    .sort((a, b) => (a.status === "ok" ? 0 : 1) - (b.status === "ok" ? 0 : 1));
}

// ---------------------------------------------------------------------------
// What is wrong, and where to fix it
// ---------------------------------------------------------------------------

export type IssueTarget = AccountFocus | { kind: "add" };

export interface Issue {
  id: string;
  text: string;
  /** The button's label. */
  action: string;
  target: IssueTarget;
  /** `warn` needs doing; `note` is worth knowing. */
  level: "warn" | "note";
}

export function issues(teams: readonly TeamResponseData[], connections: readonly ProviderConnection[], seasonKey?: string): Issue[] {
  const out: Issue[] = [];
  for (const c of connections) {
    if (c.status === "expired") {
      const n = c.teams.length;
      out.push({
        id: `connection-expired-${c.id}`,
        text: `${providerLabel(c.provider)} rejected the ${connectionTitle(c)}'s ${c.provider === "yahoo" ? "login" : "cookies"}${n ? `; ${n} ${n === 1 ? "team reads" : "teams read"} through it` : ""}.`,
        action: c.provider === "yahoo" ? "Reconnect" : "Update cookies",
        target: { kind: "connection", id: c.id },
        level: "warn",
      });
    }
  }
  for (const team of teams) {
    const name = teamName(team);
    const rollTo = seasonKey ? rolloverSeason(team, seasonKey) : null;
    if (rollTo != null) {
      const { year, sport } = team.league_info;
      out.push({
        id: `team-last-season-${team.team_id}`,
        text: `${name} is still on ESPN's ${seasonLabel("espn", year, sport)} season, so it shows last season's league. Roll it over to ${seasonLabel("espn", rollTo, sport)}.`,
        action: "Roll over",
        target: { kind: "team", id: team.team_id },
        level: "warn",
      });
    }
  }
  for (const team of teams) {
    const name = teamName(team);
    const creds = teamCredentials(team, connections);
    if (creds.kind === "none" && team.league_info?.provider !== "yahoo") {
      out.push({
        id: `team-no-credentials-${team.team_id}`,
        text: `${name} reads ESPN without cookies: fine for a public league, refused by a private one.`,
        action: "Link an account",
        target: { kind: "team", id: team.team_id },
        level: "note",
      });
    }
    if (!team.league?.settings_synced) {
      out.push({
        id: `team-unsynced-${team.team_id}`,
        text: `${name}'s league settings have not been read yet, so it is scored as a points league.`,
        action: "Sync",
        target: { kind: "team", id: team.team_id },
        level: "note",
      });
    }
  }
  for (const c of connections) {
    if (c.status === "unknown" && c.provider === "espn") {
      out.push({
        id: `connection-unverified-${c.id}`,
        text: `The ${connectionTitle(c)} has not been checked against a private league yet.`,
        action: "Check",
        target: { kind: "connection", id: c.id },
        level: "note",
      });
    }
  }
  if (teams.length === 0) {
    out.push({ id: "no-teams", text: "No teams yet. Add one and the Week desk fills in.", action: "Add a team", target: { kind: "add" }, level: "warn" });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Adding a team
// ---------------------------------------------------------------------------

export type AddStep =
  | "provider"
  | "espn-connect"
  | "espn-list"
  | "espn-manual"
  | "yahoo-connect"
  | "yahoo-league"
  | "yahoo-team";

/**
 * The team names ESPN's validation lists when the typed one is not in the
 * league ("Team 'X' not found in league 123; teams: A, B, C"), so they can
 * be offered as choices instead of an error.
 */
export function teamNamesFromMessage(message: string | null | undefined): string[] {
  const m = (message ?? "").match(/;\s*teams:\s*(.+)$/);
  if (!m) return [];
  return m[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** ESPN's season id for a season key: "2026-27" → 2027 (ESPN names a season by the year it ends in), and football's 2026. */
export function espnSeasonId(seasonKey: string, sport?: string | null): number {
  const start = parseInt(seasonKey.slice(0, 4), 10);
  return Number.isNaN(start) ? new Date().getFullYear() : start + (sportOf(sport).twoYearSeason ? 1 : 0);
}

/**
 * The ESPN season a team can roll over to: the one under way, when the team
 * is an ESPN team still saved for an earlier one (it reads last season's
 * league until it moves). Null when there is nothing to roll over.
 */
export function rolloverSeason(team: TeamResponseData, seasonKey: string): number | null {
  const info = team.league_info;
  if (info?.provider !== "espn" || info.year == null) return null;
  const current = espnSeasonId(seasonKey, info.sport);
  return info.year < current ? current : null;
}

/**
 * What a row in ESPN's list of the account's teams does: open the team that
 * tracks it, move last season's team to its season, or add it.
 */
export function accountTeamAction(t: EspnAccountTeam): "tracked" | "rollover" | "add" {
  if (t.tracked_team_id != null) return "tracked";
  return t.previous_season_team_id != null ? "rollover" : "add";
}

/** One of ESPN's teams on an account, told from the others: each sport numbers its leagues on its own. */
export const accountTeamKey = (t: EspnAccountTeam): string => `espn:${t.sport}:${t.league_id}:${t.espn_team_id}`;

/** What adding (or rolling over) a team off the account's list sends. */
export function accountTeamRequest(t: EspnAccountTeam, connectionId: number): LeagueInfoRequest {
  return {
    provider: "espn",
    sport: t.sport,
    league_id: t.league_id,
    team_name: t.team_name,
    league_name: t.league_name ?? undefined,
    year: t.season,
    espn_connection_id: connectionId,
  };
}

/** ESPN's format name ("H2H_POINTS", "H2H_CATEGORY", "ROTO") as the desk labels it. */
export function espnFormatLabel(raw: string | null | undefined): string | null {
  const name = (raw ?? "").toUpperCase();
  if (!name) return null;
  if (name.includes("CATEGOR")) return "H2H categories";
  if (name.includes("ROTO")) return "Roto";
  if (name.includes("POINTS")) return "H2H points";
  return raw ?? null;
}

/** "The Sunday Run · 12 teams · H2H points · 2026–27" for a team ESPN lists on the account. */
export function accountTeamLine(t: EspnAccountTeam): string {
  return [
    leagueTag(t.sport),
    t.league_name ?? `League ${t.league_id}`,
    t.league_size ? `${t.league_size} teams` : null,
    espnFormatLabel(t.scoring_type),
    seasonLabel("espn", t.season, t.sport),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The teams ESPN lists, newest season first, the ones already tracked last within a season. */
export function sortAccountTeams(teams: readonly EspnAccountTeam[]): EspnAccountTeam[] {
  // By the year a season starts in: football's 2026 is the same autumn as basketball's 2027
  const starts = (t: EspnAccountTeam) => t.season - (sportOf(t.sport).twoYearSeason ? 1 : 0);
  return [...teams].sort(
    (a, b) => starts(b) - starts(a) || Number(a.tracked_team_id != null) - Number(b.tracked_team_id != null) || a.team_name.localeCompare(b.team_name)
  );
}

// ---------------------------------------------------------------------------
// The Yahoo round trip
// ---------------------------------------------------------------------------

export type YahooReturn = { kind: "connected"; connectionId: number } | { kind: "error"; code: string };

/** What the Yahoo callback appended to the URL it sent the browser back to, if anything. */
export function yahooReturn(p: URLSearchParams): YahooReturn | null {
  const error = p.get("yahoo_error");
  if (error) return { kind: "error", code: error };
  const id = p.get("yahoo_connection");
  if (p.get("yahoo_connected") === "true" && id && ID.test(id)) return { kind: "connected", connectionId: Number(id) };
  return null;
}

/** The same query without the callback's parameters, for cleaning the URL once they are consumed. */
export function withoutYahooReturn(p: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(p);
  for (const key of ["yahoo_connected", "yahoo_connection", "yahoo_error"]) out.delete(key);
  return out;
}

const SAFE_VALUE = /^[A-Za-z0-9_\-.~]*$/;
const RETURN_PATH_MAX = 200;

/**
 * Where the Yahoo callback should send the browser back: this page, keeping
 * only the query keys named (and only plain values), so the path passes the
 * backend's own check and never carries the callback's leftovers.
 */
export function returnPath(pathname: string, search: URLSearchParams, keep: readonly string[] = []): string {
  const q = new URLSearchParams();
  for (const key of keep) {
    const v = search.get(key);
    if (v != null && SAFE_VALUE.test(v) && SAFE_VALUE.test(key)) q.set(key, v);
  }
  const qs = q.toString();
  const path = qs ? `${pathname}?${qs}` : pathname;
  return path.length <= RETURN_PATH_MAX ? path : pathname;
}
