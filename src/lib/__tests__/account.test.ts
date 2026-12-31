import { describe, expect, test } from "bun:test";
import { alertRows } from "@cv/core/lib/alert-channels";
import {
  AUTOMATION_FIELDS,
  NOTIFICATION_FIELDS,
  accountTeamLine,
  accountTeamRequest,
  accountTeamKey,
  alertsBack,
  effectivePrefs,
  hasOwn,
  ownAlerts,
  lineupTeams,
  teamAlertsLine,
  setsLineup,
  capabilityRows,
  connectionLine,
  connectionState,
  connectionTitle,
  espnSeasonId,
  focusFromSearch,
  focusToSearch,
  formatLabel,
  formatTag,
  issues,
  leagueName,
  providerEnabled,
  quietTeam,
  accountTeamAction,
  returnPath,
  rolloverSeason,
  sameFocus,
  seasonLabel,
  sortAccountTeams,
  teamCredentials,
  teamLine,
  teamNamesFromMessage,
  teamTag,
  usableConnections,
  withoutYahooReturn,
  writeSummary,
  yahooReturn,
  type Capabilities,
} from "@cv/core/lib/account";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { NotificationPreference, NotificationTeamPreference } from "@cv/core/types/notifications";
import type { LeagueSummary, TeamResponseData } from "@cv/core/types/team";

const NOW = Date.parse("2026-10-09T12:00:00Z");

const CAPS: Capabilities = {
  account_teams: true,
  daily_lineups: true,
  draft_import: true,
  draft_sync: true,
  lineup_read: true,
  lineup_write: true,
  live_totals: false,
  position_limits: true,
  transactions: true,
  waiver_claims: false,
  write_scope: true,
};

function league(over: Partial<LeagueSummary> = {}): LeagueSummary {
  return {
    id: 1,
    provider: "espn",
    sport: "nba",
    provider_league_id: "123456789",
    season: 2027,
    name: "The Sunday Run",
    scoring_type: "points",
    category_win_mode: null,
    categories: [],
    point_weights: { pts: 1 },
    position_weights: {},
    settings_synced: true,
    settings_synced_at: "2026-10-01T00:00:00Z",
    scoring_preview: null,
    ...over,
  };
}

function team(over: Partial<TeamResponseData> & { info?: Partial<TeamResponseData["league_info"]> } = {}): TeamResponseData {
  const { info, ...rest } = over;
  return {
    team_id: 22,
    league_info: {
      sport: "nba",
      provider: "espn",
      league_id: 123456789,
      team_name: "Paint Beasts",
      league_name: "The Sunday Run",
      year: 2027,
      yahoo_team_key: null,
      espn_team_id: 4,
      scoring_preview: null,
      has_espn_credentials: true,
      has_yahoo_credentials: false,
      ...info,
    },
    league: league(),
    capabilities: CAPS,
    ...rest,
  };
}

function connection(over: Partial<ProviderConnection> = {}): ProviderConnection {
  return {
    id: 1,
    provider: "espn",
    account_hint: "…E5F6",
    status: "ok",
    verified_at: "2026-10-08T12:00:00Z",
    auth_failed_at: null,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-10-08T12:00:00Z",
    teams: [{ team_id: 22, team_name: "Paint Beasts", league_name: "The Sunday Run", league_id: 123456789, year: 2027 }],
    ...over,
  };
}

describe("focus", () => {
  test("round-trips through the URL", () => {
    for (const q of ["", "t=22", "c=1", "v=alerts", "v=automation", "v=automation&team=22", "v=account"]) {
      expect(focusToSearch(focusFromSearch(new URLSearchParams(q)))).toBe(q);
    }
  });

  test("anything malformed is the overview", () => {
    for (const q of ["t=abc", "t=-1", "c=", "v=keys", "t=1234567890"]) {
      expect(focusFromSearch(new URLSearchParams(q)).kind).toBe("overview");
    }
  });

  test("AI and automation can open one team; a malformed one opens none", () => {
    expect(focusFromSearch(new URLSearchParams("v=automation&team=22"))).toEqual({ kind: "automation", team: 22 });
    expect(focusFromSearch(new URLSearchParams("v=automation&team=x"))).toEqual({ kind: "automation" });
    expect(sameFocus({ kind: "automation", team: 22 }, { kind: "automation" })).toBe(true);
  });

  test("a team beats a connection when both are present", () => {
    expect(focusFromSearch(new URLSearchParams("c=1&t=2"))).toEqual({ kind: "team", id: 2 });
    expect(sameFocus({ kind: "team", id: 2 }, { kind: "team", id: 2 })).toBe(true);
    expect(sameFocus({ kind: "team", id: 2 }, { kind: "connection", id: 2 })).toBe(false);
  });
});

