"use client";

import Link from "next/link";
import { Headshot } from "@/components/desk/Headshot";
import { scoutHint, scoutPlayerHref } from "@/components/desk/PlayerLink";
import { useSport } from "@cv/core/desks/desk/useSport";
import { rowEnd, rowFacts, type MoveRow, type MoveTone } from "@cv/core/lib/home-moves";
import s from "./home.module.css";

/** A diff's own marks: in, out, and a slot that only changed. */
const SIGN: Record<MoveTone, string> = { in: "+", out: "−", slot: "~" };
/** The marks in words, for a screen reader. */
const SAID: Record<MoveTone, string> = { in: "In", out: "Out", slot: "Moves" };

interface MoveRowsProps {
  rows: MoveRow[];
  /** The team's NBA date: the tips are ET wall times on it, printed in the viewer's zone. */
  date: string | null | undefined;
  tz: string;
  /** `line`: one line a player, for a team's row. `full`: his name over his night, for the team's page. */
  size: "line" | "full";
  /** The first row to draw (the ones before it are drawn elsewhere, on a line of their own). */
  start?: number;
  /** Rows beyond this many, from `start`, are not drawn. */
  max?: number;
  /** The rows left undrawn are counted on the last one shown ("1 more"). Off where another line draws them. */
  counted?: boolean;
  /** A player's row opens him on the Scout desk. Off inside a control, which can hold no link. */
  linked?: boolean;
  /** The status line, told what the row under the pointer opens. */
  hint?: (text: string | null) => void;
}

/**
 * A move as a diff of players: who comes in (+), who goes out (−), and who only changes slot (~,
 * in grey). Each is the player row the desks share: his portrait, his name, his night, and where
 * the row ends, the slot he moves between or what he is worth.
 */
export function MoveRows({ rows, date, tz, size, start = 0, max, counted = true, linked = true, hint }: MoveRowsProps) {
  const { words, does } = useSport();
  const from = rows.slice(start);
  const shown = max != null && from.length > max ? from.slice(0, max) : from;
  const hidden = counted ? from.length - shown.length : 0;
  const face = size === "full" ? 26 : 18;
  // Grey is for a slot change beside a real coming or going; a move that is only slot changes reads at full strength
  const mixed = rows.some((r) => r.tone !== "slot");
  return (
    <>
      {shown.map((row, i) => {
        const told = rowFacts(row, words, date, tz);
        const facts = told.join(" · ");
        const end = rowEnd(row);
        const quiet = row.tone === "slot" && mixed ? "true" : undefined;
        const body = (
          <>
            <span className={s.mvSign} aria-hidden>
              {SIGN[row.tone]}
            </span>
            <Headshot nbaId={row.nbaId} name={row.name} size={face} />
            <span className={s.mvWho}>
              <span className={s.mvName}>{row.name}</span>
              {facts ? <span className={s.mvFacts}>{facts}</span> : null}
            </span>
            {/* Before the row's end, so the ends of a move's rows stay in one column */}
            {hidden && i === shown.length - 1 ? <span className={s.mvRest}>{hidden} more</span> : null}
            {end ? <span className={s.mvEnd}>{end}</span> : null}
          </>
        );
        // His Scout sheet goes by his NBA id; a player without one has a row that opens nothing
        if (!linked || row.nbaId == null || !does.scout) {
          return (
            <span key={row.key} className={s.mv} data-tone={row.tone} data-size={size} data-quiet={quiet}>
              {body}
            </span>
          );
        }
        return (
          <Link
            key={row.key}
            href={scoutPlayerHref(row.nbaId)}
            className={s.mv}
            data-tone={row.tone}
            data-size={size}
            data-linked="true"
            data-quiet={quiet}
            // "In: Donovan Clingan, POR, vs PHI 7:00 PM, BE to UT": the mark and the arrow in words
            aria-label={[`${SAID[row.tone]}: ${row.name}`, ...told, row.from && row.to ? `${row.from} to ${row.to}` : row.value].filter(Boolean).join(", ")}
            // A row inside a team's row: the click is the player's, not the team's
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onMouseEnter={hint ? () => hint(scoutHint(row.name)) : undefined}
            onMouseLeave={hint ? () => hint(null) : undefined}
            onFocus={hint ? () => hint(scoutHint(row.name)) : undefined}
            onBlur={hint ? () => hint(null) : undefined}
          >
            {body}
          </Link>
        );
      })}
    </>
  );
}
