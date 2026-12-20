"use client";

/*
 * What the terminal's commands print with: lines, a table in the mono grid, and the colors a
 * terminal gives its words, all in the desk's tokens.
 */

import t from "./terminal.module.css";

type Kids = { children?: React.ReactNode };

/** One line of output. */
export function L({ children, className }: Kids & { className?: string }) {
  return <div className={`${t.line} ${className ?? ""}`}>{children ?? " "}</div>;
}

export const D = ({ children }: Kids) => <span className={t.dim}>{children}</span>;
export const Mid = ({ children }: Kids) => <span className={t.mid}>{children}</span>;
export const Up = ({ children }: Kids) => <span className={t.up}>{children}</span>;
export const Dn = ({ children }: Kids) => <span className={t.down}>{children}</span>;
export const Wn = ({ children }: Kids) => <span className={t.warn}>{children}</span>;
export const Lv = ({ children }: Kids) => <span className={t.live}>{children}</span>;
export const Acc = ({ children }: Kids) => <span className={t.acc}>{children}</span>;
export const B = ({ children }: Kids) => <span className={t.b}>{children}</span>;
/** A command's name where it is mentioned. */
export const V = ({ children }: Kids) => <span className={t.verb}>{children}</span>;

/** What went wrong, in the shell's way: "cd: no such team or desk: x". */
export function Err({ cmd, children }: Kids & { cmd: string }) {
  return (
    <L>
      <Dn>{cmd}:</Dn> {children}
    </L>
  );
}

/**
 * A table in the mono grid. `cols` is the grid's columns; a heading that starts with ">" right-aligns
 * its column (numbers). Rows are indented two spaces under the command, as a shell's output reads.
 */
export function Tbl({ cols, head, rows }: { cols: string; head?: string[]; rows: React.ReactNode[][] }) {
  const right = (head ?? []).map((h) => h.startsWith(">"));
  return (
    <div className={t.tbl} style={{ gridTemplateColumns: cols }} role="table">
      {head?.map((h, i) => (
        <span key={`h${i}`} className={`${t.th} ${right[i] ? t.r : ""}`} role="columnheader">
          {h.replace(/^>/, "")}
        </span>
      ))}
      {rows.flatMap((r, ri) =>
        r.map((c, ci) => (
          <span key={`${ri}-${ci}`} className={right[ci] ? t.r : undefined} role="cell">
            {c}
          </span>
        ))
      )}
    </div>
  );
}

/** A number to one place, or a dot for none. */
export function num(n: number | null | undefined, places = 1): string {
  return n == null || Number.isNaN(n) ? "·" : n.toFixed(places);
}
