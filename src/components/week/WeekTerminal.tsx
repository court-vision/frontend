"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { userMessage } from "@cv/core/lib/api-error";
import { etInstant } from "@cv/core/lib/local-time";
import type { LineupState } from "@cv/core/types/lineup-editor";
import { sendBlock } from "@cv/core/lib/send-block";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type {
  GridCell,
  LineupMode,
  MoveTarget as Target,
  SourceOpponent,
  SourcePlayer,
  Staged,
  WeekAct,
  WeekDay,
  WeekDeskData,
  WeekMarketAsk,
} from "@cv/core/types/week-desk";
import { addCopy, addOf, madeNow, moveOnto, movesBySlot, movesOf, openGrid, rowOf, spotsOf, weekRoster, withTrade, type Pick } from "@cv/core/lib/week-desk";
import { nothingStaged, type DeskView } from "@cv/core/lib/week-desk-link";
import type { WeekKind } from "@cv/core/lib/season-weeks";
import { oneDayTarget } from "@cv/core/lib/market";
import { pickupViews } from "@cv/core/lib/pickups";
import { eventLine, laneReason } from "@cv/core/lib/lanes";
import type { LaneNotify } from "@cv/core/types/stream-lane";
import { LaneSheet } from "./LaneSheet";
import type { LaneRowModel } from "./LaneRow";
import { boardMismatch, rowButton, sortActions, streamersHint } from "@cv/core/lib/daily-actions";
import { AheadTape, Bar, EmptyState, LoadingGrid, PastTape, StatusLine, Tape, Toolbar, viewsFor, type WeekView } from "./Chrome";
import { MatchupView, type MatchupScope } from "./MatchupView";
import { MarketPane, marketSummary, type MarketMode } from "./Market";
import { ConfirmDialog } from "./ConfirmDialog";
import type { TrayDay } from "@cv/core/desks/week/tray";
import { Tray } from "./Tray";
import { TodayStrip, type TodayRow } from "./TodayStrip";
import { deskHref, HOME_DESK, WEEK_DESK } from "@cv/core/desks/desk/routes";
import { SignedOut } from "@/components/guest/SignedOut";
import { afterSend, arrivalOf, leavesTrip, type BroughtMove } from "@cv/core/lib/week-trip";
import { useWeekStage } from "@cv/core/stores/useWeekStage";
import { NOW_DAY, sendTray, type Made } from "@cv/core/desks/week/tray-send";
import { useWeekMarket } from "@cv/core/desks/week/useWeekDesk";
import { usePlayerLines } from "@/components/week/usePlayerLines";
import { useStatWindow } from "@cv/core/desks/week/useStatWindow";
import { EdgeTick } from "./EdgeTick";
import { PlayerStats } from "./PlayerStats";
import { opponentAsPlayer, type StatsKind } from "@cv/core/lib/player-stats";
import { tickOf, type TapeBox } from "./TickBox";
import { keyStaysIn } from "./tape-box";
import { MoveMenu, ReplaceMenu, type MoveTarget, type ReplaceOption } from "./Menus";
import { WeekGrid, type Cursor, type DragApi, type DropTarget } from "./WeekGrid";
import { DailyGrid, type SeatDragApi } from "./DailyGrid";
import { PhoneDays } from "./PhoneDays";
import type { TerminalData } from "./WeekPage";
import { monthDay, shortName, signed, whenTime } from "@cv/core/desks/week/format";
import { shellDays } from "@/lib/terminal";
import { onTerminalDrop, useTerminal, useTerminalPage, type PageContext } from "@/components/desk/useTerminal";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { usePhone } from "@/hooks/usePhone";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { sportOf, type Coverage } from "@cv/core/lib/sports";

const NO_BOARDS: Array<LineupState | null> = [];
const NO_AGENTS: StreamerPlayer[] = [];
/** The parts of the tray made in a send, while the week on screen still has them staged. */
const NOTHING_MADE: ReadonlySet<string> = new Set();
const madeKey = (m: Made) => ("day" in m ? `day:${m.day}` : "drop" in m ? `drop:${m.drop}` : "add");

/**
 * `day` is the day the menu acts on (a column in the daily view, the selected
 * day in the player view). A replace menu on a later day of the daily view
 * schedules the pickup for that day (`from`).
 */
type Menu = { type: "move" | "replace"; rowKey: string; anchor: HTMLElement; day: number; from: number | null };
type View = WeekView;
/** A free agent under the pointer. `pickup` is the scheduled pickup the hover came from. */
type Hover = Pick & { pickup?: number };
/** A move shown in the lineup before the server has it. `on`: what was staged that day when it was shown. */
type Trade = { day: number; from: string; to: string; on: string };
/** Whose stats are open, by ESPN id; a free agent opened from the market brings his row along. */
type StatsRef = { id: number; fa?: StreamerPlayer };
/**
 * The keys that do nothing on another week. A finished one: all that would change something. A later
 * one: what is made from today on (adds, drops, lanes, today's moves), and the week's summary of what
 * has scored.
 */
const BLOCKED: Record<WeekKind, ReadonlySet<string>> = {
  current: new Set(),
  past: new Set(["a", "A", "l", "p", "d", "m", "r", "x", "k", "s"]),
  ahead: new Set(["p", "d", "r", "x", "k", "s", "w"]),
};
/** The keys of what a sport hasn't got here yet, or of days a matchup hasn't got. */
const missingKeys = (does: Coverage, oneDay: boolean): ReadonlySet<string> =>
  new Set([
    ...(does.market ? [] : ["p", "d", "r", "x", "k", "s"]),
    ...(does.autoslot ? [] : ["a", "A"]),
    ...(does.stats ? [] : ["i"]),
    ...(oneDay ? ["w", "[", "]"] : []),
  ]);
/** What the terminal's head and Dime's place add to another week's number. */
const KIND_WORD: Record<WeekKind, string> = { current: "", past: " (over)", ahead: " (still to come)" };

const VIEW_WORDS: Record<View, string> = { daily: "daily lineups", players: "players", matchup: "matchup" };

/**
 * Where the Week desk is, for `dime`: the team by id, the week, the day and the view. Where it is,
 * never what it shows: Dime reads the numbers with its own lookups.
 */
function dimeDetail(o: { teamId: number; team: string; period: number; kind: WeekKind; day: WeekDay | null; view: View; mode: LineupMode }): string {
  const day = o.day ? `${o.day.dow} ${o.day.date}${o.day.kind === "today" ? " (today)" : ""}` : "the whole week";
  const lineups = o.mode === "best" ? "lineups shown at their best" : "lineups as set on ESPN";
  return `the Week desk: team ${o.teamId} (${o.team}), week ${o.period}${KIND_WORD[o.kind]}, ${day}, ${VIEW_WORDS[o.view]} view, ${lineups}`;
}

