"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import type { PastWeek, UpcomingWeek, WeekFinal } from "@cv/core/types/matchup";
import { opens, unrecordedWeeks, weekChoices, weekResult, type CurrentWeek, type WeekChoice, type WeekPick } from "@cv/core/lib/season-weeks";
import { periodRange } from "@cv/core/desks/week/format";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

/** One side of the season as the picker reads it, on its first open. */
export interface WeekList<T> {
  /** Null until read. */
  weeks: readonly T[] | null;
  error: string | null;
  onRetry: () => void;
}

/** The weeks the bar's picker offers, and how to show one. */
export interface WeekPickerModel {
  /** The week under way; null before it is read. */
  current: CurrentWeek | null;
  /** The finished weeks. */
  past: WeekList<PastWeek>;
  /** The weeks still to come. */
  ahead: WeekList<UpcomingWeek>;
  /** The week on screen; null for the one under way. */
  picked: WeekPick | null;
  /** The later weeks with moves staged on them and not sent. */
  staged: ReadonlySet<number>;
  /** The picker opened: read the other weeks if they aren't yet. */
  onOpen: () => void;
  /** Show another week, or (null) the one under way. */
  onPick: (pick: WeekPick | null) => void;
}

/** The week on screen, as the picker's button says it. */
export interface WeekLabel {
  period: number;
  start: string;
  end: string;
  opp: string | null;
  /** A finished week's final; none for the week under way or a later one. */
  final?: WeekFinal | null;
}

const RESULT_CLASS = { win: dk.up, loss: dk.down, tie: dk.flat } as const;

function ResultChip({ result }: { result: NonNullable<WeekChoice["result"]> }) {
  return (
    <span className={`${dk.chip} ${RESULT_CLASS[result.kind]}`} title={result.kind === "win" ? "Won" : result.kind === "loss" ? "Lost" : "Tied"}>
      {result.letter} {result.score}
    </span>
  );
}

/**
 * The bar's week: which matchup week the desk shows, and every other one of the
 * season, in its order. It opens at the week on screen. A finished week opens
 * read-only, as its lineups stood each day; a later one with both rosters as
 * they are now, its lineups to set.
 */
export function WeekPicker({ label, model, container }: { label: WeekLabel | null; model: WeekPickerModel; container: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  const { current, past, ahead, picked } = model;
  const choices = useMemo(() => weekChoices(current, past.weeks ?? [], ahead.weeks ?? []), [current, past.weeks, ahead.weeks]);
  const isOn = (c: WeekChoice) => (picked == null ? c.kind === "current" : c.kind === picked.kind && c.period === picked.period);
  // While the picked week is read, the button names it from its row.
  const row = label ? null : choices.find(isOn) ?? null;
  const shown = label ?? row;
  const result = label ? weekResult(label.final) : row?.result ?? null;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) model.onOpen();
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`${dk.ghost} ${s.weekPick}`}
          aria-label={shown ? `Week ${shown.period}: pick a week` : "Pick a week"}
          title="Pick a week: this one, a finished one as it was played, or one still to come"
        >
          <span className={dk.label} style={{ color: "var(--text-2)" }}>
            {shown ? (
              <>
                Week {shown.period} · {periodRange(shown.start, shown.end)}
                {shown.opp ? ` · vs ${shown.opp}` : ""}
              </>
            ) : (
              "Weeks"
            )}
          </span>
          {result ? <ResultChip result={result} /> : null}
          <ChevronDown size={13} className={dk.chev} />
        </button>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          className={dk.menu}
          align="start"
          sideOffset={6}
          style={{ width: 380 }}
          // The season's first week would take the focus, and the list with it.
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Weeks
            choices={choices}
            isOn={isOn}
            model={model}
            onPick={(c) => {
              setOpen(false);
              model.onPick(c.kind === "current" ? null : { period: c.period, kind: c.kind });
            }}
          />
          <Foot model={model} choices={choices} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Weeks({
  choices,
  isOn,
  model: { current, past, ahead, staged },
  onPick,
}: {
  choices: readonly WeekChoice[];
  isOn: (c: WeekChoice) => boolean;
  model: WeekPickerModel;
  onPick: (c: WeekChoice) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Opens at the week on screen, the ones either side of it in sight, and stays there as the others arrive.
  useLayoutEffect(() => {
    const el = list.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !on) return;
    const box = el.getBoundingClientRect();
    const at = on.getBoundingClientRect();
    el.scrollTop += at.top - box.top - (el.clientHeight - at.height) / 2;
    on.focus({ preventScroll: true });
  }, [choices.length, past.weeks, ahead.weeks]);
  const step = (e: React.KeyboardEvent) => {
    const dir = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled)') ?? [])];
    if (!dir || !rows.length) return;
    e.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLElement);
    rows[Math.min(rows.length - 1, Math.max(0, at + dir))].focus();
  };
  return (
    <div ref={list} className={dk.menuList} role="listbox" aria-label="Matchup weeks" onKeyDown={step}>
      {past.weeks == null ? (
        <Unread list={past} what="finished weeks" />
      ) : past.weeks.length === 0 && (current?.period ?? 1) > 1 ? (
        <div className={dk.menuEmpty}>No finished week of this team&apos;s is on record yet.</div>
      ) : null}
      {choices.map((c, i) => (
        <WeekRow
          key={`${c.kind}-${c.period}`}
          choice={c}
          on={isOn(c)}
          // The week under way stands apart from the ones before it and after it.
          sep={i > 0 && (c.kind === "current" || choices[i - 1].kind === "current")}
          staged={c.kind === "ahead" && staged.has(c.period)}
          onPick={() => onPick(c)}
        />
      ))}
      {ahead.weeks == null ? <Unread list={ahead} what="weeks ahead" /> : null}
    </div>
  );
}