describe("describing a team", () => {
  test("seasons: ESPN names the end year, Yahoo the start year", () => {
    expect(seasonLabel("espn", 2027)).toBe("2026–27");
    expect(seasonLabel("yahoo", 2026)).toBe("2026–27");
    expect(seasonLabel("espn", null)).toBeNull();
  });

  test("tags and labels follow the synced league", () => {
    expect(teamTag(team())).toBe("ESPN · PTS");
    expect(formatTag(league({ scoring_type: "categories" }))).toBe("CATS");
    expect(formatTag(league({ scoring_type: "roto" }))).toBe("ROTO");
    expect(formatTag(league({ settings_synced: false }))).toBe("PTS?");
    expect(formatTag(null)).toBe("PTS?");
    expect(formatLabel(league({ scoring_type: "categories", categories: Array.from({ length: 9 }, (_, i) => ({ key: `c${i}`, label: `C${i}`, higher_is_better: true, is_rate: false })) }))).toBe("H2H 9-cat");
    expect(formatLabel(league({ scoring_preview: "categories" }))).toBe("H2H points · preview");
    expect(formatLabel(null)).toBe("Not synced");
  });

  test("a league's name hides the backend's placeholder", () => {
    expect(leagueName("The Sunday Run", 1)).toBe("The Sunday Run");
    expect(leagueName("N/A", 123456789)).toBe("League 123456789");
    expect(leagueName("  ", 5)).toBe("League 5");
    expect(leagueName(null, null)).toBe("League");
  });

  test("the line under the name: league, season, provider", () => {
    expect(teamLine(team())).toBe("The Sunday Run · 2026–27 · ESPN");
    expect(teamLine(team({ league: null, info: { league_name: "N/A" } }))).toBe("League 123456789 · 2026–27 · ESPN");
    expect(teamLine(team({ league: null, info: { provider: "yahoo", league_name: "Yahoo Pub", year: 2026 } }))).toBe("Yahoo Pub · 2026–27 · Yahoo");
  });

  test("capabilities read as a list and as one line", () => {
    const rows = capabilityRows(CAPS);
    expect(rows.map((r) => r.key)).toContain("lineup_write");
    expect(rows.find((r) => r.key === "live_totals")?.on).toBe(false);
    expect(writeSummary(CAPS)).toBe("Lineups, adds and drops");
    expect(writeSummary({ ...CAPS, transactions: false })).toBe("Lineups only");
    expect(writeSummary({ ...CAPS, lineup_write: false })).toBe("Adds and drops only");
    expect(writeSummary({ ...CAPS, lineup_write: false, transactions: false })).toBe("Read only");
    expect(writeSummary(null)).toBe("Read only");
  });
});

