"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGroup } from "motion/react";
import { keepPreviousData, useQuery, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchupKeys, usePastWeeksQuery, useUpcomingWeeksQuery } from "@cv/core/hooks/useMatchup";
import { useCancelPickupMutation, useScheduledPickupsQuery } from "@cv/core/hooks/useScheduledPickups";
import { useClearHoldMutation, useTeamHoldsQuery } from "@cv/core/hooks/useTeamHolds";
import { useRosterProtectionsQuery, useSetProtectionMutation } from "@cv/core/hooks/useRosterProtections";
import { useAiCheckinsQuery } from "@cv/core/hooks/useAi";
import { autopilotLive } from "@cv/core/lib/ai-autonomy";
import { useViewer } from "@cv/core/lib/viewer";
import { GUEST_BLOCK, isReadOnly, sendBlock, type SendBlock } from "@cv/core/lib/send-block";
import type { TeamHold } from "@cv/core/types/team-hold";
import {
  useStartStreamLaneMutation,
  useStopStreamLaneMutation,
  useStreamLanesQuery,
  useUpdateStreamLaneMutation,
} from "@cv/core/hooks/useStreamLanes";
import {
  getPlayerLines,
  getSamplePlayerLines,
  getSampleWeek,
  planStreamLane,
  postSampleActions,
  postSampleDesk,
  postSampleLanePlan,
  postSampleMarket,
  postWeekDesk,
  postWeekDeskMarket,
} from "@cv/core/lib/generated/calls";
import { useConnectionsQuery } from "@cv/core/hooks/useConnections";
import { useDailyActionsQuery } from "@cv/core/hooks/useDailyActions";
import { useSelectedTeam } from "@cv/core/hooks/useSelectedTeam";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { userMessage } from "@cv/core/lib/api-error";
import { connectionForTeam, connectionTitle, providerLabel, returnPath, teamName, teamTag, withoutYahooReturn, yahooReturn, type YahooReturn } from "@cv/core/lib/account";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { sportOf, type SportKey } from "@cv/core/lib/sports";
import { yahooConnectErrorMessage } from "@cv/core/lib/yahoo-connect";
import { AddTeamTray, type AddStart } from "@/components/account/AddTeamTray";
import type { Reread } from "@/components/desk/RefreshButton";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { useTerminal } from "@/components/desk/useTerminal";
import { useDemoAutopilot, useLiveAddTeam } from "@/components/account/useAccountModels";
import type { DeskTeam } from "@/components/desk/TeamSwitch";
import type { BreakoutCandidateResp } from "@cv/core/types/breakout";
import type { DailyActionsData } from "@cv/core/types/daily-actions";
import type { PastWeek, WeekFinal } from "@cv/core/types/matchup";
import type { PlayerLinesData } from "@cv/core/types/player-lines";
import type { ScheduledPickupList } from "@cv/core/types/scheduled-pickup";
import type { LaneNotify, StreamLaneList, StreamLanePlan, StreamLaneUpdateRequest } from "@cv/core/types/stream-lane";
import type { StatWindow } from "@cv/core/lib/statWindow";
import type { WeekDeskData } from "@cv/core/types/week-desk";
import { useBreakoutStreamersQuery } from "@cv/core/hooks/useBreakoutStreamers";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { begun, currentWeek, standing, type WeekPick } from "@cv/core/lib/season-weeks";
import { weekAddress, withoutWeekAddress } from "@cv/core/lib/week-address";
import { NO_PROTECTED, nothingStaged, type DeskIo } from "@cv/core/lib/week-desk-link";
import { useLineupWrites, useRosterWrites, type LineupWrites, type RosterWrites } from "@cv/core/desks/week/useTeamWrites";
import { DEMO_TEAM, demoSend, useDemoWeek, useDemoWrites } from "@cv/core/desks/week/useDemoWeek";
import { useWeekDesk, type WeekDesk } from "@cv/core/desks/week/useWeekDesk";
import { WeekTerminal } from "./WeekTerminal";
import type { WeekView } from "./Chrome";
import type { WeekPickerModel } from "./WeekPicker";
import type { MarketMode } from "./Market";

/** Where the desk's team stands: its week read, being read, or why it can't be. */
export type TerminalStatus = "ready" | "loading" | "signed-out" | "no-team" | "error" | "empty";

export type TeamOption = DeskTeam;

/** Something the team's account needs before its week can be read, and the way there. */
export interface BarNotice {
  text: string;
  action: string;
  onAction: () => void;
}

/** Today's moves (the strip in the tape), and how to read them again. */
export interface TodayActions {
  data: DailyActionsData | null;
  error: string | null;
  /** Read them again; resolves with whether that read came back. */
  refetch: () => Promise<boolean>;
}

