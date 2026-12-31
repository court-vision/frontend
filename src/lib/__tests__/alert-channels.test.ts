import { describe, expect, test } from "bun:test";
import {
  ALERT_KINDS,
  ALERT_ROWS,
  accountAlertPatch,
  accountChannel,
  alertRows,
  alertWay,
  alertsGlance,
  channelOptions,
  channelsLine,
  cleanPicks,
  everyAlert,
  everyAlertPatch,
  everyToast,
  kindsOf,
  ownAlert,
  pickToast,
  pushBlocked,
  sentWay,
  teamAlertHandBack,
  teamAlertWrite,
  withPicks,
} from "@cv/core/lib/alert-channels";
import type { AlertChannels, NotificationTeamPreference } from "@cv/core/types/notifications";

const LINEUP_ASKED = { lineup_alerts_enabled: true, auto_lineup_enabled: false };
const LINEUP_RUNS = { lineup_alerts_enabled: true, auto_lineup_enabled: true };

describe("the alerts", () => {
  test("cover the server's kinds, each in one row", () => {
    // cv_core.alert_channels.KINDS
    expect(ALERT_KINDS).toEqual(["lineup_alert", "auto_lineup", "daily_actions", "scheduled_pickup", "stream_lane", "late_scratch", "dime_paused"]);
    expect(ALERT_ROWS.flatMap((r) => kindsOf(r.row)).sort()).toEqual([...ALERT_KINDS].sort());
  });

  test("Dime's pause only on an account with CV AI", () => {
    expect(alertRows(true).map((r) => r.row)).toContain("dime_paused");
    expect(alertRows(false).map((r) => r.row)).toEqual(["lineup", "daily_actions", "stream_lane", "late_scratch", "scheduled_pickup"]);
  });
});

describe("the way an alert goes", () => {
  test("the account's: its pick, else its delivery, else email", () => {
    expect(accountChannel({ channels: { late_scratch: "push" }, delivery: "both" }, "late_scratch")).toBe("push");
    expect(accountChannel({ channels: { late_scratch: "push" }, delivery: "both" }, "auto_lineup")).toBe("both");
    expect(accountChannel({}, "auto_lineup")).toBe("email");
  });

  test("a pick this version doesn't know is left out, as the server leaves it out", () => {
    const odd = { late_scratch: "loud", lineup_alert: "off", nonsense: "email" } as unknown as AlertChannels;
    expect(cleanPicks(odd)).toEqual({ lineup_alert: "off" });
    expect(cleanPicks(null)).toEqual({});
    expect(accountChannel({ channels: odd, delivery: "push" }, "late_scratch")).toBe("push");
  });

  test("picks are laid over the ones there, and null hands one back", () => {
    expect(withPicks({ late_scratch: "push" }, { auto_lineup: "off" })).toEqual({ late_scratch: "push", auto_lineup: "off" });
    expect(withPicks({ late_scratch: "push" }, { late_scratch: null })).toEqual({});
    expect(withPicks(null, { stream_lane: "both" })).toEqual({ stream_lane: "both" });
  });

  test("Lineup is one row over the server's two kinds: the moves to make while nothing runs, else what was set", () => {
    const channels = { lineup_alert: "push", auto_lineup: "email" } as const;
    expect(alertWay("lineup", { channels, ...LINEUP_ASKED })).toBe("push");
    expect(alertWay("lineup", { channels, ...LINEUP_RUNS })).toBe("email");
    expect(alertWay("lineup", { channels, lineup_alerts_enabled: false, auto_lineup_enabled: true })).toBe("off");
    // Dime runs it, whatever the settings under it say
    expect(alertWay("lineup", { channels, ...LINEUP_ASKED }, true)).toBe("email");
  });

  test("Late scratches is off until somebody asks for it or it runs", () => {
    expect(alertWay("late_scratch", { late_scratch_level: "off", delivery: "push" })).toBe("off");
    expect(alertWay("late_scratch", { late_scratch_level: "notify", delivery: "push" })).toBe("push");
    expect(alertWay("late_scratch", { late_scratch_level: "act", delivery: "push" })).toBe("push");
    expect(sentWay("late_scratch", { late_scratch_level: "off", delivery: "push" })).toBe("push");
  });
});