describe("describing a connection", () => {
  test("title and state", () => {
    expect(connectionTitle(connection())).toBe("ESPN account …E5F6");
    expect(connectionTitle(connection({ account_hint: null }))).toBe("ESPN account");
    expect(connectionTitle(connection({ provider: "yahoo", account_hint: null }))).toBe("Yahoo account");
    expect(connectionState(connection()).label).toBe("Connected");
    expect(connectionState(connection({ status: "expired" })).tone).toBe("warn");
    expect(connectionState(connection({ status: "unknown" })).label).toBe("Not verified");
  });

  test("the line names the provider's verdict", () => {
    expect(connectionLine(connection(), NOW)).toBe("checked 1 d ago");
    expect(connectionLine(connection({ status: "expired", auth_failed_at: "2026-10-09T11:00:00Z" }), NOW)).toBe("rejected by ESPN 1 h ago");
    expect(connectionLine(connection({ provider: "yahoo", status: "expired", auth_failed_at: "2026-10-09T11:00:00Z" }), NOW)).toBe("rejected by Yahoo 1 h ago");
    expect(connectionLine(connection({ verified_at: null, updated_at: "2026-10-09T11:30:00Z" }), NOW)).toBe("saved 30 min ago");
  });

  test("a team's credentials: its connection, its own, or none", () => {
    expect(teamCredentials(team(), [connection()])).toMatchObject({ kind: "connection" });
    expect(teamCredentials(team(), [connection({ teams: [] })])).toEqual({ kind: "inline" });
    expect(teamCredentials(team({ info: { has_espn_credentials: false } }), [])).toEqual({ kind: "none" });
  });

  test("usable connections leave the expired ones out and put the verified first", () => {
    const list = [
      connection({ id: 1, status: "unknown" }),
      connection({ id: 2, status: "expired" }),
      connection({ id: 3, status: "ok" }),
      connection({ id: 4, provider: "yahoo", status: "ok" }),
    ];
    expect(usableConnections(list, "espn").map((c) => c.id)).toEqual([3, 1]);
    expect(usableConnections(list, "yahoo").map((c) => c.id)).toEqual([4]);
  });
});

describe("issues", () => {
  test("an expired connection comes first, with the fix", () => {
    const out = issues([team()], [connection({ status: "expired" })]);
    expect(out[0]).toMatchObject({ level: "warn", action: "Update cookies", target: { kind: "connection", id: 1 } });
    expect(out[0].text).toContain("1 team reads through it");
  });

  test("a team without cookies, an unsynced league, an unchecked account, and no teams at all", () => {
    const t = team({ info: { has_espn_credentials: false }, league: league({ settings_synced: false }) });
    const out = issues([t], [connection({ teams: [], status: "unknown" })]);
    expect(out.map((i) => i.action)).toEqual(["Link an account", "Sync", "Check"]);
    expect(issues([], []).map((i) => i.id)).toEqual(["no-teams"]);
  });

  test("an ESPN team still on last season says to roll it over, before the notes", () => {
    const t = team({ info: { year: 2026 }, league: league({ settings_synced: false }) });
    const out = issues([t], [connection()], "2026-27");
    expect(out[0]).toMatchObject({ id: "team-last-season-22", level: "warn", action: "Roll over", target: { kind: "team", id: 22 } });
    expect(out[0].text).toContain("2025–26");
    expect(out[0].text).toContain("2026–27");
    expect(issues([team()], [connection()], "2026-27").map((i) => i.id)).not.toContain("team-last-season-22");
    expect(issues([t], [connection()]).map((i) => i.id)).not.toContain("team-last-season-22");
  });

  test("a Yahoo team without inline tokens is not a cookie problem", () => {
    const t = team({ info: { provider: "yahoo", has_espn_credentials: false } });
    expect(issues([t], []).map((i) => i.action)).toEqual([]);
  });
});

describe("rolling a team over to the season under way", () => {
  test("an ESPN team saved for an earlier season rolls over to the current one", () => {
    expect(rolloverSeason(team({ info: { year: 2026 } }), "2026-27")).toBe(2027);
    expect(rolloverSeason(team({ info: { year: 2027 } }), "2026-27")).toBeNull();
    expect(rolloverSeason(team({ info: { year: 2028 } }), "2026-27")).toBeNull();
  });

  test("Yahoo names its seasons differently and is left alone", () => {
    expect(rolloverSeason(team({ info: { provider: "yahoo", year: 2025 } }), "2026-27")).toBeNull();
  });

  test("a renewal of last season's team rolls it over; a tracked one opens; the rest add", () => {
    const base: EspnAccountTeam = {
      sport: "nba",
      espn_team_id: 3,
      league_id: 1,
      league_name: "Goblins",
      league_size: 12,
      scoring_type: "H2H_POINTS",
      season: 2027,
      team_abbrev: "A",
      team_name: "Alpha",
      tracked_team_id: null,
      previous_season_team_id: null,
    };
    expect(accountTeamAction({ ...base, tracked_team_id: 7 })).toBe("tracked");
    expect(accountTeamAction({ ...base, previous_season_team_id: 7 })).toBe("rollover");
    expect(accountTeamAction(base)).toBe("add");
  });
});

