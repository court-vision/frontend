/**
 * Account's one table as a screen uses it: every team's column, and the picks. A pick shows at once and is
 * saved behind it, one after another; one that is refused goes back to what is stored, and says so.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { appKeys } from "@cv/core/hooks/useAppSignIn";
import { useConnectionsQuery } from "@cv/core/hooks/useConnections";
import { useTeamsQuery } from "@cv/core/hooks/useTeams";
import type { AccountModel, Loaded, SettingsModel } from "@cv/core/desks/account/model";
import { DEMO_SETTINGS_SILENT, loaded, ready, useDemoStore, useLiveSettings } from "@cv/core/desks/account/settings";
import {
  accountPick,
  afterAccount,
  afterEarly,
  afterWrite,
  alertBandPick,
  alertPick,
  autoBandPick,
  autoPick,
  headSub,
  type HeadSub,
  type TeamSettings,
  type TeamWrite,
} from "@cv/core/desks/account/table";
import { connectionForTeam, quietTeam, teamName } from "@cv/core/lib/account";
import { DEMO_USER } from "@cv/core/lib/account-demo";
import type { AlertRow } from "@cv/core/lib/alert-channels";
import type { RunLevel } from "@cv/core/lib/ai-autonomy";
import { userMessage } from "@cv/core/lib/api-error";
import { whoIsSignedIn } from "@cv/core/lib/generated/calls";
import type { AiAutomationName, AiFeatures } from "@cv/core/types/ai";
import type { ProviderConnection } from "@cv/core/types/connections";
import type { AlertChannel, NotificationPreference, PushState } from "@cv/core/types/notifications";
import type { TeamResponseData } from "@cv/core/types/team";

/** The app on this phone, as the server knows it. */
export interface ThisPhone {
  email: string | null;
  name: string | null;
  signedInAt: string;
}

/** What the app's Account is drawn from: the settings, with the teams they are about and who is signed in. */
export interface AccountSource extends SettingsModel, Pick<AccountModel, "demo"> {
  teams: Loaded<TeamResponseData[]>;
  connections: Loaded<ProviderConnection[]>;
  me: Loaded<ThisPhone>;
}

export function useLiveAccount(): AccountSource {
  const { getToken, isSignedIn, userId } = useAuth();
  const settings = useLiveSettings({ silent: true });
  const teams = loaded(useTeamsQuery());
  const connections = loaded(useConnectionsQuery());
  const me = loaded(
    useQuery({
      queryKey: [...appKeys.all, "me", userId],
      queryFn: async ({ signal }): Promise<ThisPhone> => {
        const { email, name, signed_in_at } = await whoIsSignedIn({ getToken, signal });
        return { email: email ?? null, name, signedInAt: signed_in_at };
      },
      enabled: isSignedIn === true,
      meta: { toast: false },
    })
  );
  return { ...settings, demo: false, teams, connections, me };
}

export function useDemoAccount(): AccountSource {
  const teams = useDemoStore((s) => s.teams);
  const connections = useDemoStore((s) => s.connections);
  return { ...DEMO_SETTINGS_SILENT, demo: true, teams: ready(teams), connections: ready(connections), me: ready({ email: DEMO_USER.email, name: null, signedInAt: "" }) };
}

/** A team's column. */
export interface Column {
  teamId: number;
  name: string;
  sub: HeadSub;
  settings: TeamSettings;
  /** The ended sign-in its reads and moves went by: what is set waits until its person signs in again. */
  out: ProviderConnection | null;
  /** Why it has no settings: its sport has no automations and no alerts yet. */
  quiet: { automation: string; alerts: string } | null;
}

/** A row of one half of the table, or all of them (its top row). */
export type AutoTarget = AiAutomationName | "all";
export type AlertTarget = AlertRow | "all";

export interface AccountTable {
  status: "loading" | "error" | "ready";
  message: string | null;
  retry: () => void;
  /** The account has CV AI: AI is a level, and Dime has rows of its own. */
  dime: boolean;
  /** Dime's features, which are the account's; null without CV AI. */
  features: AiFeatures | null;
  base: NotificationPreference | null;
  columns: Column[];
  push: Loaded<PushState>;
  /** Set it on one team (its id), or on every team that has settings (null). */
  setAuto: (teamId: number | null, row: AutoTarget, to: RunLevel) => void;
  setAlert: (teamId: number | null, row: AlertTarget, way: AlertChannel) => void;
  /** How early the lineup alert goes: the account's (null), or a team's own, where null minutes take the account's again. */
  setEarly: (teamId: number | null, minutes: number | null) => void;
}

/** A save on its way: what it changes in a column, till the server's own answer is read. */
interface Job {
  id: number;
  /** Null: the account's own settings, which every team without its own follows. */
  teamId: number | null;
  lay: (t: TeamSettings) => TeamSettings;
  save: () => Promise<void>;
  /** Whose save it was, when it fails. */
  whose: string;
}

