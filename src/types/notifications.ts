/** The Late scratches row below AI: off, notify (an email with the swap a ruling calls for) or act (Court Vision makes it). */
export type LateScratchLevel = "off" | "notify" | "act";

/** The Daily actions row below AI: off or act (Court Vision makes the IR moves and fills open roster spots, never a drop). Notify isn't built yet. */
export type DailyActionsLevel = "off" | "act";

/**
 * How the account's alerts go out: email, push (to every device that turned it on; with none left, email)
 * or both. An account that never picked reads as email, and its first device to turn push on makes it both.
 */
export type Delivery = "email" | "push" | "both";

export interface NotificationPreference {
  lineup_alerts_enabled: boolean;
  /** Legacy alert-type flags: the pipeline no longer reads them, but the API still carries them. */
  alert_benched_starters: boolean;
  alert_active_non_playing: boolean;
  alert_injured_active: boolean;
  alert_minutes_before: number;
  /** Let Court Vision apply the fill-only plan to ESPN before tip-off (runs in the alerts pass, so it needs alerts on). */
  auto_lineup_enabled: boolean;
  /** Late scratches below AI (an API that predates it leaves it out: off). */
  late_scratch_level?: LateScratchLevel;
  /** Daily actions below AI (an API that predates it leaves it out: off). */
  daily_actions_level?: DailyActionsLevel;
  email: string | null;
  /**
   * How alerts go out (an API that predates push leaves it out: email). Only the This device card writes
   * it: the settings sheets leave it out of their saves (`accountSave`), so an account that never picked
   * still turns to both when its first device turns push on.
   */
  delivery?: Delivery;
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
  alert_benched_starters: boolean | null;
  alert_active_non_playing: boolean | null;
  alert_injured_active: boolean | null;
  alert_minutes_before: number | null;
  auto_lineup_enabled: boolean | null;
  late_scratch_level?: LateScratchLevel | null;
  daily_actions_level?: DailyActionsLevel | null;
  email: string | null;
}

/**
 * A write to a team's own settings: a field left out keeps what the team
 * holds, and null hands it back to the account's.
 */
export interface NotificationTeamPreferenceRequest {
  lineup_alerts_enabled?: boolean | null;
  alert_benched_starters?: boolean | null;
  alert_active_non_playing?: boolean | null;
  alert_injured_active?: boolean | null;
  alert_minutes_before?: number | null;
  auto_lineup_enabled?: boolean | null;
  late_scratch_level?: LateScratchLevel | null;
  daily_actions_level?: DailyActionsLevel | null;
  email?: string | null;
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
