/**
 * The Notifications table: each alert Court Vision sends, and the way it goes (Off, Email, Push or
 * Both), for the account and for any team that takes its own. The rule is the server's
 * (cv_core.alert_channels.channel_for): a team's own pick for the kind, else the account's pick,
 * else the account's `delivery`, else email. Pure, so every rule here is unit-tested on its own.
 *
 * A row is what a person hears about, whoever does the work (James, 2026-12-31). The server has two
 * kinds for the lineup, the moves it suggests and the ones it made, and asks for the first by a level
 * of the automation (notify): here both are the one Lineup row, whose Off is the end of either.
 */
import type {
  AlertChannel,
  AlertChannels,
  AlertKind,
  Delivery,
  NotificationPreference,
  NotificationTeamPreference,
  NotificationTeamPreferenceRequest,
} from "@cv/core/types/notifications";
import { lineupLevel } from "@cv/core/lib/ai-autonomy";

export type AlertRow = "lineup" | Exclude<AlertKind, "lineup_alert" | "auto_lineup">;

export interface AlertRowInfo {
  row: AlertRow;
  /** The row's name. */
  label: string;
  /** The row inside a line ("push: late scratches · email: the rest"). */
  short: string;
  /** When it goes, and what Off keeps doing. */
  help: string;
  /** Only an account with CV AI gets it. */
  dime?: boolean;
}

/** The server's kinds (its KINDS, in its order). */
export const ALERT_KINDS: readonly AlertKind[] = ["lineup_alert", "auto_lineup", "daily_actions", "scheduled_pickup", "stream_lane", "late_scratch", "dime_paused"];

/** The kinds a row stands for. */
export const kindsOf = (row: AlertRow): readonly AlertKind[] => (row === "lineup" ? ["lineup_alert", "auto_lineup"] : [row]);

/** Every row, the automations' own first and in their order. */
export const ALERT_ROWS: readonly AlertRowInfo[] = [
  {
    row: "lineup",
    label: "Lineup",
    short: "lineup",
    help: "Before the night's first tip-off: the moves your lineup needs or, where Lineup runs, what was moved and why anything couldn't be. Off never stops the lineup being set.",
  },
  {
    row: "daily_actions",
    label: "Daily actions",
    short: "daily actions",
    help: "Where Court Vision runs them: the IR moves and pickups made before tip-off, or what ESPN refused. Off still makes them.",
  },
  {
    row: "stream_lane",
    label: "Stream lanes",
    short: "stream lanes",
    help: "A lane's pickup, or why it paused or missed a day. A lane set to Desk only in the Week desk sends nothing.",
  },
  {
    row: "late_scratch",
    label: "Late scratches",
    short: "late scratches",
    help: "A starter ruled out or a bench player cleared before his game: the swap to make or, where Late scratches runs, the one made.",
  },
  {
    row: "scheduled_pickup",
    label: "Scheduled pickups",
    short: "pickups",
    help: "A pickup you scheduled in the Week desk: made, skipped, missed or failed.",
  },
  {
    row: "dime_paused",
    label: "Dime paused itself",
    short: "Dime's pause",
    help: "When Dime's limits stop it on a team at AI. Tapping the push opens AI and automation.",
    dime: true,
  },
];

/** The rows an account sees: Dime's pause only with CV AI. */
export function alertRows(dime: boolean): readonly AlertRowInfo[] {
  return dime ? ALERT_ROWS : ALERT_ROWS.filter((r) => !r.dime);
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
  for (const kind of ALERT_KINDS) {
    const v = picks[kind];
    if (isChannel(v)) out[kind] = v;
  }
  return out;
}

/** The way a kind goes for the account: its pick, else its delivery, else email. */
export function accountChannel(prefs: Partial<Pick<NotificationPreference, "channels" | "delivery">>, kind: AlertKind): AlertChannel {
  return cleanPicks(prefs.channels)[kind] ?? prefs.delivery ?? "email";
}

/** Picks to change: a way, or null to hand that kind back to the next level. */
export type ChannelChange = Partial<Record<AlertKind, AlertChannel | null>>;

/** The picks with a change laid over them. */
export function withPicks(picks: AlertChannels | null | undefined, change: ChannelChange): AlertChannels {
  const next = cleanPicks(picks);
  for (const kind of ALERT_KINDS) {
    const way = change[kind];
    if (way === null) delete next[kind];
    else if (way) next[kind] = way;
  }
  return next;
}

// ---------------------------------------------------------------------------
// A row's way, and what picking one writes
// ---------------------------------------------------------------------------

/** The account's settings, or a team's with the account's under them (`effectivePrefs`). */
export type AlertPrefs = Partial<Pick<NotificationPreference, "channels" | "delivery" | "lineup_alerts_enabled" | "auto_lineup_enabled" | "late_scratch_level">>;

/** Whether Court Vision or Dime does what the row tells of. The others tell of what happens either way. */
export function rowRuns(row: AlertRow, prefs: AlertPrefs): boolean {
  if (row === "lineup") return lineupLevel({ lineup_alerts_enabled: !!prefs.lineup_alerts_enabled, auto_lineup_enabled: !!prefs.auto_lineup_enabled }) === "act";
  if (row === "late_scratch") return prefs.late_scratch_level === "act";
  return true;
}

/** Nothing runs and nobody asked to hear of it: the server's level is off, below its notify. */
const silent = (row: AlertRow, prefs: AlertPrefs): boolean =>
  (row === "lineup" && !prefs.lineup_alerts_enabled) || (row === "late_scratch" && (prefs.late_scratch_level ?? "off") === "off");

