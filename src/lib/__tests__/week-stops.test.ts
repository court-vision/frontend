import { describe, expect, test } from "bun:test";
import { tradesIn, trayStops } from "@cv/core/desks/week/stops";
import type { TrayDay, TrayMove, TraySwap } from "@cv/core/desks/week/tray";

const [PG, C, UT, BE] = [0, 4, 11, 12];
const SLOT: Record<number, string> = { [PG]: "PG", [C]: "C", [UT]: "UT", [BE]: "BE" };
const [WEMBY, WHITE, MAXEY, KESSLER] = [1, 2, 3, 4];
const NAME: Record<number, string> = { [WEMBY]: "Victor Wembanyama", [WHITE]: "Derrick White", [MAXEY]: "Tyrese Maxey", [KESSLER]: "Walker Kessler" };

const move = (playerId: number, from: number, to: number): TrayMove => ({ playerId, name: NAME[playerId]!, from, to, role: from === BE ? "start" : to === BE ? "bench" : "shift" });
const day = (over: Partial<TrayDay> = {}): TrayDay => ({ day: 1, dow: "Tue", date: "11/10", moves: [], drops: [], swap: null, delta: 5, problems: [], error: null, ...over });
const swap = (over: Partial<TraySwap> = {}): TraySwap => ({ add: { id: 9, name: "Dyson Daniels", team: "ATL", games: "3 games from Wed" }, drop: { id: KESSLER, name: NAME[KESSLER]! }, from: null, timings: [], timing: null, ...over });
const stops = (...days: TrayDay[]) => trayStops(days, { slotName: (id) => SLOT[id]!, when: (d) => `${d.dow} ${d.date}`, about: (player) => ({ nbaId: player * 100, say: "vs CLE 6:30P", worth: "30.0" }) });

const SWAPPED = [move(WHITE, BE, PG), move(MAXEY, PG, BE)];

describe("the lineup moves that hang together", () => {
  test("are followed from whoever comes in, through everybody who shifts for him", () => {
    const chain = [move(KESSLER, C, BE), move(WEMBY, UT, C), move(WHITE, BE, UT)];
    expect(tradesIn(chain).map((t) => t.map((m) => m.playerId))).toEqual([[WHITE, WEMBY, KESSLER]]);
  });

  test("are apart where they have no spot in common", () => {
    expect(tradesIn([...SWAPPED, move(WEMBY, BE, C)]).map((t) => t.map((m) => m.playerId))).toEqual([[WHITE, MAXEY], [WEMBY]]);
  });

  test("end where two only trade their spots", () => {
    expect(tradesIn([move(WEMBY, C, UT), move(KESSLER, UT, C)])).toHaveLength(1);
  });
});

describe("the stops of the slide", () => {
  test("a swap says who comes in for whom, with his game and where he sits", () => {
    const [stop, ...more] = stops(day({ moves: [SWAPPED[1]!, SWAPPED[0]!] }));
    expect(more).toEqual([]);
    expect(stop).toMatchObject({ day: 1, whole: false, when: "Tue 11/10", gain: 5, notes: [], wrong: null });
    expect(stop!.lines).toEqual([
      { player: WHITE, nbaId: 200, tone: "in", name: "Derrick White", short: "D. White", last: "White", say: "vs CLE 6:30P", worth: "30.0", to: "PG" },
      { player: MAXEY, nbaId: 300, tone: "out", name: "Tyrese Maxey", short: "T. Maxey", last: "Maxey", say: "vs CLE 6:30P", worth: "30.0", to: "BE" },
    ]);
  });

  test("each change of a day is a stop of its own, and what the day brings is on none of them", () => {
    const [first, second, ...more] = stops(day({ moves: SWAPPED, swap: swap({ timing: "Made now, counts from Wed" }) }));
    expect(more).toEqual([]);
    expect([first!.gain, second!.gain]).toEqual([null, null]);
    expect(second!.lines.map((l) => [l.short, l.to, l.say, l.worth])).toEqual([["D. Daniels", "Add", "3 games from Wed", null], ["W. Kessler", "Drop", "vs CLE 6:30P", "30.0"]]);
    expect(second!.notes).toEqual(["Made now, counts from Wed", "W. Kessler goes to waivers on ESPN, where another team can claim him. This can't be undone."]);
  });

  test("a pickup for a later day says when it is made and whom he starts over", () => {
    const [stop] = stops(day({ day: 3, swap: swap({ from: 3, timing: "Made Thu, 2 AM", start: { over: "Tyrese Maxey", bench: false } }) }));
    expect(stop!.notes).toEqual(["Start him over T. Maxey, who has no game. T. Maxey then sits until you or auto-lineup start him again", "Made Thu, 2 AM. You can cancel it until then."]);
  });

  test("more than four changes are a stop for each day", () => {
    const three = [...SWAPPED, move(WEMBY, BE, C), move(KESSLER, BE, UT)];
    const all = stops(day({ moves: three }), day({ day: 2, dow: "Wed", date: "11/11", moves: three, delta: 7 }));
    expect(all.map((s) => [s.key, s.whole, s.gain, s.lines.length])).toEqual([["day-1", true, 5, 4], ["day-2", true, 7, 4]]);
  });

  test("a day that can't go says why", () => {
    expect(stops(day({ moves: SWAPPED, problems: ["White's game has started"] }))[0]!.wrong).toBe("White's game has started");
    expect(stops(day({ moves: SWAPPED, problems: ["White's game has started"], error: "ESPN refused it" }))[0]!.wrong).toBe("ESPN refused it");
  });
});
