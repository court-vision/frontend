"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "sonner";
import { create } from "zustand";
import { useAiCheckinsQuery, useAiUsageQuery, useSetAiAutopilot, useSetAiFeatures } from "@cv/core/hooks/useAi";
import { useConnectEspnMutation, useConnectionsQuery, useDeleteConnectionMutation, useEspnAccountTeamsQuery, useVerifyConnectionMutation } from "@cv/core/hooks/useConnections";
import { appKeys, useAppPhonesQuery, useRevokeAppPhone } from "@cv/core/hooks/useAppSignIn";
import { cvKeys, useCvTerminalsQuery, useRevokeCvTerminal } from "@cv/core/hooks/useCv";
import {
  notificationKeys,
  useBrowserPushQuery,
  useDeleteTeamPreferenceMutation,
  useNotificationPreferencesQuery,
  usePushStateQuery,
  useTeamNotificationPreferencesQuery,
  useUpsertTeamPreferenceMutation,
} from "@cv/core/hooks/useNotificationPreferences";
import { useSeason } from "@cv/core/hooks/useSeason";
import { useSignOut } from "@/hooks/useSignOut";
import { teamsKeys, useAddTeamMutation, useDeleteTeamMutation, useSyncTeamLeagueMutation, useTeamLeagueQuery, useTeamsQuery, useUpdateTeamMutation } from "@cv/core/hooks/useTeams";
import { useYahooLeagues, useYahooTeams } from "@cv/core/hooks/useYahoo";
import {
  addPushDevice,
  getPreferences,
  getTeamPreferences,
  removePushDevice,
  testPush,
  updatePreferences,
  yahooAuthorize,
} from "@cv/core/lib/generated/calls";
import { ApiError, userMessage } from "@cv/core/lib/api-error";
import { unwrapWithMessage } from "@cv/core/lib/http";
import { scoringLabel } from "@cv/core/lib/category-format";
import { seasonLabel } from "@cv/core/lib/account";
import { autopilotLive } from "@cv/core/lib/ai-autonomy";
import { withPick } from "@cv/core/lib/alert-channels";
import { browserEnv, deviceLabel, pushSupport, subscribeBrowser, unsubscribeBrowser, type BrowserPush } from "@cv/core/platform/device-push";
import {
  DEMO_ACCOUNT_TEAMS,
  DEMO_CAPS,
  DEMO_LEAGUES,
  DEMO_CONNECTIONS,
  DEMO_PREFS,
  DEMO_PUSH_DEVICES,
  DEMO_THIS_BROWSER,
  DEMO_TEAMS,
  DEMO_TEAM_PREFS,
  DEMO_PHONES,
  DEMO_TERMINALS,
  DEMO_USER,
  DEMO_YAHOO_LEAGUES,
  DEMO_YAHOO_TEAMS,
  DEMO_FEATURES,
  DEMO_ACTING,
  demoDime,
  demoDimeChange,
  demoDimeTeam,
  idleDemoDime,
  demoLeagueDetail,
  type DemoDime,
} from "@cv/core/lib/account-demo";
import { sportOf } from "@cv/core/lib/sports";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { AiFeatures } from "@cv/core/types/ai";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { AppPhone } from "@cv/core/types/app-sign-in";
import type { CvTerminal } from "@cv/core/types/cv";
import type { NotificationPreference, NotificationTeamPreference, PushDevice, PushState } from "@cv/core/types/notifications";
import type { LeagueDetail, LeagueInfoRequest, TeamResponseData } from "@cv/core/types/team";
import type { YahooLeague, YahooTeam } from "@cv/core/types/yahoo";
import type { AccountModel, AddTeamModel, DimeState, Loaded, ModelStatus } from "@cv/core/desks/account/model";

function loaded<T>(q: UseQueryResult<T | null>): Loaded<NonNullable<T>> {
  return {
    data: (q.data as NonNullable<T> | null | undefined) ?? null,
    loading: q.isLoading,
    error: q.error ? userMessage(q.error) : null,
    refetch: () => void q.refetch(),
  };
}

// ---------------------------------------------------------------------------
// Live: the API, through the shared hooks
// ---------------------------------------------------------------------------

