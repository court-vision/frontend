/**
 * The account's settings, read and saved: how its alerts go, what runs by itself on each team, Dime's side
 * and what is signed in. The website's Account desk and the app's Account share them; the sample account
 * keeps every change in this page's memory.
 */
import { useMemo } from "react";
import { useQueryClient, type QueryClient, type UseQueryResult } from "@tanstack/react-query";
import { create } from "zustand";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { aiKeys, useAiCheckinsQuery, useAiUsageQuery, useSetAiAutopilot, useSetAiFeatures } from "@cv/core/hooks/useAi";
import { useAppPhonesQuery, useRevokeAppPhone } from "@cv/core/hooks/useAppSignIn";
import { useCvTerminalsQuery, useRevokeCvTerminal } from "@cv/core/hooks/useCv";
import {
  notificationKeys,
  useDeleteTeamPreferenceMutation,
  useNotificationPreferencesQuery,
  usePushStateQuery,
  useTeamNotificationPreferencesQuery,
  useUpsertTeamPreferenceMutation,
} from "@cv/core/hooks/useNotificationPreferences";
import type { DimeState, Loaded, SettingsModel } from "@cv/core/desks/account/model";
import type { TeamPick, TeamSettings } from "@cv/core/desks/account/table";
import { AUTOMATION_FIELDS, alertsBack, fillsWithAccount } from "@cv/core/lib/account";
import {
  DEMO_ACCOUNT_TEAMS,
  DEMO_ACTING,
  DEMO_CONNECTIONS,
  DEMO_FEATURES,
  DEMO_PHONES,
  DEMO_PREFS,
  DEMO_PUSH_DEVICES,
  DEMO_TEAM_PREFS,
  DEMO_TEAMS,
  DEMO_TERMINALS,
  demoDime,
  demoDimeChange,
  demoDimeTeam,
  idleDemoDime,
  type DemoDime,
} from "@cv/core/lib/account-demo";
import { withPicks } from "@cv/core/lib/alert-channels";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { getPreferences, getTeamPreferences, listCheckins, updatePreferences } from "@cv/core/lib/generated/calls";
import type { GetTokenFn } from "@cv/core/lib/http";
import type { AiAutopilotChange, AiAutopilotTeam, AiFeatures, AiUsage } from "@cv/core/types/ai";
import type { AppPhone } from "@cv/core/types/app-sign-in";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { CvTerminal } from "@cv/core/types/cv";
import type { NotificationPreference, NotificationTeamPreference, NotificationTeamPreferenceRequest, PushDevice, PushState } from "@cv/core/types/notifications";
import type { TeamResponseData } from "@cv/core/types/team";

/** A query as the desk's parts read it. Asked again while it is being read, it is read once. */
export function loaded<T>(q: UseQueryResult<T | null>): Loaded<NonNullable<T>> {
  return {
    data: (q.data as NonNullable<T> | null | undefined) ?? null,
    loading: q.isLoading,
    error: q.error ? userMessage(q.error) : null,
    refetch: () => void q.refetch({ cancelRefetch: false }),
  };
}

/** A pick, saved in its order: the team's own settings first (alerts' ways over the ones it has), then Dime's side. */
async function savePick(
  pick: TeamPick,
  stored: TeamSettings,
  save: (data: NotificationTeamPreferenceRequest) => Promise<unknown>,
  change: (change: AiAutopilotChange) => Promise<unknown>
): Promise<void> {
  const { channels, levels, dime } = pick(stored) ?? {};
  if (channels || levels) await save({ ...levels, ...(channels ? { channels: withPicks(stored.override?.channels, channels) } : {}) });
  if (dime) await change(dime);
}

// ---------------------------------------------------------------------------
// Live: the API, through the shared hooks
// ---------------------------------------------------------------------------

const useLivePrefs = (): Loaded<NotificationPreference> => loaded(useNotificationPreferencesQuery());
const useLiveTeamPrefs = (): Loaded<NotificationTeamPreference[]> => loaded(useTeamNotificationPreferencesQuery());
const useLiveTerminals = (): Loaded<CvTerminal[]> => loaded(useCvTerminalsQuery());
const useLivePhones = (): Loaded<AppPhone[]> => loaded(useAppPhonesQuery());
const useLivePush = (): Loaded<PushState> => loaded(usePushStateQuery());

/** Why it isn't known whether the account has CV AI. The AI desk switched off (AI_DISABLED) is an answer: it has none. */
export const accessUnknown = ({ data, error }: { data?: AiUsage; error: unknown }): string | null =>
  data || !error || toApiError(error).code === "AI_DISABLED" ? null : userMessage(error);

