import { describe, expect, test } from "bun:test";
import { NOW_DAY, type Made } from "@cv/core/desks/week/tray";
import { sendTray, type TraySendIo } from "@cv/core/desks/week/tray-send";
import { refusedDays, type DayWent } from "@cv/core/desks/week/useTeamWrites";
import { ApiError, ROSTER_MOVE_INVALID } from "@cv/core/lib/api-error";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { DeskTrayDay, WeekChoices, WeekDeskData } from "@cv/core/types/week-desk";

const C = 4, UT = 11, BE = 12;
const WEMBY = 1, DANIELS = 2, POELTL = 3, HUFF = 4, CAMARA = 9;
const NAMES: Record<number, string> = {
  [WEMBY]: "Victor Wembanyama", [DANIELS]: "Dyson Daniels", [POELTL]: "Jakob Poeltl", [HUFF]: "Jay Huff", [CAMARA]: "Toumani Camara",
};
const named = (id: number) => ({ id, name: NAMES[id] });
const days = ["Mon", "Tue", "Wed"].map((dow, i) => ({ index: i, dow, date: `2026-11-${String(9 + i).padStart(2, "0")}`, kind: i ? "future" : "today" }));

const column = (day: number | null, over: Partial<DeskTrayDay> = {}): DeskTrayDay => ({ day, moves: [], drops: [], add: null, gain: 0, problems: [], ...over });
const swap = (up: number, down: number): DeskTrayDay["moves"] => [
  { player: named(up), from: BE, to: C, role: "start" },
  { player: named(down), from: C, to: BE, role: "bench" },
];
const adding = (over: Partial<NonNullable<DeskTrayDay["add"]>> = {}): NonNullable<DeskTrayDay["add"]> => ({
  player: named(CAMARA), drop: null, rides: false, from: null, lands: null, games: 3, timing: null, gain: 20, timings: [], refusal: null,
  choice: false, over: null, benched: false, ...over,
});

/**
 * ESPN behind the desk's writes: each change to the roster moves the version the next write must
 * match, and a day whose moves put a player where someone still to be dropped sits is refused.
 */
function espn(tray: DeskTrayDay[], over: { claiming?: boolean; choices?: Partial<WeekChoices>; addsFrom?: number | null; refuse?: number[]; needs?: Record<number, number>; stale?: number[]; fail?: number } = {}) {
  const log: string[] = [];
  const made: Made[] = [];
  let version = 1;
  const gone = new Set<number>();
  const slots = new Map<number, number>([[WEMBY, BE], [DANIELS, C], [POELTL, BE], [HUFF, BE]]);
  const board = (day: number): LineupState =>
    ({
      scoring_period_id: 20 + day, current_scoring_period_id: 20, roster_version: `v${version}`,
      players: [...slots].filter(([id]) => !gone.has(id)).map(([player_id, lineup_slot_id]) => ({ player_id, lineup_slot_id })),
    }) as unknown as LineupState;
  const staged: WeekChoices["staged"] = {};
  tray.forEach((c) => c.moves.forEach((m) => ((staged[c.day!] ??= {})[m.player.id] = m.to)));
  const data = {
    desk: { tray, source: { days }, addsFrom: over.addsFrom ?? null, choices: { staged, held: [], drops: [], add: null, mode: "espn", view_day: null, ...over.choices } },
    boards: days.map((_, i) => board(i)),
    today_day: 0,
  } as unknown as WeekDeskData;
  const io: TraySendIo = {
    freeAgent: (id) => (id === CAMARA ? ({ player_id: id, name: NAMES[id] } as StreamerPlayer) : undefined),
    claiming: over.claiming ?? false,
    onMade: (m) => made.push(m),
    roster: {
      transact: async (add, drop, against) => {
        const what = [add != null ? `add ${add}` : null, drop != null ? `drop ${drop}` : null].filter(Boolean).join(" ");
        log.push(`${what} on ${against.roster_version}`);
        if (over.stale?.includes(add ?? drop!)) return { status: "stale" } as never;
        if (over.refuse?.includes(add ?? drop!)) return { status: "refused", message: "ESPN refused it" } as never;
        if (drop != null) gone.add(drop);
        version++;
        return { status: "ok" } as never;
      },
      schedulePickup: async (fa, drop, from, { start, claim }) => {
        log.push(`schedule ${fa.player_id} for ${drop} from ${from}${start ? ", starting" : ""}${claim ? ", claiming" : ""}`);
        return "ok" as never;
      },
    },
    lineup: {
      refresh: async (day) => {
        log.push(`read ${day}`);
        return board(day);
      },
      // Each day is worked out on the lineup ESPN has by then: an earlier day's is carried into it.
      send: async (asked, leaveFullDays) => {
        log.push(`lineups on ${asked.map((d) => `${d.day}:${d.version}`).join(" ")}${leaveFullDays ? ", full ones left" : ""}`);
        const went: DayWent[] = [];
        for (const [i, { day, slots: staged }] of asked.entries()) {
          const blocker = over.needs?.[day];
          const full = blocker != null && !gone.has(blocker);
          if (over.fail === day || full) {
            const why = over.fail === day ? { code: "LOCKED", message: "His game has started" } : { code: "CAPACITY", message: "No open spot" };
            const error = new ApiError({ status: 422, code: ROSTER_MOVE_INVALID, message: "Can't", data: { errors: [why] } });
            if (!full || !leaveFullDays) return [...went, ...refusedDays(asked.slice(i), error)];
            went.push({ day, outcome: "waits", error });
            continue;
          }
          const moves = Object.entries(staged).filter(([id, to]) => slots.get(Number(id)) !== to);
          moves.forEach(([id, to]) => slots.set(Number(id), to));
          went.push({ day, outcome: moves.length > 0 ? "sent" : "had_it", error: null });
        }
        return went;
      },
    },
  };
  return { log, made, send: (chosen = tray.map((c) => c.day ?? NOW_DAY), onSending?: TraySendIo["onSending"]) => sendTray(data, chosen, { ...io, onSending }) };
}