/** Everything the Week desk needs from outside: its line to the server, the lists beside the week, and the writes. */
export interface TerminalData extends RosterWrites {
  demo: boolean;
  status: TerminalStatus;
  message: string | null;
  teamId: number | null;
  /** What the team's league plays, for the desk to go by until the week is in and says so itself. */
  sport?: SportKey;
  /** The week and everything staged on it, worked out on the server. */
  desk: WeekDesk;
  /** Where its market's answers are cached. */
  marketKey: QueryKey;
  /** Players' averages over a stat window, by nba.com id, and where they are cached. */
  linesKey: QueryKey;
  readLines: (nbaIds: readonly number[], window: StatWindow, signal: AbortSignal) => Promise<PlayerLinesData>;
  /** Changes with whatever the server reads of the team beside the week, so the desk draws again. */
  marks: string;
  lineup: LineupWrites;
  /** Scheduled pickups (ESPN teams): pending, soonest first, and those settled in the last week. */
  pickups: ScheduledPickupList;
  /** Stream lanes (ESPN teams): the open ones (up to four, one per spot, oldest first) and those ended this week. */
  lanes: StreamLaneList;
  /** The players the user protected (ESPN ids; ESPN teams): the roster lock. */
  protectedIds: ReadonlySet<number>;
  teams: TeamOption[];
  selectTeam: (id: number) => void;
  /** Opens the add-team flow on this desk; null in the demo. */
  addTeam: (() => void) | null;
  notice: BarNotice | null;
  /** Nothing on this team can be sent, whatever is staged: why, and the way past it. */
  readOnly: SendBlock | null;
  /** Dime Autopilot is running the team in view: the bar carries its mark. */
  autopilot: boolean;
  /**
   * The queries whose last answer the status line reports ("Updated 2 min ago").
   * It subscribes to them itself, so a poll re-renders the line, not the desk.
   */
  updatedFrom: readonly QueryKey[];
  refetch: Reread;
  /** Breakout candidates (league-blind), once asked for. */
  breakouts: BreakoutCandidateResp[];
  breakoutsLoading: boolean;
  requestBreakouts: () => void;
  cancelPickup: (id: number) => void;
  /** The pickup being cancelled, while that request is out. */
  cancelling: number | null;
  /** What a lane on this player's spot would do (a dry run). */
  planLane: (playerId: number) => Promise<StreamLanePlan>;
  /** Start one. Resolves "ok", or "refused" with `laneError` set. */
  startLane: (playerId: number, notify: LaneNotify, plan: StreamLanePlan) => Promise<"ok" | "refused">;
  startingLane: boolean;
  laneError: string | null;
  clearLaneError: () => void;
  /** Pause, resume, or change how it tells you. */
  updateLane: (laneId: number, body: StreamLaneUpdateRequest) => void;
  stopLane: (laneId: number) => Promise<"ok" | "refused">;
  /** A lane change (pause, resume, notify, stop) while that request is out. */
  laneBusy: boolean;
  /** Dime's holds (ESPN teams): one player over some days each, with its reason. */
  holds: readonly TeamHold[];
  clearHold: (holdId: number) => void;
  /** The hold being cleared, while that request is out. */
  clearingHold: number | null;
  /** Protect or unprotect him. Protecting cancels the pickups dropping him and stops the lanes on his spot. */
  setProtected: (playerId: number, on: boolean) => Promise<"ok" | "refused">;
  /** The player being protected or unprotected, while that request is out. */
  protecting: number | null;
  /** Today's moves (ESPN teams); null where there are none to read. */
  actions: TodayActions | null;
  /** The bar's week picker (ESPN teams); null where no other week can be opened. */
  weeks: WeekPickerModel | null;
  /** A finished week is on screen (read-only): how it ended, and the way back to the week under way. */
  past: PastView | null;
  /** A later week is on screen (its lineups can be set, and nothing else): the way back. */
  ahead: AheadView | null;
}

export interface PastView {
  final: WeekFinal | null;
  onBack: () => void;
}

export interface AheadView {
  onBack: () => void;
}

const NONE_STAGED: ReadonlySet<number> = new Set();
/** The demo has no Dime to set holds. */
const NO_HOLDS: readonly TeamHold[] = [];

/** The demo's status line watches no query (and a signed-out desk has none to watch). */
const NOTHING_WATCHED: readonly QueryKey[] = [];

const refused = () => Promise.resolve("refused" as const);
const OVER = "A finished week can't be changed";
const NOT_YET = "Adds, drops and lanes are made on the week under way";
const NO_PICKUPS: ScheduledPickupList = { pending: [], recent: [] };
const NO_LANES: StreamLaneList = { open: [], recent: [] };

/** A week whose lineups take no changes. */
const noLineups = (why: string): LineupWrites => ({
  apply: () => Promise.reject(new Error(why)),
  settle: () => {},
  refresh: async () => null,
});

/** Nothing is made of free agents here (adds, drops, pickups, lanes, today's moves): each is refused with `why`. */
const undealt = (why: string) =>
  ({
    breakouts: NO_BREAKOUTS,
    breakoutsLoading: false,
    requestBreakouts: () => {},
    transact: () => Promise.resolve({ status: "refused", message: why }),
    pickups: NO_PICKUPS,
    schedulePickup: refused,
    scheduleError: null,
    clearScheduleError: () => {},
    cancelPickup: () => {},
    cancelling: null,
    lanes: NO_LANES,
    planLane: () => Promise.reject(new Error(why)),
    startLane: refused,
    startingLane: false,
    laneError: null,
    clearLaneError: () => {},
    updateLane: () => {},
    stopLane: refused,
    laneBusy: false,
    setProtected: refused,
    protecting: null,
    actions: null,
  }) satisfies Partial<TerminalData>;

/** Nothing that changes a week is on: no lineups to write, nobody held or protected. */
const settled = (why: string) =>
  ({
    marks: "",
    lineup: noLineups(why),
    holds: NO_HOLDS,
    clearHold: () => {},
    clearingHold: null,
    protectedIds: NO_PROTECTED,
  }) satisfies Partial<TerminalData>;

