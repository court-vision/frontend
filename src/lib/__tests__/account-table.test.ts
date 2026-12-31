import { describe, expect, test } from "bun:test";
import {
  accountPick,
  afterAccount,
  afterEarly,
  afterWrite,
  alertBand,
  alertBandPick,
  alertBandSay,
  alertOf,
  alertPick,
  allOf,
  autoBand,
  autoBandPick,
  autoBandSay,
  autoPick,
  autoRows,
  autoSay,
  earlyLine,
  featuresLine,
  headSub,
  hearRows,
  levelOf,
  levelsFor,
  pushNo,
  quietWhy,
  same,
  waySays,
  type TeamSettings,
  type TeamWrite,
} from "@cv/core/desks/account/table";
import { demoDimeChange, demoDimeTeam, idleDemoDime, type DemoDime } from "@cv/core/lib/account-demo";
import { ROWS, type RunLevel } from "@cv/core/lib/ai-autonomy";
import { ALERT_ROWS, CHANNELS, withPicks } from "@cv/core/lib/alert-channels";
import { NO_OVERRIDE } from "@cv/core/desks/account/settings";
import type { AiAutomationName } from "@cv/core/types/ai";
import type { NotificationPreference, NotificationTeamPreference } from "@cv/core/types/notifications";

const NOW = Date.parse("2026-12-31T18:00:00Z");
const BASE: NotificationPreference = {
  lineup_alerts_enabled: true,
  alert_minutes_before: 90,
  auto_lineup_enabled: false,
  late_scratch_level: "off",
  daily_actions_level: "off",
  email: null,
  delivery: "email",
  channels: {},
};

const own = (over: Partial<NotificationTeamPreference>): NotificationTeamPreference => ({ ...NO_OVERRIDE, team_id: 1, has_override: true, ...over });
/** A team without CV AI. */
const plain = (over?: Partial<NotificationTeamPreference>, base = BASE): TeamSettings => ({ teamId: 1, base, override: over && own(over), pilot: null });

/** What the server keeps of a team with CV AI, and the read the table is drawn from. */
interface Stored {
  dime: DemoDime;
  override: NotificationTeamPreference | undefined;
}
const read = (s: Stored): TeamSettings => ({ teamId: 1, base: BASE, override: s.override, pilot: demoDimeTeam(s.dime, BASE, s.override, NOW) });
/** The write as the server would keep it (services/moves/levels.py, by the demo's copy of its rules). */
function saved(s: Stored, w: TeamWrite): Stored {
  let override = s.override;
  if (w.channels || w.levels) override = own({ ...override, ...w.levels, channels: w.channels ? withPicks(override?.channels, w.channels) : (override?.channels ?? null) });
  if (!w.dime) return { ...s, override };
  const now = { lineup_alerts_enabled: override?.lineup_alerts_enabled ?? null, auto_lineup_enabled: override?.auto_lineup_enabled ?? null };
  const c = demoDimeChange(s.dime, demoDimeTeam(s.dime, BASE, override, NOW), now, w.dime, NOW);
  if (c.lineup || c.lateScratch || c.dailyActions) {
    override = own({ ...override, ...c.lineup, ...(c.lateScratch ? { late_scratch_level: c.lateScratch } : {}), ...(c.dailyActions ? { daily_actions_level: c.dailyActions } : {}) });
  }
  return { dime: c.dime, override };
}
const start = (over?: Partial<NotificationTeamPreference>): Stored => ({ dime: idleDemoDime(1, NOW), override: over && own(over) });
const pick = (s: Stored, w: TeamWrite | null): Stored => (w ? saved(s, w) : s);
const auto = (s: Stored, row: AiAutomationName, to: RunLevel) => pick(s, autoPick(row, to, read(s)));

