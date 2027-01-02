"use client";

import { Fragment, forwardRef, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ArrowDown, ArrowUp, ChevronDown, Search } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Headshot } from "@/components/desk/Headshot";
import { useDeskPortal } from "@/components/desk/DeskFrame";
import { useSport } from "@cv/core/desks/desk/useSport";
import { SegRail } from "@/components/desk/SegRail";
import dk from "@/components/desk/desk.module.css";
import {
  basisNote,
  columnsFor,
  columnsThatFit,
  countCapped,
  espnSinceDetail,
  espnSinceText,
  gamesOf,
  moveDetail,
  playoffDetail,
  playoffTone,
  playoffWeightLabel,
  positionsAt,
  yieldsNeeded,
  type BoardColumn,
} from "@cv/core/lib/draft-board";
import { fmtPlaces } from "@cv/core/lib/live-rankings";
import { healthOf } from "@cv/core/lib/week-grid";
import { useBoardView } from "@cv/core/hooks/useBoardView";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { useDraftRoomStore } from "@cv/core/stores/useDraftRoomStore";
import type { BoardSource, DraftBoardMeta, DraftBoardRow } from "@cv/core/types/draft";
import { big, catValue, num, signed, signedWorth } from "@cv/core/desks/draft/format";
import s from "./draft.module.css";

/** Each column's floor in px; the spare width is shared out so a wide board never strands a gap. */
const MIN: Record<string, number> = {
  value: 58,
  season_value: 56,
  over: 52,
  fit_rank: 46,
  cv_rank: 46,
  market_rank: 50,
  move_7d: 40,
  move_1d: 40,
  espn_rank_since: 84,
  adp: 52,
  market_delta: 44,
  projected_gp: 40,
  season_games: 40,
  playoff_games: 40,
};
const CAT_MIN = 46;

const SOURCE_LABEL: Record<BoardSource, string> = { espn: "ESPN", cv: "CV", my_team: "Mine" };
const SOURCE_TITLE: Record<BoardSource, string> = {
  espn: "ESPN's published rank for this league's format — the order ESPN's own room shows",
  cv: "Court Vision's rankings over the full pool",
  my_team: "Court Vision's rankings for your roster: value over replacement under your punts — it moves with every pick",
};

export interface BoardActions {
  onMark: (row: DraftBoardRow, byMe: boolean) => void;
  /** Present only where the Draft Tap can send picks to ESPN. */
  onEspn?: (row: DraftBoardRow) => void;
  espnDisabled: string | null;
  marking: boolean;
  pendingEspnId: number | null;
  /** Present only while the room shows Dime: puts a question about the player in its chat box (it sends nothing). */
  onAsk?: (row: DraftBoardRow) => void;
}

interface ToolbarProps {
  meta: DraftBoardMeta | null;
  rows: DraftBoardRow[];
  visibleCount: number;
  search: string;
  onSearch: (v: string) => void;
  onSearchKey: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  atRisk: number;
}

/**
 * Memoized, and subscribed to only the store fields it draws: a highlight or a sync frame
 * re-renders the room, and the toolbar has no reason to follow it.
 */
