/**
 * What the Account desk reads and writes, behind one interface the live API
 * and the demo both implement. The desk's components never fetch: they ask
 * the model, so the demo and the real thing render the same code.
 */
import type { AiActing, AiAutopilotChange, AiAutopilotTeam, AiFeatures } from "@cv/core/types/ai";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { AppPhone } from "@cv/core/types/app-sign-in";
import type { CvTerminal } from "@cv/core/types/cv";
import type { BrowserPush } from "@cv/core/platform/device-push";
import type {
  NotificationPreference,
  NotificationTeamPreference,
  NotificationTeamPreferenceRequest,
  PushState,
  PushTestResult,
} from "@cv/core/types/notifications";
import type { LeagueDetail, LeagueInfoRequest, ScoringPreview, TeamResponseData } from "@cv/core/types/team";
import type { TeamWrite } from "@cv/core/desks/account/table";
import type { YahooLeague, YahooTeam } from "@cv/core/types/yahoo";

export type ModelStatus = "loading" | "signed-out" | "ready" | "error";

/** A read, as a component sees it. */
export interface Loaded<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export interface ConnectResult {
  connection: ProviderConnection;
  /** The backend's own line: connected, cookies updated, unconfirmed, how many teams were linked. */
  message: string;
}

export interface AddedTeam {
  teamId: number;
}

/**
 * What adding a team needs. The Week desk carries this much too, so a team
 * can be added from where it is wanted.
 */
export interface AddTeamModel {
  demo: boolean;
  connections: ProviderConnection[];
  /** The season under way, as "2026-27". */
  seasonKey: string;
  /** Save an ESPN account's cookies (checked against ESPN first). Throws with the refusal. */
  connectEspn: (body: { espn_s2: string; swid: string }) => Promise<ConnectResult>;
  /** The teams ESPN lists on a connected account. A hook: call it unconditionally. */
  useAccountTeams: (connectionId: number | null) => Loaded<EspnAccountTeam[]>;
  addTeam: (body: LeagueInfoRequest) => Promise<AddedTeam>;
  /** Leaves for Yahoo's sign-in; the page comes back to `returnTo`. Resolves only when leaving failed. */
  startYahoo: (returnTo: string) => Promise<void>;
  useYahooLeagues: (connectionId: number | null) => Loaded<YahooLeague[]>;
  useYahooTeams: (connectionId: number | null, leagueKey: string | null) => Loaded<YahooTeam[]>;
}

/** Dime on the account: every team with its automations, the server's switches, the AI features. */
export interface DimeState {
  /** Every team of the account (with CV AI): its check-ins, the autopilot switch and its automations table. */
  teams: AiAutopilotTeam[];
  /** Acting's switch and the policy; null from a server without them. */
  acting: AiActing | null;
  /** The account's AI features; null without CV AI. */
  features: AiFeatures | null;
}

export interface AccountUser {
  name: string | null;
  email: string | null;
  imageUrl: string | null;
}

/** The account's settings: all that the iPhone app's Account sets as well (`desks/account/settings.ts`). */
export interface SettingsModel {
  // ---- notifications, and AI and automation (one stored set of preferences)
  usePrefs: () => Loaded<NotificationPreference>;
  /**
   * Change some of the account's settings: `patch` reads the stored set as it stands (read again
   * first) and returns the fields to write; nothing else on it moves, and `delivery` is written only
   * when the patch names it (an account that never picked must stay unpicked). Throws with the refusal.
   */
  patchPrefs: (patch: (current: NotificationPreference) => Partial<NotificationPreference>) => Promise<void>;
  useTeamPrefs: () => Loaded<NotificationTeamPreference[]>;
  /** Writes only the fields sent; a null hands that field back to the account's. */
  saveTeamPrefs: (teamId: number, data: NotificationTeamPreferenceRequest) => Promise<void>;
  /**
   * A pick of the table (`desks/account/table.ts`) on a team: its alerts' ways, its levels and Dime's side,
   * in that order. The team's ways are read again first and saved as a whole with these laid over them, so
   * one picked since (another tab) stays. Throws with the refusal.
   */
  changeTeam: (teamId: number, write: TeamWrite) => Promise<void>;
  clearTeamPrefs: (teamId: number) => Promise<void>;

  /** The account's push: the server's switch and key, how alerts go out, its devices. A hook. */
  usePush: () => Loaded<PushState>;

  // ---- Dime (the Dime block of AI and automation)
  /** Dime's teams, the server's switches and the AI features; nothing without CV AI. A hook: call it unconditionally. */
  useDime: () => Loaded<DimeState>;
  /** A team's check-ins, its autopilot switch or some automations' levels. Throws with the refusal. */
  setDime: (teamId: number, change: AiAutopilotChange) => Promise<AiAutopilotTeam>;
  /** Turn the account's AI features on or off. Throws with the refusal. */
  setFeatures: (change: Partial<AiFeatures>) => Promise<void>;

  // ---- cv, the terminal as a program of its own
  /** The terminals signed in to the account. A hook. */
  useTerminals: () => Loaded<CvTerminal[]>;
  /** Sign one out from here. Throws with the refusal. */
  revokeTerminal: (terminalId: number) => Promise<unknown>;

  // ---- the iPhone app
  /** The phones signed in to the account. A hook. */
  usePhones: () => Loaded<AppPhone[]>;
  /** Sign one out from here. Throws with the refusal. */
  revokePhone: (phoneId: number) => Promise<unknown>;
}

export interface AccountModel extends AddTeamModel, SettingsModel {
  status: ModelStatus;
  message: string | null;
  teams: TeamResponseData[];
  selectedTeamId: number | null;
  selectTeam: (id: number | null) => void;
  refetch: () => void;

  // ---- teams
  useLeague: (teamId: number | null) => Loaded<LeagueDetail>;
  syncLeague: (teamId: number) => Promise<void>;
  /** The team whose league is being re-read, while it is. */
  syncing: number | null;
  setPreview: (team: TeamResponseData, preview: ScoringPreview | null) => Promise<void>;
  /** Point a team at a connected account's credentials. */
  linkTeam: (team: TeamResponseData, connectionId: number) => Promise<void>;
  /** Move a team saved for an earlier ESPN season to `year` (the league's renewal). Throws with the refusal. */
  rollOver: (team: TeamResponseData, year: number) => Promise<void>;
  removeTeam: (teamId: number) => Promise<void>;

  // ---- connections
  verify: (connectionId: number) => Promise<ProviderConnection | null>;
  verifying: number | null;
  disconnect: (connectionId: number) => Promise<void>;

  // ---- push alerts (Notifications' This device card)
  /** This browser: whether it can get push, its permission, its subscription. A hook. */
  useThisBrowser: () => Loaded<BrowserPush>;
  /** Ask this browser for push and store its subscription as `label`; the account's push after. Throws with the refusal. */
  turnOnPush: (publicKey: string, label: string) => Promise<PushState>;
  /** Turn push off for a device; `here` when it is this browser, which also drops its subscription. */
  turnOffPush: (endpoint: string, here: boolean) => Promise<void>;
  /** A test push to one device, or with null every device: what became of it and the server's line. */
  testPush: (endpoint: string | null) => Promise<{ result: PushTestResult; message: string }>;

  // ---- the account itself
  user: AccountUser | null;
  signOut: () => void;
  /** Clerk's own profile dialog, when there is a signed-in account. */
  openProfile: (() => void) | null;
}