/** Where a desk's first read stands, once there is a team to read. */
function deskStatus(desk: WeekDesk): Pick<TerminalData, "status" | "message"> {
  if (desk.loading) return { status: "loading", message: null };
  if (desk.error) return { status: "error", message: userMessage(desk.error, "Couldn't load this week") };
  if (!desk.data?.desk.source.days.length) return { status: "empty", message: null };
  return { status: "ready", message: null };
}

/** The days of the week under way and its opponent, for the week picker. */
const useCurrentWeek = (data: WeekDeskData | null) => {
  const source = data?.desk.source;
  return useMemo(() => (source ? currentWeek(source) : null), [source]);
};

/**
 * The desk's data for a week other than the one under way: its own days, and nothing of what is made
 * from today on (adds, drops, pickups, lanes, today's moves), which is refused with `why`. `base` is
 * the week under way's (the team, the bar, the picker); `empty` says why a read came back with no days,
 * rather than the preseason's empty state.
 */
function apartData(base: TerminalData, desk: WeekDesk, watch: readonly QueryKey[], { why, empty }: { why: string; empty: string }): TerminalData {
  const read = deskStatus(desk);
  return {
    ...base,
    ...undealt(why),
    // Signed out or teamless, the desk says so whichever week was picked.
    status: base.status === "signed-out" || base.status === "no-team" ? base.status : read.status === "empty" ? "error" : read.status,
    message: read.status === "empty" ? empty : read.message,
    desk,
    updatedFrom: watch,
    refetch: desk.refetch,
  };
}

/** A finished week: its days as stored, nothing to stage or send. */
function pastData(base: TerminalData, desk: WeekDesk, watch: readonly QueryKey[], past: PastView): TerminalData {
  return {
    ...apartData(base, desk, watch, { why: OVER, empty: "No lineups of this week are on record" }),
    ...settled(OVER),
    past,
  };
}

/** A later week: both rosters as they are now, and its days' lineups to set (`lineup` writes them). */
function aheadData(base: TerminalData, desk: WeekDesk, watch: readonly QueryKey[], lineup: LineupWrites, ahead: AheadView): TerminalData {
  return {
    ...apartData(base, desk, watch, { why: NOT_YET, empty: "This week has no opponent yet" }),
    lineup,
    ahead,
  };
}

/** How a finished week ended, off the picker it was picked from. */
const finalOf = (weeks: readonly PastWeek[] | null, period: number | null): WeekFinal | null =>
  weeks?.find((w) => w.matchup_period === period)?.final ?? null;

/** `demo`: the sport whose made-up week is shown, or null for the team's own. */
export function WeekPage({ demo, view, market }: { demo: SportKey | null; view?: WeekView; market?: MarketMode }) {
  if (!demo) return <LiveWeek view={view} market={market} />;
  return sportOf(demo).does.market ? <DemoWeek view={view} market={market} /> : <DemoLook sport={demo} view={view} />;
}

// ---------------------------------------------------------------------------
// Demo: a made-up week on the server, which works it out after everything sent here
// ---------------------------------------------------------------------------

const DEMO_KEY: QueryKey = ["week-demo"];
const DEMO_MARKET: QueryKey = [...DEMO_KEY, "market"];
const DEMO_LINES: QueryKey = [...DEMO_KEY, "lines"];
/** Everyone in the demo comes in one answer, whoever is asked for. */
const readSampleLines: TerminalData["readLines"] = (_nbaIds, window, signal) =>
  getSamplePlayerLines({ signal, query: { window } });

/** The demo's desk: the week under way, or a finished one. The tray, the lanes and the terminal all send to it. */
const demoIo = (period?: number): DeskIo => ({
  key: [...DEMO_KEY, "desk", period ?? "now"],
  changes: "never",
  desk: (body, signal) =>
    postSampleDesk({ signal, body: { ...body, period, sent: period ? [] : useDemoWeek.getState().sent } }, null),
  market: (body, signal) => postSampleMarket({ signal, body: { ...body, sent: useDemoWeek.getState().sent } }, null),
});
const DEMO_NOW = demoIo();
const NONE_AHEAD: WeekPickerModel["ahead"] = { weeks: [], error: null, onRetry: () => {} };