describe("providers", () => {
  test("ESPN is on; Yahoo waits for its developer access", () => {
    expect(providerEnabled("espn")).toBe(true);
    expect(providerEnabled("yahoo")).toBe(false);
  });
});

describe("adding a team", () => {
  test("ESPN's team list is read out of its validation message", () => {
    expect(teamNamesFromMessage("Team 'X' not found in league 1; teams: Goblins, Paint Beasts , Team C")).toEqual(["Goblins", "Paint Beasts", "Team C"]);
    expect(teamNamesFromMessage("ESPN league not found")).toEqual([]);
    expect(teamNamesFromMessage(null)).toEqual([]);
  });

  test("ESPN's season id is the year the season ends in", () => {
    expect(espnSeasonId("2026-27")).toBe(2027);
  });

  test("football's season is one year, on ESPN and here", () => {
    expect(espnSeasonId("2026-27", "nfl")).toBe(2026);
    expect(seasonLabel("espn", 2026, "nfl")).toBe("2026");
    expect(seasonLabel("espn", 2027)).toBe("2026–27");
    // This autumn's football team has nothing to move to; last autumn's does
    const football = (year: number) => ({ ...team(), league_info: { ...team().league_info, sport: "nfl", year } }) as TeamResponseData;
    expect(rolloverSeason(football(2026), "2026-27")).toBeNull();
    expect(rolloverSeason(football(2025), "2026-27")).toBe(2026);
    expect(teamTag(football(2026))).toBe("ESPN · NFL · PTS");
    // Nothing runs on it yet, and its rows in Account say so
    expect(quietTeam(football(2026))?.automation).toBe("Nothing runs by itself on a football team yet.");
    expect(quietTeam(team())).toBeNull();
  });

  test("an account team's line and the list's order", () => {
    const row = (over: Partial<EspnAccountTeam>): EspnAccountTeam => ({
      sport: "nba",
      espn_team_id: 1,
      league_id: 10,
      league_name: "Goblins",
      league_size: 12,
      scoring_type: "H2H_POINTS",
      season: 2027,
      team_abbrev: "GS",
      team_name: "Soap",
      tracked_team_id: null,
      previous_season_team_id: null,
      ...over,
    });
    expect(accountTeamLine(row({}))).toBe("Goblins · 12 teams · H2H points · 2026–27");
    expect(accountTeamLine(row({ league_name: null, league_size: null, scoring_type: "H2H_CATEGORY" }))).toBe("League 10 · H2H categories · 2026–27");
    const sorted = sortAccountTeams([
      row({ team_name: "B", season: 2026 }),
      row({ team_name: "A", season: 2027, tracked_team_id: 22 }),
      row({ team_name: "C", season: 2027 }),
    ]);
    expect(sorted.map((t) => t.team_name)).toEqual(["C", "A", "B"]);

    // Football's 2026 is this autumn's, as basketball's 2027 is
    const football = row({ sport: "nfl", team_name: "D", season: 2026, league_name: "Tailgate" });
    expect(sortAccountTeams([row({ season: 2026 }), football, row({ season: 2027, tracked_team_id: 22 })]).map((t) => t.team_name)).toEqual(["D", "Soap", "Soap"]);
    expect(accountTeamLine(football)).toBe("NFL · Tailgate · 12 teams · H2H points · 2026");
    expect(accountTeamRequest(football, 7)).toMatchObject({ sport: "nfl", league_id: 10, year: 2026, espn_connection_id: 7 });
    // Each sport numbers its leagues on its own
    expect(accountTeamKey(football)).not.toBe(accountTeamKey(row({})));
  });
});

