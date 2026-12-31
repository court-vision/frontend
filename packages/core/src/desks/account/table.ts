/**
 * Account's one table: what runs by itself on each team, and how you hear of it. A team is a column;
 * its rows are the automations (who does it: Off, Act or AI) and, under them, the alerts (Off, Email,
 * Push or Both), and each half has a top row that sets it whole. Here are its rows, words and rules, and
 * what every pick writes; the app draws it, and the website's two sheets pick by the same rules. Pure.
 *
 * An alert says nothing of who does the work, and an automation nothing of who hears: a pick of one never
 * changes the other. The server keeps the two together for the lineup and late scratches (its level notify
 * is Off with the alert on), so a pick there may write both. Where nothing runs and nobody asked to hear of
 * it the alert reads Off without having been picked so: once Act comes on it goes the account's way.
 */
import { alertMinutes, effectivePrefs, fillsWithAccount } from "@cv/core/lib/account";
import {
  accountAlertPatch,
  alertRows,
  alertWay,
  sentWay,
  teamAlertWrite,
  withPicks,
  type AlertLevels,
  type AlertRow,
  type ChannelChange,
  type PushRead,
} from "@cv/core/lib/alert-channels";
import { AI_ROWS, LEVEL_LABEL, ROWS, anyAtAi, autopilotLive, belowAi, lineupPrefs, runLevel, type RunLevel } from "@cv/core/lib/ai-autonomy";
import type { AiActing, AiAutomationName, AiAutopilotChange, AiAutopilotTeam, AiFeatures, AiLevel } from "@cv/core/types/ai";
import type { AlertChannel, NotificationPreference, NotificationTeamPreference, NotificationTeamPreferenceRequest } from "@cv/core/types/notifications";

/** What a team's column is read from. */
export interface TeamSettings {
  teamId: number;
  base: NotificationPreference;
  override: NotificationTeamPreference | undefined;
  /** The team as Dime reads it, on an account with CV AI; null without. */
  pilot: AiAutopilotTeam | null;
}

/** What a pick writes to a team: ways laid over its own, fields of its settings, a change to Dime's side. */
export interface TeamWrite {
  channels?: ChannelChange;
  levels?: AlertLevels & Pick<NotificationTeamPreferenceRequest, "daily_actions_level">;
  dime?: AiAutopilotChange;
}

/**
 * A pick on a team: what it writes, or null when the team stands so already. It is worked out from the
 * settings as they are stored when it is saved, never from those on the screen, which may have been read
 * before somebody changed them elsewhere: an alert's pick would then switch off an automation set since.
 */
export type TeamPick = (stored: TeamSettings) => TeamWrite | null;

// ---------------------------------------------------------------------------
// The automations
// ---------------------------------------------------------------------------

export interface AutoRowInfo {
  row: AiAutomationName;
  label: string;
  sub: string;
  /** What each level means on this row. A level left out isn't one of its own. */
  says: Partial<Record<RunLevel, string>>;
  /** Why a level shows and can't be picked. */
  no?: Partial<Record<RunLevel, string>>;
}

const AUTO: readonly AutoRowInfo[] = [
  { row: "lineup", label: "Lineup", sub: "before tip-off", says: { off: "You set it", act: "Court Vision sets it", ai: "Dime checks it, then sets it" } },
  { row: "daily_actions", label: "Daily actions", sub: "IR and pickups", says: { off: "You make them", act: "Court Vision, never a drop", ai: "Dime makes them, drops too" } },
  { row: "lanes", label: "Stream lanes", sub: "as you set them", says: { act: "They run", ai: "Dime starts and steers them" }, no: { off: "Stop a lane in Week" } },
  { row: "late_scratch", label: "Late scratches", sub: "up to his game", says: { off: "You swap him", act: "Court Vision swaps him", ai: "Dime swaps him" } },
  { row: "checkins", label: "Check-ins", sub: "Dime looks in", says: { off: "Dime stays out", ai: "Every morning and before games" } },
];

/** The automations of an account: check-ins are Dime's, so only with CV AI. */
export const autoRows = (dime: boolean): readonly AutoRowInfo[] => (dime ? AUTO : AUTO.filter((r) => r.row !== "checkins"));

/** The levels a row's tray lists: Off always, and AI with CV AI. */
export const levelsFor = (info: AutoRowInfo, dime: boolean): RunLevel[] =>
  (["off", "act", "ai"] as const).filter((l) => (l !== "ai" || dime) && (info.says[l] != null || info.no?.[l] != null));