function DemoWeek({ view, market }: { view?: WeekView; market?: MarketMode }) {
  // The week and its writes are shared with the terminal: a swap made there shows here.
  const sent = useDemoWeek((s) => s.sent);
  const pickups = useDemoWeek((s) => s.pickups);
  const lanes = useDemoWeek((s) => s.lanes);
  const protectedIds = useDemoWeek((s) => s.protectedIds);
  const writes = useDemoWrites();
  const desk = useWeekDesk(DEMO_NOW);
  const aboutRead = useQuery({
    queryKey: [...DEMO_KEY, "about"],
    queryFn: ({ signal }) => getSampleWeek({ signal }),
    staleTime: Infinity,
    meta: { toast: false },
  });
  const { data: about, refetch: readAbout } = aboutRead;
  const actions = useQuery({
    queryKey: [...DEMO_KEY, "actions", sent],
    queryFn: ({ signal }) => postSampleActions({ signal, body: { sent } }),
    staleTime: Infinity,
    // The last ones stand until the week's as it now is are worked out.
    placeholderData: keepPreviousData,
    meta: { toast: false },
  });
  const [laneOut, setLaneOut] = useState(false);
  const [laneError, setLaneError] = useState<string | null>(null);

  const scheduleWrite = writes.roster.schedulePickup;
  const dayName = useLatestCallback((day: number) => desk.data?.desk.source.days[day]?.dow ?? "that day");
  const schedulePickup = useCallback<RosterWrites["schedulePickup"]>(
    async (add, drop, day) => {
      const r = await scheduleWrite(add, drop, day);
      if (r === "ok") toast.success(`Pickup of ${add.name} scheduled for ${dayName(day)} (demo)`);
      return r;
    },
    [scheduleWrite, dayName]
  );
  /** Send something that isn't the tray's, and say how it went. */
  const send = useCallback(async (what: Parameters<typeof demoSend>[0], done: string) => {
    try {
      await demoSend(what);
      toast.success(`${done} (demo)`);
      return "ok" as const;
    } catch (err) {
      toast.error(userMessage(err));
      return "refused" as const;
    }
  }, []);
  const startLane = useCallback(async (player: number, notify: LaneNotify, plan: StreamLanePlan) => {
    setLaneOut(true);
    setLaneError(null);
    try {
      await demoSend({ do: "lane", player, notify, plan: { ...plan } });
      toast.success(`Streaming ${plan.holder.name}'s spot (demo: nothing runs)`);
      return "ok" as const;
    } catch (err) {
      setLaneError(userMessage(err));
      return "refused" as const;
    } finally {
      setLaneOut(false);
    }
  }, []);
  // The roster lock, as the server does it: protecting cancels his pickups and stops the lanes on his spot.
  const setProtected = useCallback(
    (player: number, on: boolean) => {
      const name = desk.data?.desk.source.mine.find((p) => p.id === player)?.name ?? "the player";
      const gone = on
        ? [
            ...lanes.open.filter((l) => l.holder.player_id === player).map(() => `the stream lane on ${name}'s spot`),
            ...pickups.filter((p) => p.drop?.player_id === player && p.lane_id == null).map((p) => `the pickup of ${p.add.name}`),
          ]
        : [];
      return send(
        { do: on ? "protect" : "unprotect", player },
        on ? `Protected ${name}${gone.length ? `; cancelled ${gone.join(" and ")}` : ""}` : `${name} is no longer protected`
      );
    },
    [desk.data, lanes.open, pickups, send]
  );

  // The week picker: the demo's finished weeks, always at hand. It has none still to come.
  const [pastPick, setPastPick] = useState<number | null>(null);
  const pastIo = useMemo(() => (pastPick != null ? demoIo(pastPick) : null), [pastPick]);
  const pastDesk = useWeekDesk(pastIo);
  const current = useCurrentWeek(desk.data);
  const pastWeeks = about?.past_weeks ?? null;
  const pastWeeksError = aboutRead.error ? userMessage(aboutRead.error, "Couldn't read the finished weeks") : null;
  const weeks = useMemo<WeekPickerModel>(
    () => ({
      current,
      past: { weeks: pastWeeks, error: pastWeeksError, onRetry: () => void readAbout() },
      ahead: NONE_AHEAD,
      picked: pastPick != null ? { period: pastPick, kind: "past" } : null,
      staged: NONE_STAGED,
      onOpen: () => {},
      onPick: (pick) => setPastPick(pick?.period ?? null),
    }),
    [current, pastWeeks, pastWeeksError, pastPick, readAbout]
  );
  const lastView = useRef<WeekView>(view ?? "daily");
  const rememberView = useCallback((v: WeekView) => {
    lastView.current = v;
  }, []);

  const autopilot = useDemoAutopilot(DEMO_TEAM.id);
  const roster = desk.data?.desk.source.mine;
  const breakouts = useMemo(
    () => (about?.breakouts ?? NO_BREAKOUTS).filter((b) => !roster?.some((p) => p.id === b.beneficiary.player_id)),
    [about, roster]
  );
  const data: TerminalData = {
    demo: true,
    ...deskStatus(desk),
    teamId: DEMO_TEAM.id,
    desk,
    marketKey: DEMO_MARKET,
    linesKey: DEMO_LINES,
    readLines: readSampleLines,
    marks: String(sent.length),
    lineup: writes.lineup,
    ...writes.roster,
    pickups: useMemo(() => ({ pending: pickups, recent: [] }), [pickups]),
    lanes,
    protectedIds,
    teams: [DEMO_TEAM],
    selectTeam: () => {},
    addTeam: null,
    notice: null,
    readOnly: null,
    autopilot,
    updatedFrom: NOTHING_WATCHED,
    refetch: desk.refetch,
    breakouts,
    breakoutsLoading: about === undefined,
    requestBreakouts: () => {},
    schedulePickup,
    cancelPickup: (id) => void send({ do: "cancel_pickup", id }, "Pickup cancelled"),
    cancelling: null,
    planLane: (player) => postSampleLanePlan({ body: { player_id: player, sent } }),
    startLane,
    startingLane: laneOut,
    laneError,
    clearLaneError: useCallback(() => setLaneError(null), []),
    updateLane: (id, body) =>
      void send(
        { do: "update_lane", id, status: body.status, notify: body.notify },
        body.status === "paused" ? "Stream lane paused" : body.status === "active" ? "Stream lane resumed" : "Stream lane updated"
      ),
    stopLane: (id) => send({ do: "stop_lane", id }, "Stream lane stopped"),
    laneBusy: false,
    holds: NO_HOLDS,
    clearHold: () => {},
    clearingHold: null,
    setProtected,
    protecting: null,
    actions: {
      data: actions.data ?? null,
      error: actions.error && !actions.data ? userMessage(actions.error, "Couldn't work out today's moves") : null,
      refetch: () => actions.refetch().then((r) => !r.isError),
    },
    weeks,
    past: null,
    ahead: null,
  };

  // A finished week opens beside the week under way, which stays as it was (staged moves and all).
  return (
    <>
      <WeekTerminal data={data} initialView={view} initialMarket={market} hidden={pastPick != null} onView={rememberView} />
      {pastPick != null ? (
        <WeekTerminal
          key={`past-${pastPick}`}
          data={pastData(data, pastDesk, NOTHING_WATCHED, { final: finalOf(pastWeeks, pastPick), onBack: () => setPastPick(null) })}
          initialView={lastView.current}
        />
      ) : null}
    </>
  );
}