describe("the order a tray goes in", () => {
  test("drops, then the add, then the lineups by day, each against the roster as it is by then", async () => {
    const s = espn([
      column(0, { drops: [named(POELTL)], add: adding(), moves: swap(WEMBY, DANIELS) }),
      column(1, { moves: swap(WEMBY, DANIELS) }),
    ]);
    const sent = await s.send();
    expect(s.log).toEqual([
      // The boards on screen are from before the drop and the add, so the lineups aren't held to them.
      "drop 3 on v1", "read 0", "add 9 on v2", "lineups on 0:null 1:null",
    ]);
    // The later day needed nothing once today's edit carried into it.
    expect(sent).toMatchObject({ days: [0, 1], drops: [POELTL], add: true, clean: true, refused: null, lineups: ["Mon 11/9", "Tue 11/10"] });
    expect(s.made).toEqual([{ drop: POELTL }, { add: true }, { day: 0 }, { day: 1 }]);
  });

  test("the lineups are out together, a drop or an add by itself", async () => {
    const out: number[][] = [];
    const s = espn([column(0, { drops: [named(POELTL)] }), column(1, { moves: swap(WEMBY, DANIELS) }), column(2, { moves: swap(DANIELS, WEMBY) })]);
    await s.send(undefined, (days) => out.push(days));
    expect(out).toEqual([[0], [1, 2]]);
  });

  test("only the days ticked go", async () => {
    const s = espn([column(0, { drops: [named(POELTL)] }), column(1, { moves: swap(WEMBY, DANIELS) })]);
    expect(await s.send([1])).toMatchObject({ days: [1], drops: [], clean: true });
    // The drop that wasn't ticked is still to come, so a day short of a place would wait for it.
    expect(s.log).toEqual(["lineups on 1:v1, full ones left"]);
  });

  test("an add with a day is scheduled, with the drop it takes", async () => {
    const s = espn([column(2, { add: adding({ from: 2, lands: 2, drop: named(HUFF) }) })]);
    expect(await s.send()).toMatchObject({ add: true, clean: true });
    expect(s.log).toEqual(["schedule 9 for 4 from 2"]);
  });

  test("it starts over a starter with no game only when the tray showed the box, ticked", async () => {
    const sent = async (over: Partial<NonNullable<DeskTrayDay["add"]>>) => {
      const s = espn([column(2, { add: adding({ from: 2, lands: 2, drop: named(HUFF), ...over }) })]);
      await s.send();
      return s.log[0];
    };
    expect(await sent({ choice: true, over: named(DANIELS) })).toBe("schedule 9 for 4 from 2, starting");
    expect(await sent({ choice: true, over: named(DANIELS), benched: true })).toBe("schedule 9 for 4 from 2");
    expect(await sent({ choice: false, benched: true })).toBe("schedule 9 for 4 from 2");
  });

  test("it claims him only when that box is ticked", async () => {
    const s = espn([column(2, { add: adding({ from: 2, lands: 2, drop: named(HUFF) }) })], { claiming: true });
    await s.send();
    expect(s.log).toEqual(["schedule 9 for 4 from 2, claiming"]);
  });
});