const inForce = (t: TeamSettings) => effectivePrefs(t.base, t.override);

/** The server's own level, its notify included. */
function serverLevel(row: AiAutomationName, t: TeamSettings): AiLevel {
  return t.pilot?.rows.find((r) => r.row === row)?.level ?? belowAi(row, inForce(t));
}

/** Who does a row's work on a team. */
export const levelOf = (row: AiAutomationName, t: TeamSettings): RunLevel => runLevel(serverLevel(row, t));

/** The level nearest to `to` that a row has: lanes never go off here, check-ins are Dime's or nobody's. */
function nearest(row: AiAutomationName, to: RunLevel): RunLevel {
  if (row === "lanes" && to === "off") return "act";
  if (row === "checkins" && to === "act") return "off";
  return to;
}

const rowsOf = (t: TeamSettings): readonly AiAutomationName[] => (t.pilot ? ROWS : AI_ROWS);

/** The top row's value: the level every automation is at, or as near as it goes; null for a mix. */
export function autoBand(t: TeamSettings): RunLevel | null {
  return (["off", "act", "ai"] as const).find((to) => rowsOf(t).every((row) => levelOf(row, t) === nearest(row, to))) ?? null;
}

const merge = (writes: ReadonlyArray<TeamWrite | null>): TeamWrite | null => {
  const out: TeamWrite = {};
  for (const w of writes) {
    if (w?.channels) out.channels = { ...out.channels, ...w.channels };
    if (w?.levels) out.levels = { ...out.levels, ...w.levels };
    if (w?.dime) out.dime = { ...out.dime, ...w.dime, ...(w.dime.levels ? { levels: { ...out.dime?.levels, ...w.dime.levels } } : {}) };
  }
  return Object.keys(out).length ? out : null;
};

/** A level below AI as fields of the team's settings (an account without CV AI writes them itself). */
function levelFields(row: AiAutomationName, level: AiLevel): TeamWrite["levels"] {
  if (row === "lineup") return lineupPrefs(level);
  if (row === "late_scratch") return { late_scratch_level: level as NotificationPreference["late_scratch_level"] };
  if (row === "daily_actions") return { daily_actions_level: level as NotificationPreference["daily_actions_level"] };
  return {};
}

/** The lineup's one alert is two kinds on the server: the one about to speak takes the way the other had. */
function lineupKeeps(way: AlertChannel, to: "lineup_alert" | "auto_lineup", t: TeamSettings): ChannelChange | undefined {
  return sentWay("lineup", inForce(t), to === "auto_lineup") === way ? undefined : { [to]: way };
}

/** What picking a level for one automation writes, or null when it stands there already. */
export function autoPick(row: AiAutomationName, to: RunLevel, t: TeamSettings): TeamWrite | null {
  const now = serverLevel(row, t);
  if (runLevel(now) === to) return null;
  if (row === "checkins") return { dime: { checkins: to === "ai" } };
  let level: AiLevel = to;
  let channels: ChannelChange | undefined;
  if (row === "lineup") {
    const { way } = alertOf("lineup", t);
    if (to === "off" && way !== "off") {
      level = "notify";
      channels = lineupKeeps(way, "lineup_alert", t);
    } else if (now === "notify") channels = lineupKeeps(way, "auto_lineup", t);
  } else if (row === "late_scratch" && to === "off") {
    // Dime's own swaps send no alert, so what stood before Dime took over says whether one is wanted
    const asked = now !== "ai" || (inForce(t).late_scratch_level ?? "off") !== "off";
    if (asked && sentWay("late_scratch", inForce(t)) !== "off") level = "notify";
  }
  const write: TeamWrite = t.pilot ? { dime: { levels: { [row]: level } } } : { levels: levelFields(row, level) };
  return channels ? { ...write, channels } : write;
}

/** What the top row's pick writes: AI is Dime's autopilot switch, the others every row's own level. */
export function autoBandPick(to: RunLevel, t: TeamSettings): TeamWrite | null {
  const rows = rowsOf(t).map((row) => autoPick(row, nearest(row, to), t));
  if (to !== "ai" || !t.pilot) {
    const all = merge(rows.map((w) => (w?.dime?.checkins != null ? { dime: { levels: { checkins: w.dime.checkins ? "ai" : "off" } } } : w)));
    return all;
  }
  if (t.pilot.autopilot && t.pilot.on) return null;
  // The switch writes the levels itself; the alert's way it knows nothing of
  const channels = rows.find((w) => w?.channels)?.channels;
  return { ...(channels ? { channels } : {}), dime: t.pilot.autopilot ? { checkins: true } : { autopilot: true } };
}

