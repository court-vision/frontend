"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDemoAdding, useLiveAdding } from "@cv/core/desks/account/adding";
import { DEMO_SETTINGS, loaded, ready, useDemoStore, useLiveSettings, wait } from "@cv/core/desks/account/settings";
import { useConnectionsQuery, useDeleteConnectionMutation, useVerifyConnectionMutation } from "@cv/core/hooks/useConnections";
import { appKeys } from "@cv/core/hooks/useAppSignIn";
import { cvKeys } from "@cv/core/hooks/useCv";
import { notificationKeys, useBrowserPushQuery } from "@cv/core/hooks/useNotificationPreferences";
import { useSignOut } from "@/hooks/useSignOut";
import { teamsKeys, useDeleteTeamMutation, useSyncTeamLeagueMutation, useTeamLeagueQuery, useTeamsQuery, useUpdateTeamMutation } from "@cv/core/hooks/useTeams";
import { useYahooLeagues, useYahooTeams } from "@cv/core/hooks/useYahoo";
import { addPushDevice, removePushDevice, testPush, yahooAuthorize } from "@cv/core/lib/generated/calls";
import { ApiError, userMessage } from "@cv/core/lib/api-error";
import { unwrapWithMessage } from "@cv/core/lib/http";
import { seasonLabel } from "@cv/core/lib/account";
import { autopilotLive } from "@cv/core/lib/ai-autonomy";
import { browserEnv, deviceLabel, pushSupport, subscribeBrowser, unsubscribeBrowser, type BrowserPush } from "@cv/core/platform/device-push";
import {
  DEMO_ACTING,
  DEMO_LEAGUES,
  DEMO_THIS_BROWSER,
  DEMO_USER,
  DEMO_YAHOO_LEAGUES,
  DEMO_YAHOO_TEAMS,
  demoLeagueDetail,
} from "@cv/core/lib/account-demo";
import { sportOf } from "@cv/core/lib/sports";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { ProviderConnection } from "@cv/core/types/connections";
import type { PushDevice, PushState } from "@cv/core/types/notifications";
import type { LeagueDetail, LeagueInfoRequest, TeamResponseData } from "@cv/core/types/team";
import type { YahooLeague, YahooTeam } from "@cv/core/types/yahoo";
import type { AccountModel, AddTeamModel, Loaded, ModelStatus } from "@cv/core/desks/account/model";

// ---------------------------------------------------------------------------
// Live: the API, through the shared hooks
// ---------------------------------------------------------------------------

const useLiveLeague = (teamId: number | null): Loaded<LeagueDetail> => loaded(useTeamLeagueQuery(teamId));
const useLiveYahooLeagues = (connectionId: number | null): Loaded<YahooLeague[]> => loaded(useYahooLeagues(connectionId));
const useLiveYahooTeams = (connectionId: number | null, leagueKey: string | null): Loaded<YahooTeam[]> => loaded(useYahooTeams(connectionId, leagueKey));
const useLiveThisBrowser = (): Loaded<BrowserPush> => loaded(useBrowserPushQuery());

/** The add-team flow's needs, from the API. The Week desk uses this on its own. */
export function useLiveAddTeam(): AddTeamModel {
  const { getToken } = useAuth();
  const adding = useLiveAdding();

  const startYahoo = useCallback(
    async (returnTo: string) => {
      // Yahoo's callback comes back to `returnTo`, with the new connection's id or an error after it.
      const answer = await yahooAuthorize.whole({ getToken, query: { return_to: returnTo } });
      if (!answer.auth_url) throw ApiError.empty(answer);
      window.location.assign(answer.auth_url);
    },
    [getToken]
  );

  return useMemo(
    () => ({ ...adding, startYahoo, useYahooLeagues: useLiveYahooLeagues, useYahooTeams: useLiveYahooTeams }),
    [adding, startYahoo]
  );
}