/** Dime's teams, the server's switches and the features, out of the AI desk's check-ins read: only with CV AI. */
function useLiveDime(): Loaded<DimeState> {
  const usage = useAiUsageQuery();
  const access = usage.data?.access === true;
  const checkins = useAiCheckinsQuery(access);
  const { data, isLoading } = checkins;
  // Still loading until CV AI access is known, so a team never shows the no-AI controls first. A failed read of it, or
  // of the check-ins, is an error: what Dime runs on a team is then unknown.
  const usageLoading = usage.isLoading;
  const error = access ? checkins.error && userMessage(checkins.error) : accessUnknown(usage);
  const { refetch } = access ? checkins : usage;
  return useMemo(
    () => ({
      data: access && data ? { teams: data.teams, acting: data.acting ?? null, features: data.features ?? null } : null,
      loading: usageLoading || (access && isLoading),
      error,
      refetch: () => void refetch({ cancelRefetch: false }),
    }),
    [access, data, usageLoading, isLoading, error, refetch]
  );
}

interface Writers {
  getToken: GetTokenFn;
  userId: string | null | undefined;
  queryClient: QueryClient;
  saveTeam: (save: { teamId: number; data: NotificationTeamPreferenceRequest }) => Promise<unknown>;
  clearTeam: (teamId: number) => Promise<unknown>;
  setAutopilot: (save: { teamId: number; change: AiAutopilotChange }) => Promise<unknown>;
}

/** The saves of the account's settings and of a team's, each worked out from what is stored when it is made. */
export function liveSaves({ getToken, userId, queryClient, saveTeam, clearTeam, setAutopilot }: Writers): Pick<SettingsModel, "patchPrefs" | "saveTeamPrefs" | "changeTeam" | "clearTeamAlerts"> {
  const keys = { prefs: notificationKeys.preferences(), teams: notificationKeys.teamPreferences(), dime: aiKeys.checkins(userId) };
  /**
   * The server's answer, on screen. A read still on its way began before it: dropped, so it can't land over it. An answer that
   * comes after whoever asked has signed out is kept from the next person here. Where the screen's copy changed since `asked`,
   * nobody can say which of the two is newer, so it is read once more.
   */
  const show = async (queryKey: readonly unknown[], data: unknown, asked = Infinity) => {
    if ((await getToken()) == null) return;
    if ((queryClient.getQueryState(queryKey)?.dataUpdatedAt ?? 0) >= asked) return void queryClient.invalidateQueries({ queryKey, exact: true });
    await queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData(queryKey, data);
  };
  /** Dime's table holds the levels below AI too, so it is read again once one of them was written here. */
  const levelsRead = async (written: object) => {
    if (AUTOMATION_FIELDS.some((f) => f in written)) await queryClient.invalidateQueries({ queryKey: keys.dime });
  };
  const saveLevels = async (teamId: number, data: NotificationTeamPreferenceRequest) => {
    await saveTeam({ teamId, data });
    await levelsRead(data);
  };
  /** A team as it is stored now. The screen takes what was read too. */
  const readTeam = async (teamId: number): Promise<TeamSettings> => {
    const asked = Date.now();
    const [base, teams, dime] = await Promise.all([
      getPreferences({ getToken }),
      getTeamPreferences({ getToken }, []),
      // An account with CV AI has read it before, since nothing can be picked until it has
      queryClient.getQueryData(keys.dime) ? listCheckins({ getToken }) : null,
    ]);
    await Promise.all([show(keys.prefs, base, asked), show(keys.teams, teams, asked), dime && show(keys.dime, dime, asked)]);
    return { teamId, base, override: teams.find((p) => p.team_id === teamId), pilot: dime?.teams.find((t) => t.team_id === teamId) ?? null };
  };
  /** A save that failed may be stored all the same, whole or in part (its answer was lost), so what is stored is read again. */
  const orReread =
    <Asked extends unknown[]>(save: (...asked: Asked) => Promise<void>) =>
    async (...asked: Asked): Promise<void> => {
      try {
        await save(...asked);
      } catch (error) {
        for (const queryKey of Object.values(keys)) void queryClient.invalidateQueries({ queryKey, exact: true });
        throw error;
      }
    };
  return {
    patchPrefs: orReread(async (patch: (current: NotificationPreference) => Partial<NotificationPreference>) => {
      // The stored set as it stands, so a change lands on what is stored now and nothing else moves. The
      // delivery goes back only when the patch names it: read back, an account that never picked would
      // store "email", and its first device turning push on would then leave it on email.
      const current = await getPreferences({ getToken });
      const { delivery: _read, ...rest } = current;
      void _read;
      const change = patch(current);
      if (change.lineup_alerts_enabled && !current.lineup_alerts_enabled) {
        const hung = (await getTeamPreferences({ getToken }, [])).filter(fillsWithAccount);
        for (const { team_id } of hung) await saveTeam({ teamId: team_id, data: { auto_lineup_enabled: false } });
      }
      const saved = await updatePreferences({ getToken, body: { ...rest, ...change } });
      await show(keys.prefs, saved);
      if ("delivery" in change) void queryClient.invalidateQueries({ queryKey: notificationKeys.push(), exact: true });
      await levelsRead(change);
    }),
    saveTeamPrefs: orReread(saveLevels),
    changeTeam: orReread(async (teamId: number, pick: TeamPick) =>
      savePick(
        pick,
        await readTeam(teamId),
        (data) => saveLevels(teamId, data),
        (change) => setAutopilot({ teamId, change })
      )
    ),
    clearTeamAlerts: orReread(async (teamId: number) => {
      const { base, override } = await readTeam(teamId);
      const patch = alertsBack(base, override);
      if (patch) return saveLevels(teamId, patch);
      await clearTeam(teamId);
      await queryClient.invalidateQueries({ queryKey: keys.dime });
    }),
  };
}

