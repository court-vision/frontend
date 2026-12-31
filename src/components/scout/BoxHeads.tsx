"use client";

import { BOX_HEADS, sortBy, sortSays, type BoxCol, type BoxSort } from "@cv/core/lib/box-sort";
import s from "./scout.module.css";

/** A box score's column heads, each a button that sorts the table by it (again: the other way round). */
export function BoxHeads({ cols, sort, onSort }: { cols: readonly BoxCol[]; sort: BoxSort; onSort: (sort: BoxSort) => void }) {
  return cols.map((col) => {
    const says = sortSays(sort, col);
    return (
      <th key={col} aria-sort={says}>
        <button type="button" className={`${s.sortBtn} ${s.boxSort} ${says ? s.sortOn : ""}`} title={`Sort by ${BOX_HEADS[col].title.toLowerCase()}`} onClick={() => onSort(sortBy(sort, col))}>
          {BOX_HEADS[col].head}
          {says ? (
            <span className={s.sortMark} aria-hidden>
              {says === "descending" ? "▾" : "▴"}
            </span>
          ) : null}
        </button>
      </th>
    );
  });
}