/** The way the row's alert goes when it is sent, whatever the automation's level says. */
export function sentWay(row: AlertRow, prefs: AlertPrefs, runs = rowRuns(row, prefs)): AlertChannel {
  return accountChannel(prefs, row === "lineup" ? (runs ? "auto_lineup" : "lineup_alert") : row);
}

/** The way a row stands. `runs` is the automation's own word, where the preferences don't hold it (Dime does it). */
export function alertWay(row: AlertRow, prefs: AlertPrefs, runs = rowRuns(row, prefs)): AlertChannel {
  return !runs && silent(row, prefs) ? "off" : sentWay(row, prefs, runs);
}

/** The levels that say whether an alert is asked for while its automation is off. */
export type AlertLevels = Pick<NotificationTeamPreferenceRequest, "lineup_alerts_enabled" | "auto_lineup_enabled" | "late_scratch_level">;

/** What a pick writes: the row's kinds, and while nothing runs also whether the alert is asked for. */
export interface AlertWrite {
  channels: ChannelChange;
  levels: AlertLevels;
}

const eachKind = (row: AlertRow, way: AlertChannel | null): ChannelChange => Object.fromEntries(kindsOf(row).map((k) => [k, way]));

/** A team's pick. */
export function teamAlertWrite(row: AlertRow, way: AlertChannel, runs: boolean): AlertWrite {
  const levels: AlertLevels = {};
  if (!runs && row === "lineup") Object.assign(levels, { lineup_alerts_enabled: way !== "off", auto_lineup_enabled: false });
  if (!runs && row === "late_scratch") levels.late_scratch_level = way === "off" ? "off" : "notify";
  return { channels: eachKind(row, way), levels };
}

/** Handing a team's row back to the account. */
export function teamAlertHandBack(row: AlertRow, runs: boolean): AlertWrite {
  const levels: AlertLevels = {};
  if (!runs && row === "lineup") Object.assign(levels, { lineup_alerts_enabled: null, auto_lineup_enabled: null });
  if (!runs && row === "late_scratch") levels.late_scratch_level = null;
  return { channels: eachKind(row, null), levels };
}

/**
 * The account's pick, as fields of its settings. Off is written on the kinds alone: a team's
 * automation may still lean on the account's lineup alert being on, and must not stop with a message.
 */
export function accountAlertPatch(row: AlertRow, way: AlertChannel, current: AlertPrefs): Partial<NotificationPreference> {
  const { channels, levels } = teamAlertWrite(row, way, rowRuns(row, current));
  const asked = way === "off" ? {} : (levels as Partial<NotificationPreference>);
  return { channels: withPicks(current.channels, channels), ...asked };
}

/** Whether a team's row is its own: a pick for one of its kinds, or an alert asked for (or not) unlike the account. */
export function ownAlert(row: AlertRow, base: AlertPrefs, override: Pick<NotificationTeamPreference, "channels" | "has_override"> | null | undefined, inForce: AlertPrefs): boolean {
  if (!override?.has_override) return false;
  const picks = cleanPicks(override.channels);
  if (kindsOf(row).some((k) => picks[k])) return true;
  return !rowRuns(row, inForce) && silent(row, inForce) !== silent(row, base);
}

/**
 * What "Every alert" shows: the one way every row goes, when they all go the same way (and it
 * is one "Every alert" can set), else null for a mix.
 */
export function everyAlert(resolve: (row: AlertRow) => AlertChannel, rows: readonly AlertRowInfo[]): Delivery | null {
  const ways = new Set(rows.map((r) => resolve(r.row)));
  if (ways.size !== 1) return null;
  const [only] = ways;
  return only === "off" ? null : only;
}

/** What "Every alert" writes: the account's way with every pick of its own cleared, and each alert asked for. */
export function everyAlertPatch(delivery: Delivery, current: AlertPrefs): Partial<NotificationPreference> {
  const asked = ALERT_ROWS.reduce<Partial<NotificationPreference>>((all, r) => ({ ...all, ...accountAlertPatch(r.row, delivery, current) }), {});
  return { ...asked, delivery, channels: {} };
}

/**
 * A line saying how the alerts go: "every alert by email" when they all go one way, else each
 * way but the most common one with its rows, and the most common one as "the rest".
 */
export function channelsLine(resolve: (row: AlertRow) => AlertChannel, rows: readonly AlertRowInfo[]): string {
  const groups = new Map<AlertChannel, string[]>();
  for (const r of rows) {
    const ch = resolve(r.row);
    groups.set(ch, [...(groups.get(ch) ?? []), r.short]);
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

/** A team's own rows, one part per way in the table's order of ways: "off: stream lanes". */
export function ownWaysLine(own: ReadonlyMap<AlertRow, AlertChannel>, rows: readonly AlertRowInfo[]): string[] {
  return CHANNELS.flatMap((ch) => {
    const names = rows.filter((r) => own.get(r.row) === ch).map((r) => r.short);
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

/** A row's choices: Push and Both once a device has push on; until then they show, dimmed, and say why. */
export function channelOptions(push: PushRead): ChannelOption[] {
  const blocked = pushBlocked(push);
  return CHANNELS.map((channel) => {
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

export function alertsGlance(resolve: (row: AlertRow) => AlertChannel, rows: readonly AlertRowInfo[]): AlertsGlance {
  const ways = new Set(rows.map((r) => resolve(r.row)));
  const [only] = ways;
  const uniform = ways.size === 1;
  return { value: uniform ? CHANNEL_WORD[only] : "mixed", line: channelsLine(resolve, rows), uniform };
}
