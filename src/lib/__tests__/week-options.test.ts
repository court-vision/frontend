import { describe, expect, test } from "bun:test";
import { OPTION_SAY, placesOf, playerOptions, type OptionsWeek } from "@cv/core/desks/week/options";
import { askFirst, claimNote, pickupClaim, trayColumns, trayCount, trayTitle, type PickupClaim, type TrayDay, type TrayLeft } from "@cv/core/desks/week/tray";
import { sportOf } from "@cv/core/lib/sports";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type { TeamHold } from "@cv/core/types/team-hold";
import type { DeskTrayDay, MoveTarget, WeekDay, WeekDeskData } from "@cv/core/types/week-desk";

const C = 4, UT = 11, BE = 12;
const WEMBY = 1, DANIELS = 2, POELTL = 3;
const days = ["Mon", "Tue", "Wed", "Thu"].map((dow, index) => ({ index, dow, date: `2026-11-${String(9 + index).padStart(2, "0")}`, kind: index === 0 ? "past" : index === 1 ? "today" : "future" })) as WeekDay[];
const [MON, TUE, WED, THU] = [0, 1, 2, 3];

const to = (slot: number, other: number | null, gain: number, mover: number): MoveTarget => ({ slot, with: other, moves: other == null ? [[mover, slot]] : [[mover, slot], [other, BE]], gain });

interface Over extends Partial<Omit<OptionsWeek, "data">> {
  moves?: Record<number, Record<number, MoveTarget[]>>;
  drops?: number[];
  editable?: boolean[];
  locked?: number[];
  boards?: null;
  addsFrom?: number;
  refusals?: { drop?: string; stream?: string };
}

/** The week of Mon to Thu, today Tue: Wembanyama at center with Daniels and Poeltl on the bench. */
function week({ moves = {}, drops = [], editable = [false, true, true, true], locked = [], boards, addsFrom, refusals, ...over }: Over = {}): OptionsWeek {
  const board = { can_write: true, players: [WEMBY, DANIELS, POELTL].map((player_id) => ({ player_id, locked: locked.includes(player_id) })) };
  const roster = [WEMBY, DANIELS, POELTL].map((id) => ({ id, dropRefusal: refusals?.drop ?? null, dropGain: -12, streamRefusal: refusals?.stream ?? null }));
  return {
    data: {
      desk: { source: { days }, moves, roster, choices: { drops }, grid: { lineups: { editable } }, addsFrom: addsFrom ?? null },
      boards: boards === null ? null : [null, board, board, board],
      periods: [20, 21, 22, null],
      today_day: TUE,
    } as unknown as WeekDeskData,
    kind: "current",
    mode: "espn",
    sport: sportOf("nba"),
    demo: false,
    schedules: true,
    protectedIds: new Set(),
    holds: [],
    ...over,
  };
}