const samePlace = (staged: Staged | undefined) => JSON.stringify(staged ?? {});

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
   * Kept but out of sight (another week is on screen instead): everything staged stays,
   * and its keys are off.
   */
  hidden?: boolean;
  /** The view picked, so another week opens in the same one. */
  onView?: (view: View) => void;
}) {
  const tz = useViewerZone();
  // A finished week: read-only, every day as its lineups stood.
  const past = data.past;
  // A later one: its lineups can be set. Adds, drops, lanes and pickups are made from today on, so
  // they are the week under way's.
  const ahead = data.ahead;
  const kind: WeekKind = past ? "past" : ahead ? "ahead" : "current";
  const apart = kind !== "current";
  const onBack = (past ?? ahead)?.onBack;
  const { desk, lineup } = data;
  const { link, choices, mode, agents } = desk;
  const answer = desk.data?.desk ?? null;
  // Each day's lineup as ESPN holds it, and today's: what the writes are pinned to.
  const boards = desk.data?.boards ?? NO_BOARDS;
  const periods = desk.data?.periods;
  const todayDay = desk.data?.today_day ?? null;
  const todayBoard = todayDay != null ? boards[todayDay] ?? null : null;
  const board = todayBoard ?? boards.find((b) => !!b) ?? null;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  // ---- the week, worked out on the server with everything staged here ----
  const source = answer?.source ?? null;
  // What the league plays: its slots, its words, and what this desk does for it yet.
  const sport = sportOf(source?.sport ?? data.sport);
  const { words, does, dayName } = sport;
  // Today's roster and anyone joining it on a later day: the players a move or a later day's lineup can name.
  const roster = useMemo(() => (source ? weekRoster(source) : []), [source]);
  const rosterMoves = useMemo(() => new Map((answer?.roster ?? []).map((m) => [m.id, m])), [answer]);
  // After today's first tip an add made now counts from tomorrow: ESPN puts it (and the drop it
  // rides with) on tomorrow's roster, so the player dropped plays out today.
  const addFrom = answer?.addsFrom ?? null;
  // The slate's first tip turns that over even when nothing on the page has changed: drawn again right after it.
  const firstTip = answer?.firstTip ?? null;
  useEffect(() => {
    const at = firstTip ? etInstant(firstTip.slice(0, 10), firstTip.slice(11, 16)) : null;
    const wait = at != null ? at - Date.now() : -1;
    if (wait < 0 || wait > 2 ** 31 - 1) return;
    const t = setTimeout(() => link.redraw(), wait + 1000);
    return () => clearTimeout(t);
  }, [firstTip, link]);

  /** A press: the server stages it and answers with the desk after it. One it couldn't make says so. */
  const press = useCallback(
    async (act: WeekAct): Promise<WeekDeskData | null> => {
      try {
        return await link.press(act);
      } catch (err) {
        toast.error(userMessage(err, "Couldn't reach the server"));
        return null;
      }
    },
    [link]
  );

  // ---- view switches ----
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const [heat, setHeat] = useState(false);
  // "espn": each day as set on ESPN; "best": the best fit for each day's games.
  const show = useCallback(
    (look: Partial<DeskView>) => void link.show(look).catch((err) => toast.error(userMessage(err, "Couldn't reach the server"))),
    [link]
  );
  const toggleMode = useCallback(() => show({ mode: mode === "espn" ? "best" : "espn" }), [show, mode]);
  // "daily": every day's lineup side by side; "players": one row per player across the week;
  // "matchup": one day, your lineup against the opponent's, box scores live.
  const [viewPick, setView] = useState<View>(initialView);
  // The matchup view's day (spot against spot) or week (each side's players by the points that counted).
  // A finished week opens on its week: who scored what.
  const [scopePick, setMatchupScope] = useState<MatchupScope>(past ? "week" : "day");

  // ---- days ----
  const grid0 = useMemo(() => (answer ? openGrid(answer) : null), [answer]);
  const todayIndex = source?.todayIndex ?? null;
  const dayCount = source?.days.length ?? 0;
  const oneDay = dayCount === 1;
  /** What a lineup covers, in a sentence. */
  const span = sport.weekly ? "week" : "day";
  // Adds, drops, lanes and pickups are made from here on.
  const dealing = !apart && does.market;
  const views = viewsFor(dayCount);
  const view = views.includes(viewPick) ? viewPick : views[0];
  useEffect(() => onView?.(view), [view, onView]);
  const matchupScope = oneDay ? "day" : scopePick;
  // At phone width the daily lineups show one day at a time (`PhoneDays`): a player's menu and the
  // market open in place, under his row and under their own row, rather than beside the grid.
  const phone = usePhone();
  const phoneDaily = phone && view === "daily";
  const viewableList = useMemo(() => Array.from({ length: dayCount }, (_, i) => i), [dayCount]);
  const viewable = useMemo(() => new Set(viewableList), [viewableList]);
  // The player view's day: today until another is picked; a day already played is read-only.
  // `gridDay` is the one its rows are drawn for, the last picked a round trip ago.
  const gridDay = grid0?.viewDay ?? 0;
  const viewDay = desk.viewDay != null && desk.viewDay < dayCount ? desk.viewDay : gridDay;
  const setViewDay = useCallback((day: number | null) => show({ view_day: day }), [show]);
  // The daily view's expanded day: any day, past ones included; today (or ESPN's day) by
  // default. "none" collapses every day (clicking the focused day again).
  const [focusPick, setFocusPick] = useState<number | "none" | null>(null);
  const defaultFocus = todayIndex ?? todayDay ?? viewDay;
  const focusDay: number | null =
    focusPick === "none" ? null : focusPick != null && focusPick < dayCount ? focusPick : defaultFocus;
  const onFocusDay = useCallback(
    // The only day there is stays open.
    (day: number) => setFocusPick(day === focusDay && !oneDay ? "none" : day),
    [focusDay, oneDay]
  );

  // ---- free-agent preview: a highlighted one (in the menu) wins over a kept one ----
  const [hover, setHover] = useState<Hover | null>(null);
  // The free agent kept in the preview (and the tray): an add / drop, made now or scheduled.
  const pinned = choices.add;
  /** Keep an add / drop in the tray, or let it go (null), which gives back a staged drop it took over. */
  const pin = useCallback((next: Pick | null) => press({ do: "add", pick: next ? addOf(next) : null }), [press]);
  const { pickups } = data;
  const pendingPickups = pickups.pending;
  // A hovered pickup that was cancelled (or ran) under the pointer previews nothing.
  const hoverLive = hover && (hover.pickup == null || pendingPickups.some((p) => p.id === hover.pickup)) ? hover : null;
  const actionsData = data.actions?.data ?? null;

  // ---- a player's stats: yours, the opponent's or a free agent's, in a pane beside the grid ----
  const [stats, setStats] = useState<StatsRef | null>(null);
  const toggleStats = useCallback((id: number) => does.stats && setStats((cur) => (cur?.id === id ? null : { id })), [does.stats]);
  // Whose stats: yours (on the roster now), else, unless they were opened from the
  // market, one who left your roster or the opponent's; else a free agent, over the week's days.
  const statsWho = useMemo<{ mine: SourcePlayer } | { opp: SourceOpponent } | { fa: number } | null>(() => {
    if (!stats || !source) return null;
    const onRoster = roster.find((p) => p.id === stats.id);
    if (onRoster) return { mine: onRoster };
    if (!stats.fa) {
      const gone = source.gone?.mine.find((p) => p.id === stats.id);
      if (gone) return { mine: gone };
      const opp = [...source.opponents, ...(source.gone?.opp ?? [])].find((p) => p.id === stats.id);
      if (opp) return { opp };
    }
    return agents.has(stats.id) ? { fa: stats.id } : null;
  }, [stats, source, roster, agents]);
  const statsFa = statsWho && "fa" in statsWho ? statsWho.fa : null;
  const statsView = useMemo<{ player: SourcePlayer; kind: StatsKind } | null>(() => {
    if (!statsWho) return null;
    if ("mine" in statsWho) return { player: statsWho.mine, kind: "mine" };
    if ("opp" in statsWho) return { player: opponentAsPlayer(statsWho.opp), kind: "opp" };
    const fa = answer?.stats ?? null;
    return fa?.id === statsWho.fa ? { player: fa, kind: "fa" } : null;
  }, [statsWho, answer]);

  // ---- the stream lanes: up to four open, one per spot; hovering a lane's row previews its projection ----
  const openLanes = data.lanes.open;
  // The roster lock: the players the user protected are never dropped, or offered as a drop.
  const protectedIds = data.protectedIds;
  const [laneHover, setLaneHover] = useState<number | null>(null);
  const laneLook = laneHover != null && openLanes.some((l) => l.id === laneHover) ? laneHover : null;

  // ---- what goes with every ask: what is looked at, today's moves, and the free agents they name ----
  const wantsMatchup = view === "matchup";
  useEffect(() => {
    link.setLook({ add: hoverLive ? addOf(hoverLive) : null, lane: laneLook, matchup: wantsMatchup, stats: statsFa });
  }, [link, hoverLive, laneLook, wantsMatchup, statsFa]);
  const { marks } = data;
  useEffect(() => {
    const actions = actionsData?.actions ?? [];
    const coming = actions.flatMap((a) => (a.transaction ? [a.transaction.pickup as StreamerPlayer] : []));
    const planned = openLanes.flatMap((l) => (l.projection?.days ?? []).map((d) => d.player.player_id));
    if (coming.length) link.learn("moves", coming);
    link.setKnown(actions.map(rowOf), [...coming.map((f) => f.player_id), ...planned], marks);
  }, [link, actionsData, openLanes, marks]);

  // ---- the lineups on screen: the server's, with a move not answered yet standing where it was made ----
  const [trade, setTrade] = useState<Trade | null>(null);
  // The same, under a phone's finger. Letting go takes this one away as it makes the move.
  const [carried, setCarried] = useState<Trade | null>(null);
  // Once the day's staging has changed, the answer has the move in it.
  const trading = [trade, carried].find((t) => t && t.on === samePlace(choices.staged[t.day])) ?? null;
  const grid = useMemo(() => (grid0 && trading ? withTrade(grid0, trading.day, trading.from, trading.to) : grid0), [grid0, trading]);
  /** Make a move, shown in the lineup at once. */
  const makeMove = useCallback(
    async (day: number, player: number, target: Target) => {
      const spots = grid0 ? spotsOf(grid0, day, player, target) : null;
      const shown = spots ? { day, ...spots, on: samePlace(choices.staged[day]) } : null;
      setTrade(shown);
      await press({ do: "move", day, moves: target.moves });
      // Another made in the meantime is still waiting for its own answer.
      setTrade((t) => (t === shown ? null : t));
    },
    [grid0, choices, press]
  );

  // ---- scheduling: a pickup made for you before a later day's games ----
  /**
   * A day a pickup is scheduled for, rather than made now: after today, one ESPN has a number for,
   * and not the day an add made now already lands on (tomorrow, once today's first tip has passed).
   */
  const schedulable = useCallback(
    (day: number) => source?.days[day]?.kind === "future" && periods?.[day] != null && day !== addFrom,
    [source, periods, addFrom]
  );
  /** The day a replace from `day`'s spot is scheduled for: that day in the daily view when it can be, else now. */
  const replaceFrom = useCallback(
    (day: number | null | undefined) => (view === "daily" && day != null && schedulable(day) ? day : null),
    [view, schedulable]
  );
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
    () => (source ? pickupViews(pickups, source.days, shownLanes) : []),
    [pickups, source, shownLanes]
  );

  // ---- the market: free agents ranked by what they add to this week ----
  const [marketAsked, setMarketOpen] = useState(initialMarket != null);
  // The address can ask for it (`?market`), whatever the team's sport.
  const marketOpen = marketAsked && does.market;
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
  // The one-day search follows the expanded day, but never one an add made now no longer reaches.
  const searchDay = useMemo(() => (source ? oneDayTarget(source.days, focusDay ?? defaultFocus, addFrom) : null), [source, focusDay, defaultFocus, addFrom]);
  // A scheduled pickup or a lane hovered needs its free agents known, market open or not.
  const [poolWanted, setPoolWanted] = useState(false);
  const wantPool = useCallback(() => setPoolWanted(true), []);
  const weekAsk = useMemo<WeekMarketAsk | null>(
    () => ((marketOpen && marketMode !== "day") || (poolWanted && does.market && !link.pool) ? { ask: "week" } : null),
    // `agents` moves on when the pool is in
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marketOpen, marketMode, poolWanted, does.market, link, agents]
  );
  const dayAsk = useMemo<WeekMarketAsk | null>(
    () => (marketOpen && marketMode === "day" && searchDay != null ? { ask: "day", day: searchDay } : null),
    [marketOpen, marketMode, searchDay]
  );
  const { marketKey } = data;
  const weekMarket = useWeekMarket(desk, marketKey, weekAsk, marks);
  const dayMarket = useWeekMarket(desk, marketKey, dayAsk, marks);
  const market = marketMode === "day" ? dayMarket : weekMarket;
  // Each one's stats over the window picked, which the stats pane beside the market shares.
  useEffect(() => {
    void useStatWindow.persist.rehydrate();
  }, []);
  const marketPool = market.data?.pool ?? NO_AGENTS;
  const marketStats = usePlayerLines(data, marketPool, marketOpen);
  const marketDay = marketMode === "day" ? searchDay : null;
  // The picked free agent's row opens on everyone he could replace.
  const pickedPlayer = marketOpen ? pinned?.player ?? null : null;
  const pickedFrom = pinned?.from ?? null;
  const offersAsk = useMemo<WeekMarketAsk | null>(
    () => (pickedPlayer != null && agents.has(pickedPlayer) ? { ask: "drops", player: pickedPlayer, day: marketDay, from: pickedFrom } : null),
    [pickedPlayer, pickedFrom, marketDay, agents]
  );
  const offers = useWeekMarket(desk, marketKey, offersAsk, marks);
  const avgOf = useCallback((id: number) => roster.find((p) => p.id === id)?.avg ?? null, [roster]);
  const seasonOf = useCallback((id: number) => roster.find((p) => p.id === id)?.season ?? null, [roster]);
  const nameOf = useCallback((id: number) => roster.find((p) => p.id === id)?.name ?? `#${id}`, [roster]);
  const { requestBreakouts } = data;
  useEffect(() => {
    if (marketOpen && marketMode === "breakouts") requestBreakouts();
  }, [marketOpen, marketMode, requestBreakouts]);

  const boardById = useMemo(() => new Map((board?.players ?? []).map((p) => [p.player_id, p])), [board]);
  const dayLabel = useCallback(
    (day: number) => {
      const d = source?.days[day];
      return d ? dayName(d) : `day ${day + 1}`;
    },
    [source, dayName]
  );
  const editableOn = useCallback((day: number) => !!grid?.lineups.editable[day], [grid]);

  const { drops } = choices;
  const moveCount = (answer?.tray ?? []).reduce((n, c) => n + c.moves.length, 0);
  // Why nothing staged can go out. The server says so once a day's moves are staged; its boards say why.
  const shut = answer?.blocked != null ? boards.find((b) => b != null && !b.can_write) ?? null : null;
  const blocked = data.readOnly ?? (answer?.blocked != null ? sendBlock(shut?.write_blocked_reason, data.teamId) : null);

  // ---- today's moves: the strip in the tape, staged from there ----
  // One box open in the tape at a time: today's moves (D) or the edge's race (E).
  const [tapeBox, setTapeBox] = useState<TapeBox>(null);
  const movesTick = tickOf(tapeBox, "moves", setTapeBox);
  const edgeTick = tickOf(tapeBox, "edge", setTapeBox);
  // Rows worked out against an older board (a send, another day) are read again, once per pair of boards.
  const actionsStale = !!actionsData && boardMismatch(actionsData, todayBoard);
  const refetchActions = data.actions?.refetch;
  const askedFor = useRef<string | null>(null);
  const staleKey =
    actionsStale && actionsData && todayBoard
      ? `${actionsData.roster_version}:${actionsData.scoring_period_id}>${todayBoard.roster_version}:${todayBoard.scoring_period_id}`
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
  const stagedRows = answer?.rows.staged;
  const todayRows = useMemo<TodayRow[]>(() => {
    const cannot = !todayBoard
      ? "Today isn't on this week's grid"
      : actionsStale
        ? "Your lineup changed since these were worked out: reading them again"
        : null;
    return sortActions(actionsData?.actions ?? []).map((a) => {
      const drop = a.transaction?.drop_player_id ?? null;
      const gone = drop != null && !source?.mine.some((p) => p.id === drop) ? "The player to drop is no longer on your roster" : null;
      return { action: a, button: rowButton(a, { staged: !!stagedRows?.includes(a.id), cannot: cannot ?? gone }) };
    });
  }, [actionsData, todayBoard, actionsStale, stagedRows, source]);
  const onTodayButton = useCallback(
    async (row: TodayRow): Promise<boolean> => {
      if (row.button.intent === "none") return false;
      setHover(null);
      return (await press({ do: row.button.intent === "stage" ? "row" : "unrow", id: row.action.id })) != null;
    },
    [press]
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
      if (!does.stats) return null;
      const known =
        roster.some((p) => p.id === id) ||
        agents.has(id) ||
        !!source?.gone?.mine.some((p) => p.id === id) ||
        !!source?.opponents.some((p) => p.id === id) ||
        !!source?.gone?.opp.some((p) => p.id === id);
      return known ? () => toggleStats(id) : null;
    },
    [roster, agents, source, toggleStats, does.stats]
  );

  // ---- the terminal: this desk's place (the team, the day turned to), for `nav` and `dime`. The
  // terminal reads the team itself; a copy kept out of sight behind another week registers nothing ----
  const pageTeam = data.teams.find((tm) => tm.id === data.teamId) ?? null;
  const pageDays = useMemo(() => (source ? shellDays(source.days) : []), [source]);
  const turnToDay = useCallback(
    (index: number | null) => {
      setFocusPick(index);
      setViewDay(index != null && viewable.has(index) ? index : null);
      // The matchup view shows a day only in its day scope.
      if (index != null) setMatchupScope("day");
    },
    [viewable, setViewDay]
  );
  // The day the desk has turned to: the player view's picked day there, none while the matchup view
  // shows the whole week, the daily view's open one otherwise.
  const pickedDay =
    view === "players" ? desk.viewDay : view === "matchup" && matchupScope === "week" ? null : typeof focusPick === "number" ? focusPick : null;
  const pageDay = pickedDay != null ? pageDays[pickedDay] ?? null : null;
  // The day on screen, for `dime`: the one shown before any pick too (the cwd keeps to days picked),
  // none while the matchup view shows the whole week or every daily day is folded.
  const shownDay =
    view === "players" ? viewDay : view === "matchup" ? (matchupScope === "week" ? null : focusDay ?? defaultFocus) : focusDay;
  const pageTeamId = data.teamId;
  const terminalPage = useMemo<PageContext | null>(() => {
    if (hidden) return null;
    if (!pageTeam || !source)
      return { label: "Week", path: ["week"], demo: data.demo, dime: "the Week desk, with no team's week on it", pending: data.status === "loading" };
    const label = `${apart ? `Week ${source.period}${KIND_WORD[kind]}` : "Week"} · ${pageTeam.name} · ${pageDay ? pageDay.label : `week ${source.period}`}`;
    // The shell has no folder for a team of a sport it doesn't read yet, and Dime no lookups for one.
    if (!does.terminal)
      return { label, path: ["week"], demo: data.demo, dime: `the Week desk, on a ${sport.name.toLowerCase()} team, which no lookup here reads yet` };
    return {
      label,
      path: ["week"],
      // The shell names the team's folder; the day the desk is turned to (another week's aren't folders).
      team: pageTeam.id,
      day: pageDay && !apart ? pageDay.key : undefined,
      demo: data.demo,
      dime: dimeDetail({ teamId: pageTeam.id, team: pageTeam.name, period: source.period, kind, day: shownDay != null ? source.days[shownDay] ?? null : null, view, mode }),
      // Another week's days aren't the week under way's: `nav` goes back to that week first.
      week: { teamId: pageTeam.id, setDay: turnToDay, back: onBack },
      door: (id) => (playerDoor(id) ? () => setStats((cur) => (cur?.id === id ? cur : { id })) : null),
    };
  }, [hidden, pageTeam, source, kind, apart, onBack, pageDay, data.demo, data.status, shownDay, view, mode, turnToDay, playerDoor, sport, does]);
  useTerminalPage(terminalPage);
  // A drop the terminal made on this team: the tray lets go of what it had staged on him (a staged
  // drop, its error, a pinned swap that drops him), on screen or hidden behind another week.
  const dropMade = useLatestCallback((id: number) => {
    setDropErrors((prev) => (id in prev ? (({ [id]: _gone, ...rest }) => rest)(prev) : prev));
    if (pinned?.drop === id) void press({ do: "add", pick: null });
    if (pinned?.took === id || drops.includes(id)) void press({ do: "sent", days: [], drops: [id], add: false });
  });
  useEffect(() => {
    if (apart || pageTeamId == null) return;
    return onTerminalDrop((teamId, id) => {
      if (teamId === pageTeamId) dropMade(id);
    });
  }, [apart, pageTeamId, dropMade]);
  // A day `nav` asked for before this week was on screen: turn to it once the week is here.
  const pendingDay = useTerminal((st) => st.pendingDay);
  useEffect(() => {
    if (!pendingDay || hidden || apart || !pageTeam || !pageDays.length) return;
    // The demo has one sample team, whichever team the path named.
    if (pendingDay.teamId !== pageTeam.id) return;
    // An address can name a day this week doesn't have: today, then.
    const key = pendingDay.key;
    const day =
      pageDays.find((d) => d.key === key) ?? pageDays.find((d) => d.key.startsWith(`${key}-`)) ?? pageDays.find((d) => d.today);
    useTerminal.getState().setPendingDay(null);
    if (day) turnToDay(day.index);
  }, [pendingDay, hidden, apart, pageTeam, pageDays, turnToDay]);
  const [trip, setTrip] = useState<{ move: BroughtMove; staged: boolean; alone: boolean } | null>(null);
  const tripTeam = data.demo ? null : data.teamId;
  useEffect(() => {
    // Home's move is the week under way's to stage, never another week's.
    if (apart || (!data.demo && tripTeam == null)) return;
    const move = useWeekStage.getState().take(tripTeam);
    if (move) setTrip({ move, staged: false, alone: true });
  }, [data.demo, tripTeam, apart]);
  const arriving = trip && !trip.staged ? trip.move : null;
  const actionsError = data.actions?.error ?? null;
  const hasActions = data.actions != null;
  useEffect(() => {
    if (!arriving) return;
    const tell = (description: string, list: boolean) => {
      setTrip(null);
      toast(`Not staged: ${arriving.title}`, { description });
      // What can be staged now is in the box of today's moves
      if (list) setTapeBox({ tick: "moves", how: "pinned" });
    };
    // The week is still being read
    if (!source) return;
    if (!hasActions) return tell("This team's moves can't be staged here.", false);
    if (!actionsData) {
      if (actionsError) tell(actionsError, false);
      return;
    }
    if (todayBoard && actionsStale) {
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
    setTrip((t) => (t ? { ...t, staged: true } : t));
    if (arrival.do !== "stage") return;
    void onTodayButton(arrival.row).then((staged) => {
      if (staged) return;
      // The press said why. The move is in the box of today's moves, to stage from there.
      setTrip(null);
      setTapeBox({ tick: "moves", how: "pinned" });
    });
  }, [arriving, source, hasActions, actionsData, actionsError, todayBoard, actionsStale, rereadFailed, staleKey, todayRows, data.demo, onTodayButton]);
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
  const stageAllCount = todayBoard && !actionsStale ? answer?.rows.together.length ?? 0 : 0;
  const stageAllToday = useCallback(() => void press({ do: "rows" }), [press]);

  // ---- the edge's race: the margin across the week ----
  // A category league's race is its standing after each day played, so a week to come has none.
  const race = ahead && source?.format === "categories" ? null : answer?.race ?? null;

  // ---- cursor and menus ----
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  // The lane whose stop is being confirmed.
  const [confirm, setConfirm] = useState<{ stopLane: number } | null>(null);
  // The spot a stream lane is being set up on.
  const [laneFor, setLaneFor] = useState<{ id: number; name: string } | null>(null);

  const toggleView = useCallback(() => {
    setView(views[(views.indexOf(view) + 1) % views.length]);
    setCursor(null);
  }, [views, view]);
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
      setMenu({ type: "move", rowKey: key, anchor, day: day ?? gridDay, from: null });
    },
    [rowByKey, anchorFor, gridDay, past, toggleStats]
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
  // In the daily view a later day's column schedules the pickup for that day.
  const openReplace = useCallback(
    (key: string, el?: HTMLElement | null, day?: number) => {
      const row = rowByKey(key);
      const anchor = el ?? anchorFor(key);
      if (!dealing || !row?.player || row.kind !== "player" || !anchor) return;
      if (protectedIds.has(row.player.id)) {
        toast(`${row.player.name} is protected: unprotect him to replace him.`);
        return;
      }
      if (view === "players") setCursor({ key, col: 0 });
      setMenu({ type: "replace", rowKey: key, anchor, day: day ?? gridDay, from: replaceFrom(day) });
    },
    [rowByKey, anchorFor, view, gridDay, replaceFrom, protectedIds, dealing]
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

  // Move targets for the player in the menu on its day, each with its effect on the week.
  const moveInfo = useMemo(() => {
    if (!menu || menu.type !== "move" || !menuPlayer || !grid || !answer) return null;
    const { day } = menu;
    const moves = movesBySlot(movesOf(answer, day, menuPlayer.id));
    let blocked: string | null = null;
    // Staged to drop, he has no spot to move from once he's gone: the menu offers the drop back
    // instead. Dropped after today's first tip, he still plays today, so today's moves stay open.
    const leaving = drops.includes(menuPlayer.id) && !moves.length;
    if (!leaving) {
      // Another week is an ESPN team's: without a board, that week's lineups couldn't be read.
      if (!board && !apart) blocked = "Lineup changes from here need an ESPN team.";
      else if (!editableOn(day)) {
        blocked =
          source?.days[day]?.kind === "past"
            ? `That ${span} has been played.`
            : mode === "best"
              ? `This ${span} shows its best lineup. Switch to “As set on ESPN” to move players.`
              : `This ${span}'s ESPN lineup hasn't loaded yet.`;
      } else if (boards[day]?.players.find((p) => p.player_id === menuPlayer.id)?.locked) blocked = "Locked: his game has started.";
    }
    const names = new Map((boards[day]?.players ?? []).map((p) => [p.player_id, p.name]));
    const targets: MoveTarget[] = blocked
      ? []
      : moves.map((m) => ({ slotId: m.slot, partner: m.with != null ? names.get(m.with) ?? null : null, delta: m.gain }));
    return { blocked, targets, moves, day };
  }, [menu, menuPlayer, grid, answer, drops, boards, board, apart, editableOn, source, mode, span]);

  // Free agents for the replace menu, best change to the week first.
  const replacing = menu?.type === "replace" ? menuPlayer?.id ?? null : null;
  const replacingFrom = menu?.type === "replace" ? menu.from : null;
  const replaceAsk = useMemo<WeekMarketAsk | null>(
    () => (replacing != null ? { ask: "replace", player: replacing, from: replacingFrom } : null),
    [replacing, replacingFrom]
  );
  const replaceMarket = useWeekMarket(desk, marketKey, replaceAsk, marks);
  const replaceRows = replaceMarket.data?.market.rows;
  const replaceOptions = useMemo<ReplaceOption[]>(
    () =>
      (replaceRows ?? []).flatMap((r) => {
        const fa = agents.get(r.player);
        return fa ? [{ fa, gain: r.best?.week ?? 0, worth: r.worth }] : [];
      }),
    [replaceRows, agents]
  );

  // ---- dragging: a move on one day's lineup, among those the answer lists ----
  const dropTargets = useCallback(
    (day: number, player: number, spots: Iterable<{ key: string; slotId: number | null; holder: number | undefined }>) => {
      const names = new Map((boards[day]?.players ?? []).map((p) => [p.player_id, p.name]));
      const moves = answer ? movesOf(answer, day, player) : [];
      const out = new Map<string, DropTarget>();
      for (const { key, slotId, holder } of spots) {
        const m = slotId != null ? moveOnto(moves, slotId, holder) : undefined;
        if (m) out.set(key, { slotId: m.slot, swapWith: m.with != null ? names.get(m.with) ?? null : null, delta: m.gain });
      }
      return out;
    },
    [answer, boards]
  );

  const drag = useMemo<DragApi | null>(() => {
    if (view !== "players" || !grid || !editableOn(gridDay)) return null;
    const playerIn = (key: string) => grid.rows.find((r) => r.key === key && r.kind === "player")?.player ?? null;
    return {
      targetsFor: (fromKey) => {
        const from = playerIn(fromKey);
        if (!from) return null;
        const rows = grid.rows.filter((r) => r.key !== fromKey && r.kind !== "incoming");
        return dropTargets(gridDay, from.id, rows.map((r) => ({ key: r.key, slotId: r.slotId, holder: r.player?.id })));
      },
      onDrop: (fromKey, toKey) => {
        const from = playerIn(fromKey);
        const to = grid.rows.find((r) => r.key === toKey);
        const m = from && answer && to?.slotId != null ? moveOnto(movesOf(answer, gridDay, from.id), to.slotId, to.player?.id) : undefined;
        if (from && m) void makeMove(gridDay, from.id, m);
      },
    };
  }, [view, grid, editableOn, gridDay, dropTargets, answer, makeMove]);

  const seatDrag = useMemo<SeatDragApi | null>(() => {
    // Read off the lineup without the drag's own preview, which moves players about under the finger.
    if (view !== "daily" || !grid0 || !answer) return null;
    const { slots, seats, editable } = grid0.lineups;
    if (!editable.some(Boolean)) return null;
    const seatIn = (day: number, key: string) => seats[day]?.[slots.findIndex((d) => d.key === key)] ?? null;
    const moveFor = (day: number, fromKey: string, toKey: string) => {
      const seat = seatIn(day, fromKey);
      const to = slots.find((d) => d.key === toKey);
      return seat && to ? { player: seat.player.id, move: moveOnto(movesOf(answer, day, seat.player.id), to.slotId, seatIn(day, toKey)?.player.id) } : null;
    };
    return {
      editable,
      targetsFor: (day, fromKey) => {
        const seat = seatIn(day, fromKey);
        if (!seat || seat.incoming || !editable[day]) return null;
        const spots = slots.flatMap((def, i) =>
          def.key === fromKey || seats[day][i]?.incoming ? [] : [{ key: def.key, slotId: def.slotId, holder: seats[day][i]?.player.id }]
        );
        return dropTargets(day, seat.player.id, spots);
      },
      onDrop: (day, fromKey, toKey) => {
        const m = moveFor(day, fromKey, toKey);
        if (m?.move) void makeMove(day, m.player, m.move);
      },
      preview: (day, fromKey, toKey) => {
        const m = toKey != null ? moveFor(day, fromKey, toKey) : null;
        const spots = m?.move ? spotsOf(grid0, day, m.player, m.move) : null;
        setCarried(spots ? { day, ...spots, on: samePlace(choices.staged[day]) } : null);
      },
    };
  }, [view, grid0, answer, dropTargets, makeMove, choices]);

  // ---- autoslot: one day, or every day left in the week ----
  const [autoslotting, setAutoslotting] = useState<"day" | "week" | null>(null);
  const autoslotDay = view === "players" ? gridDay : focusDay ?? defaultFocus;
  // The week's autoslot fills every day still to play whose lineup ESPN has answered for.
  const autoslotWeekDays = useMemo(
    () => (source ? source.days.filter((d) => d.kind !== "past" && !!boards[d.index]).map((d) => d.index) : []),
    [source, boards]
  );
  /** Plan `days` and stage each one's best lineup; the server holds them, so an earlier day's edit doesn't carry over a plan. */
  const autoslotDays = useCallback(
    async (days: number[], which: "day" | "week") => {
      setAutoslotting(which);
      const after = await press({ do: "autoslot", days });
      setAutoslotting(null);
      if (after?.plan_error) toast.error(after.plan_error);
      else if (after && after.desk.changed.length === 0) {
        toast("Nothing to change", {
          description:
            which === "day"
              ? `${dayLabel(days[0])}'s lineup already starts everyone who plays.`
              : "Every day left this week already starts everyone who plays.",
        });
      }
    },
    [press, dayLabel]
  );
  const autoslot = useCallback(() => {
    if (editableOn(autoslotDay) && !autoslotting) void autoslotDays([autoslotDay], "day");
  }, [editableOn, autoslotDay, autoslotDays, autoslotting]);
  const canAutoslotWeek = autoslotWeekDays.length > 0;
  const autoslotWeek = useCallback(() => {
    if (canAutoslotWeek && !autoslotting) void autoslotDays(autoslotWeekDays, "week");
  }, [canAutoslotWeek, autoslotWeekDays, autoslotDays, autoslotting]);
  const autoslotWeekLabel = useMemo(() => {
    const first = autoslotWeekDays[0];
    const last = autoslotWeekDays[autoslotWeekDays.length - 1];
    if (first == null || !source) return "";
    return first === last ? source.days[first].dow : `${source.days[first].dow} to ${source.days[last].dow}`;
  }, [autoslotWeekDays, source]);

  // ---- drops: staged on their own, made now ----
  // Why a staged drop's last send failed, by player.
  const [dropErrors, setDropErrors] = useState<Record<number, string>>({});
  const undrop = useCallback(
    (id: number) => {
      setDropErrors(({ [id]: _sent, ...rest }) => rest);
      return press({ do: "undrop", player: id });
    },
    [press]
  );
  /** The X key: stage his drop, or take it back; a drop that can't be made says why. */
  const toggleDrop = useCallback(
    (id: number) => {
      if (drops.includes(id)) return void undrop(id);
      const why = rosterMoves.get(id)?.dropRefusal;
      if (why) toast(why);
      else void press({ do: "drop", player: id });
    },
    [drops, undrop, rosterMoves, press]
  );
  // Protecting is offered where it can be set: an ESPN team (the server checks him on its roster).
  const canProtect = does.market && (data.demo || !!todayBoard);
  const { setProtected } = data;
  /** The K key: protect him, or unprotect him. Once he is protected, a drop staged for him is taken back. */
  const toggleProtect = useCallback(
    async (id: number) => {
      if (!canProtect || data.protecting != null) return;
      const on = !protectedIds.has(id);
      if ((await setProtected(id, on)) === "ok" && on && drops.includes(id)) void undrop(id);
    },
    [canProtect, data.protecting, protectedIds, drops, undrop, setProtected]
  );
  // The move menu's Drop item: what dropping him now does to the week, or why he can't be dropped.
  const dropInfo = useMemo(() => {
    if (!dealing || !menu || menu.type !== "move" || !menuPlayer) return null;
    const move = rosterMoves.get(menuPlayer.id);
    return { dropped: drops.includes(menuPlayer.id), note: move?.dropRefusal ?? null, delta: move?.dropGain ?? 0 };
  }, [dealing, menu, menuPlayer, drops, rosterMoves]);

  // ---- the tray: everything staged, by day, confirmed and sent from there ----
  const [swapError, setSwapError] = useState<string | null>(null);
  // A different add / drop starts without the last one's error.
  const swapKey = pinned ? `${pinned.player}:${pinned.drop}:${pinned.from}` : null;
  const { clearScheduleError } = data;
  useEffect(() => {
    clearScheduleError();
    setSwapError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey]);
  const [sendingDay, setSendingDay] = useState<number | null>(null);
  const [made, setMade] = useState(NOTHING_MADE);
  // They stay out of the tray after it, until the week on screen has let go of them.
  useEffect(() => {
    if (sendingDay == null && !link.owes) setMade(NOTHING_MADE);
  }, [desk.data, sendingDay, link]);
  // Sends that have run to their end: whether each made every write it set out to, and left the tray empty.
  const [sent, setSent] = useState({ n: 0, clean: false, empty: false });
  const [trayHeight, setTrayHeight] = useState(0);
  const [dayErrors, setDayErrors] = useState<Record<number, string>>({});
  // The column drops made now sit in: today's, or one of their own when today isn't on the week.
  const nowColumn = todayDay ?? NOW_DAY;
  /** Send the confirmed columns (`sendTray`), then let go of what was made, on the week as ESPN has it then. */
  const sendAll = useCallback(
    async (chosen: number[]) => {
      setSendingDay(chosen[0] ?? nowColumn);
      setDayErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([d]) => !chosen.includes(Number(d)))));
      let clean = false;
      let empty = false;
      try {
        const week = await link.settled();
        if (!week) return;
        setMade(NOTHING_MADE);
        link.hold();
        const out = await sendTray(week, chosen, {
          lineup,
          roster: data,
          freeAgent: (id) => agents.get(id),
          onSending: setSendingDay,
          onMade: (m) => setMade((prev) => new Set([...prev, madeKey(m)])),
        });
        ({ clean } = out);
        setDayErrors((prev) => ({ ...prev, ...out.dayErrors }));
        setDropErrors(out.dropErrors);
        setSwapError(out.addError);
        const days = out.lineups.join(", ");
        if (days) {
          if (out.refused) toast.success(`Lineup updated for ${days}; ${out.refused} was refused`);
          else toast.success(data.demo ? `Lineup updated (demo): ${days}` : `Lineup updated on ESPN for ${days}`);
        }
        let after = await link.sent(out, week.desk.choices);
        if (out.staleAdd) after = await link.press({ do: "add", pick: null });
        empty = !after || nothingStaged(after.desk.choices);
      } catch (err) {
        // Only the week couldn't be read: what was sent, now or the time before, is on ESPN. It is read
        // again, and lets go of that.
        toast.error(userMessage(err, "Couldn't read the week again"));
        link.release();
        void desk.refetch();
      } finally {
        link.release();
        setSendingDay(null);
        setSent((prev) => ({ n: prev.n + 1, clean, empty }));
      }
    },
    [desk, link, nowColumn, lineup, data, agents]
  );
  // The move brought from Home is sent and nothing waits in the tray: back to Home, unless more
  // was done here. A send that left something behind (a refused day) keeps the desk for the retry,
  // and one that emptied the tray without making the move (a pickup whose roster had moved on
  // ESPN) keeps it too: the user is told to check the board, and it is here.
  const trayEmpty = nothingStaged(choices);
  const sendsSeen = useRef(0);
  useEffect(() => {
    if (sent.n === sendsSeen.current) return;
    sendsSeen.current = sent.n;
    const next = afterSend(trip, sent, sent.empty);
    if (next === "wait") return;
    setTrip(null);
    if (next === "home") router.push(deskHref(HOME_DESK, data.demo && sport.key));
  }, [sent, trip, router, data.demo, sport.key]);
  const trayDays = useMemo<TrayDay[]>(() => {
    if (!answer || !source) return [];
    return answer.tray.flatMap((c) => {
      const day = c.day ?? NOW_DAY;
      const d = source.days[day];
      // What a send has made is out of the tray.
      const add = c.add && !made.has("add") ? c.add : null;
      const moves = made.has(`day:${day}`) ? [] : c.moves;
      const dropping = c.drops.filter((x) => !made.has(`drop:${x.id}`));
      if (!add && !moves.length && !dropping.length) return [];
      const failed = dropping.map((x) => dropErrors[x.id]).find(Boolean) ?? null;
      return [
        {
          day,
          dow: d?.dow ?? "Now",
          date: d && !sport.weekly ? monthDay(d.date) : "",
          moves: moves.map((m) => ({ playerId: m.player.id, name: m.player.name, from: m.from, to: m.to, role: m.role })),
          drops: dropping,
          dropsTiming: dropping.length ? madeNow(source.days, addFrom) : null,
          swap: add ? addCopy(add, source.days, addFrom, agents.get(add.player.id)) : null,
          delta: c.gain,
          problems: c.problems,
          // Why a drop failed says more than the days waiting on it.
          error: failed ?? dayErrors[day] ?? (add ? (add.from != null ? data.scheduleError : swapError) : null),
        },
      ];
    });
  }, [answer, source, made, dropErrors, dayErrors, addFrom, agents, data.scheduleError, swapError, sport]);

  // Hovering a pending pickup previews it (the pool has to know him first).
  const previewPickup = useCallback(
    (id: number | null) => {
      const p = id != null ? pendingPickups.find((x) => x.id === id) : null;
      const day = p ? pickupDay(p.nba_date) : null;
      if (!p || !day) {
        setHover(null);
        return;
      }
      wantPool();
      setHover({ player: p.add.player_id, drop: p.drop?.player_id ?? null, from: day.index, pickup: p.id });
    },
    [pendingPickups, pickupDay, wantPool]
  );

  // ---- stream lanes: set one up on a spot, run each open one from its row ----
  const lastDow = source ? source.days[source.days.length - 1]?.dow ?? null : null;
  /** Why this player's spot can't be streamed, or null when it can. */
  const streamable = useCallback((id: number): string | null => rosterMoves.get(id)?.streamRefusal ?? null, [rosterMoves]);
  const lanesDrawn = answer?.lanes;
  const { updateLane, clearLaneError } = data;
  const laneModels: LaneRowModel[] = useMemo(() => {
    if (!source) return [];
    const label = (date: string) => source.days.find((d) => d.date === date)?.dow ?? monthDay(date);
    return openLanes.flatMap((lane) => {
      const cells = lanesDrawn?.find((l) => l.id === lane.id)?.cells;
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
            if (on) wantPool();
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
  }, [openLanes, source, lanesDrawn, data.laneBusy, root, wantPool, updateLane, tz, playerDoor]);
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
  const missing = useMemo(() => missingKeys(does, oneDay), [does, oneDay]);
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
      if (BLOCKED[kind].has(e.key) || missing.has(e.key)) return;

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
          if (tick === "moves" ? !data.actions : !race) return;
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
        // it from any day) and on from the week is the first day. A later week has only its days.
        const lastDay = grid.days.length - 1;
        const at = focusDay ?? defaultFocus;
        const inWeek = matchupScope === "week";
        if (e.key === "w") {
          e.preventDefault();
          setMatchupScope((x) => (x === "day" ? "week" : "day"));
        } else if (e.key === "[" || e.key === "ArrowLeft") {
          e.preventDefault();
          if (inWeek) return;
          if (at > 0) setFocusPick(at - 1);
          else if (!ahead) setMatchupScope("week");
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
            if (seat && !seat.incoming) void toggleProtect(seat.player.id);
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
          if (row?.player && row.kind === "player") void toggleProtect(row.player.id);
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
  }, [grid, menu, phoneDaily, closeMenu, confirm, cursor, viewable, viewableList, viewDay, setViewDay, view, matchupScope, focusDay, defaultFocus, root, openMove, openReplace, autoslot, autoslotWeek, toggleTheme, toggleMode, toggleView, toggleMarket, streamable, toggleDrop, toggleProtect, toggleStats, stats, laneFor, tapeBox, data.actions, race, hidden, kind, ahead, missing]);

  // ---- render ----
  const liveMine = grid && todayIndex != null ? grid.rows.filter((r) => r.player && r.cells[todayIndex]?.state === "live").length : 0;
  const tonight = useMemo(() => {
    if (!grid || todayIndex == null) return { live: 0, toTip: 0, nextTip: null, date: null };
    const cells = grid.rows.filter((r) => r.player && r.kind !== "incoming").map((r) => r.cells[todayIndex]);
    const on = (c: GridCell) => c.date ?? grid.days[todayIndex]?.date ?? null;
    // Soonest first: a lineup's games can be on more than one date.
    const next = cells
      .filter((c) => c.state === "upcoming" && c.counts && c.note)
      .sort((a, b) => `${on(a)} ${a.note}`.localeCompare(`${on(b)} ${b.note}`))[0];
    return {
      live: cells.filter((c) => c.state === "live" && c.counts).length,
      toTip: cells.filter((c) => c.state === "upcoming" && c.counts).length,
      nextTip: next?.note ?? null,
      date: next ? on(next) : null,
    };
  }, [grid, todayIndex]);
  const toolbarNote = past
    ? view === "matchup"
      ? matchupScope === "week"
        ? "The week: each side's players by the points that counted · bench points apart"
        : "Spot against spot, as the lineups stood · the leader is underlined"
      : `${oneDay ? "Your lineup as it" : `Each ${span} as its lineup`} stood · bench and IR points didn't count`
    : view === "matchup"
      ? matchupScope === "week"
        ? "The week so far: each side's players by the points that counted · bench points apart"
        : todayIndex != null && (focusDay ?? defaultFocus) === todayIndex
        ? `Live box scores${sport.weekly ? "" : ", refreshed every 15 s"} while games are on · the spot's leader is underlined`
        : "Spot against spot · the leader is underlined"
      : view === "daily"
      ? mode === "best"
        ? oneDay
          ? `The best lineup for the ${span}'s games`
          : `Each ${span} shows its best lineup for that ${span}'s games`
        : oneDay
          ? "Your lineup as set on ESPN"
          : `Each ${span} as set on ESPN · an edit carries into later ${span}s until a ${span} has its own`
      : mode === "best"
        ? viewDay !== todayIndex
          ? `Planned: the best lineup for that ${span}'s games`
          : `Later ${span}s show the best lineup for their games`
        : `Each ${span} as set on ESPN`;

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
          dealing && streamable(menuPlayer.id) === null
            ? () => {
                const who = { id: menuPlayer.id, name: menuPlayer.name };
                closeMenu();
                setLaneFor(who);
              }
            : undefined
        }
        streamThrough={lastDow}
        streamNote={dealing ? streamable(menuPlayer.id) : null}
        protect={
          canProtect
            ? {
                on: protectedIds.has(menuPlayer.id),
                busy: data.protecting != null,
                onToggle: () => {
                  void toggleProtect(menuPlayer.id);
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
          const target = moveInfo.moves.find((m) => m.slot === slot);
          if (target) void makeMove(moveInfo.day, menuPlayer.id, target);
          closeMenu();
        }}
        onStats={
          does.stats
            ? () => {
                setStats({ id: menuPlayer.id });
                closeMenu();
              }
            : undefined
        }
        onReplace={
          dealing
            ? () => {
                const key = menu.rowKey;
                const anchor = menu.anchor;
                const day = menu.day;
                closeMenu();
                openReplace(key, anchor, day);
              }
            : undefined
        }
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
        loading={replaceMarket.loading}
        failed={replaceMarket.failed}
        highlighted={hover?.player ?? null}
        from={menu.from}
        addFrom={addFrom}
        onHighlight={(id) => setHover(id != null ? { player: id, drop: menuPlayer.id, from: menu.from } : null)}
        onPick={(fa) => {
          void pin({ player: fa.player_id, drop: menuPlayer.id, from: menu.from });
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
        answer={market.data?.market ?? null}
        pool={marketPool}
        stats={marketStats}
        categories={source.format === "categories"}
        loading={market.loading}
        failed={market.failed}
        addFrom={addFrom}
        lineupMode={mode}
        mode={marketMode}
        onMode={setMarketMode}
        day={marketDay}
        // A phone's pager moves with it, so a drawer left on the old day closes (showDay).
        onDay={phoneDaily ? showDay : (d) => setFocusPick(d)}
        breakouts={data.breakouts}
        breakoutsLoading={data.breakoutsLoading}
        offers={offers.data?.market ?? null}
        offersFailed={offers.failed}
        nameOf={nameOf}
        avgOf={avgOf}
        seasonOf={seasonOf}
        pinned={pinned}
        pinnedBlocked={answer?.tray.find((c) => c.add)?.add?.refusal ?? null}
        scheduled={scheduledFa}
        // A pick keeps its day while it stays on the same free agent; a new one is made now.
        onHover={(pick) => setHover(pick ? { ...pick, from: pinned?.player === pick.player ? pinned.from : null } : null)}
        onPin={(pick) => {
          setHover(null);
          void pin(pick ? { ...pick, from: pinned?.player === pick.player ? pinned.from : null } : null);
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
      <SignedOut
        title="See your week"
        sub="Your matchup day by day: who plays when, who is worth picking up, and how the week is likely to end."
        desk={WEEK_DESK}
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
        columns={race.columns}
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
    ) : ahead ? (
      <AheadTape grid={grid} stagedDelta={answer?.gains.staged ?? 0} stagedCount={moveCount} edge={edge} onBack={ahead.onBack} />
    ) : (
      <Tape
        grid={grid}
        stagedDelta={answer?.gains.staged ?? 0}
        stagedCount={moveCount}
        dropCount={drops.length}
        previewDelta={answer?.gains.preview ?? null}
        tonight={tonight}
        adds={answer?.adds ?? null}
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
          oneDay
            ? null
            : view === "players"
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
                  week: ahead ? null : { on: matchupScope === "week", onSelect: () => setMatchupScope("week") },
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
        bestGain={mode === "espn" ? answer?.gains.best ?? 0 : 0}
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
        marketButton={!phoneDaily && does.market}
        phoneMarket={
          phoneDaily && dealing
            ? {
                summary:
                  marketOpen && market.data
                    ? marketSummary({ mode: marketMode, found: market.data.pool.length, breakouts: data.breakouts, room: market.data.market.room })
                    : "free agents, ranked by what they add to your week",
              }
            : null
        }
        kind={kind}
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
          answer?.matchup ? (
            <MatchupView
              view={answer.matchup}
              source={source}
              day={focusDay ?? defaultFocus}
              todayIndex={todayIndex}
              onDay={(d) => setFocusPick(d)}
              scope={matchupScope}
              onScope={ahead ? undefined : setMatchupScope}
              onPlayer={does.stats ? toggleStats : undefined}
              playerDoor={playerDoor}
            />
          ) : null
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
            market={!dealing ? null : { open: marketOpen, node: marketPane }}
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
            onReplace={dealing ? openReplace : undefined}
            drag={drag}
            mode={mode}
            onStats={does.stats ? toggleStats : undefined}
            protectedIds={protectedIds}
            readOnly={!!past}
          />
        )}
        {trayDays.length ? (
          <Tray
            days={trayDays}
            blocked={blocked}
            sendingDay={sendingDay}
            onUnstage={(day, player) => void press({ do: "unmove", day, player })}
            onUndrop={(id) => void undrop(id)}
            onDiscardDay={(day) => {
              const adding = (pinned?.from ?? nowColumn) === day && pinned != null;
              if (day === nowColumn) {
                // Today's column holds the drops: they go with it, and so does an add made now.
                setDropErrors({});
                void press({ do: "sent", days: day === NOW_DAY ? [] : [day], drops, add: adding });
                return;
              }
              if (adding) void pin(null);
              void press({ do: "clear", day });
            }}
            onDiscardAll={() => {
              setDropErrors({});
              void press({ do: "reset" });
            }}
            onTiming={(day) => pinned && void pin({ player: pinned.player, drop: pinned.drop ?? pinned.took, from: day })}
            onCancelSwap={() => void pin(null)}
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

  // What the status line says of the week on screen.
  const first = source?.days[0] ?? null;
  const note = past
    ? source && `Week ${source.period} is over · each day as its lineups stood · read-only`
    : ahead
      ? source && first && `Week ${source.period} starts ${dayName(first)} · both rosters as they are now · adds and drops stay on the week under way`
      : trip?.staged && trip.alone && !trayEmpty
        ? "From Home · send this and you go back to your teams"
        : null;

  // Sample data and a finished week never move, and the other states have a way on of their own.
  const rereads = !data.demo && !past && (data.status === "ready" || data.status === "empty");

  return (
    <SportProvider sport={sport.key}>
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
                end: sport.lastDate(source.days[source.days.length - 1].date),
                opp: source.opp.name || null,
                final: past?.final ?? null,
              }
            : null
        }
        weeks={data.weeks}
        liveGames={liveMine}
        demo={data.demo ? sport.key : null}
        onRefresh={rereads ? data.refetch : null}
        container={root}
      />
      {body}
      <StatusLine
        watch={data.updatedFrom}
        demo={data.demo}
        week={kind}
        oneDay={oneDay}
        terminal={!hidden}
        note={note}
      />

      {phoneDaily ? null : playerMenu}

      <LaneSheet
        player={laneFor}
        container={root}
        demo={data.demo}
        onClose={closeLaneSheet}
        load={() => data.planLane(laneFor!.id)}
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
    </SportProvider>
  );
}