export const BoardToolbar = memo(forwardRef<HTMLInputElement, ToolbarProps>(function BoardToolbar(
  { meta, rows, visibleCount, search, onSearch, onSearchKey, atRisk },
  inputRef
) {
  const container = useDeskPortal();
  const { positionFilter, setPositionFilter, hideCapped, setHideCapped, onlyLikelyGone, setOnlyLikelyGone, boardSource, setBoardSource, playoffWeight, setPlayoffWeight } =
    useDraftRoomStore(
      useShallow((st) => ({
        positionFilter: st.positionFilter,
        setPositionFilter: st.setPositionFilter,
        hideCapped: st.hideCapped,
        setHideCapped: st.setHideCapped,
        onlyLikelyGone: st.onlyLikelyGone,
        setOnlyLikelyGone: st.setOnlyLikelyGone,
        boardSource: st.boardSource,
        setBoardSource: st.setBoardSource,
        playoffWeight: st.playoffWeight,
        setPlayoffWeight: st.setPlayoffWeight,
      }))
    );
  const { positions } = useSport().draft;
  const position = positions.includes(positionFilter) ? positionFilter : "all";
  const capped = useMemo(() => countCapped(rows), [rows]);
  const note = basisNote(meta);
  const playoffs = meta?.playoffs ?? null;
  const [poOpen, setPoOpen] = useState(false);
  const weight = playoffWeight ?? playoffs?.weight ?? null;
  return (
    <div className={s.toolbar}>
      <label className={s.search}>
        <Search size={14} className={s.searchIcon} />
        <input
          ref={inputRef}
          className={s.searchInput}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={onSearchKey}
          placeholder="Find a player · ⏎ taken · ⇧⏎ mine"
          spellCheck={false}
          autoComplete="off"
          aria-label="Search the board"
        />
        <span className={`${dk.kbd} ${s.searchKey}`}>/</span>
      </label>
      <SegRail label="Position" active={position}>
        {["all", ...positions].map((p) => {
          const on = position === p;
          return (
            <button key={p} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setPositionFilter(p)}>
              <span className={dk.segLabel}>{p === "all" ? "ALL" : p}</span>
            </button>
          );
        })}
      </SegRail>
      <button
        type="button"
        className={`${dk.btn} ${dk.btnSmall} ${onlyLikelyGone ? dk.toggleOn : ""}`}
        aria-pressed={onlyLikelyGone}
        onClick={() => setOnlyLikelyGone(!onlyLikelyGone)}
        title="Only players the market expects to be gone before your next pick"
      >
        At risk <span className={dk.sub}>{atRisk}</span>
      </button>
      {capped > 0 ? (
        <button
          type="button"
          className={`${dk.btn} ${dk.btnSmall} ${hideCapped ? dk.toggleOn : ""}`}
          aria-pressed={hideCapped}
          onClick={() => setHideCapped(!hideCapped)}
          title="Hide players a position cap rules out"
        >
          Hide capped <span className={dk.sub}>{capped}</span>
        </button>
      ) : null}
      <span className={dk.spacer} />
      <span className={dk.label} title={note?.title}>
        Board
      </span>
      <SegRail label="Whose rankings order the board" active={boardSource}>
        {(["espn", "cv", "my_team"] as const).map((src) => {
          const on = boardSource === src;
          return (
            <button key={src} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setBoardSource(src)} title={SOURCE_TITLE[src]}>
              <span className={dk.segLabel}>{SOURCE_LABEL[src].toUpperCase()}</span>
            </button>
          );
        })}
      </SegRail>
      <span className={dk.kbd}>B</span>
      {playoffs ? (
        <Popover.Root open={poOpen} onOpenChange={setPoOpen}>
          <Popover.Trigger asChild>
            <button type="button" className={`${dk.btn} ${dk.btnSmall}`} title={`How much a game in your fantasy playoffs (${playoffs.label}) counts in CV's value`}>
              PO {weight != null ? playoffWeightLabel(weight) : "—"}
              <ChevronDown size={12} className={dk.chev} />
            </button>
          </Popover.Trigger>
          <Popover.Portal container={container}>
            <Popover.Content className={dk.menu} align="end" sideOffset={6} style={{ width: 260 }}>
              <div className={dk.menuHead}>
                <span className={dk.menuTitle}>Playoff weight</span>
                <span className={dk.sub}>One playoff game ({playoffs.label}) counts as this many regular-season games in CV&apos;s value. ESPN&apos;s order never moves with it.</span>
              </div>
              <div className={dk.menuList}>
                {playoffs.weights.map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={dk.menuItem}
                    onClick={() => {
                      setPlayoffWeight(w === playoffs.weight ? null : w);
                      setPoOpen(false);
                    }}
                  >
                    <span className={dk.grow}>{playoffWeightLabel(w)}</span>
                    {w === playoffs.weight ? <span className={dk.sub}>default</span> : null}
                    {w === weight ? <span style={{ color: "var(--accent)" }}>●</span> : <span style={{ width: 8 }} />}
                  </button>
                ))}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ) : null}
      <span className={s.count}>
        {visibleCount === rows.length ? `${rows.length} left` : `${visibleCount} of ${rows.length}`}
      </span>
    </div>
  );
}));

function floorOf(c: BoardColumn): number {
  if (c.key === "board_rank") return 44;
  if (c.key === "name") return 200;
  return c.category ? CAT_MIN : MIN[c.key] ?? 50;
}

/** Numbers grow a little past their floor and no further; the player column takes the rest. */
function templateFor(columns: BoardColumn[]): string {
  return columns
    .map((c) => {
      if (c.key === "board_rank") return "44px";
      if (c.key === "name") return "minmax(200px, 1fr)";
      return `minmax(${floorOf(c)}px, ${Math.round(floorOf(c) * 1.45)}px)`;
    })
    .join(" ");
}