/** Shows each save at once, and makes them one after another: a later one may build on an earlier. */
function useJobs() {
  const [jobs, setJobs] = useState<readonly Job[]>([]);
  const last = useRef(0);
  const tail = useRef<Promise<void>>(Promise.resolve());
  // After a refusal: the jobs up to this id that built on it, by team (null: every team's)
  const off = useRef(new Map<number | null, number>());
  const add = useCallback((asked: ReadonlyArray<Omit<Job, "id">>) => {
    const added = asked.map((j) => ({ ...j, id: ++last.current }));
    if (!added.length) return;
    setJobs((now) => [...now, ...added]);
    for (const job of added) {
      tail.current = tail.current.then(async () => {
        const stale = Math.max(off.current.get(job.teamId) ?? 0, off.current.get(null) ?? 0) >= job.id;
        try {
          if (!stale) await job.save();
        } catch (error) {
          off.current.set(job.teamId, last.current);
          toast.error(`${job.whose} didn't change`, { description: userMessage(error, "Try again in a moment.") });
        }
        setJobs((now) => now.filter((j) => j !== job));
      });
    }
  }, []);
  return { jobs, add };
}

export function useTable(source: AccountSource): AccountTable {
  const { teams, connections, changeTeam, patchPrefs, saveTeamPrefs } = source;
  const prefs = source.usePrefs();
  const teamPrefs = source.useTeamPrefs();
  const dimeRead = source.useDime();
  const push = source.usePush();
  const { jobs, add } = useJobs();

  // A column is a team's real settings only once all of them are in: nothing is shown, or set, on a guess
  const reads = [teams, prefs, teamPrefs, dimeRead];
  const error = reads.find((r) => r.error && !r.data) ?? null;
  const stored = prefs.data;
  const overrides = teamPrefs.data;
  const isReady = !error && !reads.some((r) => r.loading) && !!teams.data && !!stored && !!overrides;
  const dimeState = dimeRead.data;
  const dime = dimeState != null;

  const base = useMemo(() => {
    if (!stored) return null;
    const none: TeamSettings = { teamId: 0, base: stored, override: undefined, pilot: null };
    return jobs.filter((j) => j.teamId == null).reduce((t, j) => j.lay(t), none).base;
  }, [stored, jobs]);

  const list = teams.data;
  const linked = connections.data;
  const columns = useMemo<Column[]>(() => {
    if (!isReady || !list || !stored) return [];
    return list.map((team) => {
      const id = team.team_id;
      const read: TeamSettings = {
        teamId: id,
        base: stored,
        override: overrides?.find((p) => p.team_id === id),
        pilot: dimeState?.teams.find((p) => p.team_id === id) ?? null,
      };
      const settings = jobs.filter((j) => j.teamId == null || j.teamId === id).reduce((t, j) => j.lay(t), read);
      const by = connectionForTeam(linked ?? [], id);
      const out = by?.status === "expired" ? by : null;
      return { teamId: id, name: teamName(team), sub: headSub(settings.pilot, dimeState?.acting ?? null, team.league?.scoring_type, out != null), settings, out, quiet: quietTeam(team) };
    });
  }, [isReady, list, stored, overrides, dimeState, linked, jobs]);

  const asked = (teamId: number | null) => columns.filter((c) => !c.quiet && (teamId == null || c.teamId === teamId));
  const teamJob = ({ teamId, name }: Column, write: TeamWrite): Omit<Job, "id"> => ({ teamId, whose: name, lay: (t) => afterWrite(t, write), save: () => changeTeam(teamId, write) });

  return {
    status: error ? "error" : isReady ? "ready" : "loading",
    message: error?.error ?? null,
    retry: () => reads.forEach((r) => r.error && r.refetch()),
    dime,
    features: dimeState?.features ?? null,
    base,
    columns,
    push,
    setAuto: (teamId, row, to) =>
      add(
        asked(teamId).flatMap((col) => {
          const write = row === "all" ? autoBandPick(to, col.settings) : autoPick(row, to, col.settings);
          return write ? [teamJob(col, write)] : [];
        })
      ),
    setAlert: (teamId, row, way) => {
      const next: Array<Omit<Job, "id">> = [];
      let after = (t: TeamSettings) => t;
      if (teamId == null && base) {
        // Every team: the account's own pick, which a team added later starts from, and then the teams that go their own way
        const patch = accountPick(row === "all" ? null : row, way, dime);
        after = (t) => afterAccount(t, patch(t.base));
        next.push({ teamId: null, whose: "Every team", lay: after, save: () => patchPrefs(patch) });
      }
      for (const col of asked(teamId)) {
        const now = after(col.settings);
        const write = row === "all" ? alertBandPick(way, now) : alertPick(row, way, now);
        if (write) next.push(teamJob(col, write));
      }
      add(next);
    },
    setEarly: (teamId, minutes) => {
      if (teamId != null) {
        const save = () => saveTeamPrefs(teamId, { alert_minutes_before: minutes });
        add(asked(teamId).map(({ name }) => ({ teamId, whose: name, lay: (t) => afterEarly(t, minutes), save })));
      } else if (minutes != null) {
        const patch = { alert_minutes_before: minutes };
        add([{ teamId, whose: "Every team", lay: (t) => afterAccount(t, patch), save: () => patchPrefs(() => patch) }]);
      }
    },
  };
}
