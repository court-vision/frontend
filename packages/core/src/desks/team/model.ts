import { useEffect, useMemo, useState } from "react";
import type { DeskTeam } from "@cv/core/desks/desk/team";
import { useLeagueProjectionsQuery, useLeagueTradesQuery, useLeagueValuesQuery, useStreamingLineQuery } from "@cv/core/hooks/useTeamDesk";
import { useSelectedTeam } from "@cv/core/hooks/useSelectedTeam";
import { teamName, teamTag } from "@cv/core/lib/account";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { notYet, sportOf, type SportKey } from "@cv/core/lib/sports";
import { lineWindow } from "@cv/core/lib/team-desk";
import type { TeamDemo } from "@cv/core/lib/team-desk-demo";
import { useViewer } from "@cv/core/lib/viewer";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { toScoringFormat } from "@cv/core/types/scoring";
import type { LeagueProjectionData, LeagueTradesData, LeagueValuesData, StreamingLineData, ValueWindowKey } from "@cv/core/types/team-desk";

/**
 * The Team desk's model: the signed-in account's reads, or the demo's. The website's page and the app's screen each draw
 * it their own way.
 */

/** The league reads refuse any league but an ESPN points league with these. */
const UNSUPPORTED = new Set(["LEAGUE_PROJECTION_ESPN_ONLY", "LEAGUE_PROJECTION_POINTS_ONLY"]);

export interface Read<T> {
  data: T | undefined;
  error: unknown;
  /** A read is under way behind what is shown (a window change keeps the last one up). */
  fetching: boolean;
  refetch: () => Promise<{ error: unknown }>;
}

export interface TeamModel {
  /** The sport whose sample team is shown; null for the account's own. */
  demo: SportKey | null;
  status: "signed-out" | "loading" | "error" | "no-team" | "ready";
  message: string | null;
  teams: DeskTeam[];
  teamId: number | null;
  onTeam: (id: number) => void;
  /** Why this team's league can't be read here, when it can't. */
  unsupported: string | null;
  projections: Read<LeagueProjectionData>;
  values: Read<LeagueValuesData>;
  line: Read<StreamingLineData>;
  /** The window the line was asked for (the desk's, or the next four when the desk's is longer). */
  lineKey: ValueWindowKey;
  trades: Read<LeagueTradesData>;
  /** The team the trade finder searches alone (a league team id), when one is picked. */
  partner: number | null;
}

/** A partner picked on the desk, for the team it was picked on: a league team id means nothing in another league. */
export interface PartnerPickState {
  teamId: number | null;
  id: number;
}

const NOTHING = () => {};

function idle<T>(data?: T): Read<T> {
  return { data, error: null, fetching: false, refetch: async () => ({ error: null }) };
}

function readOf<T>(q: { data: T | undefined; error: unknown; isFetching: boolean; refetch: () => Promise<{ error: unknown }> }): Read<T> {
  return { data: q.data, error: q.error, fetching: q.isFetching, refetch: () => q.refetch() };
}

/** The partner picked for this team, when it is still one of its league's other teams (unknown until the league is read). */
function pickedPartner(pick: PartnerPickState | null, teamId: number | null, p: LeagueProjectionData | undefined): number | null {
  if (!pick || pick.teamId !== teamId || !p) return null;
  return p.teams.some((t) => !t.mine && t.league_team_id === pick.id) ? pick.id : null;
}