describe("the automations", () => {
  test("Off is whatever the server doesn't run, its notify included", () => {
    expect(levelOf("lineup", plain())).toBe("off");
    expect(levelOf("lineup", plain({ lineup_alerts_enabled: true, auto_lineup_enabled: true }))).toBe("act");
    expect(levelOf("late_scratch", plain({ late_scratch_level: "notify" }))).toBe("off");
    expect(levelOf("lanes", plain())).toBe("act");
  });

  test("switched off, the alert stays as it was", () => {
    // It told what was set by push, so it tells what to set by push: the server's notify
    const act = plain({ lineup_alerts_enabled: true, auto_lineup_enabled: true, channels: { auto_lineup: "push" } });
    expect(autoPick("lineup", "off", act)).toEqual({ levels: { lineup_alerts_enabled: true, auto_lineup_enabled: false }, channels: { lineup_alert: "push" } });
    const quiet = plain({ lineup_alerts_enabled: true, auto_lineup_enabled: true, channels: { auto_lineup: "off" } });
    expect(autoPick("lineup", "off", quiet)).toEqual({ levels: { lineup_alerts_enabled: false, auto_lineup_enabled: false } });
    expect(autoPick("late_scratch", "off", plain({ late_scratch_level: "act" }))).toEqual({ levels: { late_scratch_level: "notify" } });
    expect(autoPick("late_scratch", "off", plain({ late_scratch_level: "act", channels: { late_scratch: "off" } }))).toEqual({ levels: { late_scratch_level: "off" } });
  });

  test("switched on, the alert stays as it was too", () => {
    const told = plain({ channels: { lineup_alert: "push" } });
    expect(autoPick("lineup", "act", told)).toEqual({ levels: { lineup_alerts_enabled: true, auto_lineup_enabled: true }, channels: { auto_lineup: "push" } });
    // The two kinds go one way already: nothing to say of them
    expect(autoPick("lineup", "act", plain())).toEqual({ levels: { lineup_alerts_enabled: true, auto_lineup_enabled: true } });
    expect(autoPick("lineup", "off", plain())).toBeNull();
  });

  test("Dime's side goes through the switch the server has for it", () => {
    const s = start();
    expect(autoPick("lineup", "ai", read(s))).toEqual({ dime: { levels: { lineup: "ai" } } });
    expect(autoPick("checkins", "ai", read(s))).toEqual({ dime: { checkins: true } });
    // Leaving AI, late scratches asks for the alert only if it was asked for before Dime took it
    const ai = auto(s, "late_scratch", "ai");
    expect(autoPick("late_scratch", "off", read(ai))).toEqual({ dime: { levels: { late_scratch: "off" } } });
    const asked = auto(start({ late_scratch_level: "notify" }), "late_scratch", "ai");
    expect(autoPick("late_scratch", "off", read(asked))).toEqual({ dime: { levels: { late_scratch: "notify" } } });
  });

  test("the top row says the level they are all at, as near as each goes, and sets it", () => {
    expect(autoBand(plain())).toBe("off");
    expect(autoBand(plain({ daily_actions_level: "act" }))).toBeNull();
    expect(autoBandPick("act", plain())).toEqual({ levels: { lineup_alerts_enabled: true, auto_lineup_enabled: true, daily_actions_level: "act", late_scratch_level: "act" } });
    expect(autoBandPick("off", plain())).toBeNull();

    let s = start();
    for (const to of ["act", "ai", "off", "ai", "act"] as const) {
      s = pick(s, autoBandPick(to, read(s)));
      expect(autoBand(read(s))).toBe(to);
      expect(read(s).pilot!.autopilot).toBe(to === "ai");
      expect(levelOf("checkins", read(s))).toBe(to === "ai" ? "ai" : "off");
      expect(alertOf("lineup", read(s)).way).toBe("email");
    }
  });

  test("a paused autopilot is resumed by its top row, not switched on twice", () => {
    const s = pick(pick(start(), { dime: { autopilot: true } }), { dime: { checkins: false } });
    expect(autoBand(read(s))).toBeNull();
    expect(autoBandPick("ai", read(s))).toEqual({ dime: { checkins: true } });
    expect(autoBandPick("ai", read(pick(start(), { dime: { autopilot: true } })))).toBeNull();
  });

  test("each row lists its own levels", () => {
    const of = (dime: boolean) => autoRows(dime).map((r) => [r.row, levelsFor(r, dime).join(" ")]);
    expect(of(true)).toEqual([["lineup", "off act ai"], ["daily_actions", "off act ai"], ["lanes", "off act ai"], ["late_scratch", "off act ai"], ["checkins", "off ai"]]);
    expect(of(false)).toEqual([["lineup", "off act"], ["daily_actions", "off act"], ["lanes", "off act"], ["late_scratch", "off act"]]);
    expect(autoRows(true).map((r) => r.row)).toEqual([...ROWS]);
  });
});

