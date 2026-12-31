import { describe, expect, test } from "bun:test";
import {
  ALERT_KINDS,
  accountChannel,
  alertKinds,
  alertsGlance,
  channelOptions,
  channelsLine,
  cleanPicks,
  everyAlert,
  everyToast,
  pickToast,
  pushBlocked,
  teamChannel,
  teamPick,
  withPick,
} from "@cv/core/lib/alert-channels";
import type { AlertChannels, NotificationTeamPreference } from "@cv/core/types/notifications";

const team = (channels: AlertChannels | null, has_override = true): Pick<NotificationTeamPreference, "channels" | "has_override"> => ({ channels, has_override });

describe("the alert kinds", () => {
  test("are the server's, in its order", () => {
    // cv_core.alert_channels.KINDS
    expect(ALERT_KINDS.map((k) => k.kind)).toEqual([
      "lineup_alert",
      "auto_lineup",
      "daily_actions",
      "scheduled_pickup",
      "stream_lane",
      "late_scratch",
      "dime_paused",
    ]);
  });

  test("Dime's pause only on an account with CV AI", () => {
    expect(alertKinds(true).map((k) => k.kind)).toContain("dime_paused");
    expect(alertKinds(false).map((k) => k.kind)).not.toContain("dime_paused");
    expect(alertKinds(false)).toHaveLength(6);
  });
});

describe("the way an alert goes", () => {
  test("the account's: its pick, else its delivery, else email", () => {
    expect(accountChannel({ channels: { late_scratch: "push" }, delivery: "both" }, "late_scratch")).toBe("push");
    expect(accountChannel({ channels: { late_scratch: "push" }, delivery: "both" }, "auto_lineup")).toBe("both");
    expect(accountChannel({}, "auto_lineup")).toBe("email");
  });

  test("a team's: its own pick, else the account's way", () => {
    const account = { channels: { late_scratch: "push" as const }, delivery: "email" as const };
    expect(teamChannel(account, team({ late_scratch: "off" }), "late_scratch")).toBe("off");
    expect(teamChannel(account, team({ stream_lane: "both" }), "late_scratch")).toBe("push");
    expect(teamChannel(account, team(null), "auto_lineup")).toBe("email");
    expect(teamChannel(account, undefined, "late_scratch")).toBe("push");
    // A row the server says is no override holds nothing of its own
    expect(teamPick(team({ late_scratch: "off" }, false), "late_scratch")).toBeNull();
  });

  test("a pick this version doesn't know is left out, as the server leaves it out", () => {
    const odd = { late_scratch: "loud", lineup_alert: "off", nonsense: "email" } as unknown as AlertChannels;
    expect(cleanPicks(odd)).toEqual({ lineup_alert: "off" });
    expect(cleanPicks(null)).toEqual({});
    expect(accountChannel({ channels: odd, delivery: "push" }, "late_scratch")).toBe("push");
  });

  test("a pick sets one kind, and null hands it back", () => {
    expect(withPick({ late_scratch: "push" }, "auto_lineup", "off")).toEqual({ late_scratch: "push", auto_lineup: "off" });
    expect(withPick({ late_scratch: "push" }, "late_scratch", null)).toEqual({});
    expect(withPick(null, "stream_lane", "both")).toEqual({ stream_lane: "both" });
  });
});

describe("Every alert", () => {
  const kinds = alertKinds(false);
  test("shows the one way when every row goes it, else nothing", () => {
    expect(everyAlert(() => "push", kinds)).toBe("push");
    expect(everyAlert((k) => (k === "late_scratch" ? "push" : "email"), kinds)).toBeNull();
    // Off isn't a way Every alert can set
    expect(everyAlert(() => "off", kinds)).toBeNull();
  });

  test("its toast never says push is on when no device has it", () => {
    expect(everyToast("email", 0)).toBe("Every alert comes by email");
    expect(everyToast("push", 2)).toBe("Every alert comes by push");
    expect(everyToast("both", 0)).toContain("they email until a device turns push on");
  });
});

describe("a row's choices", () => {
  const lineup = ALERT_KINDS[0];
  const pickups = ALERT_KINDS.find((k) => k.kind === "scheduled_pickup")!;

  test("suggested lineup moves can't be off: that is Lineup's own Off", () => {
    const off = channelOptions(lineup, { enabled: true, devices: 1 }).find((o) => o.channel === "off")!;
    expect(off.available).toBe(false);
    expect(off.reason).toContain("AI and automation");
    expect(channelOptions(pickups, { enabled: true, devices: 1 }).every((o) => o.available)).toBe(true);
  });

  test("push and both wait for a device, and for the server's push", () => {
    const none = channelOptions(pickups, { enabled: true, devices: 0 });
    expect(none.filter((o) => !o.available).map((o) => o.channel)).toEqual(["push", "both"]);
    expect(pushBlocked({ enabled: true, devices: 0 })).toContain("No device has push on");
    expect(pushBlocked({ enabled: false, devices: 3 })).toContain("isn't switched on");
    expect(pushBlocked({ enabled: true, devices: 1 })).toBeNull();
    // Until the account's push is read, push and both wait too, and say why
    for (const read of ["loading", "failed"] as const) {
      const held = channelOptions(pickups, read).filter((o) => !o.available);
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
  const kinds = alertKinds(false);
  test("one way for every alert", () => {
    expect(channelsLine(() => "email", kinds)).toBe("every alert by email");
    expect(channelsLine(() => "both", kinds)).toBe("every alert by email + push");
    expect(channelsLine(() => "off", kinds)).toBe("every alert off");
  });

  test("the most common way is the rest; the others name their kinds, in the table's order", () => {
    const resolve = (k: string) => (k === "late_scratch" || k === "stream_lane" ? "push" : k === "daily_actions" ? "off" : "email");
    expect(channelsLine(resolve as never, kinds)).toBe("off: daily actions · push: stream lanes, late scratches · email: the rest");
  });

  test("the glance: one word and whether it is every alert", () => {
    expect(alertsGlance(() => "push", kinds)).toEqual({ value: "push", line: "every alert by push", uniform: true });
    const mixed = alertsGlance((k) => (k === "late_scratch" ? "push" : "email"), kinds);
    expect(mixed.value).toBe("mixed");
    expect(mixed.uniform).toBe(false);
  });
});