describe("what can be done with a player", () => {
  test("one move into each slot, and everything else where nothing stands against it", () => {
    const moves = { [TUE]: { [DANIELS]: [to(C, WEMBY, 5, DANIELS), to(C, POELTL, 2, DANIELS), to(UT, null, 1, DANIELS)] } };
    expect(playerOptions(week({ moves }), TUE, DANIELS)).toEqual({
      blocked: null,
      targets: [moves[TUE][DANIELS][0], moves[TUE][DANIELS][2]],
      shielded: false,
      replace: { from: null },
      drop: { staged: false, note: null, gain: -12 },
      stream: { note: null },
      protect: { on: false },
      pin: null,
    });
  });

  test("a day that can't be changed says why, in the words of what is on screen", () => {
    const why = (over: Over, day = WED) => playerOptions(week(over), day, WEMBY).blocked;
    expect(why({}, MON)).toBe("That day has been played.");
    expect(why({ boards: null })).toBe("Lineup changes from here need an ESPN team.");
    expect(why({ editable: [], mode: "best" })).toStartWith("This day shows its best lineup.");
    expect(why({ editable: [] })).toBe("This day's ESPN lineup hasn't loaded yet.");
    expect(why({ locked: [WEMBY] })).toBe("Locked: his game has started.");
    expect(why({})).toBeNull();
  });

  test("a player whose game has started can still go where the server offers, which is IR", () => {
    const IR = 13;
    const moves = { [TUE]: { [WEMBY]: [to(IR, null, 0, WEMBY)] } };
    expect(playerOptions(week({ locked: [WEMBY], moves }), TUE, WEMBY)).toMatchObject({ blocked: null, targets: moves[TUE][WEMBY] });
  });

  test("staged to drop with nowhere left to go, only the way back is offered", () => {
    const can = playerOptions(week({ drops: [WEMBY], locked: [WEMBY] }), TUE, WEMBY);
    expect(can.blocked).toBeNull();
    expect(can.drop?.staged).toBeTrue();
  });

  test("the server's refusals are handed on", () => {
    const can = playerOptions(week({ refusals: { drop: "ESPN won't let him go", stream: "No adds left" } }), TUE, WEMBY);
    expect([can.drop?.note, can.stream?.note]).toEqual(["ESPN won't let him go", "No adds left"]);
  });

  test("replacing him on a later day is scheduled for it, unless an add made now lands there or ESPN has no number for it", () => {
    const from = (day: number, over: Over = {}) => playerOptions(week(over), day, WEMBY).replace?.from;
    expect(from(TUE)).toBeNull();
    expect(from(WED)).toBe(WED);
    expect(from(WED, { addsFrom: WED })).toBeNull();
    expect(from(THU)).toBeNull();
    expect(from(WED, { schedules: false })).toBeNull();
  });

  test("another week has its lineups and nothing that is made from today on", () => {
    const can = playerOptions(week({ kind: "ahead", boards: null }), WED, WEMBY);
    expect(can).toMatchObject({ blocked: null, replace: null, drop: null, stream: null, protect: null });
  });

  test("a protected player is shielded, until he is staged to drop all the same", () => {
    const protectedIds = new Set([WEMBY]);
    expect(playerOptions(week({ protectedIds }), TUE, WEMBY)).toMatchObject({ shielded: true, protect: { on: true } });
    expect(playerOptions(week({ protectedIds, drops: [WEMBY] }), TUE, WEMBY).shielded).toBeFalse();
  });

  test("a pin is his, and of the days it holds", () => {
    const pin = { hold_id: 5, kind: "pin", player: { espn_id: WEMBY }, starts_on: "2026-11-11", ends_on: "2026-11-11" } as unknown as TeamHold;
    const of = (day: number, id: number) => playerOptions(week({ holds: [pin] }), day, id).pin;
    expect(of(WED, WEMBY)).toBe(pin);
    expect(of(TUE, WEMBY)).toBeNull();
    expect(of(WED, DANIELS)).toBeNull();
  });
});

describe("where he can go", () => {
  const places = (moves: Record<number, MoveTarget[]>, player: number) => placesOf(week({ moves: { [TUE]: moves } }).data.desk, TUE, player);

  test("a bench with room names nobody, so those who could take his spot are told by their own moves", () => {
    const spare = to(BE, null, -40, WEMBY);
    const daniels = to(C, WEMBY, 6, DANIELS);
    const got = places({ [WEMBY]: [spare], [DANIELS]: [daniels], [POELTL]: [to(UT, null, 1, POELTL)] }, WEMBY);
    expect(got).toEqual([
      { slot: BE, with: DANIELS, mover: DANIELS, target: daniels },
      { slot: BE, with: null, mover: WEMBY, target: spare },
    ]);
  });

  test("the same trade told from both sides is there once", () => {
    const own = to(BE, DANIELS, 6, WEMBY);
    expect(places({ [WEMBY]: [own], [DANIELS]: [to(C, WEMBY, 6, DANIELS)] }, WEMBY)).toEqual([{ slot: BE, with: DANIELS, mover: WEMBY, target: own }]);
  });
});