describe("the alerts", () => {
  test("a pick shows, whatever runs, and changes nothing that runs", () => {
    const states: Stored[] = [start(), start({ late_scratch_level: "act", lineup_alerts_enabled: true, auto_lineup_enabled: true, daily_actions_level: "act" }), pick(start(), { dime: { autopilot: true } })];
    for (const s of states) {
      for (const { row } of ALERT_ROWS) {
        for (const way of CHANNELS) {
          const after = pick(s, alertPick(row, way, read(s)));
          expect(alertOf(row, read(after)).way).toBe(way);
          for (const r of ROWS) expect(levelOf(r, read(after))).toBe(levelOf(r, read(s)));
        }
      }
    }
  });

  test("nothing to tell while nothing runs, or while Dime does it and logs it", () => {
    const off = read(start());
    expect(ALERT_ROWS.filter((r) => !alertOf(r.row, off).heard).map((r) => r.row)).toEqual(["daily_actions", "dime_paused"]);
    expect(quietWhy("daily_actions", off)).toContain("once Daily actions is at Act");
    const ai = read(pick(start(), { dime: { autopilot: true } }));
    expect(ALERT_ROWS.filter((r) => !alertOf(r.row, ai).heard).map((r) => r.row)).toEqual(["daily_actions", "late_scratch"]);
    expect(quietWhy("late_scratch", ai)).toContain("Dime makes these moves itself");
    expect(quietWhy("lineup", ai)).toBeNull();
  });

  test("the top row reads the ones with something to tell and sets every one", () => {
    expect(alertBand(read(start()))).toBeNull();
    let s = start();
    for (const way of CHANNELS) {
      s = pick(s, alertBandPick(way, read(s)));
      expect(alertBand(read(s))).toBe(way);
      expect(ALERT_ROWS.every((r) => alertOf(r.row, read(s)).way === way)).toBe(true);
      expect(autoBand(read(s))).toBe("off");
    }
    expect(alertBandPick("both", read(s))).toBeNull();
  });

  test("on every team it is the account's pick, which a new team starts from", () => {
    const base = { ...BASE, ...accountPick(null, "push", true)(BASE) };
    expect(alertBand({ ...read(start()), base })).toBe("push");
    expect({ ...BASE, ...accountPick("stream_lane", "off", true)(BASE) }).toEqual({ ...BASE, channels: { stream_lane: "off" } });
  });
});

describe("a pick before the server has answered", () => {
  test("reads as it will once saved", () => {
    const shown = (t: TeamSettings) => [
      ROWS.map((r) => levelOf(r, t)),
      ALERT_ROWS.map((r) => alertOf(r.row, t)),
      [t.pilot?.autopilot, t.pilot?.on],
    ];
    let states: Stored[] = [start(), start({ late_scratch_level: "act", channels: { late_scratch: "push", lineup_alert: "both" } })];
    const picks = (t: TeamSettings): Array<TeamWrite | null> => [
      ...autoRows(true).flatMap((r) => levelsFor(r, true).filter((l) => !r.no?.[l]).map((l) => autoPick(r.row, l, t))),
      ...ALERT_ROWS.flatMap((r) => CHANNELS.map((w) => alertPick(r.row, w, t))),
      ...(["off", "act", "ai"] as const).map((l) => autoBandPick(l, t)),
      alertBandPick("push", t),
    ];
    for (let deep = 0; deep < 2; deep++) {
      states = states.flatMap((s) =>
        picks(read(s)).flatMap((w) => {
          if (!w) return [];
          const after = saved(s, w);
          expect({ w, shown: shown(afterWrite(read(s), w)) }).toEqual({ w, shown: shown(read(after)) });
          return [after];
        })
      );
    }
  });

  test("without CV AI, from the settings alone", () => {
    const t = afterWrite(plain(), autoPick("late_scratch", "act", plain())!);
    expect([levelOf("late_scratch", t), alertOf("late_scratch", t).way]).toEqual(["act", "email"]);
  });
});

describe("the words", () => {
  test("a tray says what it is about, and what a way means here", () => {
    const [lineup, daily] = autoRows(true);
    expect(autoSay(lineup, plain({ alert_minutes_before: 45 }))).toBe("Lineup, 45 min before the first game");
    expect(autoSay(daily, plain())).toBe("Daily actions, IR and pickups");
    expect(hearRows(false).map((r) => r.label)).toEqual(["Lineup", "Daily actions", "Stream lanes", "Late scratches", "Pickups"]);
    expect([allOf(5), allOf(6)]).toEqual(["all five", "all six"]);
    expect(waySays(plain(), "fan@example.com", { devices: [{ label: "Mac · Chrome" }] })).toEqual({
      off: "You won't hear of it",
      email: "fan@example.com",
      push: "Mac · Chrome",
      both: "Push and email",
    });
    expect(waySays(plain({ email: "team@example.com" }), "fan@example.com", { devices: [] })).toMatchObject({ email: "team@example.com", push: "No device takes push yet" });
  });
});