describe("the Yahoo round trip", () => {
  test("reads what the callback appended", () => {
    expect(yahooReturn(new URLSearchParams("yahoo_connected=true&yahoo_connection=99"))).toEqual({ kind: "connected", connectionId: 99 });
    expect(yahooReturn(new URLSearchParams("yahoo_error=access_denied"))).toEqual({ kind: "error", code: "access_denied" });
    expect(yahooReturn(new URLSearchParams("yahoo_connected=true"))).toBeNull();
    expect(yahooReturn(new URLSearchParams("view=matchup"))).toBeNull();
  });

  test("cleans the URL and keeps the rest", () => {
    expect(withoutYahooReturn(new URLSearchParams("view=matchup&yahoo_connected=true&yahoo_connection=99")).toString()).toBe("view=matchup");
  });

  test("the return path keeps only the keys named, with plain values", () => {
    expect(returnPath("/week", new URLSearchParams("view=matchup&market=day&yahoo_error=x"), ["view", "market"])).toBe("/week?view=matchup&market=day");
    expect(returnPath("/week", new URLSearchParams("view=a b"), ["view"])).toBe("/week");
    expect(returnPath("/me", new URLSearchParams("t=22"), [])).toBe("/me");
    expect(returnPath("/me", new URLSearchParams(`t=${"9".repeat(250)}`), ["t"])).toBe("/me");
  });
});

const PREFS: NotificationPreference = {
  lineup_alerts_enabled: true,
  alert_minutes_before: 90,
  auto_lineup_enabled: false,
  late_scratch_level: "off",
  daily_actions_level: "off",
  email: null,
  delivery: "email",
  channels: {},
};

function own(over: Partial<NotificationTeamPreference> = {}): NotificationTeamPreference {
  return {
    team_id: 22,
    has_override: true,
    lineup_alerts_enabled: null,
    alert_minutes_before: null,
    auto_lineup_enabled: null,
    late_scratch_level: null,
    daily_actions_level: null,
    email: null,
    channels: null,
    ...over,
  };
}