/** `silent`: a team's save says nothing by itself. */
export function useLiveSettings({ silent = false }: { silent?: boolean } = {}): SettingsModel {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  const { mutateAsync: saveTeam } = useUpsertTeamPreferenceMutation({ silent });
  const { mutateAsync: clearTeam } = useDeleteTeamPreferenceMutation();
  const { mutateAsync: setAutopilot } = useSetAiAutopilot();
  const { mutateAsync: setFeatures } = useSetAiFeatures();
  const { mutateAsync: revokeTerminal } = useRevokeCvTerminal();
  const { mutateAsync: revokePhone } = useRevokeAppPhone();

  return useMemo<SettingsModel>(
    () => ({
      ...liveSaves({ getToken, userId, queryClient, saveTeam, clearTeam, setAutopilot }),
      usePrefs: useLivePrefs,
      useTeamPrefs: useLiveTeamPrefs,
      usePush: useLivePush,
      useDime: useLiveDime,
      setFeatures: async (change) => {
        await setFeatures(change);
      },
      useTerminals: useLiveTerminals,
      revokeTerminal: (terminalId) => revokeTerminal(terminalId),
      usePhones: useLivePhones,
      revokePhone: (phoneId) => revokePhone(phoneId),
    }),
    [getToken, userId, queryClient, saveTeam, clearTeam, setAutopilot, setFeatures, revokeTerminal, revokePhone]
  );
}

// ---------------------------------------------------------------------------
// Demo: a made-up account, every write in memory
// ---------------------------------------------------------------------------