describe("a pick", () => {
  test("on a team: every kind of the row, and while nothing runs whether the alert is asked for", () => {
    expect(teamAlertWrite("lineup", "push", false)).toEqual({ channels: { lineup_alert: "push", auto_lineup: "push" }, levels: { lineup_alerts_enabled: true, auto_lineup_enabled: false } });
    expect(teamAlertWrite("lineup", "off", false).levels).toEqual({ lineup_alerts_enabled: false, auto_lineup_enabled: false });
    expect(teamAlertWrite("late_scratch", "email", false)).toEqual({ channels: { late_scratch: "email" }, levels: { late_scratch_level: "notify" } });
    // An automation that runs isn't touched by how it tells you
    expect(teamAlertWrite("lineup", "off", true)).toEqual({ channels: { lineup_alert: "off", auto_lineup: "off" }, levels: {} });
    expect(teamAlertWrite("late_scratch", "off", true).levels).toEqual({});
    expect(teamAlertWrite("stream_lane", "off", true)).toEqual({ channels: { stream_lane: "off" }, levels: {} });
  });

  test("handed back to the account, with what asked for it", () => {
    expect(teamAlertHandBack("lineup", false)).toEqual({ channels: { lineup_alert: null, auto_lineup: null }, levels: { lineup_alerts_enabled: null, auto_lineup_enabled: null } });
    expect(teamAlertHandBack("late_scratch", true)).toEqual({ channels: { late_scratch: null }, levels: {} });
  });

  test("on the account: asks for the alert, but Off leaves the levels a team's automation may lean on", () => {
    expect(accountAlertPatch("late_scratch", "push", { channels: { stream_lane: "off" }, late_scratch_level: "off" })).toEqual({
      channels: { stream_lane: "off", late_scratch: "push" },
      late_scratch_level: "notify",
    });
    expect(accountAlertPatch("lineup", "off", LINEUP_ASKED)).toEqual({ channels: { lineup_alert: "off", auto_lineup: "off" } });
    // Asked for again on an account whose alerts are off, with a fill left over: the alert, not the automation
    expect(accountAlertPatch("lineup", "email", { lineup_alerts_enabled: false, auto_lineup_enabled: true })).toMatchObject({ lineup_alerts_enabled: true, auto_lineup_enabled: false });
  });

  test("a team's row is its own by a pick, or by an alert asked for unlike the account", () => {
    const base = { ...LINEUP_ASKED, late_scratch_level: "off" as const };
    const team = (channels: AlertChannels | null, has_override = true): Pick<NotificationTeamPreference, "channels" | "has_override"> => ({ channels, has_override });
    expect(ownAlert("lineup", base, team({ auto_lineup: "off" }), base)).toBe(true);
    expect(ownAlert("late_scratch", base, team(null), { ...base, late_scratch_level: "notify" })).toBe(true);
    expect(ownAlert("late_scratch", base, team(null), { ...base, late_scratch_level: "act" })).toBe(false);
    expect(ownAlert("lineup", base, team(null), base)).toBe(false);
    // A row the server says is no override holds nothing of its own
    expect(ownAlert("lineup", base, team({ auto_lineup: "off" }, false), base)).toBe(false);
  });
});

describe("Every alert", () => {
  const rows = alertRows(false);
  test("shows the one way when every row goes it, else nothing", () => {
    expect(everyAlert(() => "push", rows)).toBe("push");
    expect(everyAlert((r) => (r === "late_scratch" ? "push" : "email"), rows)).toBeNull();
    // Off isn't a way Every alert can set
    expect(everyAlert(() => "off", rows)).toBeNull();
  });

  test("its pick leaves every row going that way", () => {
    const before = { delivery: "email" as const, channels: { late_scratch: "off" as const }, lineup_alerts_enabled: false, auto_lineup_enabled: false, late_scratch_level: "off" as const };
    const after = { ...before, ...everyAlertPatch("push", before) };
    expect(after).toEqual({ delivery: "push", channels: {}, lineup_alerts_enabled: true, auto_lineup_enabled: false, late_scratch_level: "notify" });
    expect(everyAlert((r) => alertWay(r, after), alertRows(true))).toBe("push");
  });

  test("its toast never says push is on when no device has it", () => {
    expect(everyToast("email", 0)).toBe("Every alert comes by email");
    expect(everyToast("push", 2)).toBe("Every alert comes by push");
    expect(everyToast("both", 0)).toContain("they email until a device turns push on");
  });
});

describe("a row's choices", () => {
  test("push and both wait for a device, and for the server's push", () => {
    expect(channelOptions({ enabled: true, devices: 1 }).every((o) => o.available)).toBe(true);
    const none = channelOptions({ enabled: true, devices: 0 });
    expect(none.filter((o) => !o.available).map((o) => o.channel)).toEqual(["push", "both"]);
    expect(pushBlocked({ enabled: true, devices: 0 })).toContain("No device has push on");
    expect(pushBlocked({ enabled: false, devices: 3 })).toContain("isn't switched on");
    expect(pushBlocked({ enabled: true, devices: 1 })).toBeNull();
    // Until the account's push is read, push and both wait too, and say why
    for (const read of ["loading", "failed"] as const) {
      const held = channelOptions(read).filter((o) => !o.available);
      expect(held.map((o) => o.channel)).toEqual(["push", "both"]);
      expect(held[0].reason).toBe(pushBlocked(read) ?? undefined);
    }
    expect(pushBlocked("loading")).toContain("Checking");
    expect(pushBlocked("failed")).toContain("couldn't be read");
  });

  test("the toast after a pick", () => {
    expect(pickToast("Late scratches", "push")).toBe("Late scratches: by push");
    expect(pickToast("Stream lanes", "both", "Wemby's Wagon")).toBe("Stream lanes on Wemby's Wagon: by email + push");
    expect(pickToast("Daily actions", "off")).toContain("the rest still happens");
  });
});

describe("the line", () => {
  const rows = alertRows(false);
  test("one way for every alert", () => {
    expect(channelsLine(() => "email", rows)).toBe("every alert by email");
    expect(channelsLine(() => "both", rows)).toBe("every alert by email + push");
    expect(channelsLine(() => "off", rows)).toBe("every alert off");
  });

  test("the most common way is the rest; the others name their rows, in the table's order", () => {
    const resolve = (r: string) => (r === "late_scratch" ? "push" : r === "daily_actions" ? "off" : "email");
    expect(channelsLine(resolve, rows)).toBe("off: daily actions · push: late scratches · email: the rest");
  });

  test("the glance: one word and whether it is every alert", () => {
    expect(alertsGlance(() => "push", rows)).toEqual({ value: "push", line: "every alert by push", uniform: true });
    const mixed = alertsGlance((r) => (r === "late_scratch" ? "push" : "email"), rows);
    expect(mixed.value).toBe("mixed");
    expect(mixed.uniform).toBe(false);
  });
});
