/** The Late scratches row below AI: off, notify (an alert with the swap a ruling calls for) or act (Court Vision makes it). */
export type LateScratchLevel = "off" | "notify" | "act";

/** The Daily actions row below AI: off or act (Court Vision makes the IR moves and fills open roster spots, never a drop). Notify isn't built yet. */
export type DailyActionsLevel = "off" | "act";

/**
 * How the account's alerts go out: email, push (to every device that turned it on; with none left, email)
 * or both. An account that never picked reads as email, and its first device to turn push on makes it both.
 * Since the Notifications table (backend migration 0076) it is the way for every kind of alert the account
 * hasn't picked a channel for, and the table's "Every alert" row sets it.
 */
export type Delivery = "email" | "push" | "both";

/** The kinds of alert, in the Notifications table's order (cv_core.alert_channels.KINDS). */
export type AlertKind = "lineup_alert" | "auto_lineup" | "daily_actions" | "scheduled_pickup" | "stream_lane" | "late_scratch" | "dime_paused";

/** The way one kind of alert goes: off sends nothing (what it reports on still happens), or email, push or both. */
export type AlertChannel = "off" | "email" | "push" | "both";

/** A pick per kind. A kind left out goes by the next level: a team's by the account's pick, the account's by its delivery. */
export type AlertChannels = Partial<Record<AlertKind, AlertChannel>>;

export interface NotificationPreference {
  /** Lineup at Notify for teams without their own (AI and automation's Lineup row writes it per team). */
  lineup_alerts_enabled: boolean;
  alert_minutes_before: number;
  /** Let Court Vision apply the fill-only plan to ESPN before tip-off (runs in the alerts pass, so it needs alerts on). */
  auto_lineup_enabled: boolean;
  /** Late scratches below AI (an API that predates it leaves it out: off). */
  late_scratch_level?: LateScratchLevel;
  /** Daily actions below AI (an API that predates it leaves it out: off). */
  daily_actions_level?: DailyActionsLevel;
  email: string | null;
  /**
   * How alerts go out where no kind is picked (an API that predates push leaves it out: email). Only the
   * Notifications table's Every alert row writes it, so an account that never picked still turns to both
   * when its first device turns push on.
   */
  delivery?: Delivery;
  /** The account's pick per kind of alert; a kind left out goes by `delivery` (an API that predates it leaves it out: none). */
  channels?: AlertChannels;
}

export interface NotificationPreferenceResponse {
  status: string;
  message: string;
  data: NotificationPreference;
}

export interface NotificationTeamPreference {
  team_id: number;
  has_override: boolean;
  lineup_alerts_enabled: boolean | null;
  alert_minutes_before: number | null;
  auto_lineup_enabled: boolean | null;
  late_scratch_level?: LateScratchLevel | null;
  daily_actions_level?: DailyActionsLevel | null;
  email: string | null;
  /** The kinds the team picked its own channel for; null when none (every alert goes by the account's). */
  channels?: AlertChannels | null;
}

/**
 * A write to a team's own settings: a field left out keeps what the team
 * holds, and null hands it back to the account's.
 */
export interface NotificationTeamPreferenceRequest {
  lineup_alerts_enabled?: boolean | null;
  alert_minutes_before?: number | null;
  auto_lineup_enabled?: boolean | null;
  late_scratch_level?: LateScratchLevel | null;
  daily_actions_level?: DailyActionsLevel | null;
  email?: string | null;
  /** Replaces the team's picks; null (or none) hands every alert back to the account's. */
  channels?: AlertChannels | null;
}

export interface NotificationTeamPreferenceListResponse {
  status: string;
  message: string;
  data: NotificationTeamPreference[];
}

export interface NotificationTeamPreferenceSingleResponse {
  status: string;
  message: string;
  data: NotificationTeamPreference;
}

// ---------------------------------------------------------------------------
// Push alerts (backend migration 0074): the devices that turned them on
// ---------------------------------------------------------------------------

/** A device (a browser, or the app on a Home Screen) that turned push alerts on. */
export interface PushDevice {
  id: number;
  /** Its push subscription's address: how a page tells its own browser's row. */
  endpoint: string;
  label: string | null;
  created_at: string;
  last_sent_at: string | null;
  /** Pushes that failed in a row without the push service saying the device is gone. */
  failures: number;
}

/** The account's push: whether the server can send it, the key a browser subscribes with, how alerts go out, its devices. */
export interface PushState {
  /** The server has its push key. Without it push can't be turned on and every alert emails. */
  enabled: boolean;
  /** The browser's applicationServerKey (base64url). */
  public_key: string | null;
  delivery: Delivery;
  devices: PushDevice[];
}

/** A browser turning push alerts on: its subscription's endpoint and keys, and what to call it. */
export interface PushDeviceRequest {
  endpoint: string;
  p256dh: string;
  auth: string;
  label?: string | null;
}

/** What became of a test push. */
export interface PushTestResult {
  sent: number;
  failed: number;
  /** Devices the push service reported gone (they are dropped). */
  gone: number;
  devices: PushDevice[];
}

export interface PushStateResponse {
  status: string;
  message: string;
  data: PushState;
}

export interface PushTestResponse {
  status: string;
  message: string;
  data: PushTestResult;
}