// ---------------------------------------------------------------------------
// The alerts
// ---------------------------------------------------------------------------

export interface HearRowInfo {
  row: AlertRow;
  label: string;
  sub: string;
}

const HEAR: Record<AlertRow, Omit<HearRowInfo, "row">> = {
  lineup: { label: "Lineup", sub: "the moves" },
  daily_actions: { label: "Daily actions", sub: "what was made" },
  stream_lane: { label: "Stream lanes", sub: "each pickup" },
  late_scratch: { label: "Late scratches", sub: "the swap" },
  scheduled_pickup: { label: "Pickups", sub: "you scheduled" },
  dime_paused: { label: "Dime pauses", sub: "at its limits" },
};

export const hearRows = (dime: boolean): readonly HearRowInfo[] => alertRows(dime).map(({ row }) => ({ row, ...HEAR[row] }));

export interface Heard {
  /** The way the alert goes, or would once there is something to tell. */
  way: AlertChannel;
  /** There is something to tell of: false while nothing runs, or while Dime does it and keeps its own log. */
  heard: boolean;
  /** What it tells of on this team, or why there is nothing to tell. */
  of: string;
}

export function alertOf(row: AlertRow, t: TeamSettings): Heard {
  const prefs = inForce(t);
  const at = row === "lineup" || row === "daily_actions" || row === "late_scratch" ? serverLevel(row, t) : null;
  const runs = at === "act" || at === "ai";
  switch (row) {
    case "lineup":
      return { way: alertWay(row, prefs, runs), heard: true, of: runs ? "what was set" : "the moves to make" };
    case "late_scratch":
      return { way: alertWay(row, prefs, runs), heard: at !== "ai", of: at === "ai" ? "Dime logs its own" : runs ? "the swap made" : "the swap to make" };
    case "daily_actions":
      return { way: alertWay(row, prefs), heard: at === "act", of: at === "ai" ? "Dime logs its own" : runs ? "what was made" : "nothing runs" };
    case "dime_paused": {
      const any = AI_ROWS.some((r) => serverLevel(r, t) === "ai");
      return { way: alertWay(row, prefs), heard: any, of: any ? "at its limits" : "Dime is off" };
    }
    case "stream_lane":
      return { way: alertWay(row, prefs), heard: true, of: "each pickup" };
    default:
      return { way: alertWay(row, prefs), heard: true, of: "made or failed" };
  }
}

/** Why a cell has nothing to tell, for its tray: a pick is kept, and counts once there is. */
export function quietWhy(row: AlertRow, t: TeamSettings): string | null {
  const { heard } = alertOf(row, t);
  if (heard) return null;
  if (row === "dime_paused") return "Dime does nothing on this team now. Your pick counts once an automation is at AI.";
  return row === "daily_actions" && levelOf(row, t) === "off"
    ? "Nothing runs now, so nothing is sent. Your pick counts once Daily actions is at Act."
    : "Dime makes these moves itself and logs them, so nothing is sent. Your pick counts at Act.";
}

/** The top row's value: the way of every alert with something to tell; null for a mix. */
export function alertBand(t: TeamSettings): AlertChannel | null {
  const ways = new Set(alertRows(!!t.pilot).map((r) => alertOf(r.row, t)).filter((h) => h.heard).map((h) => h.way));
  return ways.size === 1 ? [...ways][0] : null;
}

/** Court Vision or Dime does on this team what the alert tells of: then a pick is only a way, and asks for nothing. */
export const alertRuns = (row: AlertRow, t: TeamSettings): boolean => (row === "lineup" || row === "late_scratch" ? levelOf(row, t) !== "off" : true);

/** What picking a way for one alert writes, or null when it goes that way already. */
export function alertPick(row: AlertRow, way: AlertChannel, t: TeamSettings): TeamWrite | null {
  if (alertOf(row, t).way === way) return null;
  const { channels, levels } = teamAlertWrite(row, way, alertRuns(row, t));
  return Object.keys(levels).length ? { channels, levels } : { channels };
}

export const alertBandPick = (way: AlertChannel, t: TeamSettings): TeamWrite | null =>
  merge(alertRows(!!t.pilot).map((r) => alertPick(r.row, way, t)));

