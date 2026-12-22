/*
 * A team's week as the terminal's shell reads it: the matchup, each day and its lineup as ESPN holds
 * it, and who it can name. Data only: the shell (Rust) lays out `ls` of a team or a day itself. These
 * are the answers the API will serve the `cv` command line, worked out from the Week desk's own grid
 * for now.
 */

import type { ShellDay } from "@/lib/terminal";
import type { Seat, ShellPlayer, TeamWeek, Tonight, WeekDay } from "@/lib/terminal-data";
import type { GridCell, WeekGrid, WeekSource } from "@/lib/week-grid";
import { oppShort, periodRange, tip } from "./format";

/** A game in the lineup as the Week desk words it: who and when, the clock while it's on, or why it doesn't count. */
function gameOf(cell: GridCell, tz: string): Seat["game"] {
  if (cell.state === "none") return { state: "none", text: "no game" };
  const opp = oppShort(cell.opp);
  if (cell.state === "out") return { state: "out", text: `${opp} OUT` };
  if (cell.state === "dnp") return { state: "dnp", text: `${opp} DNP` };
  if (cell.state === "live") return { state: "live", text: `${opp} ${cell.note ?? "live"}` };
  if (cell.state === "final") return { state: "final", text: `${opp} final` };
  return { state: "pre", text: `${opp} ${tip(cell.note, cell.date, { tz })}` };
}

/** A day's lineup, spot by spot: the open spots that score, and every player. */
function lineupOf(grid: WeekGrid, index: number, tz: string): Seat[] {
  const seats = grid.lineups.seats[index] ?? [];
  return grid.lineups.slots.flatMap((slot, r): Seat[] => {
    const seat = seats[r] ?? null;
    const active = slot.group === "active";
    if (!seat) return active ? [{ slot: slot.slot, active, player: null, game: null, value: null, played: false, notes: [] }] : [];
    const { player, cell } = seat;
    const notes = [cell.tag ? cell.tag.toLowerCase() : null, seat.staged || seat.incoming ? "staged" : null, seat.dropped ? "dropping" : null].filter(
      (n): n is string => !!n
    );
    return [
      {
        slot: slot.slot,
        active,
        player: { name: player.name, nbaId: player.nbaId ?? null, espnId: player.id },
        game: gameOf(cell, tz),
        value: cell.value,
        played: cell.state === "final" || cell.state === "live",
        notes,
      },
    ];
  });
}

/** Each player's game today, for `stats` to put above his season. */
function tonightOf(source: WeekSource, tz: string): Tonight[] {
  const today = source.todayIndex;
  if (today == null) return [];
  const people = [...source.mine, ...(source.arriving ?? []), ...source.opponents];
  return people.flatMap((p): Tonight[] => {
    const game = p.games[today] ?? null;
    if (!game) return [];
    const opp = oppShort(game.opp);
    const when = game.status === "live" ? game.clock ?? "live" : game.status === "final" ? "final" : tip(game.time, source.days[today]?.date, { tz });
    return [{ espnId: p.id, line: game.line ?? null, fpts: game.fpts, label: `${opp} ${when}${game.out ? " · out" : ""}` }];
  });
}

export function teamWeekOf(o: {
  teamId: number;
  teamName: string;
  source: WeekSource;
  grid: WeekGrid;
  days: readonly ShellDay[];
  players: ShellPlayer[];
  marketReady: boolean;
  tz: string;
}): TeamWeek {
  const { teamId, teamName, source, grid, days, tz } = o;
  const first = source.days[0]?.date;
  const last = source.days[source.days.length - 1]?.date;
  const weekDays = source.days.map((day, i): WeekDay => {
    const you = grid.you[i] ?? { actual: null, projected: null, starts: 0 };
    const opp = grid.opp[i] ?? { actual: null, projected: null, starts: 0 };
    const shell = days[i];
    const kind = day.kind === "past" ? "past" : day.kind === "today" ? "today" : "future";
    return {
      key: shell?.key ?? day.dow.toLowerCase(),
      label: shell?.label ?? day.dow,
      index: i,
      today: kind === "today",
      date: day.date,
      kind,
      starts: you.starts,
      you: { actual: you.actual, projected: you.projected },
      opp: { actual: opp.actual, projected: opp.projected },
      lineup: lineupOf(grid, i, tz),
      dime: `team ${teamId} (${teamName}), week ${source.period}, ${day.dow} ${day.date}${kind === "today" ? " (today)" : ""}, lineups as set on ESPN`,
    };
  });
  return {
    teamId,
    failed: null,
    label: `${teamName} · week ${source.period}`,
    period: source.period,
    range: first && last ? periodRange(first, last) : null,
    you: { name: source.you.name, now: grid.now.you },
    opp: { name: source.opp.name, now: grid.now.opp },
    projected: { you: grid.projected.you, opp: grid.projected.opp },
    days: weekDays,
    players: o.players,
    marketReady: o.marketReady,
    tonight: tonightOf(source, tz),
    dime: `team ${teamId} (${teamName}), week ${source.period}, the whole week, lineups as set on ESPN`,
  };
}