describe("settings: notifications, and AI and automation", () => {
  test("every stored field belongs to one sheet", () => {
    const all: string[] = [...NOTIFICATION_FIELDS, ...AUTOMATION_FIELDS];
    expect(all.filter((f, i) => all.indexOf(f) !== i)).toEqual([]);
    // All but `delivery`, which is the account's alone (the table's Every alert row)
    expect([...new Set(all)].sort()).toEqual(Object.keys(PREFS).filter((f) => f !== "delivery").sort());
  });

  test("a team's own values win field by field, and its channels kind by kind", () => {
    expect(effectivePrefs(PREFS, undefined)).toBe(PREFS);
    expect(effectivePrefs(PREFS, own({ has_override: false, auto_lineup_enabled: true }))).toBe(PREFS);
    const e = effectivePrefs(PREFS, own({ auto_lineup_enabled: true, alert_minutes_before: 30 }));
    expect(e).toEqual({ ...PREFS, auto_lineup_enabled: true, alert_minutes_before: 30, channels: {} });
    const picks = effectivePrefs({ ...PREFS, channels: { late_scratch: "push", auto_lineup: "email" } }, own({ channels: { late_scratch: "off" } }));
    expect(picks.channels).toEqual({ late_scratch: "off", auto_lineup: "email" });
  });

  test("own settings are counted per sheet; a channel pick counts, none does not", () => {
    const auto = own({ auto_lineup_enabled: true });
    expect(hasOwn(auto, AUTOMATION_FIELDS)).toBe(true);
    expect(hasOwn(auto, NOTIFICATION_FIELDS)).toBe(false);
    // A false is a setting of its own too; only null is the account's. Lineup's level is AI and automation's.
    expect(hasOwn(own({ lineup_alerts_enabled: false }), AUTOMATION_FIELDS)).toBe(true);
    expect(hasOwn(own({ lineup_alerts_enabled: false }), NOTIFICATION_FIELDS)).toBe(false);
    expect(hasOwn(own({ channels: { stream_lane: "off" } }), NOTIFICATION_FIELDS)).toBe(true);
    expect(hasOwn(own({ channels: {} }), NOTIFICATION_FIELDS)).toBe(false);
    expect(hasOwn(own({ channels: null }), NOTIFICATION_FIELDS)).toBe(false);
    expect(hasOwn(undefined, NOTIFICATION_FIELDS)).toBe(false);
  });

  test("handing a team's alerts back clears them and leaves its automations, or drops the override with nothing left", () => {
    const both = own({ lineup_alerts_enabled: true, auto_lineup_enabled: true, alert_minutes_before: 30, channels: { late_scratch: "push" } });
    // The lineup runs, so its levels are the automation's; late scratches doesn't, so its level only asked for the alert
    expect(alertsBack(PREFS, both)).toEqual({ alert_minutes_before: null, email: null, channels: null, late_scratch_level: null });
    expect(alertsBack(PREFS, own({ daily_actions_level: "act", lineup_alerts_enabled: false }))).toEqual({
      alert_minutes_before: null,
      email: null,
      channels: null,
      late_scratch_level: null,
      lineup_alerts_enabled: null,
      auto_lineup_enabled: null,
    });
    expect(alertsBack(PREFS, own({ late_scratch_level: "act" }))).not.toHaveProperty("late_scratch_level");
    expect(alertsBack(PREFS, own({ channels: { late_scratch: "push" }, late_scratch_level: "notify" }))).toBeNull();
    expect(alertsBack(PREFS, undefined)).toBeNull();
  });

  test("a team's alerts are its own by a way, a time, an address, or one asked for unlike the account", () => {
    const rows = alertRows(false);
    const is = (over: Partial<NotificationTeamPreference>) => ownAlerts(PREFS, own(over), rows);
    expect(is({ alert_minutes_before: 30 })).toBe(true);
    expect(is({ late_scratch_level: "notify" })).toBe(true);
    expect(is({ lineup_alerts_enabled: false })).toBe(true);
    // What runs by itself is no alert
    expect(is({ late_scratch_level: "act", lineup_alerts_enabled: true, auto_lineup_enabled: true, daily_actions_level: "act" })).toBe(false);
    expect(ownAlerts(PREFS, undefined, rows)).toBe(false);
  });

  test("the lineup is set only when the tip-off alert is on too", () => {
    expect(setsLineup({ ...PREFS, auto_lineup_enabled: true })).toBe(true);
    expect(setsLineup({ ...PREFS, auto_lineup_enabled: true, lineup_alerts_enabled: false })).toBe(false);
  });

  test("teams whose lineup is set, each by its own settings", () => {
    const overrides = [own({ team_id: 1, auto_lineup_enabled: true }), own({ team_id: 2, auto_lineup_enabled: true, lineup_alerts_enabled: false })];
    expect(lineupTeams(PREFS, overrides, [1, 2, 3])).toBe(1);
    expect(lineupTeams({ ...PREFS, auto_lineup_enabled: true }, overrides, [1, 2, 3])).toBe(2);
    expect(lineupTeams(PREFS, [], [])).toBe(0);
  });

  test("a team's line on Notifications", () => {
    const rows = alertRows(false);
    expect(teamAlertsLine(PREFS, undefined, rows)).toBe("the account's settings");
    expect(teamAlertsLine(PREFS, own({ auto_lineup_enabled: true }), rows)).toBe("the account's settings");
    expect(teamAlertsLine(PREFS, own({ channels: { stream_lane: "off", late_scratch: "both", lineup_alert: "off" }, late_scratch_level: "notify" }), rows)).toBe(
      "off: lineup, stream lanes · email + push: late scratches"
    );
    // A way picked for an alert that nobody asks for is off, as the server has it
    expect(teamAlertsLine(PREFS, own({ channels: { late_scratch: "push" } }), rows)).toBe("off: late scratches");
    expect(
      teamAlertsLine({ ...PREFS, delivery: "both" }, own({ channels: { late_scratch: "push" }, late_scratch_level: "act", alert_minutes_before: 200, email: "me@x.dev" }), rows)
    ).toBe("push: late scratches · 150 min before · to me@x.dev");
  });
});
