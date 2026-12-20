"use client";

/* MOCK: the pieces the terminal scenes are written in. */

import t from "./terminal.module.css";

// ---------------------------------------------------------------------------
// Pieces the scenes are written in
// ---------------------------------------------------------------------------

/** A command already run: the prompt, then what was typed. */
export function Cmd({ cwd, children }: { cwd: string; children: React.ReactNode }) {
  return (
    <div className={t.line}>
      <span className={t.cwd}>{cwd}</span>
      <span className={t.caret}>❯</span>
      {children}
    </div>
  );
}

/** The live line: what is typed so far, the cursor, then the ghost of what Tab would add. */
export function Live({ cwd, children, ghost, after }: { cwd: string; children?: React.ReactNode; ghost?: string; after?: React.ReactNode }) {
  return (
    <div className={t.line}>
      {cwd ? (
        <>
          <span className={t.cwd}>{cwd}</span>
          <span className={t.caret}>❯</span>
        </>
      ) : null}
      {children}
      <span className={t.cursor} />
      {ghost ? <span className={t.ghost}>{ghost}</span> : null}
      {after}
    </div>
  );
}

export function L({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={`${t.line} ${className ?? ""}`}>{children ?? " "}</div>;
}

export function Gap() {
  return <div className={t.gap} />;
}

export const V = ({ children }: { children: React.ReactNode }) => <span className={t.verb}>{children}</span>;
export const M = ({ children }: { children: React.ReactNode }) => <span className={t.macro}>{children}</span>;
export const F = ({ children }: { children: React.ReactNode }) => <span className={t.flag}>{children}</span>;
export const S = ({ children }: { children: React.ReactNode }) => <span className={t.str}>{children}</span>;
export const W = ({ children }: { children: React.ReactNode }) => <span className={t.who}>{children}</span>;
export const D = ({ children }: { children: React.ReactNode }) => <span className={t.dim}>{children}</span>;
export const Mid = ({ children }: { children: React.ReactNode }) => <span className={t.mid}>{children}</span>;
export const Up = ({ children }: { children: React.ReactNode }) => <span className={t.up}>{children}</span>;
export const Dn = ({ children }: { children: React.ReactNode }) => <span className={t.down}>{children}</span>;
export const Wn = ({ children }: { children: React.ReactNode }) => <span className={t.warn}>{children}</span>;
export const Lv = ({ children }: { children: React.ReactNode }) => <span className={t.live}>{children}</span>;
export const St = ({ children }: { children: React.ReactNode }) => <span className={t.stage}>{children}</span>;
export const Acc = ({ children }: { children: React.ReactNode }) => <span className={t.acc}>{children}</span>;
export const B = ({ children }: { children: React.ReactNode }) => <span className={t.b}>{children}</span>;
export const Tag = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={`${t.tag} ${className ?? ""}`}>{children}</span>
);

/**
 * A table in the mono grid. `cols` is the grid's columns; a heading or cell that starts with ">"
 * is right-aligned (numbers).
 */
export function Tbl({ cols, head, rows }: { cols: string; head?: string[]; rows: React.ReactNode[][] }) {
  const cell = (c: React.ReactNode, key: string, th = false, right = false) => (
    <span key={key} className={`${th ? t.th : ""} ${right ? t.r : ""}`}>
      {c}
    </span>
  );
  const rightCol = (head ?? []).map((h) => h.startsWith(">"));
  return (
    <div className={t.tbl} style={{ gridTemplateColumns: cols }}>
      {head?.map((h, i) => cell(h.replace(/^>/, ""), `h${i}`, true, rightCol[i]))}
      {rows.flatMap((r, ri) => r.map((c, ci) => cell(c, `${ri}-${ci}`, false, rightCol[ci])))}
    </div>
  );
}

/** Tab's choices in a row (names). `on`: the one Tab is on. */
export function Menu({ items, on = 0 }: { items: React.ReactNode[][]; on?: number }) {
  return (
    <div className={t.menu}>
      {items.map((parts, i) => (
        <span key={i} className={t.opt} data-on={i === on ? "" : undefined}>
          {parts.map((p, j) => (
            <span key={j} className={j ? t.dim : undefined}>
              {p}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

/** Tab's choices in a column (a macro's, which carry numbers). */
export function MenuCol({ cols, items, on = 0, right = [] }: { cols: string; items: React.ReactNode[][]; on?: number; right?: number[] }) {
  return (
    <div className={t.menuCol} style={{ gridTemplateColumns: cols }}>
      {items.map((parts, i) => (
        <span key={i} className={t.opt} data-on={i === on ? "" : undefined}>
          {parts.map((p, j) => (
            <span key={j} className={`${j > 1 ? t.dim : ""} ${right.includes(j) ? t.r : ""}`}>
              {p}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export const MenuHint = ({ children }: { children: React.ReactNode }) => <div className={t.menuHint}>{children}</div>;

export const Answer = ({ children }: { children: React.ReactNode }) => <p className={t.answer}>{children}</p>;

export function Tool({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className={`${t.line} ${t.tool}`}>
      {"⎿ "}
      <span className={t.mid}>{name}</span>
      {children}
    </div>
  );
}
