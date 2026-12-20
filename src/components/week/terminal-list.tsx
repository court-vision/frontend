"use client";

/*
 * What `ls` prints on the Week desk: a team's folder lists its week's days with each side's points,
 * and a day's folder lists that day's lineup, spot by spot, as the desk draws it (staging included).
 */

import { PlayerLink } from "@/components/desk/PlayerLink";
import { Acc, B, D, L, Lv, Mid, Tbl, Wn } from "@/components/desk/terminal-pieces";
import t from "@/components/desk/terminal.module.css";
import type { ShellDay } from "@/lib/terminal";
import type { GridCell, WeekGrid, WeekSource } from "@/lib/week-grid";
import { oppShort, periodRange, pts, tip } from "./format";

/** A day's points for one side: the final, so far (today), or the projection (dim) on a day ahead. */
function dayPoints(d: { actual: number | null; projected: number | null }, kind: string) {
  if (kind === "past") return pts(d.actual ?? d.projected);
  if (kind === "today") return pts(d.actual ?? 0);
  return <D>{pts(d.projected)}</D>;
}

/** `ls` in a team's folder: the matchup, then each day of its week. */
export function WeekList({ source, grid, days, focus }: { source: WeekSource; grid: WeekGrid; days: readonly ShellDay[]; focus: number | null }) {
  const first = source.days[0]?.date;
  const last = source.days[source.days.length - 1]?.date;
  return (
    <>
      <L>
        {"  "}
        <B>{source.you.name}</B> {pts(grid.now.you)} <D>v</D> <B>{source.opp.name}</B> {pts(grid.now.opp)}
        <D>
          {"   "}week {source.period}
          {first && last ? ` · ${periodRange(first, last)}` : ""}
        </D>
      </L>
      <Tbl
        cols="9ch 6ch 7ch 8ch 8ch auto"
        head={["DAY", "DATE", ">TO PLAY", ">YOU", ">THEM", ""]}
        rows={source.days.map((day, i) => {
          const you = grid.you[i] ?? { actual: null, projected: null, starts: 0 };
          const opp = grid.opp[i] ?? { actual: null, projected: null, starts: 0 };
          const key = days[i]?.key ?? day.dow.toLowerCase();
          const note =
            day.kind === "today" ? (
              <Lv>today · proj {pts(you.projected)} v {pts(opp.projected)}</Lv>
            ) : day.kind === "past" ? (
              <D>final</D>
            ) : (
              <D>projected</D>
            );
          return [
            <Acc key="d">
              {key}/{focus === i ? <D> ◂</D> : null}
            </Acc>,
            <D key="m">{days[i]?.label.split(" ")[1] ?? day.date}</D>,
            day.kind === "past" ? <D key="n">·</D> : String(you.starts),
            dayPoints(you, day.kind),
            dayPoints(opp, day.kind),
            note,
          ];
        })}
      />
      <L>
        <D>{"  "}projected finish </D>
        {pts(grid.projected.you)} <D>v</D> {pts(grid.projected.opp)}
        <D>{"   "}cd into a day for its lineup</D>
      </L>
    </>
  );
}

/** A game in the lineup: who and when, the clock while it's on, or why it doesn't count. */
function gameText(cell: GridCell, tz: string): React.ReactNode {
  if (cell.state === "none") return <D>no game</D>;
  const opp = oppShort(cell.opp);
  if (cell.state === "out") return <Wn>{opp} OUT</Wn>;
  if (cell.state === "dnp") return <D>{opp} DNP</D>;
  if (cell.state === "live") return <Lv>{`${opp} ${cell.note ?? "live"}`}</Lv>;
  if (cell.state === "final") return <Mid>{`${opp} final`}</Mid>;
  return <Mid>{`${opp} ${tip(cell.note, cell.date, { tz })}`}</Mid>;
}

/** `ls` in a day's folder: that day's lineup, spot by spot. */
export function DayList({
  grid,
  index,
  day,
  tz,
  door,
}: {
  grid: WeekGrid;
  index: number;
  day: ShellDay;
  tz: string;
  door: (espnId: number) => (() => void) | null;
}) {
  const kind = grid.days[index]?.kind ?? "future";
  const you = grid.you[index];
  const opp = grid.opp[index];
  const seats = grid.lineups.seats[index] ?? [];
  const rows = grid.lineups.slots
    .map((slot, r) => ({ slot, seat: seats[r] ?? null }))
    .filter(({ slot, seat }) => seat || slot.group === "active");
  return (
    <>
      <L>
        {"  "}
        <B>{day.label}</B>
        <D> · {kind === "today" ? "today" : kind === "past" ? "played" : "ahead"}</D>
        {you && opp ? (
          <>
            <D>{"   "}you </D>
            {dayPoints(you, kind)}
            <D>{"  "}them </D>
            {dayPoints(opp, kind)}
            {kind === "today" ? <D>{`  (proj ${pts(you.projected)} v ${pts(opp.projected)})`}</D> : null}
          </>
        ) : null}
      </L>
      <Tbl
        cols="5ch 24ch 14ch 6ch auto"
        head={["SLOT", "PLAYER", "GAME", ">FPTS", ""]}
        rows={rows.map(({ slot, seat }) => {
          if (!seat) return [<D key="s">{slot.slot}</D>, <D key="p">(open)</D>, "", "", ""];
          const { player, cell } = seat;
          const played = cell.state === "final" || cell.state === "live";
          const value = cell.value == null ? <D>·</D> : played ? <B>{cell.value.toFixed(1)}</B> : <D>{cell.value.toFixed(1)}</D>;
          const notes = [
            cell.tag ? cell.tag.toLowerCase() : null,
            seat.staged || seat.incoming ? "staged" : null,
            seat.dropped ? "dropping" : null,
          ].filter(Boolean);
          return [
            <span key="s" className={slot.group === "active" ? undefined : t.dim}>
              {slot.slot}
            </span>,
            <PlayerLink key="p" nbaId={player.nbaId} onOpen={door(player.id)} className={t.who} name={player.name}>
              {player.name}
            </PlayerLink>,
            gameText(cell, tz),
            value,
            notes.length ? <D key="n">{notes.join(" · ")}</D> : "",
          ];
        })}
      />
    </>
  );
}