export function useLiveAccount(): AccountModel {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const clerk = useClerk();
  const signOut = useSignOut();
  const queryClient = useQueryClient();
  const selectedTeamId = useUIStore((s) => s.selectedTeam);
  const setSelectedTeam = useUIStore((s) => s.setSelectedTeam);
  const teams = useTeamsQuery();
  const connections = useConnectionsQuery();
  const addTeamModel = useLiveAddTeam();

  const update = useUpdateTeamMutation();
  const remove = useDeleteTeamMutation();
  const sync = useSyncTeamLeagueMutation();
  const verify = useVerifyConnectionMutation();
  const disconnect = useDeleteConnectionMutation();
  const settings = useLiveSettings();

  let status: ModelStatus = "ready";
  let message: string | null = null;
  if (!isLoaded) status = "loading";
  else if (!isSignedIn) status = "signed-out";
  else if (teams.isLoading || connections.isLoading) status = "loading";
  else if (teams.error) {
    status = "error";
    message = userMessage(teams.error, "Your teams could not be loaded.");
  } else if (connections.error) {
    status = "error";
    message = userMessage(connections.error, "Your connections could not be loaded.");
  }

  const updateAsync = update.mutateAsync;
  const removeAsync = remove.mutateAsync;
  const syncAsync = sync.mutateAsync;
  const verifyAsync = verify.mutateAsync;
  const disconnectAsync = disconnect.mutateAsync;

  /** The update route wants the whole league_info back; blanks keep what is stored. */
  const updateTeam = useCallback(
    async (team: TeamResponseData, patch: Partial<LeagueInfoRequest>) => {
      const info = team.league_info;
      const res = await updateAsync({
        teamId: team.team_id,
        teamData: {
          provider: info.provider,
          sport: info.sport,
          league_id: info.league_id,
          team_name: info.team_name,
          league_name: info.league_name ?? undefined,
          year: info.year,
          scoring_preview: info.scoring_preview ?? null,
          yahoo_team_key: info.yahoo_team_key ?? undefined,
          ...patch,
        },
      });
      if (res.status !== "success") throw new Error(res.message || "The team was not updated");
    },
    [updateAsync]
  );

  const model: AccountModel = {
    ...addTeamModel,
    ...settings,
    status,
    message,
    teams: teams.data ?? [],
    selectedTeamId,
    selectTeam: setSelectedTeam,
    refetch: () => {
      void teams.refetch();
      void connections.refetch();
      void queryClient.invalidateQueries({ queryKey: cvKeys.terminals(user?.id) });
      void queryClient.invalidateQueries({ queryKey: appKeys.phones(user?.id) });
    },
    useLeague: useLiveLeague,
    syncLeague: async (teamId) => {
      await syncAsync(teamId);
    },
    syncing: sync.isPending ? (sync.variables ?? null) : null,
    setPreview: (team, preview) => updateTeam(team, { scoring_preview: preview }),
    linkTeam: async (team, connectionId) => {
      await updateTeam(team, team.league_info.provider === "yahoo" ? { yahoo_connection_id: connectionId } : { espn_connection_id: connectionId });
      void queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
    },
    // The update route reads the league in the new season, finds the team by
    // its name or the account's SWID, and syncs that season's settings.
    rollOver: async (team, year) => {
      await updateTeam(team, { year });
      // The team keeps its id, so every cache keyed by it (matchup, lineups,
      // lanes, league rankings) holds last season's answer
      void queryClient.invalidateQueries();
    },
    removeTeam: async (teamId) => {
      const res = await removeAsync(teamId);
      if (res.status !== "success") throw new Error(res.message || "The team was not removed");
    },
    verify: async (connectionId) => {
      const res = await verifyAsync(connectionId);
      return res.data ?? null;
    },
    verifying: verify.isPending ? (verify.variables ?? null) : null,
    disconnect: async (connectionId) => {
      await disconnectAsync(connectionId);
    },
    useThisBrowser: useLiveThisBrowser,
    turnOnPush: async (publicKey, label) => {
      const keys = await subscribeBrowser(publicKey);
      try {
        const state = await addPushDevice({ getToken, body: { ...keys, label } });
        queryClient.setQueryData(notificationKeys.push(), state);
        return state;
      } finally {
        // The first device can turn an account that never picked to Both
        void queryClient.invalidateQueries({ queryKey: notificationKeys.pushBrowser() });
        void queryClient.invalidateQueries({ queryKey: notificationKeys.preferences() });
      }
    },
    turnOffPush: async (endpoint, here) => {
      const left = await removePushDevice({ getToken, body: { endpoint } });
      queryClient.setQueryData(notificationKeys.push(), left);
      if (here) {
        // The server already stopped sending; a subscription the browser keeps only sits unused
        await unsubscribeBrowser().catch(() => undefined);
        void queryClient.invalidateQueries({ queryKey: notificationKeys.pushBrowser() });
      }
    },
    testPush: async (endpoint) => {
      const answer = await testPush.whole({ getToken, body: { endpoint } });
      const { data, message } = unwrapWithMessage(answer);
      queryClient.setQueryData<PushState>(notificationKeys.push(), (old) => (old ? { ...old, devices: data.devices } : old));
      return { result: data, message };
    },
    user: isSignedIn
      ? {
          name: user?.fullName ?? user?.firstName ?? null,
          email: user?.primaryEmailAddress?.emailAddress ?? null,
          imageUrl: user?.hasImage ? (user.imageUrl ?? null) : null,
        }
      : null,
    signOut: () => signOut("/"),
    openProfile: isSignedIn ? () => clerk.openUserProfile() : null,
  };
  return model;
}

