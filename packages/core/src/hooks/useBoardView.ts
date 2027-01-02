"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { columnsFor, sortInUse, visibleRows, type BoardView } from "@cv/core/lib/draft-board";
import { useSport } from "@cv/core/desks/desk/useSport";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import type { DraftBoardMeta, DraftBoardRow } from "@cv/core/types/draft";

/**
 * The one place a `BoardView` is assembled.
 *
 * Two components render the same rows — the room, to know what a keystroke
 * acts on, and the table, to know what to draw — and they used to build the
 * view object independently. A predicate added to one and not the other aims
 * `o`/`m` at a row the user cannot see, and picks the wrong player without
 * saying anything. One hook, one object, no way to diverge.
 */
export function useBoardView(meta: DraftBoardMeta | null = null): BoardView {
  // Only the fields the view is made of: the board table calls this too, and a highlight
  // (the store's busiest field) must not re-render it from here.
  const { sortKey: lastKey, sortDirection: lastDirection, positionFilter: picked, hideCapped, onlyLikelyGone, search } =
    useDraftRoomStore(
      useShallow((st) => ({
        sortKey: st.sortKey,
        sortDirection: st.sortDirection,
        positionFilter: st.positionFilter,
        hideCapped: st.hideCapped,
        onlyLikelyGone: st.onlyLikelyGone,
        search: st.search,
      }))
    );
  const sport = useSport();
  // The store remembers the last sort and position across reloads *and* across
  // rooms, so a fit or category column chosen in a category league has to be
  // sent back to the big board when the next room is scored by points, and a
  // position when the next room drafts another sport.
  const positionFilter = sport.draft.positions.includes(picked) ? picked : "all";
  const { sortKey, sortDirection } = useMemo(
    () => sortInUse({ sortKey: lastKey, sortDirection: lastDirection }, columnsFor(meta, sport, positionFilter)),
    [lastKey, lastDirection, meta, sport, positionFilter]
  );
  return useMemo(
    () => ({ sortKey, sortDirection, positionFilter, hideCapped, onlyLikelyGone, search }),
    [sortKey, sortDirection, positionFilter, hideCapped, onlyLikelyGone, search]
  );
}

/** The rows the board shows, filtered and sorted by the shared view. */
export function useVisibleRows(
  rows: DraftBoardRow[],
  meta: DraftBoardMeta | null = null
): DraftBoardRow[] {
  const view = useBoardView(meta);
  const sport = useSport();
  return useMemo(() => visibleRows(rows, view, sport), [rows, view, sport]);
}
