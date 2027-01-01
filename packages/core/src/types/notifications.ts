/**
 * Notification preference and push alert types — generated from the backend's
 * OpenAPI schema.
 *
 * Shim over `packages/core/src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "@cv/core/types/generated/api";

type S = components["schemas"];

/** Late scratches below AI: act (Court Vision makes the swap a ruling calls for), notify (only an alert with it: Off with its alert on, to the user) or off. */
export type LateScratchLevel = S["NotificationPreferenceResp"]["late_scratch_level"];

/** The Daily actions row below AI: off or act (Court Vision makes the IR moves and fills open roster spots, never a drop). */
export type DailyActionsLevel = S["NotificationPreferenceResp"]["daily_actions_level"];

/**
 * How the account's alerts go out: email, push (to every device that turned it on; with none left, email)
 * or both. An account that never picked reads as email, and its first device to turn push on makes it both.
 * Since the Notifications table (backend migration 0076) it is the way for every kind of alert the account
 * hasn't picked a channel for, and the table's "Every alert" row sets it.
 */
export type Delivery = S["NotificationPreferenceResp"]["delivery"];

/**
 * The kinds of alert, in the Notifications table's order (cv_core.alert_channels.KINDS). Written out here:
 * the schema names them as the keys of `channels`, and the generated types take any key there as a string.
 */
export type AlertKind = "lineup_alert" | "auto_lineup" | "daily_actions" | "scheduled_pickup" | "stream_lane" | "late_scratch" | "dime_paused";

/** The way one kind of alert goes: off sends nothing (what it reports on still happens), or email, push or both. */
export type AlertChannel = S["NotificationPreferenceResp"]["channels"][string];

/** A pick per kind. A kind left out goes by the next level: a team's by the account's pick, the account's by its delivery. */
export type AlertChannels = Partial<Record<AlertKind, AlertChannel>>;

/**
 * The account's settings. `lineup_alerts_enabled` sends the lineup alert, for teams without their own (AI and
 * automation's Lineup row writes it per team); `auto_lineup_enabled` lets Court Vision apply the fill-only
 * plan to ESPN before tip-off (it runs in the alerts pass, so it needs alerts on). Only the Notifications
 * table's Every alert row writes `delivery`, so an account that never picked still turns to both when its
 * first device turns push on.
 */
export type NotificationPreference = Omit<S["NotificationPreferenceResp"], "channels"> & {
  /** The account's pick per kind of alert; a kind left out goes by `delivery`. */
  channels: AlertChannels;
};

export type NotificationTeamPreference = Omit<S["NotificationTeamPreferenceResp"], "channels"> & {
  /** The kinds the team picked its own channel for; null when none (every alert goes by the account's). */
  channels: AlertChannels | null;
};

/**
 * A write to a team's own settings: a field left out keeps what the team
 * holds, and null hands it back to the account's.
 */
export type NotificationTeamPreferenceRequest = Omit<S["NotificationTeamPreferenceReq"], "channels"> & {
  /** Replaces the team's picks; null (or none) hands every alert back to the account's. */
  channels?: AlertChannels | null;
};

/** A device (a browser, or the app on a Home Screen) that turned push alerts on. Its `endpoint` is how a page tells its own browser's row; `failures` are pushes that failed in a row without the push service saying the device is gone. */
export type PushDevice = S["PushDeviceResp"];

/** The account's push: whether the server can send it (without its key every alert emails), the key a browser subscribes with (base64url), how alerts go out, its devices. */
export type PushState = S["PushStateResp"];

/** What became of a test push; `gone` counts devices the push service reported gone (they are dropped). */
export type PushTestResult = S["PushTestResp"];