/** An alert's way for every team: the account's own pick, which a new team starts from. Null `row` is every alert. */
export function accountPick(row: AlertRow | null, way: AlertChannel, dime: boolean): (current: NotificationPreference) => Partial<NotificationPreference> {
  return (current) =>
    (row ? [row] : alertRows(dime).map((r) => r.row)).reduce<Partial<NotificationPreference>>(
      (patch, r) => ({ ...patch, ...accountAlertPatch(r, way, { ...current, ...patch }) }),
      {}
    );
}

// ---------------------------------------------------------------------------
// A pick before the server has answered
// ---------------------------------------------------------------------------

const BLANK: Omit<NotificationTeamPreference, "team_id"> = {
  has_override: true,
  lineup_alerts_enabled: null,
  alert_minutes_before: null,
  auto_lineup_enabled: null,
  late_scratch_level: null,
  daily_actions_level: null,
  email: null,
  channels: null,
};

function dimeAfter(pilot: AiAutopilotTeam, change: AiAutopilotChange): AiAutopilotTeam {
  const levels = change.autopilot ? Object.fromEntries(ROWS.map((r) => [r, "ai" as const])) : { ...change.levels };
  if (change.checkins != null) levels.checkins = change.checkins ? "ai" : "off";
  else if (Object.entries(levels).some(([r, l]) => r !== "checkins" && l === "ai") && levels.checkins == null) levels.checkins = "ai";
  const rows = pilot.rows.map((r) => ({ ...r, level: levels[r.row] ?? r.level }));
  const on = rows.find((r) => r.row === "checkins")?.level === "ai";
  return { ...pilot, rows, on, paused_at: on ? null : pilot.paused_at, autopilot: change.autopilot ?? (pilot.autopilot && !change.levels) };
}

const ownOf = (t: TeamSettings): NotificationTeamPreference => (t.override?.has_override ? t.override : { ...BLANK, team_id: t.teamId });

/** Dime's table after the settings under it changed: the rows below AI read them. */
function reread(t: TeamSettings): TeamSettings {
  if (!t.pilot) return t;
  const prefs = inForce(t);
  return { ...t, pilot: { ...t.pilot, rows: t.pilot.rows.map((r) => (r.level === "ai" || r.row === "checkins" ? r : { ...r, level: belowAi(r.row, prefs) })) } };
}

/** The same after a change to the account's own settings, which every team without its own follows. */
export function afterAccount(t: TeamSettings, patch: Partial<NotificationPreference>): TeamSettings {
  const override = t.override && patch.lineup_alerts_enabled && !t.base.lineup_alerts_enabled && fillsWithAccount(t.override) ? { ...t.override, auto_lineup_enabled: false } : t.override;
  return reread({ ...t, base: { ...t.base, ...patch }, override });
}

/** The team as it will stand once a write has gone through, so the table can show the pick at once. */
export function afterWrite(t: TeamSettings, write: TeamWrite): TeamSettings {
  const before = ownOf(t);
  const dimeLevels = write.dime?.levels ?? {};
  const fields = Object.entries({ ...dimeLevels, ...(write.dime?.autopilot ? { lineup: "ai" as const } : {}) }).flatMap(([row, level]) =>
    level && (row === "lineup" || level !== "ai") ? [levelFields(row as AiAutomationName, level)] : []
  );
  const override: NotificationTeamPreference = Object.assign({}, before, ...fields, write.levels ?? {}, {
    channels: write.channels ? withPicks(before.channels, write.channels) : before.channels,
  });
  const after = { ...t, override, pilot: t.pilot && write.dime ? dimeAfter(t.pilot, write.dime) : t.pilot };
  return write.levels ? reread(after) : after;
}

/** The same after its lineup alert's minutes were picked; null takes the account's again. */
export const afterEarly = (t: TeamSettings, minutes: number | null): TeamSettings => ({ ...t, override: { ...ownOf(t), alert_minutes_before: minutes } });

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const COUNT = ["no", "one", "two", "three", "four", "five", "six"];
/** "all five": how much a top row sets. */
export const allOf = (n: number) => `all ${COUNT[n] ?? n}`;

/** The value every one of them has; null where they differ. */
export const same = <V>(values: readonly V[]): V | null => (values.length && values.every((v) => v === values[0]) ? values[0] : null);

export interface HeadSub {
  say: string;
  /** `dime`: autopilot runs the team, in the spectrum. `out`: nothing runs till its person signs in again. */
  tone: "plain" | "dime" | "warn" | "out";
}