test("the words name the days they are about", () => {
  expect(OPTION_SAY.replace({ from: null }, days)).toBe("Replace with a free agent");
  expect(OPTION_SAY.replace({ from: WED }, days)).toBe("Replace him from Wed with a free agent");
  expect(OPTION_SAY.stream(days)).toBe("Stream this spot through Thu");
});

// ---- the tray ----

const NAMES: Record<number, string> = { [WEMBY]: "Victor Wembanyama", [DANIELS]: "Dyson Daniels", [POELTL]: "Jakob Poeltl", 9: "Toumani Camara" };
const named = (id: number) => ({ id, name: NAMES[id] });
const swapped = (up: number, down: number): DeskTrayDay["moves"] => [
  { player: named(up), from: BE, to: C, role: "start" },
  { player: named(down), from: C, to: BE, role: "bench" },
];
const adding = (over: object = {}) =>
  ({ player: named(9), drop: null, rides: false, from: null, lands: null, games: 3, timing: null, choice: false, over: null, benched: false, gain: 20, timings: [], refusal: null, ...over }) as NonNullable<DeskTrayDay["add"]>;
const NOTHING: TrayLeft = { made: new Set(), dayErrors: {}, dropErrors: {}, addError: null, scheduleError: null };
const columns = (tray: Array<Partial<DeskTrayDay>>, left: Partial<TrayLeft> = {}, claim: PickupClaim | null = null): TrayDay[] => {
  const { desk } = week().data;
  const full = tray.map((c) => ({ day: TUE, moves: [], drops: [], add: null, gain: 0, problems: [], ...c }));
  return trayColumns({ ...desk, tray: full, source: { ...desk.source, sport: "nba" } } as unknown as typeof desk, new Map(), { ...NOTHING, ...left }, claim);
};

describe("what is staged, in words", () => {
  test("one thing by name, more of it counted", () => {
    expect(trayTitle(columns([{ moves: swapped(DANIELS, POELTL) }]))).toBe("D. Daniels in, J. Poeltl out");
    expect(trayTitle(columns([{ drops: [named(POELTL)] }]))).toBe("Drop J. Poeltl");
    expect(trayTitle(columns([{ add: adding({ drop: named(POELTL) }) }]))).toBe("Add T. Camara, drop J. Poeltl");
    expect(trayTitle(columns([{ moves: swapped(DANIELS, POELTL), drops: [named(POELTL)] }]))).toBe("2 moves · 1 drop");
    expect(trayTitle(columns([{ moves: swapped(DANIELS, POELTL) }, { day: WED, moves: swapped(DANIELS, POELTL) }]))).toBe("4 moves · 2 days");
  });

  test("the count of it has its days", () => {
    expect(trayCount(columns([{ moves: swapped(DANIELS, POELTL), add: adding({ from: WED }) }]))).toBe("2 moves · 1 pickup · 1 day");
  });

  test("only what ESPN can't take back is asked about", () => {
    const ask = (...tray: Array<Partial<DeskTrayDay>>) => askFirst(columns(tray));
    expect(ask({ moves: swapped(DANIELS, POELTL) })).toBeNull();
    expect(ask({ drops: [named(POELTL)] })).toMatchObject({ title: "Drop J. Poeltl?", yes: "Drop him", leaves: true });
    expect(ask({ drops: [named(POELTL), named(DANIELS)] })).toMatchObject({ title: "Drop J. Poeltl and D. Daniels?", yes: "Drop them" });
    expect(ask({ add: adding() })).toMatchObject({ title: "Add T. Camara?", say: "This can't be undone.", yes: "Add him", leaves: false });
    const later = ask({ day: WED, add: adding({ from: WED, drop: named(POELTL) }) });
    expect(later).toMatchObject({ title: "Add T. Camara and drop J. Poeltl?", yes: "Schedule it", leaves: false });
    expect(later?.say).toEndWith("You can cancel it until then.");
  });
});