const useLiveLeague = (teamId: number | null): Loaded<LeagueDetail> => loaded(useTeamLeagueQuery(teamId));
const useLiveAccountTeams = (connectionId: number | null): Loaded<EspnAccountTeam[]> => loaded(useEspnAccountTeamsQuery(connectionId));
const useLiveYahooLeagues = (connectionId: number | null): Loaded<YahooLeague[]> => loaded(useYahooLeagues(connectionId));
const useLiveYahooTeams = (connectionId: number | null, leagueKey: string | null): Loaded<YahooTeam[]> => loaded(useYahooTeams(connectionId, leagueKey));
const useLivePrefs = (): Loaded<NotificationPreference> => loaded(useNotificationPreferencesQuery());
const useLiveTeamPrefs = (): Loaded<NotificationTeamPreference[]> => loaded(useTeamNotificationPreferencesQuery());
const useLiveTerminals = (): Loaded<CvTerminal[]> => loaded(useCvTerminalsQuery());
const useLivePhones = (): Loaded<AppPhone[]> => loaded(useAppPhonesQuery());
const useLivePush = (): Loaded<PushState> => loaded(usePushStateQuery());
const useLiveThisBrowser = (): Loaded<BrowserPush> => loaded(useBrowserPushQuery());

/** Dime's teams, the server's switches and the features, out of the AI desk's check-ins read: only with CV AI. */
function useLiveDime(): Loaded<DimeState> {
  const usage = useAiUsageQuery();
  const access = usage.data?.access === true;
  const { data, isLoading, error, refetch } = useAiCheckinsQuery(access);
  // Still loading until CV AI access is known, so a team never shows the no-AI controls first. A failed
  // access read is the AI desk switched off (AI_DISABLED), which counts as no CV AI; a failed check-ins
  // read with access is an error, since the team's AI levels are then unknown.
  const usageLoading = usage.isLoading;
  return useMemo(
    () => ({
      data: access && data ? { teams: data.teams, acting: data.acting ?? null, features: data.features ?? null } : null,
      loading: usageLoading || (access && isLoading),
      error: access && error ? userMessage(error) : null,
      refetch: () => void refetch(),
    }),
    [access, data, usageLoading, isLoading, error, refetch]
  );
}

