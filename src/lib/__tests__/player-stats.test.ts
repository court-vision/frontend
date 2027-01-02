import { describe, expect, test } from "bun:test";
import { opponentAsPlayer, weekSummary } from "@cv/core/lib/player-stats";
import type { DayGame, SourcePlayer, WeekDay } from "@cv/core/types/week-desk";

const days: WeekDay[] = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((dow, index) => ({
  index,
  date: `2026-11-0${index + 2}`,
  dow,
  kind: index < 2 ? "past" : index === 2 ? "today" : "future",
}));

const game = (over: Partial<DayGame> = {}): DayGame => ({
  opp: "vs LAL",
  time: "19:30",
  status: "scheduled",
  fpts: null,
  clock: null,
  remaining: 1,
  out: false,
  ...over,
});

const player = (games: Array<DayGame | null>, avg = 30): SourcePlayer => ({
  id: 1,
  name: "P One",
  team: "DEN",
  nbaId: 100,
  avg,
  season: null,
  injury: null,
  eligible: [],
  games,
});

describe("weekSummary", () => {
  test("counts finals and a live game as played, games to tip as left", () => {
    const p = player([game({ status: "final", fpts: 40 }), null, game({ status: "live", fpts: 12.5, remaining: 0.5 }), game(), game()]);
    expect(weekSummary(p, days, 2)).toEqual({ played: 2, scored: 52.5, left: 2, projected: 60, adjusted: false });
  });

  test("a game ruled out counts neither way", () => {
    const p = player([null, null, game({ out: true }), game(), null]);
    expect(weekSummary(p, days, 2)).toEqual({ played: 0, scored: 0, left: 1, projected: 30, adjusted: false });
  });

  test("a scheduled game before today (no box score came) is not left", () => {
    const p = player([game(), null, null, game(), null]);
    expect(weekSummary(p, days, 2).left).toBe(1);
  });

  test("a final with no points on record (a DNP) is not played", () => {
    const p = player([game({ status: "final", fpts: null }), game({ status: "final", fpts: 22 }), game(), null, null]);
    expect(weekSummary(p, days, 2)).toEqual({ played: 1, scored: 22, left: 1, projected: 30, adjusted: false });
  });

  test("outside the period every scheduled game is left", () => {
    const p = player([game(), null, game(), null, game()], 20);
    expect(weekSummary(p, days, null)).toEqual({ played: 0, scored: 0, left: 3, projected: 60, adjusted: false });
  });

  test("a game left counts at his chance to play it", () => {
    const doubtful = game({ ifPlays: 40, chance: 0.1 });
    expect(weekSummary(player([null, null, doubtful, null, game({ ifPlays: 40, chance: 1 })]), days, 2)).toMatchObject({ projected: 44, adjusted: true });
    // the day's own price goes first, as in his row
    expect(weekSummary({ ...player([null, null, doubtful, null, null]), dayAvg: [null, null, 3.8, null, null] }, days, 2)).toMatchObject({ projected: 3.8, adjusted: true });
    expect(weekSummary(player([null, null, doubtful, game(), null]), days, 2)).toMatchObject({ projected: 34, adjusted: false });
  });
});

describe("opponentAsPlayer", () => {
  test("keeps his games and has no lineup slots of yours", () => {
    const games = [null, game()];
    expect(opponentAsPlayer({ id: 7, name: "O Seven", team: "", nbaId: null, avg: 25, slot: "BE", active: true, injury: null, games })).toEqual({
      id: 7,
      name: "O Seven",
      team: "",
      nbaId: null,
      avg: 25,
      season: null,
      injury: null,
      eligible: [],
      games,
    });
  });

  test("carries his team, nba.com id and injury through (the pane fetches by the id)", () => {
    const games = [game()];
    const p = opponentAsPlayer({ id: 7, name: "O Seven", team: "BOS", nbaId: 1629000, injury: "OUT", avg: 25, slot: "C", active: true, games });
    expect(p).toMatchObject({ team: "BOS", nbaId: 1629000, injury: "OUT", games });
  });
});