/** `reads.line`: whether the streaming line is wanted, the slowest of the reads. */
export function useLiveTeam(window: ValueWindowKey, pick: PartnerPickState | null, reads: { line: boolean } = { line: true }): TeamModel {
  const { isLoaded, isSignedIn } = useViewer();
  const selected = useSelectedTeam();
  const setSelectedTeam = useUIStore((st) => st.setSelectedTeam);
  const teams = useMemo<DeskTeam[]>(() => selected.teams.map((t) => ({ id: t.team_id, name: teamName(t), tag: teamTag(t) })), [selected.teams]);
  const teamId = selected.teamId != null && teams.some((t) => t.id === selected.teamId) ? selected.teamId : (teams[0]?.id ?? null);
  const team = selected.teams.find((t) => t.team_id === teamId) ?? null;

  // The desk is on the team every desk is on; with none picked yet, the first
  useEffect(() => {
    if (teamId != null && selected.teamId !== teamId) setSelectedTeam(teamId);
  }, [teamId, selected.teamId, setSelectedTeam]);

  const provider = team?.league_info?.provider ?? null;
  const sport = sportOf(team?.league_info?.sport);
  const known = !sport.does.team
    ? notYet("The Team desk", sport)
    : team && provider && provider !== "espn"
      ? "The Team desk reads ESPN leagues for now. Yahoo leagues come later."
      : team && toScoringFormat(team.league?.scoring_type, team.league?.settings_synced ?? false) === "categories"
        ? "The Team desk reads points leagues for now. Category leagues come later."
        : null;
  const on = !known;
  const projections = useLeagueProjectionsQuery(teamId, on);
  const refused = projections.error && UNSUPPORTED.has(toApiError(projections.error).code ?? "") ? userMessage(projections.error) : null;
  const unsupported = known ?? refused;
  const lineKey = lineWindow(window, projections.data?.playoff_matchups.length ?? null);
  const values = useLeagueValuesQuery(teamId, window, on && !refused);
  const line = useStreamingLineQuery(teamId, lineKey, on && !refused && reads.line);
  const partner = pickedPartner(pick, teamId, projections.data);
  const trades = useLeagueTradesQuery(teamId, window, partner, on && !refused);

  const status: TeamModel["status"] = !isLoaded
    ? "loading"
    : !isSignedIn
      ? "signed-out"
      : selected.teamsError && !teams.length
        ? "error"
        : selected.isLoading
          ? "loading"
          : !teams.length
            ? "no-team"
            : "ready";
  return {
    demo: null,
    status,
    message: selected.teamsError ? userMessage(selected.teamsError, "Your teams could not be read.") : null,
    teams,
    teamId,
    onTeam: setSelectedTeam,
    unsupported,
    projections: readOf(projections),
    values: readOf(values),
    line: readOf(line),
    lineKey,
    trades: readOf(trades),
    partner,
  };
}

export function useDemoTeam(asked: SportKey, window: ValueWindowKey, pick: PartnerPickState | null): TeamModel {
  const sport = sportOf(asked);
  const [sample, setDemo] = useState<TeamDemo | null>(null);
  // The sample league is basketball's
  const demo = sport.does.team ? sample : null;
  const [team, setTeam] = useState<DeskTeam | null>(null);
  useEffect(() => {
    let live = true;
    void import("@cv/core/lib/team-desk-demo").then((m) => {
      if (!live) return;
      setDemo(m.TEAM_DEMO);
      setTeam(m.TEAM_DEMO_TEAM);
    });
    return () => {
      live = false;
    };
  }, []);
  const lineKey = lineWindow(window, demo?.projections.playoff_matchups.length ?? null);
  const values = useMemo(() => demo?.values(window), [demo, window]);
  const line = useMemo(() => demo?.line(lineKey) ?? undefined, [demo, lineKey]);
  const partner = pickedPartner(pick, team?.id ?? null, demo?.projections);
  const trades = useMemo(() => demo?.trades(window, partner), [demo, window, partner]);
  const shown = sport.does.team ? team : DEMO_TEAMS[asked];
  return {
    demo: asked,
    status: sample ? "ready" : "loading",
    message: null,
    teams: shown ? [shown] : [],
    teamId: shown?.id ?? null,
    onTeam: NOTHING,
    unsupported: sport.does.team ? null : notYet("The Team desk", sport),
    projections: idle(demo?.projections),
    values: idle(values),
    line: idle(line),
    lineKey,
    trades: idle(trades),
    partner,
  };
}
