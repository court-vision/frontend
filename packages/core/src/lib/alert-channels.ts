/**
 * The Notifications table: each kind of alert Court Vision sends, and the way it goes (Off, Email,
 * Push or Both), for the account and for any team that takes its own. The rule is the server's
 * (cv_core.alert_channels.channel_for): a team's own pick for the kind, else the account's pick,
 * else the account's `delivery`, else email. Pure, so every rule here is unit-tested on its own.
 */
import type { AlertChannel, AlertChannels, AlertKind, Delivery, NotificationPreference, NotificationTeamPreference } from "@cv/core/types/notifications";

export interface AlertKindInfo {
  kind: AlertKind;
  /** The row's name. */
  label: string;
  /** The kind inside a line ("push: late scratches · email: the rest"). */
  short: string;
  /** When it goes, and what Off keeps doing. */
  help: string;
  /** Why Off can't be picked on this row, where it can't. */
  offReason?: string;
  /** Only an account with CV AI gets it. */
  dime?: boolean;
}

/** Every kind, in the table's order (the server's KINDS). */
export const ALERT_KINDS: readonly AlertKindInfo[] = [
  {
    kind: "lineup_alert",
    label: "Suggested lineup moves",
    short: "suggested moves",
    help: "Lineup at Notify: before the night's first tip-off, the moves your lineup needs.",
    offReason: "These are Lineup's Notify. To stop them on a team, set its Lineup to Off in AI and automation.",
  },
  {
    kind: "auto_lineup",
    label: "Lineup set for you",
    short: "lineup set for you",
    help: "Lineup at Act: what Court Vision moved before tip-off, or why it couldn't. Off still sets the lineup.",
  },
  {
    kind: "daily_actions",
    label: "Daily actions",
    short: "daily actions",
    help: "Daily actions at Act: the IR moves and pickups made before tip-off, or what ESPN refused. Off still makes them.",
  },
  {
    kind: "scheduled_pickup",
    label: "Scheduled pickups",
    short: "pickups",
    help: "A pickup you scheduled in the Week desk: made, skipped, missed or failed.",
  },
  {
    kind: "stream_lane",
    label: "Stream lanes",
    short: "stream lanes",
    help: "A lane's pickup, or why it paused or missed a day. A lane set to Desk only in the Week desk sends nothing.",
  },
  {
    kind: "late_scratch",
    label: "Late scratches",
    short: "late scratches",
    help: "A starter ruled out or a bench player cleared before his game: the swap made at Act, the one to make at Notify. Off at Notify means nobody hears of it.",
  },
  {
    kind: "dime_paused",
    label: "Dime paused itself",
    short: "Dime's pause",
    help: "When Dime's limits stop it on a team at AI. Tapping the push opens AI and automation.",
    dime: true,
  },
];

/** The kinds an account sees: Dime's pause only with CV AI. */
export function alertKinds(dime: boolean): readonly AlertKindInfo[] {
  return dime ? ALERT_KINDS : ALERT_KINDS.filter((k) => !k.dime);
}

export const CHANNELS: readonly AlertChannel[] = ["off", "email", "push", "both"];

export const CHANNEL_LABEL: Record<AlertChannel, string> = { off: "Off", email: "Email", push: "Push", both: "Both" };

/** A channel inside a line. */
const CHANNEL_WORD: Record<AlertChannel, string> = { off: "off", email: "email", push: "push", both: "email + push" };

/** The ways "Every alert" offers: the account's delivery (Off is a row's own pick). */
export const DELIVERIES: readonly Delivery[] = ["email", "push", "both"];

const isChannel = (v: unknown): v is AlertChannel => typeof v === "string" && (CHANNELS as readonly string[]).includes(v);

/** The picks as stored, without anything this version doesn't know (as the server's parse_channels). */
export function cleanPicks(picks: AlertChannels | null | undefined): AlertChannels {
  const out: AlertChannels = {};
  if (!picks || typeof picks !== "object") return out;
  for (const k of ALERT_KINDS) {
    const v = picks[k.kind];
    if (isChannel(v)) out[k.kind] = v;
  }
  return out;
}

/** The way a kind goes for the account: its pick, else its delivery, else email. */
export function accountChannel(prefs: Partial<Pick<NotificationPreference, "channels" | "delivery">>, kind: AlertKind): AlertChannel {
  return cleanPicks(prefs.channels)[kind] ?? prefs.delivery ?? "email";
}

/** The team's own pick for a kind, or null when it follows the account's. */
export function teamPick(override: Pick<NotificationTeamPreference, "channels" | "has_override"> | null | undefined, kind: AlertKind): AlertChannel | null {
  if (!override?.has_override) return null;
  return cleanPicks(override.channels)[kind] ?? null;
}

/** The way a kind goes on a team: the team's own pick, else the account's way. */
export function teamChannel(
  account: Pick<NotificationPreference, "channels" | "delivery">,
  override: Pick<NotificationTeamPreference, "channels" | "has_override"> | null | undefined,
  kind: AlertKind
): AlertChannel {
  return teamPick(override, kind) ?? accountChannel(account, kind);
}