// ---------------------------------------------------------------------------
// Demo: a made-up account, every write in memory
// ---------------------------------------------------------------------------

const useDemoLeague = (teamId: number | null): Loaded<LeagueDetail> => {
  const teams = useDemoStore((s) => s.teams);
  return useMemo(() => ready<LeagueDetail>(teamId != null ? demoLeagueDetail(teamId, teams) : null), [teamId, teams]);
};
const useDemoYahooLeagues = (connectionId: number | null): Loaded<YahooLeague[]> =>
  useMemo(() => ready(connectionId != null ? DEMO_YAHOO_LEAGUES : []), [connectionId]);
const useDemoYahooTeams = (connectionId: number | null, leagueKey: string | null): Loaded<YahooTeam[]> =>
  useMemo(() => ready(connectionId != null && leagueKey ? (DEMO_YAHOO_TEAMS[leagueKey] ?? []) : []), [connectionId, leagueKey]);
const useDemoThisBrowser = (): Loaded<BrowserPush> => {
  const endpoint = useDemoStore((s) => s.thisEndpoint);
  // The real browser's support and name (an iPhone in Safari sees the Home Screen steps); the rest is pretend
  const [real, setReal] = useState<Pick<BrowserPush, "support" | "label"> | null>(null);
  useEffect(() => {
    const env = browserEnv();
    setReal({ support: pushSupport(env), label: deviceLabel(env.userAgent, env.maxTouchPoints, env.standalone) });
  }, []);
  return useMemo(
    () => ({ ...ready<BrowserPush>({ ...DEMO_THIS_BROWSER, ...real, permission: endpoint ? "granted" : "default", endpoint }), loading: real == null }),
    [endpoint, real]
  );
};
/**
 * Whether the demo's Dime is running a team on autopilot. The Week desk's demo reads it, so the
 * switch flipped in the Account demo shows in its bar as it would for a real team (both live in
 * this page's memory, so it lasts as long as the tab's navigation does).
 */
export function useDemoAutopilot(teamId: number | null): boolean {
  const d = useDemoStore((s) => s.dime.find((x) => x.team_id === teamId));
  return autopilotLive(d ? { autopilot: d.autopilot, on: d.paused_at == null } : null, DEMO_ACTING);
}

export function useDemoAddTeam(): AddTeamModel {
  const adding = useDemoAdding();
  const startYahoo = useCallback(async (returnTo: string) => {
    await wait(600);
    const joiner = returnTo.includes("?") ? "&" : "?";
    window.location.assign(`${returnTo}${joiner}demo&yahoo_connected=true&yahoo_connection=2`);
  }, []);

  return useMemo(
    () => ({ ...adding, startYahoo, useYahooLeagues: useDemoYahooLeagues, useYahooTeams: useDemoYahooTeams }),
    [adding, startYahoo]
  );
}

