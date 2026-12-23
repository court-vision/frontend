/**
 * Notification preference and push alert types — generated from the backend's
 * OpenAPI schema.
 *
 * Shim over `src/types/generated/api.ts`; regenerate with `bun run
 * generate:api`.
 */
import type { components } from "./generated/api";

type S = components["schemas"];

/** The Late scratches row below AI: off, notify (an alert with the swap a ruling calls for) or act (Court Vision makes it). */
export type LateScratchLevel = S["NotificationPreferenceResp"]["late_scratch_level"];

/** The Daily actions row below AI: off or act (Court Vision makes the IR moves and fills open roster spots, never a drop). Notify isn't built yet. */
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
 * The account's settings. `lineup_alerts_enabled` is Lineup at Notify for teams without their own (AI and
 * automation's Lineup row writes it per team); `auto_lineup_enabled` lets Court Vision apply the fill-only
 * plan to ESPN before tip-off (it runs in the alerts pass, so it needs alerts on). Only the Notifications
 * table's Every alert row writes `delivery`, so an account that never picked still turns to both when its
 * first device turns push on.
 */
export type NotificationPreference = Omit<S["NotificationPreferenceResp"], "channels"> & {
  /** The account's pick per kind of alert; a kind left out goes by `delivery`. */
  channels: AlertChannels;
};

/**
 * A save of the account's settings: a field left out (or a null level, delivery or channels) keeps what
 * is stored. `delivery` goes only when the account picks it, so one that never did can still turn to both.
 */
export type NotificationPreferenceRequest = Omit<S["NotificationPreferenceReq"], "channels"> & {
  /** Replaces the account's picks; {} hands every kind back to `delivery`. */
  channels?: AlertChannels | null;
};
export type NotificationPreferenceResponse = S["NotificationPreferenceResponse"];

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
export type NotificationTeamPreferenceListResponse = S["NotificationTeamPreferenceListResponse"];
export type NotificationTeamPreferenceSingleResponse = S["NotificationTeamPreferenceSingleResponse"];

/** A device (a browser, or the app on a Home Screen) that turned push alerts on. Its `endpoint` is how a page tells its own browser's row; `failures` are pushes that failed in a row without the push service saying the device is gone. */
export type PushDevice = S["PushDeviceResp"];

/** The account's push: whether the server can send it (without its key every alert emails), the key a browser subscribes with (base64url), how alerts go out, its devices. */
export type PushState = S["PushStateResp"];

/** A browser turning push alerts on: its subscription's endpoint and keys, and what to call it. */
export type PushDeviceRequest = S["PushDeviceReq"];

/** What became of a test push; `gone` counts devices the push service reported gone (they are dropped). */
export type PushTestResult = S["PushTestResp"];

export type PushStateResponse = S["PushStateResponse"];
export type PushTestResponse = S["PushTestResponse"];