/** Dime's pick for the user's next pick: the row it highlights and the line under it. */
export interface BoardDimePick {
  playerId: number;
  forPick: number;
  reason: string | null;
}

/** Where the user's next pick lands: `after` players go before it (the picks before it). */
export interface BoardPickLine {
  after: number;
  pick: number;
}

interface BoardTableProps extends BoardActions {
  meta: DraftBoardMeta | null;
  rows: DraftBoardRow[];
  visible: DraftBoardRow[];
  activeId: number | null;
  onActivate: (id: number) => void;
  keeperIds: ReadonlySet<number>;
  loading: boolean;
  message: string;
  dimePick: BoardDimePick | null;
  /** Null when there is no pick to come (the draft is over, or the seat isn't set). */
  pickLine: BoardPickLine | null;
}

/**
 * The board: about 600 rows on a real pool. The table and every row are memoized, and the
 * room hands them callbacks that never change identity, so a highlight, a j/k press or a
 * row mousedown re-renders the two rows whose `active` flipped instead of all of them, and
 * a sync frame that re-renders the room stops here. Re-rendering every row of a categories
 * board measured 15 ms on an M3 and 62 ms at 4x CPU throttle; a highlight is now about 1 ms.
 */
export const BoardTable = memo(function BoardTable({ meta, rows, visible, activeId, onActivate, keeperIds, loading, message, dimePick, pickLine, ...actions }: BoardTableProps) {
  const sport = useSport();
  const view = useBoardView(meta);
  const { positionFilter } = view;
  const every = useMemo(() => columnsFor(meta, sport, positionFilter), [meta, sport, positionFilter]);
  const toggleSort = useDraftRoomStore((st) => st.toggleSort);
  const wrap = useRef<HTMLDivElement>(null);
  // How many of the in-season columns step aside so the rest fit. A count, not the width,
  // so dragging the window re-renders the board only when a column comes or goes. Measured
  // before paint, so a narrow board never shows a frame with the columns it has no room for.
  // Measured again when the sort changes: the column sorted by stays, so which others have
  // room beside it depends on it.
  const sortKey = view.sortKey;
  const [yielded, setYielded] = useState(0);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setYielded(yieldsNeeded(every, el.clientWidth, floorOf, sortKey));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [every, sortKey]);
  const columns = useMemo(() => columnsThatFit(every, yielded, sortKey), [every, yielded, sortKey]);
  const template = templateFor(columns);
  // Below the floors' sum the board scrolls sideways rather than squeeze a column.
  const minWidth = columns.reduce((sum, c) => sum + floorOf(c), 0);

  // Keep the active row in view as the keyboard moves it.
  useEffect(() => {
    if (activeId == null) return;
    const el = wrap.current?.querySelector<HTMLElement>(`[data-player="${activeId}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  // Where the user's next pick lands, drawn in the board's own order only (sorted by #, top
  // first): above the first row shown that the picks before it would not reach if they followed
  // the board. Capped and filtered-out players count, since other seats can take them. On the
  // clock everyone left is there for the pick: the line climbs to the top row and slides away.
  const line = useMemo(() => {
    if (!pickLine || !visible.length || view.sortKey !== "board_rank" || view.sortDirection !== "asc") return null;
    if (pickLine.after <= 0) return { anchorId: visible[0].player_id, away: true };
    const order = [...rows].sort((a, b) => (a.board_rank ?? Infinity) - (b.board_rank ?? Infinity));
    const index = new Map(order.map((r, i) => [r.player_id, i]));
    const anchor = visible.find((r) => (index.get(r.player_id) ?? 0) >= pickLine.after);
    return anchor ? { anchorId: anchor.player_id, away: false } : null;
  }, [pickLine, rows, visible, view.sortKey, view.sortDirection]);

  // Scale for the category heat: the strongest z on the board.
  const zMax = useMemo(() => {
    let m = 1.5;
    for (const r of rows) for (const z of Object.values(r.category_z ?? {})) m = Math.max(m, Math.abs(z));
    return Math.min(m, 3);
  }, [rows]);

  return (
    <div ref={wrap} className={s.boardWrap}>
      <div className={s.boardHead} style={{ gridTemplateColumns: template, minWidth }}>
        {columns.map((c) => {
          const sorted = view.sortKey === c.key;
          return (
            <button
              key={c.key}
              type="button"
              className={s.th}
              data-align={c.align}
              data-sorted={sorted}
              data-punted={c.punted ?? false}
              title={c.title}
              onClick={() => c.sortable && toggleSort(c.key, view)}
            >
              {c.label}
              {sorted ? view.sortDirection === "asc" ? <ArrowUp size={10} /> : <ArrowDown size={10} /> : null}
            </button>
          );
        })}
      </div>
      {loading && rows.length === 0 ? (
        <SkeletonRows template={template} count={columns.length} minWidth={minWidth} />
      ) : visible.length === 0 ? (
        <div className={s.boardEmpty}>{rows.length === 0 ? message || "Nobody left on the board." : "No player matches this view."}</div>
      ) : (
        visible.map((row) => {
          const dime = dimePick?.playerId === row.player_id;
          return (
            <Fragment key={row.player_id}>
              <BoardRow
                row={row}
                meta={meta}
                columns={columns}
                template={template}
                minWidth={minWidth}
                active={row.player_id === activeId}
                keeper={keeperIds.has(row.player_id)}
                dime={dime}
                zMax={zMax}
                onActivate={onActivate}
                {...actions}
              />
              {dime ? <DimeBand pick={dimePick} minWidth={minWidth} /> : null}
            </Fragment>
          );
        })
      )}
      <PickLine
        wrap={wrap}
        anchorId={line?.anchorId ?? null}
        away={line?.away ?? true}
        pick={pickLine?.pick ?? null}
        minWidth={minWidth}
        visible={visible}
        dimePick={dimePick}
      />
    </div>
  );
});

/** Dime's reason, under the row of the player it picked. */
function DimeBand({ pick, minWidth }: { pick: BoardDimePick; minWidth: number }) {
  return (
    <div className={s.dimeBand} style={{ minWidth }}>
      <span className={s.dimeBandTag}>DIME&apos;S PICK · #{pick.forPick}</span>
      {pick.reason ? <span className={s.dimeBandText}>{pick.reason}</span> : null}
    </div>
  );
}

/**
 * The line where the user's next pick lands: thin at the left, thickening into a tab at the
 * right. One element for the board's life, placed over the boundary above its anchor row, so a
 * pick going in moves it up a row (a transition on `top`) instead of drawing a new one. Away (on
 * the clock, another sort, nothing to come) it slides out to the right, on the clock climbing to
 * the top row as it goes; when a pick is coming again it is placed while hidden, without
 * travelling, and slides back in.
 */
function PickLine({
  wrap,
  anchorId,
  away,
  pick,
  minWidth,
  visible,
  dimePick,
}: {
  wrap: React.RefObject<HTMLDivElement | null>;
  anchorId: number | null;
  away: boolean;
  pick: number | null;
  minWidth: number;
  /** Not drawn from: the rows and the band move the anchor, so the line measures again with them. */
  visible: DraftBoardRow[];
  dimePick: BoardDimePick | null;
}) {
  // `jump`: placed while hidden, so `top` changes without a transition
  const [line, setLine] = useState<{ top: number; pick: number; shown: boolean; jump: boolean } | null>(null);
  const self = useRef<HTMLDivElement>(null);
  const place = useLatestCallback(() => {
    const el = wrap.current;
    const anchor = el && anchorId != null ? el.querySelector<HTMLElement>(`[data-player="${anchorId}"]`) : null;
    const top = el && anchor ? Math.round(anchor.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop) : null;
    setLine((l) => {
      let next: typeof l;
      if (away || top == null || pick == null) {
        if (!l) return l; // never drawn: nothing to slide away
        next = { ...l, top: top ?? l.top, shown: false, jump: false };
      } else if (!l || !l.shown) {
        next = { top, pick, shown: false, jump: true };
      } else {
        next = { top, pick, shown: true, jump: false };
      }
      return l && next && l.top === next.top && l.pick === next.pick && l.shown === next.shown && l.jump === next.jump ? l : next;
    });
  });
  useLayoutEffect(() => place(), [anchorId, away, pick, minWidth, visible, dimePick, place]);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(() => place());
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrap, place]);
  // Placed while hidden: once that place is drawn (the read forces it), slide in.
  const placed = line?.jump === true;
  useEffect(() => {
    if (!placed) return;
    self.current?.getBoundingClientRect();
    const frame = requestAnimationFrame(() => setLine((l) => (l?.jump ? { ...l, shown: true, jump: false } : l)));
    return () => cancelAnimationFrame(frame);
  }, [placed]);
  if (!line) return null;
  return (
    <div
      ref={self}
      className={s.pickLine}
      style={{ top: line.top, width: `max(100%, ${minWidth}px)`, transition: line.jump ? "none" : undefined }}
      data-shown={line.shown}
      aria-hidden
    >
      <div className={s.pickLineInner}>
        <span className={s.pickWedge} />
        <span className={s.pickTab}>
          <span>YOUR PICK</span>
          <strong>#{line.pick}</strong>
        </span>
      </div>
    </div>
  );
}

function SkeletonRows({ template, count, minWidth }: { template: string; count: number; minWidth: number }) {
  return (
    <>
      {Array.from({ length: 14 }, (_, i) => (
        <div key={i} className={s.boardRow} style={{ gridTemplateColumns: template, minWidth, opacity: 1 - i * 0.06 }}>
          {Array.from({ length: count }, (_, j) => (
            <span key={j} style={{ padding: "0 10px" }}>
              <span className={dk.skel} style={{ display: "block" }} />
            </span>
          ))}
        </div>
      ))}
    </>
  );
}

interface RowProps extends BoardActions {
  row: DraftBoardRow;
  meta: DraftBoardMeta | null;
  columns: BoardColumn[];
  template: string;
  minWidth: number;
  active: boolean;
  keeper: boolean;
  /** Dime's pick for the user's next pick: highlighted, with its reason under the row. */
  dime: boolean;
  zMax: number;
  onActivate: (id: number) => void;
}

// Every prop is a primitive or an object that keeps its identity until its content changes
// (React Query shares unchanged rows across refetches), so the default shallow compare holds.
const BoardRow = memo(function BoardRow({ row, meta, columns, template, minWidth, active, keeper, dime, zMax, onActivate, onMark, onEspn, espnDisabled, marking, pendingEspnId, onAsk }: RowProps) {
  const health = healthOf(row.injury_status ?? "");
  const pending = pendingEspnId != null && row.espn_id === pendingEspnId;
  return (
    <div
      className={s.boardRow}
      style={{ gridTemplateColumns: template, minWidth }}
      data-player={row.player_id}
      data-active={active}
      data-capped={row.cap_blocked}
      data-pending={pending}
      data-dime={dime}
      onMouseDown={() => onActivate(row.player_id)}
    >
      {health !== "ok" ? <span className={s.health} data-health={health} /> : null}
      {columns.map((c) => (
        <Cell key={c.key} column={c} row={row} meta={meta} keeper={keeper} zMax={zMax} />
      ))}
      <span className={s.actions}>
        {onAsk ? (
          <button type="button" className={`${s.act} ${s.actAsk}`} onClick={() => onAsk(row)} title="Ask Dime about him: puts a question in Dime's box, to send or change (A)">
            Ask Dime
          </button>
        ) : null}
        <button type="button" className={`${s.act} ${s.actMine}`} disabled={marking || row.cap_blocked} onClick={() => onMark(row, true)} title={row.cap_blocked ? "Would break your position cap" : "Drafted by you (⇧⏎ or M)"}>
          Mine
        </button>
        <button type="button" className={s.act} disabled={marking} onClick={() => onMark(row, false)} title="Taken by someone else (⏎ or O)">
          Taken
        </button>
        {onEspn ? (
          <button type="button" className={`${s.act} ${s.actEspn}`} disabled={!!espnDisabled || pending} onClick={() => onEspn(row)} title={espnDisabled ?? "Draft him on ESPN (D)"}>
            {pending ? "…" : "ESPN"}
          </button>
        ) : null}
      </span>
    </div>
  );
});

function Cell({ column, row, meta, keeper, zMax }: { column: BoardColumn; row: DraftBoardRow; meta: DraftBoardMeta | null; keeper: boolean; zMax: number }) {
  const sport = useSport();
  const td = (content: React.ReactNode, extra?: string, title?: string) => (
    <span className={`${s.td} ${extra ?? ""}`} data-align={column.align} title={title}>
      {content}
    </span>
  );
  if (column.category) {
    const def = column.category;
    const z = row.category_z?.[def.key] ?? null;
    const strength = z == null ? 0 : Math.min(1, Math.abs(z) / zMax);
    const tone = z == null ? "transparent" : `color-mix(in srgb, var(${z >= 0 ? "--up" : "--down"}) ${Math.round(strength * 26)}%, transparent)`;
    return (
      <span className={`${s.td} ${s.cat}`} data-align="right" title={z != null ? `${def.label}: z ${signed(z, 2)}` : undefined} style={column.punted ? { opacity: 0.35 } : undefined}>
        <span className={s.catHeat} style={{ background: tone }} />
        {/* Nothing where he has other categories but not this one: a hitter has no ERA */}
        <span className={s.catValue}>{row.categories && row.categories[def.key] == null ? "" : catValue(row.categories?.[def.key], def, sport)}</span>
      </span>
    );
  }
  switch (column.key) {
    case "board_rank":
      // In season the gutter's own rank says what the stored boards know about it.
      return td(
        row.board_rank ?? "—",
        s.rank,
        (meta?.rank_basis === "espn" ? espnSinceDetail(row) : meta?.rank_basis === "cv" ? moveDetail(row, meta.live_ranks) : null) ?? undefined
      );
    case "name":
      return (
        <span className={s.player}>
          <Headshot nbaId={row.player_id} name={row.name} size={28} />
          <span className={s.playerText}>
            <span className={s.playerName}>{row.name}</span>
            <span className={s.playerMeta}>
              {row.team ?? "FA"} · {positionsAt(row, sport).join("/") || row.position || "—"}
              {keeper ? <span className={`${s.tag} ${s.tagAccent}`}>KEEPER</span> : null}
              {row.cap_blocked ? <span className={`${s.tag} ${s.tagDown}`}>CAP</span> : null}
              {row.injury_status && healthOf(row.injury_status) !== "ok" ? (
                <span className={`${s.tag} ${healthOf(row.injury_status) === "out" ? s.tagDown : s.tagWarn}`}>{injuryShort(row.injury_status)}</span>
              ) : null}
              {row.value_source === "market" ? <span className={s.tag} title="No projection or stat line values him yet — a rookie, usually">NO STATS</span> : null}
              {row.value_season ? <span className={s.tag} title={`Valued on ${row.value_season}, his last full season`}>{row.value_season}</span> : null}
              {row.rank_reason ? <span className={s.reason} title={row.rank_reason}>{row.rank_reason}</span> : null}
            </span>
          </span>
        </span>
      );
    case "value":
      return td(num(row.value), s.strong, meta?.value_kind === "cat_value" ? "Category value on the fantasy-points scale" : "Fantasy points per game under this league's scoring");
    case "season_value":
      return td(big(row.season_value), s.strong, row.value != null ? `${num(row.value)} a game` : undefined);
    case "over":
      return td(signedWorth(row.over, sport));
    case "fit_rank":
      return td(row.fit_rank ?? "—", undefined, row.fit_value != null ? `Fit value ${num(row.fit_value)}` : undefined);
    case "cv_rank":
      return td(row.cv_rank ?? "—", undefined, moveDetail(row, meta?.live_ranks) ?? undefined);
    case "market_rank":
      return td(row.market_rank ?? "—", undefined, espnSinceDetail(row) ?? undefined);
    case "move_7d":
    case "move_1d": {
      const move = column.key === "move_7d" ? row.move_7d : row.move_1d;
      return td(fmtPlaces(move), !move ? undefined : move > 0 ? s.pos : s.neg, moveDetail(row, meta?.live_ranks) ?? undefined);
    }
    case "espn_rank_since":
      // A rank ESPN set this morning is the news in the column: it reads brighter than one that has stood.
      return td(espnSinceText(row) ?? "—", row.espn_rank_since != null && row.espn_rank_since === meta?.live_ranks?.espn_as_of ? s.strong : undefined, espnSinceDetail(row) ?? undefined);
    case "adp":
      return td(num(row.adp));
    case "market_delta":
      return td(row.market_delta == null ? "—" : signed(row.market_delta, 0), row.market_delta == null || row.market_delta === 0 ? undefined : row.market_delta > 0 ? s.pos : s.neg);
    case "projected_gp":
      return td(row.projected_gp ?? row.last_season_gp ?? "—");
    case "season_games":
      return td(gamesOf(row) ?? "—");
    case "playoff_games": {
      const tone = playoffTone(row.playoff_games, meta?.playoffs);
      return td(row.playoff_games ?? "—", tone === "high" ? s.pos : tone === "low" ? s.neg : undefined, playoffDetail(row, meta?.playoffs, sport) ?? undefined);
    }
    default:
      return td("—");
  }
}

function injuryShort(status: string): string {
  const s = status.toUpperCase();
  if (s === "DAY_TO_DAY" || s === "DTD") return "DTD";
  if (s.startsWith("OUT")) return "OUT";
  if (s.includes("SUSP")) return "SUSP";
  return s.slice(0, 4);
}