export function useDemoAccount(): AccountModel {
  const state = useDemoStore();
  const addTeamModel = useDemoAddTeam();
  const [syncing, setSyncing] = useState<number | null>(null);
  const [verifying, setVerifying] = useState<number | null>(null);
  const set = state.set;

  return {
    ...addTeamModel,
    ...DEMO_SETTINGS,
    status: "ready",
    message: null,
    teams: state.teams,
    selectedTeamId: state.selectedTeamId,
    selectTeam: (id) => set({ selectedTeamId: id }),
    refetch: () => {},
    useLeague: useDemoLeague,
    syncLeague: async (teamId) => {
      setSyncing(teamId);
      await wait(800);
      setSyncing(null);
      set((s) => ({
        teams: s.teams.map((t) =>
          t.team_id === teamId
            ? {
                ...t,
                league: t.league
                  ? { ...t.league, settings_synced: true, settings_synced_at: new Date().toISOString() }
                  : { ...DEMO_LEAGUES[sportOf(t.league_info.sport).key], id: 90 + teamId, provider: t.league_info.provider, provider_league_id: String(t.league_info.league_id), season: t.league_info.year, name: t.league_info.league_name, settings_synced_at: new Date().toISOString() },
              }
            : t
        ),
      }));
      toast.success("League settings synced (demo)");
    },
    syncing,
    setPreview: async (team, preview) => {
      await wait(300);
      set((s) => ({
        teams: s.teams.map((t) =>
          t.team_id === team.team_id
            ? { ...t, league_info: { ...t.league_info, scoring_preview: preview }, league: t.league ? { ...t.league, scoring_preview: preview } : t.league }
            : t
        ),
      }));
      toast.success(preview ? `Shown as a ${preview} league (demo)` : "Shown as its real format (demo)");
    },
    linkTeam: async (team, connectionId) => {
      await wait(400);
      const row = { team_id: team.team_id, team_name: team.league_info.team_name, league_name: team.league_info.league_name, league_id: team.league_info.league_id, year: team.league_info.year };
      set((s) => ({
        connections: s.connections.map((c) => (c.id === connectionId ? { ...c, teams: [...c.teams.filter((x) => x.team_id !== team.team_id), row] } : { ...c, teams: c.teams.filter((x) => x.team_id !== team.team_id) })),
        teams: s.teams.map((t) => (t.team_id === team.team_id ? { ...t, league_info: { ...t.league_info, has_espn_credentials: true } } : t)),
      }));
      toast.success("Team linked to the account (demo)");
    },
    rollOver: async (team, year) => {
      await wait(600);
      set((s) => ({
        teams: s.teams.map((t) =>
          t.team_id === team.team_id ? { ...t, league_info: { ...t.league_info, year }, league: t.league ? { ...t.league, season: year } : t.league } : t
        ),
        connections: s.connections.map((c) => ({ ...c, teams: c.teams.map((x) => (x.team_id === team.team_id ? { ...x, year } : x)) })),
      }));
      toast.success(`${team.league_info.team_name} rolled over to ${seasonLabel("espn", year, team.league_info.sport)} (demo)`);
    },
    removeTeam: async (teamId) => {
      await wait(400);
      set((s) => ({
        teams: s.teams.filter((t) => t.team_id !== teamId),
        connections: s.connections.map((c) => ({ ...c, teams: c.teams.filter((x) => x.team_id !== teamId) })),
        accountTeams: s.accountTeams.map((t) => (t.tracked_team_id === teamId ? { ...t, tracked_team_id: null } : t)),
        selectedTeamId: s.selectedTeamId === teamId ? (s.teams.find((t) => t.team_id !== teamId)?.team_id ?? null) : s.selectedTeamId,
      }));
      toast.success("Team removed (demo)");
    },
    verify: async (connectionId) => {
      setVerifying(connectionId);
      await wait(900);
      setVerifying(null);
      const now = new Date().toISOString();
      let out: ProviderConnection | null = null;
      set((s) => ({
        connections: s.connections.map((c) => {
          if (c.id !== connectionId) return c;
          out = { ...c, status: "ok", verified_at: now, auth_failed_at: null };
          return out;
        }),
      }));
      toast.success("The account's credentials still work (demo)");
      return out;
    },
    verifying,
    disconnect: async (connectionId) => {
      await wait(400);
      set((s) => ({
        connections: s.connections.filter((c) => c.id !== connectionId),
        teams: s.teams.map((t) => (s.connections.find((c) => c.id === connectionId)?.teams.some((x) => x.team_id === t.team_id) ? { ...t, league_info: { ...t.league_info, has_espn_credentials: false, has_yahoo_credentials: false } } : t)),
      }));
      toast.success("Account disconnected; its teams stay (demo)");
    },
    // Push: nothing asks the browser; the devices and the choice stay in memory
    useThisBrowser: useDemoThisBrowser,
    turnOnPush: async (_key, label) => {
      await wait(400);
      const endpoint = DEMO_THIS_BROWSER.demoEndpoint;
      set((s) => ({
        thisEndpoint: endpoint,
        pushDevices: [
          ...s.pushDevices.filter((d) => d.endpoint !== endpoint),
          { id: Math.max(0, ...s.pushDevices.map((d) => d.id)) + 1, endpoint, label, created_at: new Date().toISOString(), last_sent_at: null, failures: 0 },
        ],
        // As the server does: the first device of an account that never picked makes it Both
        prefs: s.prefs.delivery ? s.prefs : { ...s.prefs, delivery: "both" },
      }));
      const st = useDemoStore.getState();
      return { enabled: true, public_key: "demo", delivery: st.prefs.delivery ?? "email", devices: st.pushDevices };
    },
    turnOffPush: async (endpoint, here) => {
      await wait(300);
      set((s) => ({ pushDevices: s.pushDevices.filter((d) => d.endpoint !== endpoint), thisEndpoint: here ? null : s.thisEndpoint }));
    },
    testPush: async (endpoint) => {
      await wait(400);
      const now = new Date().toISOString();
      const hit = (d: PushDevice) => endpoint == null || d.endpoint === endpoint;
      set((s) => ({ pushDevices: s.pushDevices.map((d) => (hit(d) ? { ...d, last_sent_at: now } : d)) }));
      const devices = useDemoStore.getState().pushDevices;
      const sent = devices.filter(hit).length;
      return { result: { sent, failed: 0, gone: 0, devices }, message: `Sent to ${sent} device(s) (demo)` };
    },
    user: DEMO_USER,
    signOut: () => toast.info("Demo: nothing to sign out of"),
    openProfile: null,
  };
}