/** The add-team flow's needs, from the API. The Week desk uses this on its own. */
export function useLiveAddTeam(): AddTeamModel {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const connections = useConnectionsQuery();
  const season = useSeason();
  const connect = useConnectEspnMutation();
  const add = useAddTeamMutation({ silent: true });
  const connectAsync = connect.mutateAsync;
  const addAsync = add.mutateAsync;

  const connectEspn = useCallback(
    async (body: { espn_s2: string; swid: string }) => {
      const res = await connectAsync(body);
      if (!res.data) throw new Error(res.message || "ESPN did not answer");
      return { connection: res.data, message: res.message };
    },
    [connectAsync]
  );
  const addTeam = useCallback(
    async (body: LeagueInfoRequest) => {
      const res = await addAsync(body);
      if (res.status !== "success") throw new Error(res.message || "The team was not added");
      const teamId = res.team_id ?? res.data?.team_id;
      if (teamId == null) throw new Error("The team was not added");
      // The caller selects and opens the team: the list must hold it by then,
      // or the desks read the new id as a team that is gone.
      await queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
      const league = res.data?.league ?? null;
      if (res.already_exists) toast.info(`${body.team_name} is already here.`);
      else if (res.moved_from_season != null) toast.success(`${body.team_name} rolled over to ${seasonLabel("espn", body.year, body.sport)}.`);
      else toast.success(league?.settings_synced ? `${body.team_name} added: ${scoringLabel(league)}.` : `${body.team_name} added.`);
      return { teamId };
    },
    [addAsync, queryClient]
  );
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
    () => ({
      demo: false,
      connections: connections.data ?? [],
      seasonKey: season.key,
      connectEspn,
      useAccountTeams: useLiveAccountTeams,
      addTeam,
      startYahoo,
      useYahooLeagues: useLiveYahooLeagues,
      useYahooTeams: useLiveYahooTeams,
    }),
    [connections.data, season.key, connectEspn, addTeam, startYahoo]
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
  const saveTeamPrefs = useUpsertTeamPreferenceMutation();
  const clearTeamPrefs = useDeleteTeamPreferenceMutation();
  const setAutopilot = useSetAiAutopilot();
  const setFeatures = useSetAiFeatures();
  const revokeTerminal = useRevokeCvTerminal();
  const revokePhone = useRevokeAppPhone();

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
  const saveTeamPrefsAsync = saveTeamPrefs.mutateAsync;
  const clearTeamPrefsAsync = clearTeamPrefs.mutateAsync;
  const setAutopilotAsync = setAutopilot.mutateAsync;
  const setFeaturesAsync = setFeatures.mutateAsync;
  const revokeTerminalAsync = revokeTerminal.mutateAsync;
  const revokePhoneAsync = revokePhone.mutateAsync;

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
    usePrefs: useLivePrefs,
    patchPrefs: async (patch) => {
      // The stored set as it stands, so a change lands on what is stored now and nothing else moves. The
      // delivery goes back only when the patch names it: read back, an account that never picked would
      // store "email", and its first device turning push on would then leave it on email.
      const current = await getPreferences({ getToken });
      const { delivery: _read, ...rest } = current;
      void _read;
      const change = patch(current);
      const saved = await updatePreferences({ getToken, body: { ...rest, ...change } });
      // A read still on its way began before this save: drop it, so it can't land over what was saved
      await queryClient.cancelQueries({ queryKey: notificationKeys.preferences(), exact: true });
      queryClient.setQueryData(notificationKeys.preferences(), saved);
      if ("delivery" in change) void queryClient.invalidateQueries({ queryKey: notificationKeys.push(), exact: true });
    },
    useTeamPrefs: useLiveTeamPrefs,
    saveTeamPrefs: async (teamId, data) => {
      await saveTeamPrefsAsync({ teamId, data });
    },
    pickTeamChannel: async (teamId, kind, channel) => {
      // The team's picks as stored now, not as this page last read them (the save sends the whole map)
      const stored = await getTeamPreferences({ getToken }, []);
      const current = stored.find((p) => p.team_id === teamId);
      await saveTeamPrefsAsync({ teamId, data: { channels: withPick(current?.channels, kind, channel) } });
    },
    clearTeamPrefs: async (teamId) => {
      await clearTeamPrefsAsync(teamId);
    },
    usePush: useLivePush,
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
    useDime: useLiveDime,
    setDime: (teamId, change) => setAutopilotAsync({ teamId, change }),
    setFeatures: async (change) => {
      await setFeaturesAsync(change);
    },
    useTerminals: useLiveTerminals,
    revokeTerminal: (terminalId) => revokeTerminalAsync(terminalId),
    usePhones: useLivePhones,
    revokePhone: (phoneId) => revokePhoneAsync(phoneId),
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

interface DemoState {
  teams: TeamResponseData[];
  connections: ProviderConnection[];
  accountTeams: EspnAccountTeam[];
  prefs: NotificationPreference;
  teamPrefs: NotificationTeamPreference[];
  /** The account's push devices, and this browser's endpoint once push is on here. */
  pushDevices: PushDevice[];
  thisEndpoint: string | null;
  terminals: CvTerminal[];
  phones: AppPhone[];
  dime: DemoDime[];
  features: AiFeatures;
  selectedTeamId: number | null;
  nextTeamId: number;
  set: (patch: Partial<DemoState> | ((s: DemoState) => Partial<DemoState>)) => void;
}

const useDemoStore = create<DemoState>()((set) => ({
  teams: DEMO_TEAMS,
  connections: DEMO_CONNECTIONS,
  accountTeams: DEMO_ACCOUNT_TEAMS,
  prefs: DEMO_PREFS,
  teamPrefs: DEMO_TEAM_PREFS,
  pushDevices: DEMO_PUSH_DEVICES,
  thisEndpoint: null,
  terminals: DEMO_TERMINALS,
  phones: DEMO_PHONES,
  dime: demoDime(),
  features: DEMO_FEATURES,
  selectedTeamId: 1,
  nextTeamId: 4,
  set: (patch) => set(patch),
}));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ready = <T,>(data: T | null): Loaded<T> => ({ data, loading: false, error: null, refetch: () => {} });

const useDemoLeague = (teamId: number | null): Loaded<LeagueDetail> => {
  const teams = useDemoStore((s) => s.teams);
  return useMemo(() => ready<LeagueDetail>(teamId != null ? demoLeagueDetail(teamId, teams) : null), [teamId, teams]);
};
const useDemoAccountTeams = (connectionId: number | null): Loaded<EspnAccountTeam[]> => {
  const list = useDemoStore((s) => s.accountTeams);
  return useMemo(() => ready(connectionId === 1 ? list : []), [connectionId, list]);
};
const useDemoYahooLeagues = (connectionId: number | null): Loaded<YahooLeague[]> =>
  useMemo(() => ready(connectionId != null ? DEMO_YAHOO_LEAGUES : []), [connectionId]);
const useDemoYahooTeams = (connectionId: number | null, leagueKey: string | null): Loaded<YahooTeam[]> =>
  useMemo(() => ready(connectionId != null && leagueKey ? (DEMO_YAHOO_TEAMS[leagueKey] ?? []) : []), [connectionId, leagueKey]);
const useDemoPrefs = (): Loaded<NotificationPreference> => ready(useDemoStore((s) => s.prefs));
const useDemoTeamPrefs = (): Loaded<NotificationTeamPreference[]> => ready(useDemoStore((s) => s.teamPrefs));
const useDemoTerminals = (): Loaded<CvTerminal[]> => ready(useDemoStore((s) => s.terminals));
const useDemoPhones = (): Loaded<AppPhone[]> => ready(useDemoStore((s) => s.phones));
const useDemoPush = (): Loaded<PushState> => {
  const delivery = useDemoStore((s) => s.prefs.delivery);
  const devices = useDemoStore((s) => s.pushDevices);
  return useMemo(() => ready<PushState>({ enabled: true, public_key: "demo", delivery: delivery ?? "email", devices }), [delivery, devices]);
};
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
const useDemoDime = (): Loaded<DimeState> => {
  const teams = useDemoStore((s) => s.teams);
  const dime = useDemoStore((s) => s.dime);
  const prefs = useDemoStore((s) => s.prefs);
  const teamPrefs = useDemoStore((s) => s.teamPrefs);
  const features = useDemoStore((s) => s.features);
  return useMemo(
    () =>
      ready<DimeState>({
        // Every team of the account, as the server lists them for CV AI; one never switched on reads idle
        teams: teams.map((t) =>
          demoDimeTeam(dime.find((d) => d.team_id === t.team_id) ?? idleDemoDime(t.team_id), prefs, teamPrefs.find((p) => p.team_id === t.team_id))
        ),
        acting: DEMO_ACTING,
        features,
      }),
    [teams, dime, prefs, teamPrefs, features]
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

/** A team's override with `patch` written over it, added when the team had none (as the server's upsert). */
function upsertTeamPrefs(list: NotificationTeamPreference[], teamId: number, patch: Partial<NotificationTeamPreference>): NotificationTeamPreference[] {
  const blank: NotificationTeamPreference = {
    team_id: teamId,
    has_override: true,
    lineup_alerts_enabled: null,
    alert_minutes_before: null,
    auto_lineup_enabled: null,
    late_scratch_level: null,
    daily_actions_level: null,
    email: null,
    channels: null,
  };
  // As the server stores them: no picks left is none (null), every alert by the account's again
  const write = "channels" in patch ? { ...patch, channels: patch.channels && Object.keys(patch.channels).length ? patch.channels : null } : patch;
  const found = list.some((p) => p.team_id === teamId);
  return found ? list.map((p) => (p.team_id === teamId ? { ...p, ...write, has_override: true } : p)) : [...list, { ...blank, ...write }];
}

/** The team a request names: ESPN numbers each sport's leagues apart, so the sport is part of it. */
const sameTeam = (body: LeagueInfoRequest, of: { sport?: string | null; league_id: number; team_name: string }): boolean =>
  of.league_id === body.league_id && of.team_name === body.team_name && sportOf(of.sport) === sportOf(body.sport);

/** A connected ESPN account's teams, with one of them now tracked. */
function trackOnAccount(list: EspnAccountTeam[], body: LeagueInfoRequest, teamId: number): EspnAccountTeam[] {
  return list.map((t) => (sameTeam(body, t) ? { ...t, tracked_team_id: teamId } : t));
}

function demoTeam(id: number, body: LeagueInfoRequest, connectionId: number | null): TeamResponseData {
  const yahoo = body.provider === "yahoo";
  return {
    team_id: id,
    league_info: {
      provider: yahoo ? "yahoo" : "espn",
      sport: body.sport ?? "nba",
      league_id: body.league_id,
      team_name: body.team_name,
      league_name: body.league_name ?? null,
      year: body.year,
      yahoo_team_key: body.yahoo_team_key ?? null,
      espn_team_id: null,
      scoring_preview: body.scoring_preview ?? null,
      has_espn_credentials: !yahoo && connectionId != null,
      has_yahoo_credentials: yahoo,
    },
    league: null,
    capabilities: yahoo ? DEMO_TEAMS[2].capabilities : DEMO_CAPS[sportOf(body.sport).key],
  };
}

export function useDemoAddTeam(): AddTeamModel {
  const connections = useDemoStore((s) => s.connections);
  const set = useDemoStore((s) => s.set);
  const [, setBusy] = useState(false);

  const connectEspn = useCallback(
    async (body: { espn_s2: string; swid: string }) => {
      setBusy(true);
      await wait(700);
      setBusy(false);
      if (body.swid.replace(/[{}\s]/g, "").toUpperCase().endsWith("BAD")) {
        throw new Error("ESPN rejected these cookies — copy espn_s2 and SWID again while logged in to ESPN (demo: a SWID ending in BAD is refused)");
      }
      const existing = connections.find((c) => c.provider === "espn");
      const now = new Date().toISOString();
      const connection: ProviderConnection = existing
        ? { ...existing, status: "ok", verified_at: now, auth_failed_at: null, updated_at: now }
        : { id: 3, provider: "espn", account_hint: `…${body.swid.replace(/[{}\s]/g, "").slice(-4).toUpperCase()}`, status: "ok", verified_at: now, auth_failed_at: null, created_at: now, updated_at: now, teams: [] };
      set((s) => ({ connections: existing ? s.connections.map((c) => (c.id === connection.id ? connection : c)) : [...s.connections, connection] }));
      return { connection, message: existing ? "ESPN cookies updated (demo)" : "ESPN account connected (demo)" };
    },
    [connections, set]
  );

  const addTeam = useCallback(async (body: LeagueInfoRequest) => {
    await wait(500);
    const s = useDemoStore.getState();
    const dup = s.teams.find((t) => sameTeam(body, t.league_info));
    if (dup) return { teamId: dup.team_id };
    if (body.provider !== "yahoo" && body.espn_connection_id == null && !body.espn_s2 && body.team_name.toLowerCase().includes("private")) {
      throw new Error("This ESPN league is private and no credentials were sent — connect the ESPN account first (demo)");
    }
    const connectionId = body.provider === "yahoo" ? (body.yahoo_connection_id ?? null) : (body.espn_connection_id ?? null);
    const team = demoTeam(s.nextTeamId, body, connectionId);
    const row = { team_id: team.team_id, team_name: body.team_name, league_name: body.league_name ?? null, league_id: body.league_id, year: body.year };
    s.set({
      teams: [...s.teams, team],
      nextTeamId: s.nextTeamId + 1,
      selectedTeamId: team.team_id,
      connections: s.connections.map((c) => (c.id === connectionId ? { ...c, teams: [...c.teams, row] } : c)),
      accountTeams: connectionId === 1 ? trackOnAccount(s.accountTeams, body, team.team_id) : s.accountTeams,
      teamPrefs: [...s.teamPrefs, { team_id: team.team_id, has_override: false, lineup_alerts_enabled: null, alert_minutes_before: null, auto_lineup_enabled: null, late_scratch_level: null, daily_actions_level: null, email: null, channels: null }],
    });
    toast.success(`${body.team_name} added (demo)`);
    return { teamId: team.team_id };
  }, []);

  const startYahoo = useCallback(async (returnTo: string) => {
    await wait(600);
    const joiner = returnTo.includes("?") ? "&" : "?";
    window.location.assign(`${returnTo}${joiner}demo&yahoo_connected=true&yahoo_connection=2`);
  }, []);

  return useMemo(
    () => ({
      demo: true,
      connections,
      seasonKey: "2026-27",
      connectEspn,
      useAccountTeams: useDemoAccountTeams,
      addTeam,
      startYahoo,
      useYahooLeagues: useDemoYahooLeagues,
      useYahooTeams: useDemoYahooTeams,
    }),
    [connections, connectEspn, addTeam, startYahoo]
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
    usePrefs: useDemoPrefs,
    patchPrefs: async (patch) => {
      await wait(300);
      set((s) => ({ prefs: { ...s.prefs, ...patch(s.prefs) } }));
    },
    useTeamPrefs: useDemoTeamPrefs,
    saveTeamPrefs: async (teamId, data) => {
      await wait(300);
      set((s) => ({ teamPrefs: upsertTeamPrefs(s.teamPrefs, teamId, data) }));
      toast.success("Team settings saved (demo)");
    },
    pickTeamChannel: async (teamId, kind, channel) => {
      await wait(300);
      set((s) => {
        const current = s.teamPrefs.find((p) => p.team_id === teamId);
        return { teamPrefs: upsertTeamPrefs(s.teamPrefs, teamId, { channels: withPick(current?.channels, kind, channel) }) };
      });
      toast.success("Team settings saved (demo)");
    },
    clearTeamPrefs: async (teamId) => {
      await wait(300);
      set((s) => ({
        teamPrefs: s.teamPrefs.map((p) =>
          p.team_id === teamId
            ? { team_id: teamId, has_override: false, lineup_alerts_enabled: null, alert_minutes_before: null, auto_lineup_enabled: null, late_scratch_level: null, daily_actions_level: null, email: null, channels: null }
            : p
        ),
      }));
      toast.success("Back to the account's settings (demo)");
    },
    // Push: nothing asks the browser; the devices and the choice stay in memory
    usePush: useDemoPush,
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
    // Dime runs on every demo team: every change stays in memory, as the server would make it
    useDime: useDemoDime,
    setDime: async (teamId, change) => {
      await wait(300);
      const st = useDemoStore.getState();
      if (!st.teams.some((t) => t.team_id === teamId)) throw new Error("Team not found (demo)");
      const d = st.dime.find((x) => x.team_id === teamId) ?? idleDemoDime(teamId);
      const override = st.teamPrefs.find((p) => p.team_id === teamId);
      const team = demoDimeTeam(d, st.prefs, override);
      const current = { lineup_alerts_enabled: override?.lineup_alerts_enabled ?? null, auto_lineup_enabled: override?.auto_lineup_enabled ?? null };
      const { dime, lineup, lateScratch, dailyActions } = demoDimeChange(d, team, current, change);
      const levels = { ...(lateScratch ? { late_scratch_level: lateScratch } : {}), ...(dailyActions ? { daily_actions_level: dailyActions } : {}) };
      const patch = lineup || lateScratch || dailyActions ? { ...lineup, ...levels } : null;
      set((s) => ({
        dime: s.dime.some((x) => x.team_id === teamId) ? s.dime.map((x) => (x.team_id === teamId ? dime : x)) : [...s.dime, dime],
        teamPrefs: patch ? upsertTeamPrefs(s.teamPrefs, teamId, patch) : s.teamPrefs,
        features: change.autopilot ? { memory: true, draft_rooms: true } : s.features,
      }));
      return demoDimeTeam(dime, useDemoStore.getState().prefs, useDemoStore.getState().teamPrefs.find((p) => p.team_id === teamId));
    },
    setFeatures: async (change) => {
      await wait(300);
      set((s) => ({ features: { ...s.features, ...change } }));
    },
    useTerminals: useDemoTerminals,
    revokeTerminal: async (terminalId) => {
      await wait(300);
      set((s) => ({ terminals: s.terminals.filter((t) => t.id !== terminalId) }));
      toast.success("That terminal is signed out (demo)");
    },
    usePhones: useDemoPhones,
    revokePhone: async (phoneId) => {
      await wait(300);
      set((s) => ({ phones: s.phones.filter((p) => p.id !== phoneId) }));
      toast.success("That phone is signed out (demo)");
    },
    user: DEMO_USER,
    signOut: () => toast.info("Demo: nothing to sign out of"),
    openProfile: null,
  };
}
