/** Where the Week desk's asks go: a team's own routes, or the demo's made-up week. The website and the app ask the same way. */
import type { QueryKey } from "@tanstack/react-query";
import { useDemoWeek } from "@cv/core/desks/week/useDemoWeek";
import { matchupKeys } from "@cv/core/hooks/useMatchup";
import {
  getPlayerLines,
  getSamplePlayerLines,
  postSampleDesk,
  postSampleMarket,
  postWeekDesk,
  postWeekDeskMarket,
} from "@cv/core/lib/generated/calls";
import type { WeekPick } from "@cv/core/lib/season-weeks";
import { SPORTS, type SportKey } from "@cv/core/lib/sports";
import type { StatWindow } from "@cv/core/lib/statWindow";
import type { Viewer } from "@cv/core/lib/viewer";
import type { DeskIo } from "@cv/core/lib/week-desk-link";
import type { PlayerLinesData } from "@cv/core/types/player-lines";

/** What the market asks beside the desk: where its answers are kept, and the free agents' averages. */
export interface MarketIo {
  marketKey: QueryKey;
  /** Players' averages over a stat window, by nba.com id, and where they are cached. */
  linesKey: QueryKey;
  readLines: (nbaIds: readonly number[], window: StatWindow, signal: AbortSignal) => Promise<PlayerLinesData>;
}

type GetToken = Viewer["getToken"];

const deskKey = (teamId: number, pick?: WeekPick): QueryKey =>
  !pick
    ? matchupKeys.desk(teamId)
    : pick.kind === "past"
      ? matchupKeys.pastDesk(teamId, pick.period)
      : matchupKeys.aheadDesk(teamId, pick.period);

/** A team's desk: the week under way, or another one, where nothing is live and no free agent is weighed. */
export const teamIo = (getToken: GetToken, teamId: number, pick?: WeekPick): DeskIo => ({
  key: deskKey(teamId, pick),
  changes: !pick ? undefined : pick.kind === "past" ? "never" : "elsewhere",
  desk: (body, signal) =>
    postWeekDesk({ getToken, signal, path: { team_id: teamId }, body: { ...body, period: pick?.period } }, null),
  market: async (body, signal) =>
    pick ? null : postWeekDeskMarket({ getToken, signal, path: { team_id: teamId }, body }, null),
});

export const teamMarketIo = (getToken: GetToken, teamId: number): MarketIo => ({
  marketKey: matchupKeys.deskMarket(teamId),
  linesKey: matchupKeys.playerLines(teamId),
  readLines: (nbaIds, window, signal) =>
    getPlayerLines({ getToken, signal, path: { team_id: teamId }, query: { window, nba_ids: [...nbaIds] } }),
});

// ---- the demo: a made-up week on the server, which works it out after everything sent to it here ----

export const DEMO_KEY: QueryKey = ["week-demo"];

/** The demo's desk: the week under way, or a finished one. The tray, the lanes and the terminal all send to it. */
export const demoIo = (period?: number): DeskIo => ({
  key: [...DEMO_KEY, "desk", period ?? "now"],
  changes: "never",
  desk: (body, signal) =>
    postSampleDesk({ signal, body: { ...body, period, sent: period ? [] : useDemoWeek.getState().sent } }, null),
  market: (body, signal) => postSampleMarket({ signal, body: { ...body, sent: useDemoWeek.getState().sent } }, null),
});

/** The demo of a sport whose leagues take no sends yet: a week to look at, and its free agents where they are known. */
export const demoLookIo = (sport: SportKey): DeskIo => ({
  key: [...DEMO_KEY, "desk", sport],
  changes: "never",
  desk: (body, signal) => postSampleDesk({ signal, body: { ...body, sport } }, null),
  market: async (body, signal) => (SPORTS[sport].does.market ? postSampleMarket({ signal, body: { ...body, sport } }, null) : null),
});

export const DEMO_MARKET_IO: MarketIo = {
  marketKey: [...DEMO_KEY, "market"],
  linesKey: [...DEMO_KEY, "lines"],
  // Everyone in the demo comes in one answer, whoever is asked for.
  readLines: (_nbaIds, window, signal) => getSamplePlayerLines({ signal, query: { window } }),
};

/** Its market, apart from the other demos'. */
export const demoLookMarketIo = (sport: SportKey): MarketIo => ({ ...DEMO_MARKET_IO, marketKey: [...DEMO_MARKET_IO.marketKey, sport] });