describe("a player on waivers", () => {
  const camara = (over: Partial<StreamerPlayer> = {}) => ({ player_id: 9, acquisition_status: "waivers", waivers_until: days[WED].date, ...over }) as StreamerPlayer;
  const offered = (fa: StreamerPlayer | undefined, from: number | null, claiming: number | null, adds: object | null = { bids: false }) => {
    const { data } = week();
    return pickupClaim({ ...data, boards: data.boards!.map((b) => b && { ...b, acquisitions: adds }) } as unknown as WeekDeskData, fa, from, claiming);
  };

  test("can be claimed for the day his waivers end, whatever day he is staged for", () => {
    const box = { day: WED, dow: "Wed", on: false };
    expect([offered(camara(), null, null), offered(camara(), WED, null)]).toEqual([box, box]);
    expect(offered(camara(), WED, 9)).toEqual({ ...box, on: true });
    // The box was ticked, and then he was moved to another day, or it was another player's
    expect([offered(camara(), THU, 9), offered(camara(), WED, WEMBY)]).toEqual([box, box]);
  });

  test("has no box where no claim can go in", () => {
    expect(offered(undefined, WED, 9)).toBeNull();
    expect(offered(camara({ acquisition_status: "free_agent", waivers_until: null }), WED, 9)).toBeNull();
    expect(offered(camara({ waivers_until: days[TUE].date }), WED, 9)).toBeNull();        // ESPN has run today's claims
    expect(offered(camara({ waivers_until: days[THU].date }), WED, 9)).toBeNull();        // a day ESPN has no number for
    expect(offered(camara({ waivers_until: "2026-11-20" }), WED, 9)).toBeNull();          // another week
    expect(offered(camara(), WED, 9, { bids: true })).toBeNull();
    expect(offered(camara(), WED, 9, null)).toBeNull();
    expect(offered(camara(), WED, 9, {})).toBeNull();                                     // an API from before claims says nothing of bids
  });

  test("the tray says when the claim goes in, and what winning it costs", () => {
    const staged = { day: WED, add: adding({ from: WED, drop: named(POELTL), timing: "Made at Tue's first tip-off" }) };
    const claim = { day: WED, dow: "Wed", on: true };
    const [wed] = columns([staged], {}, claim);
    expect(wed.swap).toMatchObject({ claim, timing: "Claimed at Tue's first tip-off; ESPN runs claims early Wed" });
    expect(trayTitle([wed])).toBe("Claim T. Camara, drop J. Poeltl");
    expect(askFirst([wed])).toEqual({
      title: "Claim T. Camara and drop J. Poeltl?",
      say: "Claimed at Tue's first tip-off; ESPN runs claims early Wed. You can take it back until then. J. Poeltl goes only if you win him, and a won claim sends your team to the back of the waiver order.",
      yes: "Claim him",
      leaves: false,
    });
    expect(claimNote(claim)).toBe("Win him and your team goes to the back of the waiver order");
  });

  test("unticked, it is a pickup like any other, and the box says what that risks", () => {
    const claim = { day: WED, dow: "Wed", on: false };
    const [wed] = columns([{ day: WED, add: adding({ from: WED, timing: "Made at Tue's first tip-off" }) }], {}, claim);
    expect(wed.swap?.timing).toBe("Made at Tue's first tip-off");
    expect(askFirst([wed])).toMatchObject({ title: "Add T. Camara?", yes: "Schedule it" });
    expect(claimNote(claim)).toBe("He's on waivers until Wed: a team that claims him gets him first");
  });
});

test("what a send made is out of the tray, and what it couldn't make says why", () => {
  const tray = [{ moves: swapped(DANIELS, POELTL), drops: [named(POELTL)] }, { day: WED, moves: swapped(DANIELS, WEMBY) }];
  const left = columns(tray, { made: new Set([`day:${TUE}`]), dropErrors: { [POELTL]: "He is locked" }, dayErrors: { [WED]: "ESPN is slow" } });
  expect(left.map((d) => [d.day, d.moves.length, d.drops.length, d.error])).toEqual([[TUE, 0, 1, "He is locked"], [WED, 2, 0, "ESPN is slow"]]);
  expect(columns(tray, { made: new Set([`day:${TUE}`, `drop:${POELTL}`, `day:${WED}`]) })).toEqual([]);
});