describe("a refusal", () => {
  test("a refused drop holds back only the day that needs his spot", async () => {
    const s = espn(
      [column(0, { drops: [named(POELTL)], moves: swap(WEMBY, DANIELS) }), column(1, { moves: [{ player: named(HUFF), from: BE, to: UT, role: "start" }] })],
      { refuse: [POELTL], needs: { 0: POELTL } }
    );
    const sent = await s.send();
    expect(sent.dropErrors).toEqual({ [POELTL]: "ESPN refused it" });
    expect(sent.dayErrors).toEqual({ 0: "Waits on J. Poeltl's drop" });
    expect(sent).toMatchObject({ days: [1], refused: null, clean: false });
    expect(s.log.at(-1)).toBe("lineups on 0:v1 1:v1, full ones left");
  });

  test("a refused add stops the send: the lineups confirmed with it stay", async () => {
    const s = espn([column(0, { add: adding(), moves: swap(WEMBY, DANIELS) })], { refuse: [CAMARA] });
    expect(await s.send()).toMatchObject({ add: false, addError: "ESPN refused it", days: [], clean: false });
    expect(s.log).toEqual(["add 9 on v1"]);
  });

  test("an add measured on a roster that has moved is let go; the lineups still go", async () => {
    const s = espn([column(0, { add: adding(), moves: swap(WEMBY, DANIELS) })], { stale: [CAMARA] });
    expect(await s.send()).toMatchObject({ add: false, staleAdd: true, days: [0], clean: false });
  });

  test("a refused day stops the send with ESPN's reason, and names the day", async () => {
    const s = espn([column(0, { moves: swap(WEMBY, DANIELS) }), column(1, { moves: [{ player: named(HUFF), from: BE, to: UT, role: "start" }] })], { fail: 0 });
    expect(await s.send()).toMatchObject({ days: [], dayErrors: { 0: "His game has started" }, refused: "Mon 11/9", clean: false });
  });

  test("so does one a refused drop has nothing to do with", async () => {
    const s = espn([column(0, { drops: [named(POELTL)], moves: swap(WEMBY, DANIELS) }), column(1, { moves: swap(WEMBY, DANIELS) })], { refuse: [POELTL], fail: 0 });
    expect(await s.send()).toMatchObject({ days: [], dayErrors: { 0: "His game has started" }, refused: "Mon 11/9" });
  });

  test("an add the tray says can't be made isn't sent", async () => {
    const s = espn([column(0, { add: adding({ refusal: "Your roster is full" }) })]);
    expect(await s.send()).toMatchObject({ add: false, addError: null });
    expect(s.log).toEqual([]);
  });
});

describe("what the desk lets go of", () => {
  test("an add names the drop it rode on, not another that was refused", async () => {
    const riding = () => adding({ drop: named(HUFF), rides: true });
    const s = espn([column(0, { drops: [named(POELTL)], add: riding() })], { refuse: [POELTL] });
    expect(await s.send()).toMatchObject({ drops: [HUFF], add: true, dropErrors: { [POELTL]: "ESPN refused it" }, clean: false });
    const refused = espn([column(0, { add: riding() })], { refuse: [CAMARA] });
    expect(await refused.send()).toMatchObject({ drops: [], add: false });
  });

  test("a held day ESPN already had as planned keeps its plan", async () => {
    const asIs: DeskTrayDay["moves"] = [{ player: named(DANIELS), from: BE, to: C, role: "start" }];
    const held = espn([column(1, { moves: asIs })], { choices: { held: [1] } });
    expect(await held.send()).toMatchObject({ days: [], lineups: ["Tue 11/10"], clean: true });
    const free = espn([column(1, { moves: asIs })]);
    expect(await free.send()).toMatchObject({ days: [1] });
  });
});