export interface DemoState {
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

export const useDemoStore = create<DemoState>()((set) => ({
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

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const ready = <T,>(data: T | null): Loaded<T> => ({ data, loading: false, error: null, refetch: () => {} });

/** What a team's settings start from: nothing of its own. */
export const NO_OVERRIDE: Omit<NotificationTeamPreference, "team_id"> = {
  has_override: false,
  lineup_alerts_enabled: null,
  alert_minutes_before: null,
  auto_lineup_enabled: null,
  late_scratch_level: null,
  daily_actions_level: null,
  email: null,
  channels: null,
};

const useDemoPrefs = (): Loaded<NotificationPreference> => ready(useDemoStore((s) => s.prefs));
const useDemoTeamPrefs = (): Loaded<NotificationTeamPreference[]> => ready(useDemoStore((s) => s.teamPrefs));
const useDemoTerminals = (): Loaded<CvTerminal[]> => ready(useDemoStore((s) => s.terminals));
const useDemoPhones = (): Loaded<AppPhone[]> => ready(useDemoStore((s) => s.phones));
const useDemoPush = (): Loaded<PushState> => {
  const delivery = useDemoStore((s) => s.prefs.delivery);
  const devices = useDemoStore((s) => s.pushDevices);
  return useMemo(() => ready<PushState>({ enabled: true, public_key: "demo", delivery: delivery ?? "email", devices }), [delivery, devices]);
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

/** A team's override with `patch` written over it, added when the team had none (as the server's upsert). */
function upsertTeamPrefs(list: NotificationTeamPreference[], teamId: number, patch: Partial<NotificationTeamPreference>): NotificationTeamPreference[] {
  // As the server stores them: no picks left is none (null), every alert by the account's again
  const write = "channels" in patch ? { ...patch, channels: patch.channels && Object.keys(patch.channels).length ? patch.channels : null } : patch;
  const found = list.some((p) => p.team_id === teamId);
  return found
    ? list.map((p) => (p.team_id === teamId ? { ...p, ...write, has_override: true } : p))
    : [...list, { ...NO_OVERRIDE, team_id: teamId, ...write, has_override: true }];
}

const { set } = useDemoStore.getState();

const dimeTeam = (d: DemoDime): AiAutopilotTeam => {
  const s = useDemoStore.getState();
  return demoDimeTeam(d, s.prefs, s.teamPrefs.find((p) => p.team_id === d.team_id));
};

const demoSaveTeam = (teamId: number, data: NotificationTeamPreferenceRequest) => set((s) => ({ teamPrefs: upsertTeamPrefs(s.teamPrefs, teamId, data) }));

/** Dime runs on every demo team: every change stays in memory, as the server would make it. */
function demoSetDime(teamId: number, change: AiAutopilotChange): AiAutopilotTeam {
  const st = useDemoStore.getState();
  if (!st.teams.some((t) => t.team_id === teamId)) throw new Error("Team not found (demo)");
  const d = st.dime.find((x) => x.team_id === teamId) ?? idleDemoDime(teamId);
  const override = st.teamPrefs.find((p) => p.team_id === teamId);
  const current = { lineup_alerts_enabled: override?.lineup_alerts_enabled ?? null, auto_lineup_enabled: override?.auto_lineup_enabled ?? null };
  const { dime, lineup, lateScratch, dailyActions } = demoDimeChange(d, dimeTeam(d), current, change);
  const levels = { ...(lateScratch ? { late_scratch_level: lateScratch } : {}), ...(dailyActions ? { daily_actions_level: dailyActions } : {}) };
  const patch = lineup || lateScratch || dailyActions ? { ...lineup, ...levels } : null;
  set((s) => ({
    dime: s.dime.some((x) => x.team_id === teamId) ? s.dime.map((x) => (x.team_id === teamId ? dime : x)) : [...s.dime, dime],
    teamPrefs: patch ? upsertTeamPrefs(s.teamPrefs, teamId, patch) : s.teamPrefs,
    features: change.autopilot ? { memory: true, draft_rooms: true } : s.features,
  }));
  return dimeTeam(dime);
}

const demoTeam = (teamId: number): TeamSettings => {
  const { prefs, teamPrefs, dime } = useDemoStore.getState();
  return { teamId, base: prefs, override: teamPrefs.find((p) => p.team_id === teamId), pilot: dimeTeam(dime.find((d) => d.team_id === teamId) ?? idleDemoDime(teamId)) };
};

const demoSettings = (silent: boolean): SettingsModel => ({
  usePrefs: useDemoPrefs,
  patchPrefs: async (patch) => {
    await wait(300);
    set((s) => ({ prefs: { ...s.prefs, ...patch(s.prefs) } }));
  },
  useTeamPrefs: useDemoTeamPrefs,
  saveTeamPrefs: async (teamId, data) => {
    await wait(300);
    demoSaveTeam(teamId, data);
    if (!silent) toast.success("Team settings saved (demo)");
  },
  changeTeam: async (teamId, pick) => {
    await wait(300);
    await savePick(
      pick,
      demoTeam(teamId),
      async (data) => {
        demoSaveTeam(teamId, data);
        if (!silent) toast.success("Team settings saved (demo)");
      },
      async (change) => demoSetDime(teamId, change)
    );
  },
  clearTeamAlerts: async (teamId) => {
    await wait(300);
    const { base, override } = demoTeam(teamId);
    const patch = alertsBack(base, override);
    if (patch) demoSaveTeam(teamId, patch);
    else set((s) => ({ teamPrefs: s.teamPrefs.map((p) => (p.team_id === teamId ? { ...NO_OVERRIDE, team_id: teamId } : p)) }));
    toast.success("Back to the account's settings (demo)");
  },
  usePush: useDemoPush,
  useDime: useDemoDime,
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
});

/** The sample account's settings: on the website, and in the app, whose table shows a save itself. */
export const DEMO_SETTINGS = demoSettings(false);
export const DEMO_SETTINGS_SILENT = demoSettings(true);