/** The picks with one kind set (`channel`) or handed back to the next level (null). */
export function withPick(picks: AlertChannels | null | undefined, kind: AlertKind, channel: AlertChannel | null): AlertChannels {
  const next = cleanPicks(picks);
  if (channel == null) delete next[kind];
  else next[kind] = channel;
  return next;
}

/**
 * What "Every alert" shows: the one way every row goes, when they all go the same way (and it
 * is one "Every alert" can set), else null for a mix.
 */
export function everyAlert(resolve: (kind: AlertKind) => AlertChannel, kinds: readonly AlertKindInfo[]): Delivery | null {
  const ways = new Set(kinds.map((k) => resolve(k.kind)));
  if (ways.size !== 1) return null;
  const [only] = ways;
  return only === "off" ? null : only;
}

/**
 * A line saying how the alerts go: "every alert by email" when they all go one way, else each
 * way but the most common one with its kinds, and the most common one as "the rest".
 */
export function channelsLine(resolve: (kind: AlertKind) => AlertChannel, kinds: readonly AlertKindInfo[]): string {
  const groups = new Map<AlertChannel, string[]>();
  for (const k of kinds) {
    const ch = resolve(k.kind);
    groups.set(ch, [...(groups.get(ch) ?? []), k.short]);
  }
  if (groups.size === 1) {
    const [only] = groups.keys();
    return only === "off" ? "every alert off" : `every alert by ${CHANNEL_WORD[only]}`;
  }
  // The most common way is "the rest" (ties: the table's order of ways)
  const ranked = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || CHANNELS.indexOf(a[0]) - CHANNELS.indexOf(b[0]));
  const [rest, ...others] = ranked;
  const parts = others.sort((a, b) => CHANNELS.indexOf(a[0]) - CHANNELS.indexOf(b[0])).map(([ch, names]) => `${CHANNEL_WORD[ch]}: ${names.join(", ")}`);
  return `${parts.join(" · ")} · ${CHANNEL_WORD[rest[0]]}: the rest`;
}

/** A team's own picks, one part per way in the table's order of ways: "off: stream lanes". */
export function ownPicksLine(picks: AlertChannels, kinds: readonly AlertKindInfo[]): string[] {
  return CHANNELS.flatMap((ch) => {
    const names = kinds.filter((k) => picks[k.kind] === ch).map((k) => k.short);
    return names.length ? [`${CHANNEL_WORD[ch]}: ${names.join(", ")}`] : [];
  });
}

/** What the account's push allows, read from its push state. */
export interface PushReach {
  /** The server has its push key. */
  enabled: boolean;
  /** Devices with push on. */
  devices: number;
}

export interface ChannelOption {
  channel: AlertChannel;
  available: boolean;
  /** Why it can't be picked, when it can't. */
  reason?: string;
}

/** The account's push as the tables know it: read, still being read, or not readable. */
export type PushRead = PushReach | "loading" | "failed";

/** Why push can't be picked yet, or null when it can. Until the account's push is read, it can't. */
export function pushBlocked(push: PushRead): string | null {
  if (push === "loading") return "Checking which of your devices have push on.";
  if (push === "failed") return "Your push settings couldn't be read, so Push and Both wait. Reload the page to try again.";
  if (!push.enabled) return "Push isn't switched on for Court Vision yet, so alerts come by email.";
  if (!push.devices) return "No device has push on yet. Turn it on under This device, on your phone or here.";
  return null;
}

/**
 * A row's choices: Off unless the row can't be off, Push and Both once a device has push on. A
 * choice that can't be picked still shows, dimmed, and says why.
 */
export function channelOptions(info: Pick<AlertKindInfo, "offReason">, push: PushRead): ChannelOption[] {
  const blocked = pushBlocked(push);
  return CHANNELS.map((channel) => {
    if (channel === "off" && info.offReason) return { channel, available: false, reason: info.offReason };
    if ((channel === "push" || channel === "both") && blocked) return { channel, available: false, reason: blocked };
    return { channel, available: true };
  });
}

/** The toast after a row's pick. */
export function pickToast(label: string, channel: AlertChannel, where?: string): string {
  const on = where ? ` on ${where}` : "";
  if (channel === "off") return `${label}${on}: off. Nothing is sent; the rest still happens`;
  return `${label}${on}: by ${CHANNEL_WORD[channel]}`;
}

/** The toast after "Every alert". */
export function everyToast(delivery: Delivery, devices: number): string {
  if (delivery === "email") return "Every alert comes by email";
  const way = delivery === "push" ? "push" : "email and push";
  return devices ? `Every alert comes by ${way}` : `Every alert set to ${way}; they email until a device turns push on`;
}

/** The alerts at a glance (the Account desk's overview and ledger): one word, and the line. */
export interface AlertsGlance {
  /** The one way every alert goes ("email", "push", "email + push", "off"), else "mixed". */
  value: string;
  /** `channelsLine`'s line. */
  line: string;
  /** Every alert goes the same way. */
  uniform: boolean;
}

export function alertsGlance(resolve: (kind: AlertKind) => AlertChannel, kinds: readonly AlertKindInfo[]): AlertsGlance {
  const ways = new Set(kinds.map((k) => resolve(k.kind)));
  const [only] = ways;
  const uniform = ways.size === 1;
  return { value: uniform ? CHANNEL_WORD[only] : "mixed", line: channelsLine(resolve, kinds), uniform };
}