/** Where one side of the season goes, before it is read. */
function Unread({ list, what }: { list: WeekList<unknown>; what: string }) {
  return list.error ? (
    <div className={dk.menuEmpty}>
      {list.error}{" "}
      <button type="button" className={dk.btn} onClick={list.onRetry} style={{ marginLeft: 6 }}>
        Try again
      </button>
    </div>
  ) : (
    <div className={dk.menuEmpty} aria-busy>
      Reading the {what}…
    </div>
  );
}

function WeekRow({ choice: c, on, sep, staged, onPick }: { choice: WeekChoice; on: boolean; sep: boolean; staged: boolean; onPick: () => void }) {
  const opp = c.opp ? `vs ${c.opp}` : c.kind !== "ahead" ? "Opponent not on record" : c.playoffs ? "Opponent known once ESPN seeds the playoffs" : "No opponent yet";
  return (
    <>
      {sep ? <div className={dk.menuSep} /> : null}
      <button type="button" role="option" aria-selected={on} className={dk.menuItem} onClick={onPick} disabled={!opens(c)}>
        <span className={dk.grow} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>Week {c.period}</span>
            <span className={dk.sub}>{periodRange(c.start, c.end)}</span>
            {c.kind === "current" ? <span className={`${dk.chip} ${dk.flat}`}>This week</span> : null}
            {c.playoffs ? <span className={`${dk.chip} ${dk.flat}`}>Playoffs</span> : null}
          </span>
          <span className={dk.sub} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {opp}
            {c.partial ? ` · ${c.partial}` : ""}
          </span>
        </span>
        {c.result ? <ResultChip result={c.result} /> : null}
        {staged ? (
          <span className={`${dk.chip} ${dk.pv}`} title="Moves staged on this week, not sent yet">
            In tray
          </span>
        ) : null}
        {on ? <Check size={13} /> : <span style={{ width: 13 }} />}
      </button>
    </>
  );
}

function Foot({ model: { current, past }, choices }: { model: WeekPickerModel; choices: readonly WeekChoice[] }) {
  const unrecorded = past.weeks ? unrecordedWeeks(current?.period ?? null, past.weeks) : null;
  return (
    <div className={dk.menuFoot}>
      A finished week shows each day&apos;s lineups as they stood, read-only.
      {choices.some((c) => c.kind === "ahead") ? " A later week has both rosters as they are now, and you can set its lineups." : ""}
      {unrecorded ? ` ${unrecorded} ${unrecorded.startsWith("Weeks") ? "have" : "has"} no lineups on record.` : ""}
    </div>
  );
}
