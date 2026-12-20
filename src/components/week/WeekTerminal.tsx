"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ROSTER_MOVE_INVALID, toApiError, userMessage } from "@/lib/api-error";
import {
  BENCH_SLOT_ID,
  IR_SLOT_ID,
  assignment as boardAssignment,
  diff,
  eligibleTargets,
  isActiveSlot,
  isInjured,
  moveRole,
  normalize,
  planToStaged,
  slotCapacity,
  stage as stagePure,
  stageMoves as stageMovesPure,
  swapPartner,
  unstage as unstagePure,
  validateStaged,
  type Staged,
} from "@/lib/lineup-editor";
import type { LineupPlanData, LineupPlayer, LineupState, MoveError } from "@/types/lineup-editor";
import type { StreamerPlayer } from "@/types/streamer";
import { writeBlockedCopy } from "@/types/lineup-editor";
import {
  buildWeekGrid,
  isOutStatus,
  defaultViewDay,
  viewableDays,
  weekRoster,
  type DayBoard,
  type GridInput,
  type Incoming,
  type IncomingPreview,
  type LineupMode,
  type WeekDay,
  type SourceOpponent,
  type SourcePlayer,
  type WeekSource,
} from "@/lib/week-grid";
import { sourceFromStreamer } from "@/lib/week-source";
import { bestDayStaging, fillOpenSpots, heldMoves, lineupsBeforeSend, planDays, unstageHeld, wholeLineup } from "@/lib/week-autoslot";
import { pickupTiming, pickupViews } from "@/lib/pickups";
import { matchupAdds } from "@/lib/matchup-adds";
import { eventLine, laneCells, laneReason, laneRoomRefusal, laneStretches, passedDates, projectedSource } from "@/lib/lanes";
import type { LaneNotify, LanePlayer } from "@/types/stream-lane";
import { LaneSheet } from "./LaneSheet";
import type { LaneRowModel } from "./LaneRow";
import {
  boardMismatch,
  isAddStaged,
  isRowStaged,
  isTransactionAction,
  rowButton,
  sortActions,
  stageAllFold,
  stageRow,
  streamersHint,
  unstageRow,
  unstagedLineupActions,
} from "@/lib/daily-actions";
import { Bar, EmptyState, LoadingGrid, PastTape, StatusLine, Tape, Toolbar, type WeekView } from "./Chrome";
import { MatchupView, type MatchupScope } from "./MatchupView";
import { MarketPane, marketSummary, type MarketMode, type MarketPick } from "./Market";
import { NO_DROP, addsCountFrom, dropCandidates, firstTipAt, gainOf, oneDayTarget, openSpots, rosterRoom } from "@/lib/market";
import { addDropBlockedReason, dropBlockedReason, unstageEverywhere, withoutDropped, type DropLeave } from "@/lib/drops";
import { ConfirmDialog } from "./ConfirmDialog";
import { Tray, type PendingDay, type SwapTiming, type TrayDay, type TraySwap } from "./Tray";
import { TodayStrip, type TodayRow } from "./TodayStrip";
import { HOME_DESK } from "@/components/desk/routes";
import { afterSend, arrivalOf, leavesTrip, type BroughtMove } from "@/lib/week-trip";
import { useWeekStage } from "@/stores/useWeekStage";
import { sendLineupDays } from "./lineup-send";
import { EdgeTick } from "./EdgeTick";
import { PlayerStats } from "./PlayerStats";
import { opponentAsPlayer, type StatsKind } from "@/lib/player-stats";
import { tickOf, type TapeBox } from "./TickBox";
import { keyStaysIn } from "./tape-box";
import { buildRace, categoryFinalRace, categoryRace, categoryRacePoints } from "@/lib/matchup-race";
import { MoveMenu, ReplaceMenu, type MoveTarget, type ReplaceOption } from "./Menus";
import { WeekGrid, type Cursor, type DragApi, type DropTarget } from "./WeekGrid";
import { DailyGrid, type SeatDragApi } from "./DailyGrid";
import { PhoneDays } from "./PhoneDays";
import type { TerminalData } from "./WeekPage";
import { monthDay, oppShort, shortName, signed, tip, whenTime } from "./format";
import { DayList, WeekList } from "./terminal-list";
import { useWeekShell, type WeekShellInput } from "./terminal-writes";
import { shellDays, shellTeams, type ShellPlayer } from "@/lib/terminal";
import { useTerminal, useTerminalContext, type TerminalContext } from "@/components/desk/useTerminal";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useViewerZone } from "@/hooks/useViewerZone";
import { usePhone } from "@/hooks/usePhone";

const NO_STAGING: Staged = {};
const NO_DAYS: ReadonlySet<number> = new Set();
const MAX_REPLACE_OPTIONS = 80;
/** The five positions, for the terminal's line about a player ("PG/SG"). */
const BASE_POSITIONS = ["PG", "SG", "SF", "PF", "C"];
/** A roster player's positions from the slots he may fill (ids 0-4 are PG to C). */
function positionsOf(eligible: readonly number[]): string | null {
  return BASE_POSITIONS.filter((_, i) => eligible.includes(i)).join("/") || null;
}
/** The tray column an add / drop made now sits in when today is not on the board. */
const NOW_DAY = -1;

/**
 * `day` is the day the menu acts on (a column in the daily view, the selected
 * day in the player view). A replace menu on a later day of the daily view
 * schedules the pickup for that day (`from`).
 */
type Menu = { type: "move" | "replace"; rowKey: string; anchor: HTMLElement; day: number; from: number | null };
type View = WeekView;
/**
 * A free agent in the preview: who he replaces, and the day it's scheduled for
 * (null: made now). `pickup` is the scheduled pickup a hover came from. `held`:
 * the staged drop this add took over by dropping the same player, given back
 * to the tray when the add is let go.
 */
type PreviewRef = { faId: number; replaces: number; from: number | null; pickup?: number; held?: number };
type Planned = DropTarget & { moves: Array<{ player_id: number; to_slot_id: number }> };
/** Whose stats are open, by ESPN id; a free agent opened from the market brings his row along. */
type StatsRef = { id: number; fa?: StreamerPlayer };
/** A finished week's keys that would change something: none of them do anything there. */
const PAST_BLOCKED = new Set(["a", "A", "l", "p", "d", "m", "r", "x", "k", "s"]);

const VIEW_WORDS: Record<View, string> = { daily: "daily lineups", players: "players", matchup: "matchup" };

/**
 * Where the Week desk is, for `dime`: the team by id, the week, the day and the view. Where it is,
 * never what it shows: Dime reads the numbers with its own lookups.
 */
function dimeDetail(o: { teamId: number; team: string; period: number; past: boolean; day: WeekDay | null; view: View; mode: LineupMode }): string {
  const day = o.day ? `${o.day.dow} ${o.day.date}${o.day.kind === "today" ? " (today)" : ""}` : "the whole week";
  const lineups = o.mode === "best" ? "lineups shown at their best" : "lineups as set on ESPN";
  return `the Week desk: team ${o.teamId} (${o.team}), week ${o.period}${o.past ? " (over)" : ""}, ${day}, ${VIEW_WORDS[o.view]} view, ${lineups}`;
}