describe("a pick for every team", () => {
  const every = { ...BASE, ...accountPick(null, "push", true)(BASE) };

  test("moves the teams without their own, and leaves the others to picks of their own", () => {
    const follows = afterAccount(read(start()), every);
    expect(alertBand(follows)).toBe("push");
    expect(alertBandPick("push", follows)).toBeNull();
    const own = afterAccount(read(start({ channels: { stream_lane: "off" } })), every);
    expect(alertBand(own)).toBeNull();
    expect(alertBandPick("push", own)).toEqual({ channels: { stream_lane: "push" } });
    // Dime's rows below AI read the account's settings, and what is at AI stays
    const ai = pick(start(), { dime: { levels: { daily_actions: "ai" } } });
    const after = afterAccount(read(ai), { ...every, late_scratch_level: "act" });
    expect(ROWS.map((r) => levelOf(r, after))).toEqual(["off", "ai", "act", "act", "ai"]);
  });

  test("starts no team's lineup that hung on the account's alert", () => {
    const before = plain({ auto_lineup_enabled: true }, { ...BASE, lineup_alerts_enabled: false });
    expect(levelOf("lineup", before)).toBe("off");
    const after = afterAccount(before, accountPick("lineup", "push", false)(before.base));
    expect([levelOf("lineup", after), alertOf("lineup", after).way]).toEqual(["off", "push"]);
  });

  test("how early goes the same way", () => {
    const [plainOne, own] = [plain(), afterEarly(plain({ late_scratch_level: "act" }), 120)];
    expect(earlyLine([plainOne], BASE)).toBe("90 min before the first game");
    expect(earlyLine([plainOne, own], BASE)).toBe("90 to 120 min before");
    expect(levelOf("late_scratch", own)).toBe("act");
    expect(earlyLine([afterAccount(plainOne, { alert_minutes_before: 30 }), afterAccount(own, { alert_minutes_before: 30 })], BASE)).toBe("30 to 120 min before");
    expect(earlyLine([afterEarly(own, null)], BASE)).toBe("90 min before the first game");
    expect(earlyLine([], BASE)).toBe("90 min before the first game");
  });
});

describe("what a column says of its team", () => {
  const acting = { available: true };
  const at = (s: Stored) => read(s).pilot;

  test("what is the matter before how its league scores", () => {
    expect(headSub(null, null, "categories", false)).toEqual({ say: "Categories", tone: "plain" });
    expect(headSub(at(start()), acting, "points", false)).toEqual({ say: "Points", tone: "plain" });
    const pilot = pick(start(), { dime: { autopilot: true } });
    expect(headSub(at(pilot), acting, "points", false)).toEqual({ say: "Autopilot", tone: "dime" });
    expect(headSub(at(pilot), { available: false }, "points", false).say).toBe("Dime is off");
    expect(headSub(at(pick(pilot, { dime: { checkins: false } })), acting, "points", false)).toEqual({ say: "Paused", tone: "warn" });
    expect(headSub({ ...at(pilot)!, on: false, paused_by: "system" }, acting, "points", false).say).toBe("Dime paused");
    expect(headSub(at(pilot), acting, "points", true)).toEqual({ say: "Signed out", tone: "out" });
  });

  test("the top rows' trays, Dime's page and push", () => {
    expect(autoBandSay(true, null)).toBe("All five automations, mixed now");
    expect(autoBandSay(false, "act")).toBe("All four automations, at Act now");
    expect(alertBandSay(true, "push")).toBe("All six alerts, by push now");
    expect(featuresLine({ memory: true, draft_rooms: true })).toBe("Memory and draft rooms");
    expect(featuresLine({ memory: false, draft_rooms: false })).toBe("Off");
    expect(pushNo({ enabled: true, devices: 1 })).toBeNull();
    expect(pushNo({ enabled: true, devices: 0 })).toBe("No device takes push yet");
    expect(same(["ai", "ai"])).toBe("ai");
    expect(same(["ai", "off"])).toBeNull();
  });
});
