"use client";

import { useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import type { PastWeek, WeekFinal } from "@/types/matchup";
import { unrecordedWeeks, weekChoices, weekResult, type CurrentWeek, type WeekChoice } from "@/lib/past-week";
import { periodRange } from "./format";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";

/** The weeks the bar's picker offers, and how to show one. */
export interface WeekPickerModel {
  /** The week under way (its row is first); null before it is read. */
  current: CurrentWeek | null;
  /** The finished weeks, oldest first; null until read (the first open asks). */
  past: readonly PastWeek[] | null;
  loading: boolean;
  error: string | null;
  /** The finished week on screen; null for the week under way. */
  picked: number | null;
  /** The picker opened: read the finished weeks if they aren't yet. */
  onOpen: () => void;
  /** Show a finished week, or (null) the week under way. */
  onPick: (period: number | null) => void;
  onRetry: () => void;
}

/** The week on screen, as the picker's button says it. */
export interface WeekLabel {
  period: number;
  start: string;
  end: string;
  opp: string | null;
  /** A finished week's final; none for the week under way. */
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
 * The bar's week: which matchup week the desk shows, and every other one on
 * record. The week under way is first; a finished week opens read-only, as its
 * lineups stood each day.
 */
export function WeekPicker({ label, model, container }: { label: WeekLabel | null; model: WeekPickerModel; container: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  const { current, past } = model;
  const choices = useMemo(() => weekChoices(current, past ?? []), [current, past]);
  const unrecorded = model.past ? unrecordedWeeks(model.current?.period ?? null, model.past) : null;
  // While the picked week is read, the button names it from its row.
  const row = label ? null : choices.find((c) => (model.picked == null ? c.current : c.period === model.picked)) ?? null;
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
          title="Pick a week: this one, or a finished one as it was played"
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
        <Popover.Content className={dk.menu} align="start" sideOffset={6} style={{ width: 380 }}>
          <div className={dk.menuList} role="listbox" aria-label="Matchup weeks">
            {choices.map((c, i) => (
              <WeekRow
                key={c.period}
                choice={c}
                on={c.current ? model.picked == null : c.period === model.picked}
                sep={i === 1 && choices[0].current}
                onPick={() => {
                  setOpen(false);
                  model.onPick(c.current ? null : c.period);
                }}
              />
            ))}
            {model.past == null ? (
              model.error ? (
                <div className={dk.menuEmpty}>
                  {model.error}{" "}
                  <button type="button" className={dk.btn} onClick={model.onRetry} style={{ marginLeft: 6 }}>
                    Try again
                  </button>
                </div>
              ) : (
                <div className={dk.menuEmpty} aria-busy>
                  Reading the finished weeks…
                </div>
              )
            ) : model.past.length === 0 && (model.current?.period ?? 1) > 1 ? (
              <div className={dk.menuEmpty}>No finished week of this team&apos;s is on record yet.</div>
            ) : null}
          </div>
          <div className={dk.menuFoot}>
            A finished week shows each day&apos;s lineups as they stood, read-only.
            {unrecorded ? ` ${unrecorded} ${unrecorded.startsWith("Weeks") ? "have" : "has"} no lineups on record.` : ""}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function WeekRow({ choice: c, on, sep, onPick }: { choice: WeekChoice; on: boolean; sep: boolean; onPick: () => void }) {
  return (
    <>
      {sep ? <div className={dk.menuSep} /> : null}
      <button type="button" role="option" aria-selected={on} className={dk.menuItem} onClick={onPick}>
        <span className={dk.grow} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>Week {c.period}</span>
            <span className={dk.sub}>{periodRange(c.start, c.end)}</span>
            {c.current ? <span className={`${dk.chip} ${dk.flat}`}>This week</span> : null}
          </span>
          <span className={dk.sub} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {c.opp ? `vs ${c.opp}` : "Opponent not on record"}
            {c.partial ? ` · ${c.partial}` : ""}
          </span>
        </span>
        {c.result ? <ResultChip result={c.result} /> : null}
        {on ? <Check size={13} /> : <span style={{ width: 13 }} />}
      </button>
    </>
  );
}