/** The demo of a sport whose leagues take no sends yet: a week to look at. */
function DemoLook({ sport, view }: { sport: SportKey; view?: WeekView }) {
  const team = DEMO_TEAMS[sport];
  const io = useMemo<DeskIo>(
    () => ({
      key: [...DEMO_KEY, "desk", sport],
      changes: "never",
      desk: (body, signal) => postSampleDesk({ signal, body: { ...body, sport } }, null),
      market: async () => null,
    }),
    [sport]
  );
  const desk = useWeekDesk(io);
  const block = sendBlock("sport_not_supported", team.id);
  return (
    <WeekTerminal
      data={{
        demo: true,
        ...deskStatus(desk),
        teamId: team.id,
        sport,
        desk,
        marketKey: DEMO_MARKET,
        linesKey: DEMO_LINES,
        readLines: readSampleLines,
        ...settled(block.why),
        ...undealt(block.why),
        teams: [team],
        selectTeam: () => {},
        addTeam: null,
        notice: null,
        readOnly: block,
        autopilot: false,
        updatedFrom: NOTHING_WATCHED,
        refetch: desk.refetch,
        weeks: null,
        past: null,
        ahead: null,
      }}
      initialView={view}
    />
  );
}

// ---------------------------------------------------------------------------
// Live: the selected team's week from the API
// ---------------------------------------------------------------------------

const START_PROVIDER: AddStart = { step: "provider" };
const LOADING = { status: "loading", message: null } as const;

const deskKey = (teamId: number, pick?: WeekPick) =>
  !pick
    ? matchupKeys.desk(teamId)
    : pick.kind === "past"
      ? matchupKeys.pastDesk(teamId, pick.period)
      : matchupKeys.aheadDesk(teamId, pick.period);

/** A team's desk: the week under way, or another one, where nothing is live and no free agent is weighed. */
const teamIo = (getToken: ReturnType<typeof useViewer>["getToken"], teamId: number, pick?: WeekPick): DeskIo => ({
  key: deskKey(teamId, pick),
  changes: !pick ? undefined : pick.kind === "past" ? "never" : "elsewhere",
  desk: (body, signal) =>
    postWeekDesk({ getToken, signal, path: { team_id: teamId }, body: { ...body, period: pick?.period } }, null),
  market: async (body, signal) =>
    pick ? null : postWeekDeskMarket({ getToken, signal, path: { team_id: teamId }, body }, null),
});

/**
 * A later week, in a terminal of its own: its own line to the server and its own lineup writes, so
 * what is staged on it stands beside what is staged on the week under way. `onStaged` hears whether
 * anything is, or is about to be: a press still out when the week is left would be lost with it.
 */
function AheadWeek({
  base,
  teamId,
  period,
  getToken,
  hidden,
  initialView,
  onView,
  onBack,
  onStaged,
}: {
  base: TerminalData;
  teamId: number;
  period: number;
  getToken: ReturnType<typeof useViewer>["getToken"];
  hidden: boolean;
  initialView: WeekView;
  onView: (view: WeekView) => void;
  onBack: () => void;
  onStaged: (period: number, staged: boolean) => void;
}) {
  const io = useMemo(() => teamIo(getToken, teamId, { period, kind: "ahead" }), [getToken, teamId, period]);
  const desk = useWeekDesk(io);
  const periods = desk.data?.periods;
  const periodOf = useCallback((day: number) => periods?.[day] ?? null, [periods]);
  const lineup = useLineupWrites(teamId, null, periodOf);
  const staged = desk.pressing || !nothingStaged(desk.choices);
  useEffect(() => {
    if (!staged) return;
    onStaged(period, true);
    return () => onStaged(period, false);
  }, [onStaged, period, staged]);
  const watch = useMemo(() => [io.key], [io]);
  // Two weeks can be mounted with one of them hidden, and motion pairs elements by their layoutId: without a
  // group of its own, the hidden week would keep the other's players and leave its rows without names.
  return (
    <LayoutGroup id={`week-${period}`}>
      <WeekTerminal data={aheadData(base, desk, watch, lineup, { onBack })} initialView={initialView} hidden={hidden} onView={onView} />
    </LayoutGroup>
  );
}

// Stable stand-ins for lists not loaded yet: a fresh [] each render would re-rank the market.
const NO_BREAKOUTS: BreakoutCandidateResp[] = [];

/** This page's address with another query, bare flags (`?market`) kept bare. Nothing is loaded. */
function replaceSearch(search: URLSearchParams) {
  const qs = search.toString().replace(/=(&|$)/g, "$1");
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
}