/** Under a team's name: what is the matter, that autopilot runs it, or else how its league scores. */
export function headSub(pilot: AiAutopilotTeam | null, acting: Pick<AiActing, "available"> | null, scoring: string | null | undefined, out: boolean): HeadSub {
  if (out) return { say: "Signed out", tone: "out" };
  if (autopilotLive(pilot, acting)) return { say: "Autopilot", tone: "dime" };
  if (pilot && (pilot.autopilot || anyAtAi(pilot))) {
    if (!acting?.available) return { say: "Dime is off", tone: "warn" };
    if (!pilot.on) return { say: pilot.paused_by === "system" ? "Dime paused" : "Paused", tone: "warn" };
  }
  return { say: scoring === "categories" ? "Categories" : scoring === "roto" ? "Roto" : "Points", tone: "plain" };
}

/** What a tray is about, under the team's name. */
export const autoSay = (info: AutoRowInfo, t: TeamSettings): string => `${info.label}, ${info.row === "lineup" ? earlySay(inForce(t)) : info.sub}`;

export const earlySay = (prefs: Pick<NotificationPreference, "alert_minutes_before">): string => `${alertMinutes(prefs)} min before the first game`;

/** What a top row's tray is about: "All five automations, mixed now". */
export const autoBandSay = (dime: boolean, value: RunLevel | null): string =>
  `All ${COUNT[autoRows(dime).length]} automations, ${value == null ? "mixed" : value === "off" ? "off" : `at ${LEVEL_LABEL[value]}`} now`;
const BY: Record<AlertChannel, string> = { off: "off", email: "by email", push: "by push", both: "by push and email" };
export const alertBandSay = (dime: boolean, value: AlertChannel | null): string => `All ${COUNT[hearRows(dime).length]} alerts, ${value == null ? "mixed" : BY[value]} now`;

/** How early over all the teams, which may each have their own. */
export function earlyLine(teams: readonly TeamSettings[], base: Pick<NotificationPreference, "alert_minutes_before">): string {
  const all = teams.length ? teams.map((t) => alertMinutes(inForce(t))) : [alertMinutes(base)];
  const [least, most] = [Math.min(...all), Math.max(...all)];
  return least === most ? `${least} min before the first game` : `${least} to ${most} min before`;
}

/** What Dime has a hand in besides the teams' moves. */
export const featuresLine = (f: AiFeatures): string =>
  f.memory && f.draft_rooms ? "Memory and draft rooms" : f.memory ? "Memory" : f.draft_rooms ? "Draft rooms" : "Off";

/** What a level means for a whole team. */
export const bandSays = (dime: boolean): Record<RunLevel, string> => ({
  off: "Only your stream lanes run",
  act: dime ? "Court Vision, and no check-ins" : "Court Vision does all four",
  ai: "Autopilot: Dime does all five",
});

/** What each way of an alert means: the address, and the devices a push goes to. */
export function waySays(t: Pick<TeamSettings, "base" | "override">, signIn: string | null, push: { devices: ReadonlyArray<{ label?: string | null }> } | null): Record<AlertChannel, string> {
  const n = push?.devices.length ?? 0;
  return {
    off: "You won't hear of it",
    email: (t.override?.has_override ? t.override.email : null) ?? t.base.email ?? signIn ?? "Your sign-in address",
    push: n === 1 ? (push!.devices[0].label ?? "On one device") : n ? `On ${n} devices` : "No device takes push yet",
    both: "Push and email",
  };
}

/** The push read as the ways' rule takes it (`pushBlocked`). */
export const reachOf = (push: { data: { enabled: boolean; devices: readonly unknown[] } | null; error: string | null }): PushRead =>
  push.data ? { enabled: push.data.enabled, devices: push.data.devices.length } : push.error ? "failed" : "loading";

/** Why Push and Both can't be picked, in a row's few words; null when they can. */
export function pushNo(push: PushRead): string | null {
  if (push === "loading") return "Checking your devices…";
  if (push === "failed") return "Your devices couldn't be read";
  if (!push.enabled) return "Push isn't on for Court Vision yet";
  return push.devices ? null : "No device takes push yet";
}

/** Dime's features, and what each means on and off. */
export const FEATURE_SAY: Record<keyof AiFeatures, { label: string; on: string; off: string }> = {
  memory: {
    label: "Memory",
    on: "Dime keeps notes on your teams, your leagues and how its moves went, and reads them every time.",
    off: "Dime neither reads nor writes notes. The ones it has stay.",
  },
  draft_rooms: {
    label: "Draft rooms",
    on: "Dime plans your draft, says something as each of your picks comes up, and looks back on it after.",
    off: "Dime stays out of your draft rooms. The notes on finished ones stay.",
  },
};