export function WeekTerminal({
  data,
  initialView = "daily",
  initialMarket,
  hidden = false,
  onView,
}: {
  data: TerminalData;
  initialView?: View;
  /** Open the market on arrival, in this mode. */
  initialMarket?: MarketMode;
  /**
   * Kept but out of sight (a finished week is on screen instead): everything staged stays,
   * and its keys are off.
   */
  hidden?: boolean;
  /** The view picked, so a finished week opens in the same one. */
  onView?: (view: View) => void;
}) {
  const tz = useViewerZone();
  // A finished week: read-only, every day as its lineups stood.
  const past = data.past;
  const lineup = data.lineup;
  const rawBoards = lineup.boards;
  const todayDay = lineup.todayDay;
  // Today's lineup as ESPN holds it: what an add / drop is pinned to.
  const rawToday = todayDay != null ? rawBoards[todayDay] ?? null : null;
  const rawBoard: LineupState | null = rawToday ?? rawBoards.find((b) => !!b) ?? null;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  // ---- the week ----
  const { makeSource } = data;
  // The week reads the roster as ESPN holds it: a player staged to drop is still on it, leaving.
  // Each day's board says who is on it that day (an add after a first tip joins the next day).
  const source = useMemo(() => makeSource(rawBoard, rawBoards), [makeSource, rawBoard, rawBoards]);
  // Today's roster and anyone joining it on a later day: the players a move or a later day's lineup can name.
  const roster = useMemo(() => (source ? weekRoster(source) : []), [source]);
  // After today's first tip an add made now counts from tomorrow: ESPN puts it (and the drop it
  // rides with) on tomorrow's roster, so the player dropped plays out today. Previews, the market
  // and the tray all start it there.
  // The slate's first tip turns that over even when nothing on the page has changed: the clock
  // is read again right after it (the page opened later reads it as passed already).
  const tipAt = useMemo(() => (source ? firstTipAt(source, rawBoard) : null), [source, rawBoard]);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (tipAt == null) return;
    const wait = tipAt - Date.now();
    if (wait < 0 || wait > 2 ** 31 - 1) return;
    const t = setTimeout(() => setClock(Date.now()), wait + 1000);
    return () => clearTimeout(t);
  }, [tipAt]);
  const addFrom = useMemo(() => (source ? addsCountFrom(source, rawBoard, Math.max(clock, Date.now())) : null), [source, rawBoard, clock]);

  // ---- drops made now: players staged to leave the roster, and the boards as they'll stand after ----
  const [drops, setDrops] = useState<number[]>([]);
  // The free agent kept in the preview (and the tray): an add / drop, made now or scheduled.
  const [pinned, setPinned] = useState<PreviewRef | null>(null);
  // An add into an open spot on a full roster rides on a staged drop: made now they go to ESPN as
  // one add / drop, scheduled the drop becomes the pickup's, so neither happens without the other.
  // A player on IR frees no spot.
  const paired = useMemo(() => {
    if (!pinned || pinned.replaces !== NO_DROP || !rawToday || rosterRoom(rawToday) > 0) return null;
    const onBoard = (id: number) => rawToday.players.find((p) => p.player_id === id);
    return drops.find((id) => !!onBoard(id) && onBoard(id)!.lineup_slot_id !== IR_SLOT_ID) ?? null;
  }, [pinned, rawToday, drops]);
  // Drops made now leave from today, or from tomorrow once today's first tip has passed (he
  // plays out today); one an add carries leaves when the add lands, on the pickup's day.
  const pairedFrom = paired != null ? pinned?.from ?? addFrom : null;
  const dropFrom = addFrom ?? todayDay;
  const leaves = useMemo<DropLeave[]>(
    () => (dropFrom == null ? [] : drops.map((id) => ({ id, from: id === paired && pairedFrom != null ? pairedFrom : dropFrom }))),
    [drops, paired, pairedFrom, dropFrom]
  );
  // Lineup moves are staged on these: each day's lineup without the players gone by then.
  const boards = useMemo(() => withoutDropped(rawBoards, leaves), [rawBoards, leaves]);
  // Today's lineup anchors eligibility, slots and the add/drop; any day's will do before it loads.
  const board: LineupState | null = (todayDay != null ? boards[todayDay] : undefined) ?? boards.find((b) => !!b) ?? null;

  // ---- view switches ----
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const [heat, setHeat] = useState(false);
  // "espn": each day as set on ESPN; "best": the best fit for each day's games.
  const [mode, setMode] = useState<LineupMode>("espn");
  const toggleMode = useCallback(() => setMode((m) => (m === "espn" ? "best" : "espn")), []);
  // "daily": every day's lineup side by side; "players": one row per player across the week;
  // "matchup": one day, your lineup against the opponent's, box scores live.
  const [view, setView] = useState<View>(initialView);
  useEffect(() => onView?.(view), [view, onView]);
  // The matchup view's day (spot against spot) or week (each side's players by the points that counted).
  // A finished week opens on its week: who scored what.
  const [matchupScope, setMatchupScope] = useState<MatchupScope>(past ? "week" : "day");
  // At phone width the daily lineups show one day at a time (`PhoneDays`): a player's menu and the
  // market open in place, under his row and under their own row, rather than beside the grid.
  const phone = usePhone();
  const phoneDaily = phone && view === "daily";

  // ---- staging: moves per day, kept only while they still differ from that day's lineup ----
  const [stagedByDay, setStagedByDay] = useState<Record<number, Staged>>({});
  // Days autoslot planned whole (`week-autoslot.ts`): each keeps its plan, whatever an earlier
  // day's edit carries into it, and its staging holds every player's slot.
  const [heldPick, setHeld] = useState<ReadonlySet<number>>(NO_DAYS);
  const played = useCallback((day: number) => !source || source.days[day]?.kind === "past", [source]);
  const held = useMemo(() => {
    const live = [...heldPick].filter((d) => !!boards[d] && !played(d));
    return live.length === heldPick.size ? heldPick : new Set(live);
  }, [heldPick, boards, played]);
  // What ESPN will hold for each day when the send reaches it, once the days before it are written.
  const beforeSend = useMemo(
    () => (held.size ? lineupsBeforeSend({ boards, stagedByDay, held, played, leaves }) : null),
    [held, boards, stagedByDay, played, leaves]
  );
  const staging = useMemo(
    () => boards.map((b, i) => (b ? normalize(b, stagedByDay[i] ?? NO_STAGING) : NO_STAGING)),
    [boards, stagedByDay]
  );
  const dayBoards = useMemo<Array<DayBoard | null>>(
    () => boards.map((b, i) => (b ? { board: b, staged: staging[i] } : null)),
    [boards, staging]
  );
  const unstagedBoards = useMemo<Array<DayBoard | null>>(
    () => rawBoards.map((b) => (b ? { board: b, staged: NO_STAGING } : null)),
    [rawBoards]
  );
  const staged = todayDay != null ? staging[todayDay] : NO_STAGING;
  const anyStaging = staging.some((st) => Object.keys(st).length > 0) || drops.length > 0;

  const viewableList = useMemo(() => (source ? viewableDays(source) : []), [source]);
  const viewable = useMemo(() => new Set(viewableList), [viewableList]);
  const [viewDayPick, setViewDay] = useState<number | null>(null);
  // The player view's day: today until another is picked; a day already played is read-only.
  const viewDay = viewDayPick != null && viewable.has(viewDayPick) ? viewDayPick : source ? defaultViewDay(source) : 0;
  const todayIndex = source?.todayIndex ?? null;
  // The daily view's expanded day: any day, past ones included; today (or ESPN's day) by
  // default. "none" collapses every day (clicking the focused day again).
  const [focusPick, setFocusPick] = useState<number | "none" | null>(null);
  const dayCount = source?.days.length ?? 0;
  const defaultFocus = todayIndex ?? todayDay ?? viewDay;
  const focusDay: number | null =
    focusPick === "none" ? null : focusPick != null && focusPick < dayCount ? focusPick : defaultFocus;
  const onFocusDay = useCallback(
    (day: number) => setFocusPick(day === focusDay ? "none" : day),
    [focusDay]
  );

  // ---- free-agent preview: a highlighted one (in the menu) wins over a kept one ----
  const [hover, setHover] = useState<PreviewRef | null>(null);
  /**
   * Keep an add / drop in the tray, or let it go (null). One that drops a
   * player staged to drop takes that drop over, and a let-go one gives back the
   * drop it took (his moves taken back again, as staging a drop does).
   */
  const pin = useCallback(
    (next: PreviewRef | null) => {
      let list = drops;
      const back = pinned?.held;
      if (back != null && !list.includes(back)) {
        list = [...list, back];
        setStagedByDay((prev) => unstageEverywhere(boards, prev, back, dropFrom ?? 0));
      }
      let ref: PreviewRef | null = next ? { ...next, held: undefined } : null;
      if (ref && ref.replaces !== NO_DROP && list.includes(ref.replaces)) {
        const id = ref.replaces;
        list = list.filter((x) => x !== id);
        ref = { ...ref, held: id };
      }
      if (list !== drops) setDrops(list);
      setPinned(ref);
    },
    [drops, pinned, boards, dropFrom]
  );
  // A hovered pickup that was cancelled (or ran) under the pointer previews nothing.
  const hoverLive =
    hover && (hover.pickup == null || data.pickups.pending.some((p) => p.id === hover.pickup)) ? hover : null;
  const preview = hoverLive ?? pinned;
  // Free agents the desk has loaded: today's moves' pickups, the one-day search, and
  // the rest-of-week pool (later wins: the pool knows his whole week).
  const actionsData = data.actions?.data ?? null;
  const actionPickups = useMemo(
    () => (actionsData?.actions ?? []).flatMap((a) => (a.transaction ? [a.transaction.pickup as StreamerPlayer] : [])),
    [actionsData]
  );
  const faById = useMemo(
    () => new Map([...actionPickups, ...data.daily, ...data.streamers].map((f) => [f.player_id, f])),
    [actionPickups, data.daily, data.streamers]
  );
  const previewFa = preview ? faById.get(preview.faId) ?? null : null;

  // ---- a player's stats: yours, the opponent's or a free agent's, in a pane beside the grid ----
  const [stats, setStats] = useState<StatsRef | null>(null);
  const toggleStats = useCallback((id: number) => setStats((cur) => (cur?.id === id ? null : { id })), []);
  // Whose stats: yours (on the roster now), else, unless they were opened from the
  // market, one who left your roster or the opponent's; else a free agent (the live
  // record first, so a refetch reaches the open pane).
  const statsWho = useMemo<{ mine: SourcePlayer } | { opp: SourceOpponent } | { fa: StreamerPlayer } | null>(() => {
    if (!stats || !source) return null;
    const onRoster = roster.find((p) => p.id === stats.id);
    if (onRoster) return { mine: onRoster };
    if (!stats.fa) {
      const gone = source.gone?.mine.find((p) => p.id === stats.id);
      if (gone) return { mine: gone };
      const opp = [...source.opponents, ...(source.gone?.opp ?? [])].find((p) => p.id === stats.id);
      if (opp) return { opp };
    }
    const fa = faById.get(stats.id) ?? stats.fa;
    return fa ? { fa } : null;
  }, [stats, source, roster, faById]);
  const statsFa = statsWho && "fa" in statsWho ? statsWho.fa : null;

  // Opponents for the previewed free agent's games, else for the one whose stats are open.
  const { setScheduleTeam } = data;
  const scheduleTeam = previewFa?.team ?? statsFa?.team ?? null;
  useEffect(() => setScheduleTeam(scheduleTeam), [scheduleTeam, setScheduleTeam]);
  const statsView = useMemo<{ player: SourcePlayer; kind: StatsKind } | null>(() => {
    if (!statsWho || !source) return null;
    if ("mine" in statsWho) return { player: statsWho.mine, kind: "mine" };
    if ("opp" in statsWho) return { player: opponentAsPlayer(statsWho.opp), kind: "opp" };
    const fa = statsWho.fa;
    // Only his team's schedule: the loaded one can be another team's (a preview's, or the last one's for a render).
    const schedule = data.scheduleOf === fa.team ? data.schedule : null;
    return { player: sourceFromStreamer(fa, source.days, schedule, addFrom), kind: "fa" };
  }, [statsWho, source, data.scheduleOf, data.schedule, addFrom]);

  // ---- the stream lanes: up to four open, one per spot; hovering a lane's row previews its projection ----
  const openLanes = data.lanes.open;
  // The roster lock: the players the user protected are never dropped, or offered as a drop.
  const protectedIds = data.protectedIds;
  const [laneHover, setLaneHover] = useState<number | null>(null);
  const hoveredLane = laneHover != null ? openLanes.find((l) => l.id === laneHover) ?? null : null;
  const laneCellsById = useMemo(
    () => new Map(source ? openLanes.map((l) => [l.id, laneCells(l, source.days)] as const) : []),
    [openLanes, source]
  );
  const laneIncoming: Incoming[] | null = useMemo(() => {
    const lane = hoveredLane;
    const cells = lane ? laneCellsById.get(lane.id) : undefined;
    if (!source || !lane || !cells || lane.status !== "active" || !lane.projection) return null;
    // The lane replaces its holder, who must be on the roster the grid knows.
    if (!source.mine.some((p) => p.id === lane.holder.player_id)) return null;
    const projection = lane.projection;
    const sourceOf = (player: LanePlayer, from: number) => {
      const fa = faById.get(player.player_id);
      return fa ? sourceFromStreamer(fa, source.days, null, from) : projectedSource(player, projection, source.days);
    };
    // A day it already passed on (a pickup that failed, say) keeps him, whatever the projection said.
    const passed = passedDates(cells, source.days);
    const stretches = laneStretches(projection, lane.holder.player_id, source.days, sourceOf, passed);
    return stretches.length ? stretches : null;
  }, [source, hoveredLane, laneCellsById, faById]);

  const incoming: IncomingPreview | null = useMemo(
    () =>
      source && preview && previewFa
        ? incomingFor(sourceFromStreamer(previewFa, source.days, data.schedule, preview.from ?? addFrom), preview.replaces, preview.from ?? addFrom)
        : laneIncoming,
    [source, preview, previewFa, data.schedule, addFrom, laneIncoming]
  );

  // The week without any preview. Nothing built from it depends on the hovered
  // free agent, so a highlight in the replace menu (or the market) rebuilds only
  // the grid on screen, not every option's gain.
  const build = useCallback(
    (src: WeekSource, over: Partial<GridInput> = {}) =>
      buildWeekGrid({ source: src, board, staged, dayBoards, incoming: null, dropping: leaves, viewDay, mode, held, ...over }),
    [board, staged, dayBoards, leaves, viewDay, mode, held]
  );
  const gridNoPreview = useMemo(() => (source ? build(source) : null), [source, build]);
  // The week with a hovered (or kept) free agent in it, but no drag preview: what a drag plans from.
  const gridBase = useMemo(
    () => (source && incoming ? build(source, { incoming }) : gridNoPreview),
    [source, incoming, build, gridNoPreview]
  );
  // A drag on a phone's lineup previews the move under the finger in the lineup itself, as a
  // hovered free agent previews his pickup: the day's staging with that move made.
  const [dragPreview, setDragPreview] = useState<{ day: number; next: Staged } | null>(null);
  const grid = useMemo(() => {
    const b = dragPreview ? boards[dragPreview.day] : null;
    if (!source || !dragPreview || !b) return gridBase;
    const { day, next } = dragPreview;
    const over = dayBoards.map((db, i) => (i === day ? { board: b, staged: next } : db));
    return build(source, { incoming, dayBoards: over, staged: day === todayDay ? next : staged });
  }, [source, dragPreview, boards, gridBase, dayBoards, build, incoming, todayDay, staged]);
  // The week as ESPN holds it: no moves, no drops.
  const gridUnstaged = useMemo(
    () =>
      source && anyStaging
        ? build(source, { board: rawBoard, staged: NO_STAGING, dayBoards: unstagedBoards, dropping: [], held: NO_DAYS })
        : gridNoPreview,
    [source, anyStaging, build, rawBoard, unstagedBoards, gridNoPreview]
  );
  /**
   * The projected week with these drops and this staging, each day's moves
   * staged on its lineup as it stands after the drops: what a drop (or taking
   * one back) does to the week.
   */
  const weekFor = useCallback(
    (leavesX: readonly DropLeave[], stagedX: Readonly<Record<number, Staged>>, incomingX: Incoming | null = null) => {
      if (!source) return 0;
      const bs = withoutDropped(rawBoards, leavesX);
      const dbs = bs.map((b, i) => (b ? { board: b, staged: normalize(b, stagedX[i] ?? NO_STAGING) } : null));
      const b0 = (todayDay != null ? bs[todayDay] : undefined) ?? bs.find((b) => !!b) ?? null;
      const st0 = todayDay != null ? dbs[todayDay]?.staged ?? NO_STAGING : NO_STAGING;
      return build(source, { board: b0, staged: st0, dayBoards: dbs, dropping: leavesX, incoming: incomingX }).projected.you;
    },
    [source, rawBoards, todayDay, build]
  );
  const stagedDelta = gridNoPreview && gridUnstaged ? gridNoPreview.projected.you - gridUnstaged.projected.you : 0;

  const gridBest = useMemo(() => (source ? build(source, { mode: "best" }) : null), [source, build]);
  const bestGain = gridBest && gridNoPreview && mode === "espn" ? gridBest.projected.you - gridNoPreview.projected.you : 0;
  // What an add does to the week on screen: the lineup view in force (as set,
  // or the best each day) with him seated where he helps most. The market, the
  // replace menu, the preview and the tray all read this one number.
  const faGain = useCallback(
    (fa: StreamerPlayer, replaces: number, from: number | null = null) => {
      if (!source || !gridNoPreview) return 0;
      const g = build(source, {
        incoming: incomingFor(sourceFromStreamer(fa, source.days, null, from ?? addFrom), replaces, from ?? addFrom),
      });
      return g.projected.you - gridNoPreview.projected.you;
    },
    [source, gridNoPreview, build, addFrom]
  );
  /**
   * The terminal's projected week: ESPN's lineups as they are (no tray moves or drops, no autoslot
   * holds, the lineups as set rather than the best), with one change of its own. Terminal writes
   * skip the tray, so what they do to the week is measured from there.
   */
  const shellWeek = useCallback(
    (over: { day?: number; next?: Staged; leave?: DropLeave; incoming?: Incoming | null } = {}) => {
      if (!source) return 0;
      const leavesX = over.leave ? [over.leave] : [];
      const bs = withoutDropped(rawBoards, leavesX);
      const dbs = bs.map((b, i) => (b ? { board: b, staged: i === over.day && over.next ? over.next : NO_STAGING } : null));
      const b0 = (todayDay != null ? bs[todayDay] : undefined) ?? bs.find((b) => !!b) ?? null;
      const st0 = todayDay != null ? dbs[todayDay]?.staged ?? NO_STAGING : NO_STAGING;
      const g = build(source, { board: b0, staged: st0, dayBoards: dbs, dropping: leavesX, incoming: over.incoming ?? null, mode: "espn", held: NO_DAYS });
      return g.projected.you;
    },
    [source, rawBoards, todayDay, build]
  );
  const shellBase = useMemo(() => shellWeek(), [shellWeek]);
  const shellFaGain = useCallback(
    (fa: StreamerPlayer, replaces: number, from: number | null = null) => {
      if (!source) return 0;
      const at = from ?? addFrom;
      return shellWeek({ incoming: incomingFor(sourceFromStreamer(fa, source.days, null, at), replaces, at) }) - shellBase;
    },
    [source, addFrom, shellWeek, shellBase]
  );
  const previewDelta =
    preview && previewFa
      ? faGain(previewFa, preview.replaces, preview.from)
      : laneIncoming && grid && gridNoPreview
        ? grid.projected.you - gridNoPreview.projected.you
        : null;

  // ---- scheduling: a pickup made for you before a later day's games ----
  const { periodOf } = lineup;
  /** A day a pickup can be scheduled for: after today, and one ESPN has a day number for. */
  const canSchedule = useCallback(
    (day: number) => !!source && source.days[day]?.kind === "future" && periodOf(day) != null,
    [source, periodOf]
  );
  /**
   * A day a pickup is scheduled for, rather than made now: after today, and not the day an
   * add made now already lands on (tomorrow, once today's first tip has passed: made now,
   * ESPN puts it there at once).
   */
  const schedulable = useCallback((day: number) => canSchedule(day) && day !== addFrom, [canSchedule, addFrom]);
  /** The day a replace from `day`'s spot is scheduled for: that day in the daily view when it can be, else now. */
  const replaceFrom = useCallback(
    (day: number | null | undefined) => (view === "daily" && day != null && schedulable(day) ? day : null),
    [view, schedulable]
  );
  const pendingPickups = data.pickups.pending;
  const pickupDay = useCallback(
    (date: string) => source?.days.find((d) => d.date === date) ?? null,
    [source]
  );
  const pickupDayLabel = useCallback(
    (date: string) => {
      const d = pickupDay(date);
      return d ? d.dow : monthDay(date);
    },
    [pickupDay]
  );
  const scheduledFa = useMemo(
    () => new Map(pendingPickups.map((p) => [p.add.player_id, pickupDayLabel(p.nba_date)])),
    [pendingPickups, pickupDayLabel]
  );
  // The open lanes' pickups show in their own rows, not here (with a source, their rows are drawn).
  const shownLanes = useMemo(() => openLanes.map((l) => l.id), [openLanes]);
  const pickupRows = useMemo(
    () => (source ? pickupViews(data.pickups, source.days, shownLanes) : []),
    [data.pickups, source, shownLanes]
  );

  // ---- the market: free agents ranked by what they add to this week ----
  const [marketOpen, setMarketOpen] = useState(initialMarket != null);
  // Closing the market lets go of any hover; a free agent picked in it is staged in the tray and stays.
  const closeMarket = useCallback(() => {
    setMarketOpen(false);
    setHover(null);
  }, []);
  const toggleMarket = useCallback(() => {
    if (marketOpen) closeMarket();
    else setMarketOpen(true);
  }, [marketOpen, closeMarket]);
  const [marketMode, setMarketMode] = useState<MarketMode>(initialMarket ?? "week");
  // The same measure as `faGain`, but built without any preview in the grid, so
  // hovering a row never re-ranks the list.
  const gainBuild = useCallback(
    (src: WeekSource, over: Partial<GridInput> = {}) =>
      buildWeekGrid({ source: src, board, staged, dayBoards, incoming: null, dropping: leaves, viewDay: todayIndex ?? 0, mode, held, ...over }),
    [board, staged, dayBoards, leaves, todayIndex, mode, held]
  );
  const marketBase = useMemo(() => (source && marketOpen ? gainBuild(source) : null), [source, marketOpen, gainBuild]);
  const evaluate = useCallback(
    (fa: StreamerPlayer, dropIds: number[], from: number | null = null) => {
      if (!source || !marketBase) return [];
      const player = sourceFromStreamer(fa, source.days, null, from ?? addFrom);
      return dropIds.map((id) => gainOf(marketBase, gainBuild(source, { incoming: incomingFor(player, id, from ?? addFrom) }), id));
    },
    [source, marketBase, gainBuild, addFrom]
  );
  const marketOpenSpots = useMemo(() => (marketBase ? openSpots(marketBase) : []), [marketBase]);
  const firstOpenDay = addFrom ?? source?.days.find((d) => d.kind !== "past")?.index ?? 0;
  // The one-day search follows the expanded day, never a day already played; none once the
  // last day's games have started (an add made now counts from next week).
  const marketDay = oneDayTarget(source?.days ?? [], focusDay ?? defaultFocus, addFrom);
  // Players staged to drop are already leaving: the market offers the spot they free instead.
  const keptSource = useMemo(
    () => (source && drops.length ? { ...source, mine: source.mine.filter((p) => !drops.includes(p.id)) } : source),
    [source, drops]
  );
  const marketDrops = useMemo(
    () => (keptSource ? dropCandidates(keptSource, board, 5, protectedIds) : []),
    [keptSource, board, protectedIds]
  );
  // The detail offers a few more, never the stars: a week's gain can't see what a player is worth
  // the rest of the season (an injured star projects nothing this week, and is still no drop).
  const marketAllDrops = useMemo(
    () => (keptSource ? dropCandidates(keptSource, board, 7, protectedIds) : []),
    [keptSource, board, protectedIds]
  );
  const avgOf = useCallback((id: number) => roster.find((p) => p.id === id)?.avg ?? null, [roster]);
  const seasonOf = useCallback((id: number) => roster.find((p) => p.id === id)?.season ?? null, [roster]);
  // Open spots once every staged drop is made (one an add rides on included, whenever it lands).
  const marketRoom = useMemo(() => {
    const b = rawToday ?? board;
    return rosterRoom(b && drops.length ? { ...b, players: b.players.filter((p) => !drops.includes(p.player_id)) } : b);
  }, [rawToday, board, drops]);
  const nameOf = useCallback((id: number) => roster.find((p) => p.id === id)?.name ?? `#${id}`, [roster]);
  const { setDailyDay, requestBreakouts, requestStreamers: requestPool } = data;
  useEffect(() => {
    if (marketOpen) requestPool();
  }, [marketOpen, requestPool]);
  useEffect(() => {
    setDailyDay(marketOpen && marketMode === "day" && marketDay != null ? marketDay : null);
  }, [marketOpen, marketMode, marketDay, setDailyDay]);
  useEffect(() => {
    if (marketOpen && marketMode === "breakouts") requestBreakouts();
  }, [marketOpen, marketMode, requestBreakouts]);

  const boardById = useMemo(() => new Map((rawBoard?.players ?? []).map((p) => [p.player_id, p])), [rawBoard]);
  const dayLabel = useCallback(
    (day: number) => {
      const d = source?.days[day];
      return d ? `${d.dow} ${monthDay(d.date)}` : `day ${day + 1}`;
    },
    [source]
  );
  const editableOn = useCallback((day: number) => !!grid?.lineups.editable[day], [grid]);

  // ---- staging operations ----
  // A held day keeps its whole lineup: a move staged on it changes the plan.
  const setDay = useCallback(
    (day: number, next: Staged) => {
      const b = boards[day];
      setStagedByDay((prev) => ({ ...prev, [day]: held.has(day) && b ? wholeLineup(b, next) : next }));
    },
    [boards, held]
  );
  const stageMovesOn = useCallback(
    (day: number, moves: ReadonlyArray<{ player_id: number; to_slot_id: number }>) => {
      const b = boards[day];
      if (b) setDay(day, stageMovesPure(b, staging[day], moves));
    },
    [boards, staging, setDay]
  );
  const stageOneOn = useCallback(
    (day: number, playerId: number, slot: number) => {
      const b = boards[day];
      if (b) setDay(day, stagePure(b, staging[day], playerId, slot));
    },
    [boards, staging, setDay]
  );

  // Pending moves per day, in day order, and what's wrong with them before ESPN is asked. A held
  // day's are made on the lineup carried into it, so it can have moves with nothing staged.
  const pending: PendingDay[] = useMemo(
    () =>
      boards.flatMap((b, day) => {
        if (!b) return [];
        const moves = held.has(day) ? heldMoves(b, beforeSend?.[day], staging[day]) : diff(b, staging[day]);
        if (moves.length === 0) return [];
        return [{ day, label: dayLabel(day), moves, problems: validateStaged(b, staging[day]) }];
      }),
    [boards, staging, dayLabel, held, beforeSend]
  );
  const moveCount = pending.reduce((n, p) => n + p.moves.length, 0);
  const blockedBoard = pending.map((p) => boards[p.day]).find((b) => b && !b.can_write) ?? null;
  const movesBlocked = !data.demo && blockedBoard ? writeBlockedCopy(blockedBoard.write_blocked_reason) : null;

  // ---- today's moves: the strip in the tape, staged from there ----
  // One box open in the tape at a time: today's moves (D) or the edge's race (E).
  const [tapeBox, setTapeBox] = useState<TapeBox>(null);
  const movesTick = tickOf(tapeBox, "moves", setTapeBox);
  const edgeTick = tickOf(tapeBox, "edge", setTapeBox);
  const todayBoardNow = todayDay != null ? boards[todayDay] ?? null : null;
  const todayStaging = todayDay != null ? staging[todayDay] : NO_STAGING;
  // Rows worked out against an older board (a send, another day) are read again, once per pair of boards.
  const actionsStale = !!actionsData && boardMismatch(actionsData, todayBoardNow);
  const refetchActions = data.actions?.refetch;
  const askedFor = useRef<string | null>(null);
  const staleKey =
    actionsStale && actionsData && todayBoardNow
      ? `${actionsData.roster_version}:${actionsData.scoring_period_id}>${todayBoardNow.roster_version}:${todayBoardNow.scoring_period_id}`
      : null;
  // The pair of boards whose second read failed: the rows stay as they were until the next poll.
  const [rereadFailed, setRereadFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!staleKey || !refetchActions) return;
    if (askedFor.current === staleKey) return;
    askedFor.current = staleKey;
    void refetchActions().then((ok) => {
      if (!ok) setRereadFailed(staleKey);
    });
  }, [staleKey, refetchActions]);
  const todayRows = useMemo<TodayRow[]>(() => {
    const cannot = !todayBoardNow
      ? "Today isn't on this week's grid"
      : actionsStale
        ? "Your lineup changed since these were worked out: reading them again"
        : null;
    return sortActions(actionsData?.actions ?? []).map((a) => {
      const staged = isTransactionAction(a) ? isAddStaged(a, pinned, NO_DROP) : isRowStaged(todayStaging, a);
      const drop = a.transaction?.drop_player_id ?? null;
      const gone = drop != null && !source?.mine.some((p) => p.id === drop) ? "The player to drop is no longer on your roster" : null;
      return { action: a, button: rowButton(a, { staged, cannot: cannot ?? gone }) };
    });
  }, [actionsData, todayBoardNow, actionsStale, pinned, todayStaging, source]);
  const onTodayButton = useCallback(
    (row: TodayRow) => {
      const a = row.action;
      if (row.button.intent === "none" || todayDay == null) return;
      if (a.transaction) {
        // An add is staged in the tray: it previews in the grid and is sent from there with the day.
        if (row.button.intent === "unstage") pin(null);
        else {
          setHover(null);
          pin({ faId: a.transaction.pickup.player_id, replaces: a.transaction.drop_player_id ?? NO_DROP, from: null });
        }
        return;
      }
      const b = boards[todayDay];
      if (!b) return;
      // One player can be named by two rows (a start benches him, the IR row sends him to IR): a press on one keeps the other.
      if (row.button.intent === "unstage") setDay(todayDay, unstageRow(b, staging[todayDay], a, actionsData?.actions ?? []));
      else setDay(todayDay, stageRow(b, staging[todayDay], a));
    },
    [todayDay, boards, staging, setDay, actionsData, pin]
  );
  // ---- a move brought from the Home desk: staged once today's moves are read. Sent with nothing
  // else done here, the desk goes back to Home (the user came to send it, and has other teams to
  // look at); anything else done here first and it stays ----
  const router = useRouter();
  // ---- a player shown outside the grid's own rows (today's moves, the tray, a pickup, a hold, a
  // lane's pickups): his stats in the pane when the desk knows him (yours, the opponent's, the
  // market's); null otherwise, and his name links to Scout instead, as the pane's own link goes ----
  const playerDoor = useCallback(
    (id: number): (() => void) | null => {
      const known =
        roster.some((p) => p.id === id) ||
        faById.has(id) ||
        !!source?.gone?.mine.some((p) => p.id === id) ||
        !!source?.opponents.some((p) => p.id === id) ||
        !!source?.gone?.opp.some((p) => p.id === id);
      return known ? () => toggleStats(id) : null;
    },
    [roster, faById, source, toggleStats]
  );

  // ---- the terminal: this desk's place (the team, the day turned to) and what `ls`, Tab and
  // `stats` read from it. The copy kept out of sight behind a finished week registers nothing ----
  const shellTeamList = useMemo(() => shellTeams(data.teams.map((tm) => ({ id: tm.id, name: tm.name, note: tm.tag }))), [data.teams]);
  const shellTeam = shellTeamList.find((tm) => tm.id === data.teamId) ?? null;
  const shellDayList = useMemo(() => (source ? shellDays(source.days) : []), [source]);
  const shellPlayerList = useMemo<ShellPlayer[]>(() => {
    if (!source) return [];
    const mine = [...source.mine, ...(source.arriving ?? [])].map(
      (p): ShellPlayer => ({ name: p.name, team: p.team, pos: positionsOf(p.eligible), nbaId: p.nbaId, espnId: p.id, where: "roster" })
    );
    const theirs = source.opponents.map(
      (p): ShellPlayer => ({ name: p.name, team: p.team ?? null, pos: null, nbaId: p.nbaId ?? null, espnId: p.id, where: "opp" })
    );
    const market = [...faById.values()].map(
      (f): ShellPlayer => ({
        name: f.name,
        team: f.team,
        pos: f.valid_positions.filter((v) => BASE_POSITIONS.includes(v)).join("/") || null,
        nbaId: f.nba_player_id,
        espnId: f.player_id,
        where: "fa",
      })
    );
    return [...mine, ...theirs, ...market];
  }, [source, faById]);
  const turnToDay = useCallback(
    (index: number | null) => {
      setFocusPick(index);
      setViewDay(index != null && viewable.has(index) ? index : null);
      // The matchup view shows a day only in its day scope.
      if (index != null) setMatchupScope("day");
    },
    [viewable]
  );
  // The day the desk has turned to: the player view's picked day there, none while the matchup view
  // shows the whole week, the daily view's open one otherwise.
  const pickedDay =
    view === "players" ? viewDayPick : view === "matchup" && matchupScope === "week" ? null : typeof focusPick === "number" ? focusPick : null;
  const terminalDay = pickedDay != null ? shellDayList[pickedDay] ?? null : null;
  // The day on screen, for `dime`: the one shown before any pick too (the cwd keeps to days picked),
  // none while the matchup view shows the whole week or every daily day is folded.
  const shownDay =
    view === "players" ? viewDay : view === "matchup" ? (matchupScope === "week" ? null : focusDay ?? defaultFocus) : focusDay;
  // The terminal's writes and macros read the desk when they run (filled in below, after a render).
  const shellRef = useRef<WeekShellInput | null>(null);
  const { writes: shellWrites, macro: shellMacro } = useWeekShell(shellRef, past || !shellTeam ? null : shellTeam.id);
  // The free agents: read once the terminal asks for them (an add, `@fa`), as the market reads them.
  const [poolAsked, setPoolAsked] = useState(false);
  const marketReady = !data.streamersLoading && (data.streamers.length > 0 || poolAsked);
  const shellMarket = useMemo(
    () => ({
      ready: marketReady,
      load: () => {
        setPoolAsked(true);
        requestPool();
      },
    }),
    [marketReady, requestPool]
  );
  const terminalCtx = useMemo<TerminalContext | null>(() => {
    if (hidden || !shellTeam || !source || !gridNoPreview) return null;
    const teamId = shellTeam.id;
    const tonightOf = (p: ShellPlayer) => {
      if (todayIndex == null || p.espnId == null || p.where === "fa") return null;
      const found =
        p.where === "roster"
          ? [...source.mine, ...(source.arriving ?? [])].find((x) => x.id === p.espnId)
          : source.opponents.find((x) => x.id === p.espnId);
      const game = found?.games[todayIndex] ?? null;
      if (!game) return null;
      const opp = oppShort(game.opp);
      const when =
        game.status === "live" ? game.clock ?? "live" : game.status === "final" ? "final" : tip(game.time, source.days[todayIndex]?.date, { tz });
      return { line: game.line ?? null, fpts: game.fpts, label: `${opp} ${when}${game.out ? " · out" : ""}` };
    };
    return {
      path: terminalDay ? [shellTeam.slug, terminalDay.key] : [shellTeam.slug],
      label: `${past ? `Week ${source.period} (over)` : "Week"} · ${shellTeam.name} · ${terminalDay ? terminalDay.label : `week ${source.period}`}`,
      teams: shellTeamList,
      week: { teamId, days: shellDayList },
      setDay: turnToDay,
      players: shellPlayerList,
      list: (place) => {
        if (place.kind === "team" && place.team.id === teamId) {
          return <WeekList source={source} grid={gridNoPreview} days={shellDayList} focus={pickedDay} />;
        }
        if (place.kind === "day" && place.team.id === teamId && place.day) {
          return <DayList grid={gridNoPreview} index={place.day.index} day={place.day} tz={tz} />;
        }
        return null;
      },
      door: (id) => (playerDoor(id) ? () => setStats((cur) => (cur?.id === id ? cur : { id })) : null),
      tonight: tonightOf,
      demo: data.demo,
      writes: shellWrites,
      macro: shellMacro,
      market: shellMarket,
      dime: dimeDetail({ teamId, team: shellTeam.name, period: source.period, past: past != null, day: shownDay != null ? source.days[shownDay] ?? null : null, view, mode }),
    };
  }, [hidden, shellTeam, source, gridNoPreview, todayIndex, tz, terminalDay, past, shellTeamList, shellDayList, turnToDay, shellPlayerList, pickedDay, playerDoor, data.demo, shellWrites, shellMacro, shellMarket, view, mode, shownDay]);
  useTerminalContext(terminalCtx);
  // A day `cd` asked for before this week was on screen: turn to it once the week is here.
  const pendingDay = useTerminal((st) => st.pendingDay);
  useEffect(() => {
    if (!pendingDay || hidden || !shellTeam || !shellDayList.length) return;
    // The demo has one sample team, whichever team the path named.
    if (!data.demo && pendingDay.teamId !== shellTeam.id) return;
    const key = pendingDay.key;
    const day =
      key === "today"
        ? shellDayList.find((d) => d.today)
        : shellDayList.find((d) => d.key === key) ?? shellDayList.find((d) => d.key.startsWith(`${key}-`));
    useTerminal.getState().setPendingDay(null);
    if (day) turnToDay(day.index);
  }, [pendingDay, hidden, shellTeam, shellDayList, data.demo, turnToDay]);
  const [trip, setTrip] = useState<{ move: BroughtMove; staged: boolean; alone: boolean } | null>(null);
  const tripTeam = data.demo ? null : data.teamId;
  const tripPast = past != null;
  useEffect(() => {
    // Home's move is the week under way's to stage, never a finished week's.
    if (tripPast || (!data.demo && tripTeam == null)) return;
    const move = useWeekStage.getState().take(tripTeam);
    if (move) setTrip({ move, staged: false, alone: true });
  }, [data.demo, tripTeam, tripPast]);
  const arriving = trip && !trip.staged ? trip.move : null;
  const actionsError = data.actions?.error ?? null;
  const hasActions = data.actions != null;
  const boardsLoading = lineup.loading;
  useEffect(() => {
    if (!arriving) return;
    const tell = (description: string, list: boolean) => {
      setTrip(null);
      toast(`Not staged: ${arriving.title}`, { description });
      // What can be staged now is in the box of today's moves
      if (list) setTapeBox({ tick: "moves", how: "pinned" });
    };
    if (!hasActions) return tell("This team's moves can't be staged here.", false);
    if (!actionsData) {
      if (actionsError) tell(actionsError, false);
      return;
    }
    // Today's lineup is still being read
    if (!todayBoardNow && boardsLoading) return;
    if (todayBoardNow && actionsStale) {
      // The moves are being read again against it. When that read fails they stay as worked out
      // against the older lineup, and none of them is staged from here, now or at a later poll.
      if (rereadFailed === staleKey) tell("Your lineup changed, and today's moves couldn't be read again.", false);
      return;
    }
    const arrival = arrivalOf(todayRows, arriving, data.demo);
    if (arrival.do === "tell") {
      tell(
        arrival.why === "gone" ? "It is no longer one of today's moves: your lineup changed since Home read it." : (arrival.reason ?? "It can't be staged right now."),
        todayRows.length > 0
      );
      return;
    }
    if (arrival.do === "stage") onTodayButton(arrival.row);
    setTrip((t) => (t ? { ...t, staged: true } : t));
  }, [arriving, hasActions, actionsData, actionsError, todayBoardNow, boardsLoading, actionsStale, rereadFailed, staleKey, todayRows, data.demo, onTodayButton]);
  const tripAlone = trip?.alone ?? false;
  useEffect(() => {
    if (!tripAlone) return;
    const on = (e: Event) => {
      if (leavesTrip({ type: e.type, key: (e as KeyboardEvent).key, target: e.target })) setTrip((t) => (t ? { ...t, alone: false } : t));
    };
    window.addEventListener("pointerdown", on, true);
    window.addEventListener("keydown", on, true);
    return () => {
      window.removeEventListener("pointerdown", on, true);
      window.removeEventListener("keydown", on, true);
    };
  }, [tripAlone]);

  // Stage all takes the rows that fit together; one that would overfill a slot keeps its own button.
  const stageAll = useMemo(
    () =>
      todayBoardNow && !actionsStale
        ? stageAllFold(todayBoardNow, todayStaging, unstagedLineupActions(actionsData?.actions ?? [], todayStaging))
        : null,
    [todayBoardNow, actionsStale, actionsData, todayStaging]
  );
  const stageAllCount = stageAll?.rows.length ?? 0;

  // ---- the edge's race: the margin across the week ----
  const historyPoints = data.history?.points ?? null;
  const raceColumns = useMemo(
    () =>
      grid && source?.format === "categories" && source.categories?.length
        ? past
          ? categoryFinalRace(source.categories, grid.days, source.weekCategories)
          : categoryRace(source.categories, grid.days, historyPoints, source.weekCategories)
        : [],
    [grid, source, historyPoints, past]
  );
  const race = useMemo(() => {
    if (!grid || !source) return null;
    if (source.format === "categories" && source.categories?.length) return categoryRacePoints(raceColumns);
    return buildRace({ days: grid.days, you: grid.you, opp: grid.opp, now: grid.now, history: historyPoints });
  }, [grid, source, raceColumns, historyPoints]);

  const stageAllToday = useCallback(() => {
    if (todayDay == null || !stageAll) return;
    setDay(todayDay, stageAll.staged);
  }, [todayDay, stageAll, setDay]);

  // ---- cursor and menus ----
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  // The lane whose stop is being confirmed.
  const [confirm, setConfirm] = useState<{ stopLane: number } | null>(null);
  // The spot a stream lane is being set up on.
  const [laneFor, setLaneFor] = useState<{ id: number; name: string } | null>(null);

  const toggleView = useCallback(() => {
    setView((v) => (v === "daily" ? "players" : v === "players" ? "matchup" : "daily"));
    setCursor(null);
  }, []);
  const chooseView = useCallback((v: View) => {
    setView(v);
    setCursor(null);
  }, []);

  const rowByKey = useCallback((key: string) => grid?.rows.find((r) => r.key === key) ?? null, [grid]);
  const anchorFor = useCallback(
    (key: string) => root?.querySelector<HTMLElement>(`[data-rowkey="${key}"] [data-col="0"]`) ?? null,
    [root]
  );

  // The daily view keeps its own cursor (a spot and a day); only the player view moves it here.
  const openMove = useCallback(
    (key: string, el?: HTMLElement | null, day?: number) => {
      const row = rowByKey(key);
      const anchor = el ?? anchorFor(key);
      if (!row?.player || row.kind !== "player" || !anchor) return;
      if (day === undefined) setCursor({ key, col: 0 });
      // Nothing in a finished week moves: a player opens his stats.
      if (past) {
        toggleStats(row.player.id);
        return;
      }
      setMenu({ type: "move", rowKey: key, anchor, day: day ?? viewDay, from: null });
    },
    [rowByKey, anchorFor, viewDay, past, toggleStats]
  );
  const openSeat = useCallback(
    (playerId: number, day: number, el: HTMLElement) => {
      // A phone's drawer has no outside to tap: his row shuts it again.
      if (phoneDaily && menu?.day === day && menu.rowKey === `player-${playerId}`) {
        setMenu(null);
        setHover(null);
        return;
      }
      openMove(`player-${playerId}`, el, day);
    },
    [openMove, phoneDaily, menu]
  );
  const { requestStreamers } = data;
  // In the daily view a later day's column schedules the pickup for that day.
  const openReplace = useCallback(
    (key: string, el?: HTMLElement | null, day?: number) => {
      const row = rowByKey(key);
      const anchor = el ?? anchorFor(key);
      if (past || !row?.player || row.kind !== "player" || !anchor) return;
      if (protectedIds.has(row.player.id)) {
        toast(`${row.player.name} is protected: unprotect him to replace him.`);
        return;
      }
      requestStreamers();
      if (view === "players") setCursor({ key, col: 0 });
      setMenu({ type: "replace", rowKey: key, anchor, day: day ?? viewDay, from: replaceFrom(day) });
    },
    [rowByKey, anchorFor, requestStreamers, view, viewDay, replaceFrom, protectedIds, past]
  );
  const closeMenu = useCallback(() => {
    setMenu(null);
    setHover(null);
  }, []);
  // A drawer belongs to its day's page, and a menu to the layout it opened in.
  useEffect(() => closeMenu(), [phoneDaily, closeMenu]);
  const showDay = useCallback(
    (day: number) => {
      setFocusPick(day);
      if (menu && menu.day !== day) closeMenu();
    },
    [menu, closeMenu]
  );

  const menuRow = menu ? rowByKey(menu.rowKey) : null;
  const menuPlayer = menuRow?.player ?? null;

  /** The projected week if `day` had `next` staged instead (`unhold`: and autoslot didn't hold it). */
  const weekWith = useCallback(
    (day: number, next: Staged, unhold = false) => {
      if (!source || !boards[day]) return 0;
      const over = dayBoards.map((db, i) => (i === day ? { board: boards[day]!, staged: next } : db));
      const heldX = unhold && held.has(day) ? new Set([...held].filter((d) => d !== day)) : held;
      return build(source, { dayBoards: over, staged: day === todayDay ? next : staged, held: heldX }).projected.you;
    },
    [source, boards, dayBoards, build, todayDay, staged, held]
  );

  // Move targets for the player in the menu on its day, each with its effect on the week.
  const moveInfo = useMemo(() => {
    if (!menu || menu.type !== "move" || !menuPlayer || !grid || !gridNoPreview) return null;
    const day = menu.day;
    // Staged to drop, he has no spot to move from once he's gone: the menu offers the drop back
    // instead. Dropped after today's first tip, he still plays today, so today's moves stay open.
    const leave = leaves.find((x) => x.id === menuPlayer.id);
    if (leave && day >= leave.from) return { blocked: null, targets: [], day };
    const b = boards[day];
    const onDay = b?.players.find((p) => p.player_id === menuPlayer.id);
    let blocked: string | null = null;
    if (!board) blocked = "Lineup changes from here need an ESPN team.";
    else if (!editableOn(day)) {
      blocked =
        source?.days[day]?.kind === "past"
          ? "That day has been played."
          : mode === "best"
            ? "This day shows its best lineup. Switch to “As set on ESPN” to move players."
            : "This day's ESPN lineup hasn't loaded yet.";
    } else if (onDay?.locked) blocked = "Locked: his game has started.";
    let targets: MoveTarget[] = [];
    if (!blocked && b) {
      const base = gridNoPreview.projected.you;
      targets = eligibleTargets(b, staging[day], menuPlayer.id).map((slot) => ({
        slotId: slot,
        partner: swapPartner(b, staging[day], menuPlayer.id, slot)?.name ?? null,
        delta: weekWith(day, stagePure(b, staging[day], menuPlayer.id, slot)) - base,
      }));
    }
    return { blocked, targets, day };
  }, [menu, menuPlayer, grid, gridNoPreview, leaves, boards, board, editableOn, source, mode, staging, weekWith]);

  // Free agents for the replace menu, best change to the week first.
  const replaceOptions = useMemo<ReplaceOption[]>(() => {
    if (!menu || menu.type !== "replace" || !menuPlayer) return [];
    return data.streamers
      .slice(0, MAX_REPLACE_OPTIONS)
      .map((fa) => ({ fa, gain: faGain(fa, menuPlayer.id, menu.from) }))
      .sort((a, b) => b.gain - a.gain);
  }, [menu, menuPlayer, data.streamers, faGain]);

  // ---- dragging: a move on one day's lineup ----
  /**
   * Moving `mover` into `slot` on `day`, dropped on `other` (who sits there, if
   * anyone): into spare room it's one move, onto a player it's a swap with him.
   * Null when ESPN wouldn't take it.
   */
  const planMove = useCallback(
    (day: number, moverId: number, slot: number, otherId: number | undefined): Planned | null => {
      const b = boards[day];
      if (!b || !gridNoPreview) return null;
      const mover = b.players.find((p) => p.player_id === moverId);
      const other = otherId != null ? b.players.find((p) => p.player_id === otherId) : undefined;
      if (!mover || mover.locked) return null;
      const assign = boardAssignment(b, staging[day]);
      const current = assign.get(mover.player_id) ?? mover.lineup_slot_id;
      if (slot === current || !canSit(mover, slot)) return null;
      const holders = b.players.filter((p) => assign.get(p.player_id) === slot).length;
      const spare = holders < slotCapacity(b, slot);
      let moves: Planned["moves"];
      if (!other || spare) moves = [{ player_id: mover.player_id, to_slot_id: slot }];
      else if (!other.locked && canSit(other, current)) {
        moves = [
          { player_id: mover.player_id, to_slot_id: slot },
          { player_id: other.player_id, to_slot_id: current },
        ];
      } else return null;
      return {
        slotId: slot,
        swapWith: moves.length > 1 && other ? other.name : null,
        delta: weekWith(day, stageMovesPure(b, staging[day], moves)) - gridNoPreview.projected.you,
        moves,
      };
    },
    [boards, gridNoPreview, staging, weekWith]
  );

  const drag = useMemo<DragApi | null>(() => {
    if (view !== "players" || !grid || !editableOn(viewDay)) return null;
    let last: { key: string; targets: Map<string, Planned> } | null = null;
    const targetsFor = (fromKey: string): Map<string, Planned> | null => {
      const from = grid.rows.find((r) => r.key === fromKey);
      if (!from?.player || from.kind !== "player") return null;
      const out = new Map<string, Planned>();
      for (const row of grid.rows) {
        if (row.key === fromKey || row.slotId == null || row.kind === "incoming") continue;
        const plan = planMove(viewDay, from.player.id, row.slotId, row.player?.id);
        if (plan) out.set(row.key, plan);
      }
      last = { key: fromKey, targets: out };
      return out;
    };
    return {
      targetsFor,
      onDrop: (fromKey, toKey) => {
        const plan = last?.key === fromKey ? last.targets.get(toKey) : targetsFor(fromKey)?.get(toKey);
        if (plan) stageMovesOn(viewDay, plan.moves);
      },
    };
  }, [view, grid, editableOn, viewDay, planMove, stageMovesOn]);

  const seatDrag = useMemo<SeatDragApi | null>(() => {
    // Planned on the lineup without the drag's own preview, which moves players about under the finger.
    if (view !== "daily" || !gridBase) return null;
    const { slots, seats, editable } = gridBase.lineups;
    if (!editable.some(Boolean)) return null;
    let last: { day: number; key: string; targets: Map<string, Planned> } | null = null;
    const targetsFor = (day: number, fromKey: string): Map<string, Planned> | null => {
      const seat = seats[day]?.[slots.findIndex((d) => d.key === fromKey)];
      if (!seat || seat.incoming || !editable[day]) return null;
      const out = new Map<string, Planned>();
      slots.forEach((def, j) => {
        if (def.key === fromKey) return;
        const occupant = seats[day][j];
        if (occupant?.incoming) return;
        const plan = planMove(day, seat.player.id, def.slotId, occupant?.player.id);
        if (plan) out.set(def.key, plan);
      });
      last = { day, key: fromKey, targets: out };
      return out;
    };
    const planFor = (day: number, fromKey: string, toKey: string) =>
      last?.day === day && last.key === fromKey ? last.targets.get(toKey) : targetsFor(day, fromKey)?.get(toKey);
    return {
      editable,
      targetsFor,
      onDrop: (day, fromKey, toKey) => {
        const plan = planFor(day, fromKey, toKey);
        setDragPreview(null);
        if (plan) stageMovesOn(day, plan.moves);
      },
      preview: (day, fromKey, toKey) => {
        const plan = toKey != null ? planFor(day, fromKey, toKey) : undefined;
        const b = boards[day];
        if (!plan || !b) {
          setDragPreview(null);
          return;
        }
        // Staged the way a drop stages it: a held day keeps its whole lineup.
        const moved = stageMovesPure(b, staging[day], plan.moves);
        setDragPreview({ day, next: normalize(b, held.has(day) ? wholeLineup(b, moved) : moved) });
      },
    };
  }, [view, gridBase, planMove, stageMovesOn, boards, staging, held]);

  // ---- autoslot: one day, or every day left in the week ----
  const [autoslotting, setAutoslotting] = useState<"day" | "week" | null>(null);
  const autoslotDay = view === "players" ? viewDay : focusDay ?? defaultFocus;
  // The week's autoslot fills every day still to play whose lineup ESPN has answered for.
  const autoslotWeekDays = useMemo(
    () => (source ? source.days.filter((d) => d.kind !== "past" && !!boards[d.index]).map((d) => d.index) : []),
    [source, boards]
  );
  /**
   * Stage the plan for `days` on the staging as it stands once today's plan is
   * back (a move staged meanwhile counts), changing only those days: anything
   * staged or discarded on another day in the meantime stays as it is.
   */
  const stagePlan = useLatestCallback((days: number[], which: "day" | "week", todayPlan: LineupPlanData | null) => {
    if (!source) return;
    const result = planDays({ boards, stagedByDay, held, played, leaves }, days, (day, b) =>
      day === todayDay ? (todayPlan ? fillOpenSpots(b, planToStaged(b, todayPlan), idleToday) : null) : bestDayStaging(b, source, day)
    );
    if (result.changed.length === 0) {
      toast("Nothing to change", {
        description:
          which === "day"
            ? `${dayLabel(days[0])}'s lineup already starts everyone who plays.`
            : "Every day left this week already starts everyone who plays.",
      });
    }
    setStagedByDay((prev) => {
      const out = { ...prev };
      for (const d of days) {
        if (result.stagedByDay[d]) out[d] = result.stagedByDay[d];
        else delete out[d];
      }
      return out;
    });
    setHeld((prev) => {
      const next = new Set(prev);
      for (const d of days) {
        if (result.held.has(d)) next.add(d);
        else next.delete(d);
      }
      return next;
    });
    // The best view shows no day's staging: the lineups as they'll be set do.
    if (which === "week" && mode === "best") setMode("espn");
  });
  /**
   * Plan `days` and stage each one's best lineup, in day order, each on the
   * lineup the days before it carry in (`planDays`), and hold them. Today's is
   * the server's fill-only plan, which knows locks and ESPN's rules; a later
   * day's is the best lineup for its games. Either way the spots left open take
   * bench players who don't play that day (`fillOpenSpots`). IR is never touched.
   */
  const autoslotDays = useCallback(
    async (days: number[], which: "day" | "week") => {
      if (!source || days.length === 0) return;
      let todayPlan: LineupPlanData | null = null;
      if (todayDay != null && days.includes(todayDay) && boards[todayDay]) {
        setAutoslotting(which);
        todayPlan = await lineup.planToday();
        setAutoslotting(null);
        // A day on its own stops there; the week goes on with the days after it.
        if (!todayPlan && which === "day") return;
      }
      stagePlan(days, which, todayPlan);
    },
    [source, todayDay, boards, lineup, stagePlan]
  );
  const autoslot = useCallback(() => {
    if (editableOn(autoslotDay)) void autoslotDays([autoslotDay], "day");
  }, [editableOn, autoslotDay, autoslotDays]);
  const canAutoslotWeek = autoslotWeekDays.length > 0 && !lineup.loading;
  const autoslotWeek = useCallback(() => {
    if (canAutoslotWeek) void autoslotDays(autoslotWeekDays, "week");
  }, [canAutoslotWeek, autoslotWeekDays, autoslotDays]);
  const autoslotWeekLabel = useMemo(() => {
    const first = autoslotWeekDays[0];
    const last = autoslotWeekDays[autoslotWeekDays.length - 1];
    if (first == null || !source) return "";
    return first === last ? source.days[first].dow : `${source.days[first].dow} to ${source.days[last].dow}`;
  }, [autoslotWeekDays, source]);

  // ---- add / drop, now or scheduled ----
  const swapOut = pinned && pinned.replaces !== NO_DROP ? roster.find((p) => p.id === pinned.replaces) ?? null : null;
  const swapFa = pinned ? faById.get(pinned.faId) ?? null : null;
  const swapFrom = pinned?.from ?? null;
  /**
   * What the add / drop does to the week, made at `from` (null: now). One riding
   * on a staged drop counts that drop with it, leaving when it does: the add
   * fills the spot he frees.
   */
  const swapGain = useCallback(
    (fa: StreamerPlayer, replaces: number, from: number | null) => {
      if (paired == null || !source || todayDay == null) return faGain(fa, replaces, from);
      const base = weekFor(leaves.filter((x) => x.id !== paired), stagedByDay);
      const moved = leaves.map((x) => (x.id === paired ? { id: x.id, from: from ?? addFrom ?? todayDay } : x));
      const player = sourceFromStreamer(fa, source.days, null, from ?? addFrom);
      return weekFor(moved, stagedByDay, incomingFor(player, replaces, from ?? addFrom)) - base;
    },
    [paired, source, todayDay, faGain, weekFor, leaves, stagedByDay, addFrom]
  );
  const pinnedDelta = pinned && swapFa ? swapGain(swapFa, pinned.replaces, swapFrom) : 0;
  // When to make it: now, or before any later day he plays (the day picked stays on offer).
  // After today's first tip, Now is tomorrow's add already, so tomorrow isn't offered as well.
  const timings = useMemo<SwapTiming[]>(() => {
    if (!pinned || !swapFa || !source) return [];
    const days = source.days.filter((d) => schedulable(d.index) && swapFa.game_days.includes(d.index)).map((d) => d.index);
    if (pinned.from != null && !days.includes(pinned.from)) days.push(pinned.from);
    days.sort((a, b) => a - b);
    return [
      { day: null, label: "Now", delta: swapGain(swapFa, pinned.replaces, null) },
      ...days.map((d) => ({ day: d, label: source.days[d].dow, delta: swapGain(swapFa, pinned.replaces, d) })),
    ];
  }, [pinned, swapFa, source, schedulable, swapGain]);

  // ---- drops: staged on their own, made now ----
  const laneHolders = useMemo(
    () => new Set(openLanes.filter((l) => l.status === "active").map((l) => l.holder.player_id)),
    [openLanes]
  );
  // Players a drop of would be refused now: the market's rows never assume one of them.
  const heldDrops = useMemo(() => {
    const ids = new Set(laneHolders);
    for (const p of pendingPickups) if (p.drop) ids.add(p.drop.player_id);
    return ids;
  }, [laneHolders, pendingPickups]);
  /** Why this player can't be dropped now, or null when he can. */
  const dropReason = useCallback(
    (id: number) => {
      const pickup = pendingPickups.find((p) => p.drop?.player_id === id);
      return dropBlockedReason({
        player: { id, name: nameOf(id) },
        board: rawToday,
        laneHolders,
        protectedIds,
        scheduled: pickup ? { add: pickup.add.name, day: pickupDayLabel(pickup.nba_date) } : null,
        pinnedDrops: pinned?.replaces === id,
        demo: data.demo,
        afterTip: addFrom != null,
        tomorrow: addFrom != null ? rawBoards[addFrom] ?? null : null,
      });
    },
    [pendingPickups, nameOf, rawToday, laneHolders, protectedIds, pickupDayLabel, pinned, data.demo, addFrom, rawBoards]
  );
  // Why a staged drop's last send failed, by player.
  const [dropErrors, setDropErrors] = useState<Record<number, string>>({});
  /** Stage a drop: his staged moves from the day he leaves on are taken back, swaps and all. */
  const stageDrop = useCallback(
    (id: number) => {
      setStagedByDay((prev) => unstageEverywhere(boards, prev, id, dropFrom ?? 0));
      setDrops((prev) => (prev.includes(id) ? prev : [...prev, id]));
    },
    [boards, dropFrom]
  );
  const undrop = useCallback((id: number) => {
    setDrops((prev) => prev.filter((x) => x !== id));
    setDropErrors(({ [id]: _sent, ...rest }) => rest);
  }, []);
  /** The X key: stage his drop, or take it back; a drop that can't be made says why. */
  const toggleDrop = useCallback(
    (id: number) => {
      if (drops.includes(id)) return undrop(id);
      const why = dropReason(id);
      if (why) toast(why);
      else stageDrop(id);
    },
    [drops, undrop, dropReason, stageDrop]
  );
  // Protecting is offered where it can be set: an ESPN team (the server checks him on its roster).
  const canProtect = data.demo || !!rawToday;
  const { setProtected } = data;
  /** The K key: protect him, or unprotect him. Protected, a drop staged for him is taken back. */
  const toggleProtect = useCallback(
    (id: number) => {
      if (!canProtect || data.protecting != null) return;
      const on = !protectedIds.has(id);
      if (on && drops.includes(id)) undrop(id);
      setProtected(id, on);
    },
    [canProtect, data.protecting, protectedIds, drops, undrop, setProtected]
  );
  // The drops that go to ESPN on their own (the one an add rides on goes with the add), and
  // what they do to the week: the week now, less the week without them.
  const loneDrops = useMemo(() => (paired == null ? drops : drops.filter((id) => id !== paired)), [drops, paired]);
  const weekNow = gridNoPreview?.projected.you ?? 0;
  const loneDropsDelta = useMemo(
    () => (loneDrops.length ? weekNow - weekFor(leaves.filter((x) => !loneDrops.includes(x.id)), stagedByDay) : 0),
    [loneDrops, weekNow, weekFor, leaves, stagedByDay]
  );
  // The move menu's Drop item: what dropping him now does to the week, or why he can't be dropped.
  const dropInfo = useMemo(() => {
    if (!menu || menu.type !== "move" || !menuPlayer) return null;
    const id = menuPlayer.id;
    if (drops.includes(id)) return { dropped: true, note: null, delta: 0 };
    const note = dropReason(id);
    if (note || dropFrom == null) return { dropped: false, note, delta: 0 };
    const delta = weekFor([...leaves, { id, from: dropFrom }], unstageEverywhere(boards, stagedByDay, id, dropFrom)) - weekNow;
    return { dropped: false, note: null, delta };
  }, [menu, menuPlayer, drops, dropReason, dropFrom, weekFor, leaves, boards, stagedByDay, weekNow]);

  // What the terminal's writes read: the desk as this render left it.
  const shellInput: WeekShellInput | null =
    shellTeam && source && !past
      ? {
          teamId: shellTeam.id,
          teamName: shellTeam.name,
          demo: data.demo,
          source,
          rawBoards,
          todayDay,
          addFrom,
          lineup,
          transact: data.transact,
          schedulePickup: data.schedulePickup,
          scheduleError: data.scheduleError,
          schedulable,
          pending: pendingPickups,
          pickupDayLabel,
          laneHolders,
          protectedIds,
          dropReason,
          roster,
          players: shellPlayerList,
          faById,
          streamers: data.streamers,
          marketReady,
          faGain: shellFaGain,
          dropGain: (id) => (dropFrom == null ? 0 : shellWeek({ leave: { id, from: dropFrom } }) - shellBase),
          lineupGain: (day, next) => shellWeek({ day, next }) - shellBase,
          onDropped: (id) => {
            setDrops((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev));
            setDropErrors((prev) => (id in prev ? (({ [id]: _gone, ...rest }) => rest)(prev) : prev));
          },
          tz,
        }
      : null;
  useLayoutEffect(() => {
    shellRef.current = shellInput;
  });

  /** The staged add / drop as the tray shows it: in the column of the day it is made. */
  const swap = useMemo<(TraySwap & { blocked: string | null; delta: number; day: number }) | null>(() => {
    if (!pinned || !swapFa || !source || !(swapOut || pinned.replaces === NO_DROP)) return null;
    // Who leaves: the player it replaces, or the staged drop it rides on.
    const rides = paired != null ? { id: paired, name: nameOf(paired) } : null;
    const out = swapOut ? { id: swapOut.id, name: swapOut.name } : rides;
    const blocked = addDropBlockedReason({
      today: rawToday,
      from: swapFrom,
      afterTip: addFrom != null,
      add: { id: swapFa.player_id, name: swapFa.name, waivers: swapFa.acquisition_status === "waivers" },
      out,
      protectedIds,
      laneHolders,
      pending: pendingPickups,
      dayLabel: pickupDayLabel,
      room: rosterRoom(rawToday),
      demo: data.demo,
    });
    // The day it lands on: the day it's scheduled for, or (made now after today's first tip) tomorrow.
    const lands = swapFrom ?? addFrom;
    const landsDow = lands != null ? source.days[lands]?.dow ?? null : null;
    const leaving = swapOut ?? (rides ? roster.find((p) => p.id === rides.id) ?? null : null);
    return {
      add: {
        id: swapFa.player_id,
        name: swapFa.name,
        team: swapFa.team,
        games:
          lands == null
            ? `${swapFa.games_remaining} games left`
            : landsDow
              ? `${swapFa.game_days.filter((d) => d >= lands).length} games from ${landsDow}`
              : "no games left this week",
      },
      drop: out ? { ...out, staged: rides != null || undefined } : null,
      from: swapFrom,
      timings,
      timing:
        swapFrom != null
          ? pickupTiming(source.days, swapFrom, leaving, todayIndex, addFrom)
          : addFrom != null
            ? `Made now, counts from ${landsDow ?? "next week"}: today's games have started`
            : null,
      blocked,
      delta: pinnedDelta,
      // Made now, it sits in today's column (or one of its own when today isn't on the board).
      day: swapFrom ?? todayDay ?? NOW_DAY,
    };
  }, [pinned, swapFa, source, roster, swapOut, paired, nameOf, swapFrom, pendingPickups, rawToday, laneHolders, protectedIds, data.demo, pickupDayLabel, timings, todayIndex, addFrom, pinnedDelta, todayDay]);

  const [swapError, setSwapError] = useState<string | null>(null);
  /**
   * Make (or schedule) the add / drop, pinned to `today` (today's board as ESPN
   * holds it now), with the staged drop it rides on, if any. "ok" takes it off
   * the tray; "stale" (the board moved on ESPN, so the preview no longer
   * applies) lets it go, giving back a drop it took over.
   */
  const sendSwap = useCallback(
    async (today: LineupState | null): Promise<"ok" | "stale" | "refused"> => {
      if (!pinned || !today) return "refused";
      const drop = pinned.replaces !== NO_DROP ? pinned.replaces : paired;
      let outcome: "ok" | "stale" | "refused";
      if (pinned.from != null) outcome = swapFa ? await data.schedulePickup(swapFa, drop, pinned.from) : "refused";
      else {
        const r = await data.transact(pinned.faId, drop, today);
        outcome = r.status;
        setSwapError(r.status === "refused" ? r.message : null);
      }
      if (outcome === "ok") {
        setPinned(null);
        if (paired != null) setDrops((prev) => prev.filter((x) => x !== paired));
      } else if (outcome === "stale") pin(null);
      return outcome;
    },
    [pinned, paired, data, swapFa, pin]
  );
  // A different add / drop starts without the last one's error.
  const swapKey = pinned ? `${pinned.faId}:${pinned.replaces}:${pinned.from}` : null;
  const { clearTransactError, clearScheduleError } = data;
  useEffect(() => {
    clearTransactError();
    clearScheduleError();
    setSwapError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey]);

  // ---- the tray: everything staged, by day, confirmed and sent from there ----
  const [sendingDay, setSendingDay] = useState<number | null>(null);
  // A held day is done once ESPN has its lineup and no day before it waits to be sent.
  const firstPendingDay = pending[0]?.day ?? Infinity;
  useEffect(() => {
    if (sendingDay != null || held.size === 0) return;
    const done = [...held].filter((d) => d < firstPendingDay && Object.keys(staging[d] ?? NO_STAGING).length === 0);
    if (done.length === 0) return;
    setHeld((prev) => new Set([...prev].filter((d) => !done.includes(d))));
    setStagedByDay((prev) => {
      const out = { ...prev };
      for (const d of done) delete out[d];
      return out;
    });
  }, [sendingDay, held, firstPendingDay, staging]);
  // Sends that have run to their end, each leaving the tray as it now stands, and whether the
  // last one made every write it set out to make.
  const [sent, setSent] = useState({ n: 0, clean: false });
  const [trayHeight, setTrayHeight] = useState(0);
  const [dayErrors, setDayErrors] = useState<Record<number, string>>({});
  // The column drops made now sit in: today's, or one of their own when today isn't on the board.
  const nowColumn = todayDay ?? NOW_DAY;
  const dropDay = useCallback((day: number) => {
    setStagedByDay((prev) => {
      const out = { ...prev };
      delete out[day];
      return out;
    });
    setHeld((prev) => (prev.has(day) ? new Set([...prev].filter((d) => d !== day)) : prev));
  }, []);
  /**
   * Write the chosen days' lineups, earliest first; stop at the first one ESPN refuses
   * (`sendLineupDays`). After a roster change made now the boards on screen are behind
   * the roster: every day is read again before its write. While drops are still staged
   * (`waiting`), a day whose moves don't fit the roster with them on it waits for them.
   * Resolves with whether every chosen day was written: none refused, none left waiting.
   */
  const sendDays = useCallback(
    async (chosen: number[], rosterChanged: boolean, waiting: readonly number[]): Promise<boolean> => {
      const order = pending.filter((p) => chosen.includes(p.day));
      if (order.length === 0) return true;
      setDayErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([d]) => !chosen.includes(Number(d)))));
      const snapshot = { ...stagedByDay };
      const fresh = new Map<number, LineupState | null>();
      if (rosterChanged) {
        await Promise.all(order.map(async (p) => fresh.set(p.day, await lineup.refresh(p.day).catch(() => null))));
      }
      // Each write is pinned to the lineup ESPN holds: read again, or as read before any drop.
      const boardOf = (day: number) => fresh.get(day) ?? rawBoards[day];
      const onHold = waiting.length
        ? order.filter((p) => {
            const b = boardOf(p.day);
            return !!b && validateStaged(b, normalize(b, snapshot[p.day] ?? NO_STAGING)).length > 0;
          })
        : [];
      if (onHold.length) {
        const who = waiting.map((id) => shortName(nameOf(id)));
        const note = who.length === 1 ? `Waits on ${who[0]}'s drop` : `Waits on the drops of ${who.join(" and ")}`;
        setDayErrors((prev) => ({ ...prev, ...Object.fromEntries(onHold.map((p) => [p.day, note])) }));
      }
      const go = order.filter((p) => !onHold.includes(p));
      if (go.length === 0) return false;
      const wrote = new Set<number>();
      const { done, failed } = await sendLineupDays(go, {
        board: boardOf,
        moves: (day, b) => diff(b, normalize(b, snapshot[day] ?? NO_STAGING)),
        apply: async (day, b, moves) => {
          const sent = await lineup.apply(day, b, moves);
          wrote.add(day);
          return sent;
        },
        refresh: lineup.refresh,
        settle: lineup.settle,
        onSending: setSendingDay,
        // A held day ESPN already had as planned keeps its plan: a day before it still to be sent
        // would carry over it. It lets go once nothing before it waits (the effect above).
        onDone: (day) => {
          if (held.has(day) && !wrote.has(day)) return;
          dropDay(day);
        },
      });
      const sent = done.map((p) => p.label);
      if (failed) {
        const e = toApiError(failed.error);
        const reasons = e.code === ROSTER_MOVE_INVALID ? ((e.data as { errors?: MoveError[] } | null)?.errors ?? []) : [];
        setDayErrors((prev) => ({ ...prev, [failed.step.day]: reasons[0]?.message ?? userMessage(failed.error) }));
        if (sent.length) toast.success(`Lineup updated for ${sent.join(", ")}; ${failed.step.label} was refused`);
        return false;
      }
      if (sent.length === 0) return onHold.length === 0;
      if (data.demo) toast.success(`Lineup updated (demo): ${sent.join(", ")}`);
      else toast.success(`Lineup updated on ESPN for ${sent.join(", ")}`);
      return onHold.length === 0;
    },
    [pending, stagedByDay, rawBoards, lineup, data.demo, dropDay, nameOf, held]
  );
  /**
   * Send the confirmed days. Today's drops go first, one ESPN call each, then the
   * add / drop (with the drop it rides on), then the lineups in day order. Each
   * call after a roster change is pinned to today's board read again: a drop
   * moves the roster version the next request must match. A refused drop holds
   * back only what needs it: the add riding on it (sent together, they fail
   * together) and a day whose moves need his spot. A refused add / drop stops
   * the send, as a refused day does: the lineups confirmed with it stay in the
   * tray, with its error, for a retry. The tray stays locked from the first
   * write to the last, so nothing is sent twice or discarded under a send.
   */
  const sendAll = useCallback(
    async (chosen: number[]) => {
      const dropsFirst = chosen.includes(nowColumn) ? loneDrops : [];
      const first = swap && !swap.blocked && chosen.includes(swap.day) ? swap : null;
      setSendingDay(dropsFirst.length ? nowColumn : first ? first.day : chosen[0] ?? null);
      // Whether every write this send set out to make was made (what follows a send reads it).
      let clean = false;
      try {
        let made = true;
        let today = rawToday;
        let moved = false;
        const readToday = async () => {
          if (moved && todayDay != null) today = (await lineup.refresh(todayDay).catch(() => null)) ?? today;
          moved = false;
        };
        let rosterChanged = false;
        let waiting = drops;
        if (dropsFirst.length) {
          const dropped: number[] = [];
          const errors: Record<number, string> = {};
          for (const id of dropsFirst) {
            await readToday();
            if (!today) break;
            const r = await data.transact(null, id, today);
            if (r.status === "ok") dropped.push(id);
            else errors[id] = r.status === "stale" ? "Your roster changed on ESPN: check it, then send again." : r.message;
            moved = r.status !== "refused";
          }
          rosterChanged = dropped.length > 0;
          waiting = waiting.filter((id) => !dropped.includes(id));
          setDrops((prev) => prev.filter((id) => !dropped.includes(id)));
          setDropErrors(errors);
          if (dropped.length < dropsFirst.length) made = false;
        }
        if (first) {
          setSendingDay(first.day);
          await readToday();
          const outcome = await sendSwap(today);
          if (outcome === "refused") return;
          // Stale: the pickup is out of the tray and nothing was made
          if (outcome !== "ok") made = false;
          if (first.from == null) rosterChanged = true;
          // Only an add / drop that counts today frees the spot today. Scheduled (or made after
          // today's first tip) the drop lands with the add on its day, and he stays on today's
          // roster until then, so a day whose moves need his spot before then still waits.
          if (outcome === "ok" && first.from == null && addFrom == null && paired != null) {
            waiting = waiting.filter((id) => id !== paired);
          }
        }
        const days = await sendDays(chosen, rosterChanged, waiting);
        clean = made && days;
      } finally {
        setSendingDay(null);
        const ended = clean;
        setSent((s) => ({ n: s.n + 1, clean: ended }));
      }
    },
    [rawToday, todayDay, lineup, drops, nowColumn, loneDrops, data, swap, sendSwap, paired, addFrom, sendDays]
  );
  // The move brought from Home is sent and nothing waits in the tray: back to Home, unless more
  // was done here. A send that left something behind (a refused day) keeps the desk for the retry,
  // and one that emptied the tray without making the move (a pickup whose roster had moved on
  // ESPN) keeps it too: the user is told to check the board, and it is here.
  const trayEmpty = !anyStaging && !pinned;
  const sendsSeen = useRef(0);
  useEffect(() => {
    if (sent.n === sendsSeen.current) return;
    sendsSeen.current = sent.n;
    const next = afterSend(trip, sent, trayEmpty);
    if (next === "wait") return;
    setTrip(null);
    if (next === "home") router.push(data.demo ? `${HOME_DESK}?demo` : HOME_DESK);
  }, [sent, trip, trayEmpty, router, data.demo]);
  const trayDays = useMemo<TrayDay[]>(() => {
    const columns = new Map<number, TrayDay>();
    const column = (day: number): TrayDay => {
      const d = source?.days[day];
      return (
        columns.get(day) ?? {
          day,
          dow: d?.dow ?? "Now",
          date: d ? monthDay(d.date) : "",
          moves: [],
          drops: [],
          swap: null,
          delta: 0,
          problems: [],
          error: null,
        }
      );
    };
    for (const p of pending) {
      const d = source?.days[p.day];
      const names = new Map((boards[p.day]?.players ?? []).map((x) => [x.player_id, x.name]));
      columns.set(p.day, {
        day: p.day,
        dow: d?.dow ?? p.label,
        date: d ? monthDay(d.date) : "",
        moves: p.moves.map((m) => ({
          playerId: m.player_id,
          name: names.get(m.player_id) ?? `#${m.player_id}`,
          from: m.from_slot_id,
          to: m.to_slot_id,
          role: moveRole(m),
        })),
        drops: [],
        swap: null,
        // What this day's own moves add: the week with them, less the week without.
        delta: gridNoPreview ? gridNoPreview.projected.you - weekWith(p.day, NO_STAGING, true) : 0,
        problems: p.problems.map((e) => e.message),
        error: dayErrors[p.day] ?? null,
      });
    }
    if (loneDrops.length) {
      const col = column(nowColumn);
      const failed = loneDrops.map((id) => dropErrors[id]).find(Boolean) ?? null;
      columns.set(nowColumn, {
        ...col,
        drops: loneDrops.map((id) => ({ id, name: nameOf(id) })),
        dropsTiming: addFrom != null ? `Made now, counts from ${source?.days[addFrom]?.dow ?? "next week"}: today's games have started` : null,
        delta: col.delta + loneDropsDelta,
        // A drop that can't be made now (his game started since, a lane took his spot) keeps the column back.
        problems: [...col.problems, ...loneDrops.map(dropReason).filter((r): r is string => r != null)],
        // Why a drop failed says more than the days waiting on it.
        error: failed ?? col.error,
      });
    }
    if (swap) {
      const col = column(swap.day);
      const { blocked, delta, day: _day, ...rest } = swap;
      columns.set(swap.day, {
        ...col,
        swap: rest,
        delta: col.delta + delta,
        problems: blocked ? [...col.problems, blocked] : col.problems,
        error: col.error ?? (swap.from != null ? data.scheduleError : swapError),
      });
    }
    return [...columns.values()].sort((a, b) => a.day - b.day);
  }, [pending, source, boards, gridNoPreview, weekWith, dayErrors, loneDrops, nowColumn, dropErrors, nameOf, loneDropsDelta, dropReason, addFrom, swap, data.scheduleError, swapError]);

  // Hovering a pending pickup previews it (the pool has to know him first).
  const previewPickup = useCallback(
    (id: number | null) => {
      const p = id != null ? pendingPickups.find((x) => x.id === id) : null;
      const day = p ? pickupDay(p.nba_date) : null;
      if (!p || !day) {
        setHover(null);
        return;
      }
      requestPool();
      if (!faById.has(p.add.player_id)) return;
      setHover({ faId: p.add.player_id, replaces: p.drop?.player_id ?? NO_DROP, from: day.index, pickup: p.id });
    },
    [pendingPickups, pickupDay, requestPool, faById]
  );

  // ---- stream lanes: set one up on a spot, run each open one from its row ----
  const lastDow = source ? source.days[source.days.length - 1]?.dow ?? null : null;
  /** Why this player's spot can't be streamed, or null when it can. */
  const streamable = useCallback(
    (playerId: number): string | null => {
      if (!data.demo && !rawToday) return "Stream lanes need an ESPN team.";
      if (drops.includes(playerId)) return "He's staged to drop.";
      if (protectedIds.has(playerId)) return "He's protected, and a lane would drop him: unprotect him to stream his spot.";
      const room = laneRoomRefusal(openLanes, playerId);
      if (room) return room;
      if (boardById.get(playerId)?.lineup_slot_id === IR_SLOT_ID) return "A player on IR holds no spot to stream.";
      return null;
    },
    [data.demo, rawToday, drops, protectedIds, openLanes, boardById]
  );
  const { updateLane, clearLaneError } = data;
  const laneModels: LaneRowModel[] = useMemo(() => {
    if (!source) return [];
    const label = (date: string) => source.days.find((d) => d.date === date)?.dow ?? monthDay(date);
    return openLanes.flatMap((lane) => {
      const cells = laneCellsById.get(lane.id);
      if (!cells) return [];
      const proj = lane.projection;
      let summary: string;
      if (lane.status === "paused") summary = `paused: ${laneReason(lane.reason) ?? "paused"}`;
      else if (proj) {
        // Lanes planned together share the adds left.
        const others = (proj.lanes ?? 1) - 1;
        const shared = others > 0 ? `, shared with ${others} other lane${others === 1 ? "" : "s"}` : "";
        const adds = `${proj.adds} add${proj.adds === 1 ? "" : "s"} planned${proj.adds_left != null ? ` of ${proj.adds_left} left${shared}` : ""}`;
        // One zone label for the line, on its last clock.
        const next = lane.next_decision_at ? ` · next decision ${whenTime(lane.next_decision_at, undefined, { tz, label: true })}` : "";
        summary = `${signed(proj.gain)} projected · ${adds} · as of ${whenTime(proj.as_of, undefined, { tz, label: !next })}${next} · re-planned before each day`;
      } else summary = "waiting for its first decision";
      return [
        {
          lane,
          cells,
          summary,
          history: [...lane.events].sort((a, b) => b.id - a.id).map((e) => eventLine(e, label)),
          busy: data.laneBusy,
          container: root,
          onPreview: (on: boolean) => {
            if (on) requestPool();
            setLaneHover((cur) => (on ? lane.id : cur === lane.id ? null : cur));
          },
          onPause: () => updateLane(lane.id, { status: "paused" }),
          onResume: () => updateLane(lane.id, { status: "active" }),
          onNotify: (mode: LaneNotify) => updateLane(lane.id, { notify: mode }),
          onStop: () => setConfirm({ stopLane: lane.id }),
          playerDoor,
        },
      ];
    });
  }, [openLanes, source, laneCellsById, data.laneBusy, root, requestPool, updateLane, tz, playerDoor]);
  const stoppingLane = confirm ? openLanes.find((l) => l.id === confirm.stopLane) ?? null : null;
  // A poll can end the lane under its dialog, which closes without onOpenChange: let go of the
  // confirmation so the desk keys work again.
  useEffect(() => {
    if (confirm && !stoppingLane) setConfirm(null);
  }, [confirm, stoppingLane]);
  const closeLaneSheet = useCallback(() => {
    setLaneFor(null);
    clearLaneError();
  }, [clearLaneError]);

  // Open stats follow the cursor to the player under it (the arrows walk the roster).
  const playerAt = useLatestCallback((c: Cursor): number | null => {
    if (!grid) return null;
    if (view === "daily") {
      const { slots, seats } = grid.lineups;
      return seats[c.col]?.[slots.findIndex((d) => d.key === c.key)]?.player.id ?? null;
    }
    if (view === "players") return grid.rows.find((r) => r.key === c.key)?.player?.id ?? null;
    return null;
  });
  useEffect(() => {
    if (!cursor) return;
    const id = playerAt(cursor);
    if (id != null) setStats((cur) => (cur && cur.id !== id ? { id } : cur));
  }, [cursor, playerAt]);

  // ---- keyboard ----
  useEffect(() => {
    if (!grid || hidden) return;
    const onKey = (e: KeyboardEvent) => {
      // A drawer leaves the focus where it was (Menus' Shell), so its Escape can arrive here instead.
      if (menu && phoneDaily && !confirm && !laneFor && e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (menu || confirm || laneFor || e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Keys typed in a field or a menu belong to it (a menu's Enter also reaches
      // window after the menu has closed and this listener has re-subscribed).
      const target = e.target as HTMLElement | null;
      if (keyStaysIn(target, e.key)) return;
      if ((e.key === "Enter" || e.key === " ") && target?.closest("button, a")) return;
      if (past && PAST_BLOCKED.has(e.key)) return;

      // Keys that work the same in both views.
      switch (e.key) {
        case "a":
          autoslot();
          return;
        case "A":
          autoslotWeek();
          return;
        case "l":
          toggleMode();
          return;
        case "v":
          toggleView();
          return;
        case "p":
          toggleMarket();
          return;
        case "h":
          setHeat((h) => !h);
          return;
        case "t":
          toggleTheme();
          return;
        case "d":
        case "e": {
          const tick = e.key === "d" ? "moves" : "edge";
          if (tick === "moves" && !data.actions) return;
          setTapeBox((b) => (b?.tick === tick && b.how !== "hover" ? null : { tick, how: "keyboard" }));
          return;
        }
        case "Escape":
          // A staged add / drop is the tray's to take back, like a staged lineup move.
          // Then open stats (they follow the cursor, so they close before it clears).
          if (tapeBox) setTapeBox(null);
          else if (stats) setStats(null);
          else setCursor(null);
          return;
      }

      if (view === "matchup") {
        // One day at a time: the arrows and [ ] step it, shared with the daily view's expanded day.
        // They walk the day picker as it reads, so before the first day is the week so far (W turns to
        // it from any day) and on from the week is the first day.
        const lastDay = grid.days.length - 1;
        const at = focusDay ?? defaultFocus;
        const inWeek = matchupScope === "week";
        if (e.key === "w") {
          e.preventDefault();
          setMatchupScope((x) => (x === "day" ? "week" : "day"));
        } else if (e.key === "[" || e.key === "ArrowLeft") {
          e.preventDefault();
          if (inWeek) return;
          if (at <= 0) setMatchupScope("week");
          else setFocusPick(at - 1);
        } else if (e.key === "]" || e.key === "ArrowRight") {
          e.preventDefault();
          if (inWeek) {
            setFocusPick(0);
            setMatchupScope("day");
          } else setFocusPick(Math.min(lastDay, at + 1));
        } else if (e.key === "i") {
          // No cursor here: I only closes them (a name opens a player's).
          setStats(null);
        }
        return;
      }

      if (view === "daily") {
        // The cursor is a lineup spot (row) on a day (column); [ and ] move the expanded day.
        const { slots, seats } = grid.lineups;
        const lastDay = grid.days.length - 1;
        const at = cursor ? Math.max(0, slots.findIndex((d) => d.key === cursor.key)) : -1;
        const day = cursor?.col ?? focusDay ?? defaultFocus;
        const go = (r: number, c: number) => {
          const def = slots[Math.min(slots.length - 1, Math.max(0, r))];
          if (!def) return;
          const col = Math.min(lastDay, Math.max(0, c));
          setCursor({ key: def.key, col });
          // The expanded day follows the cursor, unless every day is collapsed.
          if (focusDay != null) setFocusPick(col);
        };
        const seatHere = () => (cursor ? seats[cursor.col]?.[slots.findIndex((d) => d.key === cursor.key)] ?? null : null);
        const seatEl = () =>
          cursor ? root?.querySelector<HTMLElement>(`[data-slotkey="${cursor.key}"] [data-day="${cursor.col}"]`) ?? null : null;
        switch (e.key) {
          case "ArrowDown":
            e.preventDefault();
            go(at < 0 ? 0 : at + 1, day);
            return;
          case "ArrowUp":
            e.preventDefault();
            go(at < 0 ? 0 : at - 1, day);
            return;
          case "ArrowRight":
            e.preventDefault();
            go(Math.max(0, at), at < 0 ? day : day + 1);
            return;
          case "ArrowLeft":
            e.preventDefault();
            go(Math.max(0, at), day - 1);
            return;
          case "[":
            setFocusPick(Math.max(0, (focusDay ?? defaultFocus) - 1));
            return;
          case "]":
            setFocusPick(Math.min(lastDay, (focusDay ?? defaultFocus) + 1));
            return;
          case "Enter":
          case "m": {
            const seat = seatHere();
            // A player staged to drop opens his menu too: it takes the drop back.
            if (!seat || seat.incoming || (seat.outgoing && !seat.dropped) || !cursor) return;
            e.preventDefault();
            openMove(`player-${seat.player.id}`, seatEl(), cursor.col);
            return;
          }
          case "x": {
            const seat = seatHere();
            if (seat && !seat.incoming && (!seat.outgoing || seat.dropped)) toggleDrop(seat.player.id);
            return;
          }
          case "k": {
            const seat = seatHere();
            if (seat && !seat.incoming) toggleProtect(seat.player.id);
            return;
          }
          case "i": {
            const seat = seatHere();
            if (seat) toggleStats(seat.player.id);
            else setStats(null);
            return;
          }
          case "r": {
            const seat = seatHere();
            if (seat && !seat.incoming && !seat.outgoing && cursor) openReplace(`player-${seat.player.id}`, seatEl(), cursor.col);
            return;
          }
          case "s": {
            const seat = seatHere();
            if (seat && !seat.incoming && !seat.outgoing && streamable(seat.player.id) === null) {
              setLaneFor({ id: seat.player.id, name: seat.player.name });
            }
            return;
          }
        }
        return;
      }

      const rows = grid.rows;
      const lastCol = grid.days.length + 1;
      const at = cursor ? Math.max(0, rows.findIndex((r) => r.key === cursor.key)) : -1;
      const col = cursor?.col ?? 0;
      const go = (r: number, c: number) => {
        const row = rows[Math.min(rows.length - 1, Math.max(0, r))];
        if (row) setCursor({ key: row.key, col: Math.min(lastCol, Math.max(0, c)) });
      };
      const stepDay = (dir: number) => {
        const i = viewableList.indexOf(viewDay) + dir;
        if (i >= 0 && i < viewableList.length) setViewDay(viewableList[i]);
      };
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          go(at < 0 ? 0 : at + 1, col);
          return;
        case "ArrowUp":
          e.preventDefault();
          go(at < 0 ? 0 : at - 1, col);
          return;
        case "ArrowRight":
          e.preventDefault();
          go(Math.max(0, at), at < 0 ? 0 : col + 1);
          return;
        case "ArrowLeft":
          e.preventDefault();
          go(Math.max(0, at), col - 1);
          return;
        case "Enter":
          if (!cursor) return;
          e.preventDefault();
          if (cursor.col === 0) openMove(cursor.key);
          else if (cursor.col <= grid.days.length && viewable.has(cursor.col - 1)) setViewDay(cursor.col - 1);
          return;
        case "m":
          if (cursor) openMove(cursor.key);
          return;
        case "r":
          if (cursor) openReplace(cursor.key);
          return;
        case "i": {
          const row = cursor ? rows.find((r) => r.key === cursor.key) : null;
          if (row?.player) toggleStats(row.player.id);
          else setStats(null);
          return;
        }
        case "x": {
          const row = cursor ? rows.find((r) => r.key === cursor.key) : null;
          if (row?.player && row.kind === "player" && (!row.outgoing || row.dropped)) toggleDrop(row.player.id);
          return;
        }
        case "k": {
          const row = cursor ? rows.find((r) => r.key === cursor.key) : null;
          if (row?.player && row.kind === "player") toggleProtect(row.player.id);
          return;
        }
        case "[":
          stepDay(-1);
          return;
        case "]":
          stepDay(1);
          return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [grid, menu, phoneDaily, closeMenu, confirm, cursor, viewable, viewableList, viewDay, view, matchupScope, focusDay, defaultFocus, root, openMove, openReplace, autoslot, autoslotWeek, toggleTheme, toggleMode, toggleView, toggleMarket, streamable, toggleDrop, toggleProtect, toggleStats, stats, laneFor, tapeBox, data.actions, hidden, past]);

  // ---- render ----
  const liveMine = grid && todayIndex != null ? grid.rows.filter((r) => r.player && r.cells[todayIndex]?.state === "live").length : 0;
  const tonight = useMemo(() => {
    if (!grid || todayIndex == null) return { live: 0, toTip: 0, nextTip: null, date: null };
    const cells = grid.rows.filter((r) => r.player && r.kind !== "incoming").map((r) => r.cells[todayIndex]);
    const tips = cells.filter((c) => c.state === "upcoming" && c.counts && c.note).map((c) => c.note!).sort();
    return {
      live: cells.filter((c) => c.state === "live" && c.counts).length,
      toTip: cells.filter((c) => c.state === "upcoming" && c.counts).length,
      nextTip: tips[0] ?? null,
      date: grid.days[todayIndex]?.date ?? null,
    };
  }, [grid, todayIndex]);
  // The matchup's adds, as Dime reads them: ESPN's count off the board, the pickups waiting, and
  // the tray's add on the day it counts from (made after the last day's first tip: the next matchup's).
  const adds = useMemo(() => {
    const acq = rawBoard?.acquisitions;
    if (!acq) return null;
    const lands = swapFrom ?? addFrom;
    const stagedOn = !swap ? [] : [lands != null ? source?.days[lands]?.date ?? null : rawToday?.nba_date ?? null];
    return matchupAdds(acq, pendingPickups.map((p) => p.nba_date), stagedOn);
  }, [rawBoard, rawToday, swap, swapFrom, addFrom, source, pendingPickups]);

  const toolbarNote = past
    ? view === "matchup"
      ? matchupScope === "week"
        ? "The week: each side's players by the points that counted · bench points apart"
        : "Spot against spot, as the lineups stood · the leader is underlined"
      : "Each day as its lineup stood · bench and IR points didn't count"
    : view === "matchup"
      ? matchupScope === "week"
        ? "The week so far: each side's players by the points that counted · bench points apart"
        : todayIndex != null && (focusDay ?? defaultFocus) === todayIndex
        ? "Live box scores, refreshed every 15 s while games are on · the spot's leader is underlined"
        : "Spot against spot · the leader is underlined"
      : view === "daily"
      ? mode === "best"
        ? "Each day shows its best lineup for that day's games"
        : "Each day as set on ESPN · an edit carries into later days until a day has its own"
      : mode === "best"
        ? viewDay !== todayIndex
          ? "Planned: the best lineup for that day's games"
          : "Later days show the best lineup for their games"
        : "Each day as set on ESPN";

  // A player's menu: beside his spot, or (a phone's daily lineups) a drawer under his row. From his
  // moves, Replace opens the free agents in the same place, and Back returns to his moves.
  // Dime's pin on the menu's player that day: the menu offers to take it off (the grid shows it by his name).
  const menuDate = menu && grid ? grid.days[menu.day]?.date ?? null : null;
  const menuPin =
    menuPlayer && menuDate
      ? data.holds.find(
          (h) => h.kind === "pin" && h.player.espn_id === menuPlayer.id && h.starts_on <= menuDate && menuDate <= h.ends_on
        ) ?? null
      : null;
  const playerMenu =
    menu?.type === "move" && menuPlayer && moveInfo ? (
      <MoveMenu
        anchor={menu.anchor}
        inline={phoneDaily}
        container={root}
        onClose={closeMenu}
        player={menuPlayer}
        currentSlot={`${dayLabel(moveInfo.day)} · ${menuRow?.slot ?? ""}`}
        targets={moveInfo.targets}
        blocked={moveInfo.blocked}
        scheduleFor={(() => {
          const from = replaceFrom(menu.day);
          return from != null ? source?.days[from]?.dow ?? null : null;
        })()}
        drop={
          dropInfo
            ? {
                name: shortName(menuPlayer.name),
                delta: dropInfo.delta,
                note: dropInfo.note,
                staged: dropInfo.dropped,
                onToggle: () => {
                  toggleDrop(menuPlayer.id);
                  closeMenu();
                },
              }
            : null
        }
        onStream={
          streamable(menuPlayer.id) === null
            ? () => {
                const who = { id: menuPlayer.id, name: menuPlayer.name };
                closeMenu();
                setLaneFor(who);
              }
            : undefined
        }
        streamThrough={lastDow}
        streamNote={streamable(menuPlayer.id)}
        protect={
          canProtect
            ? {
                on: protectedIds.has(menuPlayer.id),
                busy: data.protecting != null,
                onToggle: () => {
                  toggleProtect(menuPlayer.id);
                  closeMenu();
                },
              }
            : null
        }
        pin={
          menuPin
            ? {
                busy: data.clearingHold != null,
                onClear: () => {
                  data.clearHold(menuPin.hold_id);
                  closeMenu();
                },
              }
            : null
        }
        onPick={(slot) => {
          stageOneOn(moveInfo.day, menuPlayer.id, slot);
          closeMenu();
        }}
        onStats={() => {
          setStats({ id: menuPlayer.id });
          closeMenu();
        }}
        onReplace={() => {
          const key = menu.rowKey;
          const anchor = menu.anchor;
          const day = menu.day;
          closeMenu();
          openReplace(key, anchor, day);
        }}
      />
    ) : menu?.type === "replace" && menuPlayer && source ? (
      <ReplaceMenu
        anchor={menu.anchor}
        inline={phoneDaily}
        onBack={
          phoneDaily
            ? () => {
                setHover(null);
                setMenu((m) => (m ? { ...m, type: "move", from: null } : m));
              }
            : undefined
        }
        container={root}
        onClose={closeMenu}
        player={menuPlayer}
        days={source.days}
        options={replaceOptions}
        loading={data.streamersLoading}
        highlighted={hover?.faId ?? null}
        from={menu.from}
        addFrom={addFrom}
        onHighlight={(id) => setHover(id != null ? { faId: id, replaces: menuPlayer.id, from: menu.from } : null)}
        onPick={(fa) => {
          pin({ faId: fa.player_id, replaces: menuPlayer.id, from: menu.from });
          closeMenu();
        }}
      />
    ) : null;

  // The market: a pane at the work area's edge, or (a phone's daily lineups) a drawer under its own row.
  const marketPane =
    marketOpen && grid && source ? (
      <MarketPane
        inline={phoneDaily}
        days={grid.days}
        todayIndex={todayIndex}
        open={marketOpenSpots}
        addFrom={addFrom}
        lineupMode={mode}
        mode={marketMode}
        onMode={setMarketMode}
        day={marketDay}
        // A phone's pager moves with it, so a drawer left on the old day closes (showDay).
        onDay={phoneDaily ? showDay : (d) => setFocusPick(d)}
        pool={data.streamers}
        poolLoading={data.streamersLoading}
        daily={data.daily}
        dailyLoading={data.dailyLoading}
        breakouts={data.breakouts}
        breakoutsLoading={data.breakoutsLoading}
        evaluate={evaluate}
        drops={marketDrops}
        allDrops={marketAllDrops}
        heldDrops={heldDrops}
        room={marketRoom}
        nameOf={nameOf}
        avgOf={avgOf}
        seasonOf={seasonOf}
        pinned={pinned}
        pinnedBlocked={swap?.blocked ?? null}
        scheduled={scheduledFa}
        // A pick keeps its day while it stays on the same free agent; a new one is made now.
        onHover={(pick: MarketPick | null) => setHover(pick ? { ...pick, from: pinned?.faId === pick.faId ? pinned.from : null } : null)}
        onPin={(pick: MarketPick | null) => {
          setHover(null);
          pin(pick ? { ...pick, from: pinned?.faId === pick.faId ? pinned.from : null } : null);
        }}
        onClose={closeMarket}
        statsId={stats?.id ?? null}
        statsFollow={statsView?.kind === "fa"}
        onStats={(fa) => setStats(fa ? { id: fa.player_id, fa } : null)}
      />
    ) : null;

  let body: React.ReactNode;
  if (data.status === "signed-out") {
    body = (
      <EmptyState
        title="Sign in to see your week"
        body="The week grid reads your team's matchup, roster and schedule."
        action={<Link href="/account" className={`${dk.btn} ${dk.btnPrimary}`} style={{ textDecoration: "none" }}>Sign in</Link>}
      />
    );
  } else if (data.status === "no-team") {
    body = (
      <EmptyState
        title="Add a team to see its week"
        body="Add an ESPN or Yahoo team and its matchup week shows up here."
        action={
          data.addTeam ? (
            <button type="button" className={`${dk.btn} ${dk.btnPrimary}`} onClick={data.addTeam}>
              Add a team
            </button>
          ) : (
            <Link href="/account?add" className={`${dk.btn} ${dk.btnPrimary}`} style={{ textDecoration: "none" }}>
              Add a team
            </Link>
          )
        }
      />
    );
  } else if (data.status === "loading") {
    body = <LoadingGrid />;
  } else if (data.status === "error") {
    body = (
      <EmptyState
        title="Couldn't load this week"
        body={data.message ?? "Something went wrong reading the matchup."}
        action={<button type="button" className={dk.btn} onClick={data.refetch}>Try again</button>}
      />
    );
  } else if (data.status === "empty" || !grid || !source) {
    body = (
      <EmptyState
        title="No matchup week yet"
        body="Your league's first matchup period hasn't been scheduled. The grid fills in once it is."
      />
    );
  } else {
    const edge = race ? (
      <EdgeTick
        race={race}
        format={source.format === "categories" && source.categories?.length ? "categories" : "points"}
        categories={source.categories ?? []}
        columns={raceColumns}
        days={grid.days}
        youName={source.you.name}
        oppName={source.opp.name}
        lineupNote={past ? "lineups as they stood" : mode === "best" ? "best lineups" : "lineups as set"}
        open={edgeTick.open}
        onOpen={edgeTick.onOpen}
        container={root}
      />
    ) : null;
    const tape = past ? (
      <PastTape grid={grid} final={past.final} edge={edge} onBack={past.onBack} />
    ) : (
      <Tape
        grid={grid}
        stagedDelta={stagedDelta}
        stagedCount={moveCount}
        dropCount={drops.length}
        previewDelta={previewDelta}
        tonight={tonight}
        adds={adds}
        edge={edge}
        today={
          data.actions ? (
            <TodayStrip
              status={actionsData ? "ready" : data.actions.error ? "error" : "loading"}
              rows={todayRows}
              error={data.actions.error}
              hint={actionsStale ? "Your lineup changed since these were worked out: reading them again." : actionsData ? streamersHint(actionsData) : null}
              addsBlocked={!!actionsData?.adds_blocked}
              dayLabel={todayDay != null ? dayLabel(todayDay) : "Today"}
              date={actionsData?.nba_date ?? null}
              open={movesTick.open}
              onOpen={movesTick.onOpen}
              onButton={onTodayButton}
              onStageAll={stageAllCount >= 2 ? stageAllToday : null}
              stageAllCount={stageAllCount}
              onRetry={() => void data.actions?.refetch()}
              container={root}
              playerDoor={playerDoor}
            />
          ) : null
        }
      />
    );
    const toolbar = (
      <Toolbar
        days={grid.days}
        todayIndex={todayIndex}
        rail={
          view === "players"
            ? { day: viewDay, enabled: viewable, onDay: setViewDay }
            : view === "matchup"
              ? {
                  day: focusDay ?? defaultFocus,
                  enabled: null,
                  // Picking a day leaves the week's summary for that day's spots.
                  onDay: (d) => {
                    setFocusPick(d);
                    setMatchupScope("day");
                  },
                  week: { on: matchupScope === "week", onSelect: () => setMatchupScope("week") },
                }
              : null
        }
        canAutoslot={editableOn(autoslotDay)}
        autoslotLabel={dayLabel(autoslotDay)}
        canAutoslotWeek={canAutoslotWeek}
        autoslotWeekLabel={autoslotWeekLabel}
        onAutoslotWeek={autoslotWeek}
        mode={mode}
        onMode={toggleMode}
        bestGain={bestGain}
        autoslotting={autoslotting}
        onAutoslot={autoslot}
        heat={heat}
        onHeat={() => setHeat((h) => !h)}
        note={toolbarNote}
        view={view}
        onView={chooseView}
        market={marketOpen}
        onMarket={toggleMarket}
        // A phone's daily lineups open the market in place, above the day; its button joins the view switch.
        marketButton={!phoneDaily}
        phoneMarket={
          phoneDaily && !past
            ? {
                summary:
                  marketOpen || data.streamers.length
                    ? marketSummary({ mode: marketMode, pool: data.streamers, daily: data.daily, breakouts: data.breakouts, room: marketRoom })
                    : "free agents, ranked by what they add to your week",
              }
            : null
        }
        past={!!past}
      />
    );
    body = (
      <>
        {/* A phone's daily lineups take the score and the view switch into their own column, which scrolls them away. */}
        {phoneDaily ? null : tape}
        {phoneDaily ? null : toolbar}
        <div className={s.work}>
        {/* An open tray floats over the view's bottom; the view scrolls its last rows clear of it. */}
        <div
          className={s.workMain}
          data-tray-open={trayDays.length ? true : undefined}
          style={trayDays.length ? { ["--tray-h" as string]: `${trayHeight}px` } : undefined}
        >
        {view === "matchup" ? (
          <MatchupView
            grid={grid}
            heldGrid={gridUnstaged}
            source={source}
            day={focusDay ?? defaultFocus}
            todayIndex={todayIndex}
            onDay={(d) => setFocusPick(d)}
            scope={matchupScope}
            onScope={setMatchupScope}
            onPlayer={toggleStats}
            playerDoor={playerDoor}
          />
        ) : phoneDaily ? (
          <PhoneDays
            head={
              <>
                {tape}
                {toolbar}
              </>
            }
            grid={grid}
            todayIndex={todayIndex}
            boards={boards}
            day={focusDay ?? defaultFocus}
            onDay={showDay}
            heat={heat}
            onSeat={openSeat}
            pickups={pickupRows}
            onPreviewPickup={previewPickup}
            onCancelPickup={data.cancelPickup}
            cancelling={data.cancelling}
            lanes={laneModels}
            holds={data.holds}
            onClearHold={data.clearHold}
            clearingHold={data.clearingHold}
            protectedIds={protectedIds}
            playerDoor={playerDoor}
            drawer={
              menu && playerMenu && menuPlayer
                ? {
                    day: menu.day,
                    playerId: menuPlayer.id,
                    slotKey: menu.anchor.closest<HTMLElement>("[data-slotkey]")?.dataset.slotkey ?? null,
                    kind: menu.type,
                    node: playerMenu,
                  }
                : null
            }
            market={past ? null : { open: marketOpen, node: marketPane }}
            drag={seatDrag}
            onMoved={closeMenu}
          />
        ) : view === "daily" ? (
          <DailyGrid
            grid={grid}
            todayIndex={todayIndex}
            boards={boards}
            focusDay={focusDay}
            onFocusDay={onFocusDay}
            cursor={cursor}
            onCursor={setCursor}
            heat={heat}
            youName={source.you.name}
            oppName={source.opp.name}
            onSeat={openSeat}
            drag={seatDrag}
            pickups={pickupRows}
            onPreviewPickup={previewPickup}
            onCancelPickup={data.cancelPickup}
            cancelling={data.cancelling}
            lanes={laneModels}
            holds={data.holds}
            onClearHold={data.clearHold}
            clearingHold={data.clearingHold}
            protectedIds={protectedIds}
            playerDoor={playerDoor}
          />
        ) : (
          <WeekGrid
            grid={grid}
            todayIndex={todayIndex}
            viewable={viewable}
            boardById={boardById}
            cursor={cursor}
            onCursor={setCursor}
            heat={heat}
            youName={source.you.name}
            oppName={source.opp.name}
            onViewDay={setViewDay}
            onMove={openMove}
            onReplace={openReplace}
            drag={drag}
            mode={mode}
            onStats={toggleStats}
            protectedIds={protectedIds}
            readOnly={!!past}
          />
        )}
        {trayDays.length ? (
          <Tray
            days={trayDays}
            blocked={movesBlocked}
            sendingDay={sendingDay}
            onUnstage={(day, playerId) => {
              const b = boards[day];
              if (!b) return;
              // A held day's moves start from the lineup carried into it: one taken back leaves him there.
              if (held.has(day)) setStagedByDay((prev) => ({ ...prev, [day]: unstageHeld(b, beforeSend?.[day], staging[day], playerId) }));
              else setDay(day, unstagePure(b, staging[day], playerId));
            }}
            onUndrop={undrop}
            onDiscardDay={(day) => {
              dropDay(day);
              // Today's column holds the drops: they go with it (and the add riding on one stays, short a spot).
              if (day === nowColumn) {
                setDrops([]);
                setDropErrors({});
              }
              if (swap?.day === day) {
                if (day === nowColumn) setPinned(null);
                else pin(null);
              }
            }}
            onDiscardAll={() => {
              setStagedByDay({});
              setHeld(NO_DAYS);
              setPinned(null);
              setDrops([]);
              setDropErrors({});
            }}
            onTiming={(day) => pinned && pin({ ...pinned, from: day })}
            onCancelSwap={() => pin(null)}
            onSend={sendAll}
            onHeight={setTrayHeight}
            playerDoor={playerDoor}
          />
        ) : null}
        </div>
        {statsView ? (
          <PlayerStats
            key={statsView.player.id}
            player={statsView.player}
            kind={statsView.kind}
            days={grid.days}
            todayIndex={todayIndex}
            categories={source.format === "categories"}
            besideMarket={marketOpen}
            onClose={() => setStats(null)}
          />
        ) : null}
        {phoneDaily ? null : marketPane}
        </div>
      </>
    );
  }

  return (
    <div ref={setRoot} className={dk.desk} hidden={hidden} style={hidden ? { display: "none" } : undefined}>
      <Bar
        teams={data.teams}
        teamId={data.teamId}
        onTeam={data.selectTeam}
        onAdd={data.addTeam ?? undefined}
        notice={data.notice}
        autopilot={data.autopilot}
        week={
          source && source.days.length
            ? {
                period: source.period,
                start: source.days[0].date,
                end: source.days[source.days.length - 1].date,
                opp: source.opp.name || null,
                final: past?.final ?? null,
              }
            : null
        }
        weeks={data.weeks}
        liveGames={liveMine}
        demo={data.demo}
        onRefresh={data.refetch}
        container={root}
      />
      {body}
      <StatusLine
        watch={data.updatedFrom}
        demo={data.demo}
        past={!!past}
        terminal={!hidden}
        note={
          past
            ? source
              ? `Week ${source.period} is over · each day as its lineups stood · read-only`
              : null
            : trip?.staged && trip.alone && !trayEmpty
              ? "From Home · send this and you go back to your teams"
              : null
        }
      />

      {phoneDaily ? null : playerMenu}

      <LaneSheet
        player={laneFor}
        container={root}
        demo={data.demo}
        onClose={closeLaneSheet}
        load={() => data.planLane(laneFor!.id, firstOpenDay)}
        onStart={(notify, plan) => data.startLane(laneFor!.id, notify, plan)}
        starting={data.startingLane}
        error={data.laneError}
      />
      <ConfirmDialog
        open={!!stoppingLane}
        onOpenChange={(open) => !open && setConfirm(null)}
        container={root}
        title={stoppingLane ? `Stop streaming ${shortName(stoppingLane.holder.name)}'s spot?` : ""}
        body={
          data.demo
            ? "Demo: the lane stops here only."
            : "The lane stops deciding. The player holding the spot stays on your roster, and a pickup the lane scheduled that hasn't run yet is cancelled."
        }
        lines={
          stoppingLane?.projection
            ? [{ key: "gain", left: <span className={dk.sub}>Its projection for the rest of the matchup</span>, right: <span className={`${dk.chip} ${dk.pv}`}>{signed(stoppingLane.projection.gain)}</span> }]
            : []
        }
        confirmLabel="Stop the lane"
        busy={data.laneBusy}
        error={null}
        onConfirm={() => {
          if (!stoppingLane) return;
          void data.stopLane(stoppingLane.id).then((outcome) => outcome === "ok" && setConfirm(null));
        }}
      />
    </div>
  );
}

/**
 * ESPN's seat rule, as the lineup editor applies it: the bench takes anyone,
 * any other slot must be in the player's list, and IR needs an injured player.
 */
function canSit(player: LineupPlayer, slot: number): boolean {
  if (slot === BENCH_SLOT_ID) return true;
  if (!player.eligible_slot_ids.includes(slot)) return false;
  return slot !== IR_SLOT_ID || isInjured(player);
}

/** Today's fill may start a bench player who can't score today: no game, or out. */
function idleToday(p: LineupPlayer): boolean {
  return !p.has_game_today || isOutStatus(p.injury_status);
}

/** A previewed add: made now, or scheduled for `from` (the roster stands until then). */
function incomingFor(player: Incoming["player"], replaces: number, from: number | null | undefined): Incoming {
  return from != null ? { player, replaces, from } : { player, replaces };
}