function LiveWeek({ view, market }: { view?: WeekView; market?: MarketMode }) {
  const { isLoaded, isSignedIn, getToken, guest } = useViewer();
  const pathname = usePathname();
  const router = useRouter();
  const selected = useSelectedTeam();
  const setSelectedTeam = useUIStore((s) => s.setSelectedTeam);
  const connections = useConnectionsQuery();
  const addModel = useLiveAddTeam();
  const [add, setAdd] = useState<AddStart | null>(null);
  // The saved team, if it is still one of yours; else the first. Nothing picked is a state, not a wait.
  const teamId = selected.teamId;
  const teamsLoaded = isSignedIn === true && !selected.isLoading && !selected.teamsError;
  useEffect(() => {
    if (!teamsLoaded || selected.teams.length === 0) return;
    if (teamId == null || !selected.teams.some((t) => t.team_id === teamId)) setSelectedTeam(selected.teams[0].team_id);
  }, [teamsLoaded, selected.teams, teamId, setSelectedTeam]);

  // An address that names a team (`cv nav`): the desk opens on it, turned to the day it names. It is
  // used up, so a reload or another team picked here isn't pulled back to it.
  const query = useSearchParams().toString();
  useEffect(() => {
    if (!teamsLoaded) return;
    const search = new URLSearchParams(window.location.search);
    const address = weekAddress(search, selected.teams.map((t) => t.team_id));
    if (!address) return;
    replaceSearch(withoutWeekAddress(search));
    if (address === "unknown") {
      toast.error("That link's team isn't on this account");
      return;
    }
    setSelectedTeam(address.teamId);
    useTerminal.getState().setPendingDay(address.day ? { teamId: address.teamId, key: address.day } : null);
  }, [query, teamsLoaded, selected.teams, setSelectedTeam]);
  // A day asked for on a team that gave way to another before its week arrived: not turned to later.
  useEffect(() => {
    const { pendingDay, setPendingDay } = useTerminal.getState();
    if (pendingDay && pendingDay.teamId !== useUIStore.getState().selectedTeam) setPendingDay(null);
  }, [teamId]);

  // Back from Yahoo's sign-in: the callback appended its verdict to this URL.
  const [arrival, setArrival] = useState<YahooReturn | null | undefined>(undefined);
  useEffect(() => {
    if (arrival !== undefined) return;
    const search = new URLSearchParams(window.location.search);
    const back = yahooReturn(search);
    setArrival(back);
    if (!back) return;
    replaceSearch(withoutYahooReturn(search));
    if (back.kind === "connected") {
      toast.success("Yahoo account connected. Pick the league and the team.");
      setAdd({ step: "yahoo-league", connectionId: back.connectionId });
    } else {
      toast.error(yahooConnectErrorMessage(back.code));
    }
  }, [arrival]);

  // The week: every ask goes to the team in view, with whatever token Clerk has then.
  const token = useLatestCallback(getToken);
  const reads = isSignedIn === true && teamId != null;
  const io = useMemo(() => (reads ? teamIo(token, teamId) : null), [reads, token, teamId]);
  const desk = useWeekDesk(io);
  const week = desk.data;
  const periods = week?.periods;
  const periodOf = useCallback((day: number) => periods?.[day] ?? null, [periods]);
  const lineup = useLineupWrites(teamId, week?.today_day ?? null, periodOf);
  const roster = useRosterWrites(teamId, periodOf);
  // What the desk reads beside the week goes by the provider and by the sport: another week, and what is
  // made of free agents (pickups, lanes, protections, holds, today's moves).
  const { does } = selected.sport;
  const espn = selected.provider === "espn";
  const browses = espn && does.weeks;
  const deals = espn && does.market;
  // Another week picked in the bar: a finished one, read from the stored lineups and shown read-only,
  // or a later one, its lineups to set. It belongs to the team it was picked on.
  const [pick, setPick] = useState<(WeekPick & { team: number }) | null>(null);
  const current = useCurrentWeek(week);
  const picked = useMemo(
    () => (browses && pick?.team === teamId ? standing({ period: pick.period, kind: pick.kind }, current) : null),
    [browses, pick, teamId, current]
  );
  const pastPeriod = picked?.kind === "past" ? picked.period : null;
  const aheadPeriod = picked?.kind === "ahead" ? picked.period : null;
  const thisWeek = useCallback(() => setPick(null), []);
  // The later weeks with something staged stay behind the one on screen, as the week under way does.
  const [stagedOn, setStagedOn] = useState<{ team: number | null; periods: ReadonlySet<number> }>({ team: null, periods: NONE_STAGED });
  const staged = stagedOn.team === teamId ? stagedOn.periods : NONE_STAGED;
  const onStaged = useCallback(
    (period: number, on: boolean) =>
      setStagedOn((prev) => {
        const had = prev.team === teamId ? prev.periods : NONE_STAGED;
        if (had.has(period) === on) return prev;
        const periods = new Set(had);
        if (on) periods.add(period);
        else periods.delete(period);
        return { team: teamId, periods };
      }),
    [teamId]
  );
  const aheadPeriods = useMemo(
    () =>
      [...new Set([...staged, ...(aheadPeriod != null ? [aheadPeriod] : [])])]
        .filter((period) => current == null || period > current.period)
        .sort((a, b) => a - b),
    [staged, aheadPeriod, current]
  );
  // A desk left open while ESPN turned to the next week: that week is the one under way now, on a desk of
  // its own, and what was staged on it as a later one goes with the desk it was staged on.
  useEffect(() => {
    for (const period of begun(staged, current)) toast.info(`Week ${period} has begun. The moves you had staged on it weren't sent, so stage them again.`);
  }, [staged, current]);
  const [wantWeeks, setWantWeeks] = useState(false);
  const pastWeeks = usePastWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const upcomingWeeks = useUpcomingWeeksQuery(browses ? teamId : null, current?.period ?? null, wantWeeks);
  const pastIo = useMemo(
    () => (reads && pastPeriod != null ? teamIo(token, teamId, { period: pastPeriod, kind: "past" }) : null),
    [reads, token, teamId, pastPeriod]
  );
  const pastDesk = useWeekDesk(pastIo);
  const lastView = useRef<WeekView>(view ?? "daily");
  const rememberView = useCallback((v: WeekView) => {
    lastView.current = v;
  }, []);
  const [wantBreakouts, setWantBreakouts] = useState(false);
  const breakouts = useBreakoutStreamersQuery(30, wantBreakouts);
  // Today's moves wait for the week: it is what the desk paints first, and this is the heaviest read.
  const todayBoard = week?.today_day != null ? week.boards?.[week.today_day] ?? null : null;
  const actions = useDailyActionsQuery(teamId, selected.provider, { enabled: week != null && deals, board: todayBoard });
  const pickups = useScheduledPickupsQuery(deals ? teamId : null).data;
  const lanes = useStreamLanesQuery(deals ? teamId : null).data;
  const protectedPlayers = useRosterProtectionsQuery(deals ? teamId : null).data.players;
  const protectedIds = useMemo(
    () => (deals && protectedPlayers.length ? new Set(protectedPlayers.map((p) => p.espn_id)) : NO_PROTECTED),
    [deals, protectedPlayers]
  );
  const marks = useMemo(
    () =>
      JSON.stringify([
        [...protectedIds],
        pickups.pending.map((p) => p.id),
        lanes.open.map((l) => [l.id, l.status, l.holder.player_id, l.projection?.as_of, l.events.length]),
      ]),
    [protectedIds, pickups, lanes]
  );
  const pickupCancel = useCancelPickupMutation(teamId ?? 0);
  const holds = useTeamHoldsQuery(deals ? teamId : null);
  // Dime's teams, read only for an account on the AI desk (the holds say whether this one is), so nobody
  // else's desk asks: the bar carries autopilot's mark while it runs the team in view.
  const dime = useAiCheckinsQuery(holds.data.enabled);
  const autopilot = autopilotLive(dime.data?.teams.find((t) => t.team_id === teamId), dime.data?.acting ?? null);
  const holdClear = useClearHoldMutation(teamId ?? 0);
  const protect = useSetProtectionMutation(teamId ?? 0);
  const laneStart = useStartStreamLaneMutation(teamId ?? 0);
  const laneUpdate = useUpdateStreamLaneMutation(teamId ?? 0);
  const laneStop = useStopStreamLaneMutation(teamId ?? 0);

  const cancelMutate = pickupCancel.mutate;
  const clearHoldMutate = holdClear.mutate;
  const planLane = useCallback(
    async (playerId: number) => {
      if (teamId == null) throw new Error("No team");
      return planStreamLane({ getToken, path: { team_id: teamId }, body: { player_id: playerId } });
    },
    [getToken, teamId]
  );
  const startLaneAsync = laneStart.mutateAsync;
  const startLane = useCallback(
    async (playerId: number, notify: LaneNotify) => {
      try {
        await startLaneAsync({ player_id: playerId, notify });
        return "ok" as const;
      } catch {
        return "refused" as const;
      }
    },
    [startLaneAsync]
  );
  const updateLaneMutate = laneUpdate.mutate;
  const stopLaneAsync = laneStop.mutateAsync;
  const stopLane = useCallback(
    async (laneId: number) => {
      try {
        await stopLaneAsync(laneId);
        return "ok" as const;
      } catch {
        return "refused" as const;
      }
    },
    [stopLaneAsync]
  );

  const protectAsync = protect.mutateAsync;
  const setProtected = useCallback(
    async (playerId: number, on: boolean) => {
      try {
        await protectAsync({ playerId, on });
        return "ok" as const;
      } catch {
        return "refused" as const;
      }
    },
    [protectAsync]
  );

  const connectionData = connections.data;
  const teams = useMemo<TeamOption[]>(
    () =>
      selected.teams.map((t) => {
        const c = connectionForTeam(connectionData ?? [], t.team_id);
        return {
          id: t.team_id,
          name: teamName(t),
          tag: teamTag(t),
          warn: c?.status === "expired" ? `${providerLabel(c.provider)} rejected the ${connectionTitle(c)}'s ${c.provider === "yahoo" ? "login" : "cookies"}` : null,
        };
      }),
    [selected.teams, connectionData]
  );
  const expired = teamId != null ? connectionForTeam(connectionData ?? [], teamId) : null;
  const updatedFrom = useMemo(
    () => (teamId != null ? [matchupKeys.desk(teamId)] : NOTHING_WATCHED),
    [teamId]
  );
  const pastWatch = useMemo(() => (pastIo ? [pastIo.key] : NOTHING_WATCHED), [pastIo]);
  const pastList = pastWeeks.data?.weeks ?? null;
  const pastListError = pastWeeks.error ? userMessage(pastWeeks.error, "Couldn't read the finished weeks") : null;
  const refetchPastList = pastWeeks.refetch;
  const aheadList = upcomingWeeks.data?.weeks ?? null;
  const aheadListError = upcomingWeeks.error ? userMessage(upcomingWeeks.error, "Couldn't read the weeks ahead") : null;
  const refetchAheadList = upcomingWeeks.refetch;
  const weeks = useMemo<WeekPickerModel | null>(
    () =>
      browses && teamId != null
        ? {
            current,
            past: { weeks: pastList, error: pastListError, onRetry: () => void refetchPastList() },
            ahead: { weeks: aheadList, error: aheadListError, onRetry: () => void refetchAheadList() },
            picked,
            staged,
            onOpen: () => setWantWeeks(true),
            onPick: (next) => setPick(next && { ...next, team: teamId }),
          }
        : null,
    [browses, teamId, current, pastList, pastListError, refetchPastList, aheadList, aheadListError, refetchAheadList, picked, staged]
  );
  const shut = todayBoard && !todayBoard.can_write && isReadOnly(todayBoard.write_blocked_reason) ? sendBlock(todayBoard.write_blocked_reason, teamId) : null;
  const readOnly = guest ? GUEST_BLOCK : shut;
  const notice: BarNotice | null =
    expired && expired.status === "expired"
      ? expired.provider === "yahoo"
        ? { text: "Yahoo rejected the login", action: "Open account", onAction: () => router.push(`${ACCOUNT_DESK}?c=${expired.id}`) }
        : { text: "ESPN rejected the cookies", action: "Update", onAction: () => setAdd({ step: "espn-connect", connectionId: expired.id, refresh: true }) }
      : shut?.door
        ? { text: shut.title, action: shut.door.label, onAction: () => router.push(shut.door!.href) }
        : null;

  const { status, message } = !isLoaded
    ? LOADING
    : !isSignedIn
      ? { status: "signed-out" as const, message: null }
      : selected.isLoading
        ? LOADING
        : teamId == null
          ? { status: "no-team" as const, message: null }
          : deskStatus(desk);
  const data: TerminalData = {
    demo: false,
    status,
    message,
    teamId,
    sport: selected.sport.key,
    desk,
    marketKey: matchupKeys.deskMarket(teamId ?? 0),
    linesKey: matchupKeys.playerLines(teamId ?? 0),
    readLines: useCallback(
      (nbaIds, window, signal) =>
        getPlayerLines({
          getToken: token,
          signal,
          path: { team_id: teamId ?? 0 },
          query: { window, nba_ids: [...nbaIds] },
        }),
      [token, teamId]
    ),
    marks,
    lineup,
    ...roster,
    pickups,
    lanes,
    protectedIds,
    teams,
    selectTeam: (id) => setSelectedTeam(id),
    addTeam: () => setAdd(START_PROVIDER),
    notice,
    readOnly,
    autopilot,
    updatedFrom,
    refetch: () => {
      if (wantWeeks) {
        void pastWeeks.refetch();
        void upcomingWeeks.refetch();
      }
      return desk.refetch();
    },
    breakouts: breakouts.data?.candidates ?? NO_BREAKOUTS,
    breakoutsLoading: wantBreakouts && breakouts.isLoading,
    requestBreakouts: () => setWantBreakouts(true),
    cancelPickup: (id) => cancelMutate(id),
    cancelling: pickupCancel.isPending ? pickupCancel.variables ?? null : null,
    planLane,
    startLane,
    startingLane: laneStart.isPending,
    laneError: laneStart.error ? userMessage(laneStart.error) : null,
    clearLaneError: laneStart.reset,
    updateLane: (laneId, body) => updateLaneMutate({ laneId, body }),
    stopLane,
    laneBusy: laneUpdate.isPending || laneStop.isPending,
    holds: holds.data.holds,
    clearHold: (holdId) => clearHoldMutate(holdId),
    clearingHold: holdClear.isPending ? holdClear.variables ?? null : null,
    setProtected,
    protecting: protect.isPending ? protect.variables?.playerId ?? null : null,
    actions:
      deals
        ? {
            data: actions.data ?? null,
            error: actions.error ? userMessage(actions.error, "Couldn't work out today's moves") : null,
            refetch: () => actions.refetch().then((r) => !r.isError),
          }
        : null,
    weeks,
    past: null,
    ahead: null,
  };

  // Everything the terminal holds (staged moves, a picked free agent and its
  // timing, an open confirm, a hovered pickup) is one team's: another team gets
  // a fresh terminal, so nothing staged for one can be sent for the other.
  // Another week opens in a terminal of its own, the week under way's kept
  // out of sight meanwhile, so nothing staged is lost by looking back or ahead.
  return (
    <>
      <WeekTerminal
        key={teamId ?? "none"}
        data={data}
        initialView={view}
        initialMarket={market}
        hidden={picked != null}
        onView={rememberView}
      />
      {pastPeriod != null ? (
        <WeekTerminal
          key={`past-${teamId}-${pastPeriod}`}
          data={pastData(data, pastDesk, pastWatch, { final: finalOf(pastList, pastPeriod), onBack: thisWeek })}
          initialView={lastView.current}
        />
      ) : null}
      {reads
        ? aheadPeriods.map((period) => (
            <AheadWeek
              key={`ahead-${teamId}-${period}`}
              base={data}
              teamId={teamId}
              period={period}
              getToken={token}
              hidden={period !== aheadPeriod}
              initialView={lastView.current}
              onView={rememberView}
              onBack={thisWeek}
              onStaged={onStaged}
            />
          ))
        : null}
      <AddTeamTray
        open={add != null}
        onOpenChange={(o) => {
          if (!o) setAdd(null);
        }}
        model={addModel}
        start={add ?? START_PROVIDER}
        returnTo={returnPath(pathname, new URLSearchParams(typeof window === "undefined" ? "" : window.location.search), ["view", "market"])}
        onAdded={(added) => setSelectedTeam(added.teamId)}
      />
    </>
  );
}
