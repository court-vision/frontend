/**
 * Adding an ESPN team: the accounts that are connected, connecting one, the teams on it, and adding one. The website's
 * tray and the app's pages share it; each asks for ESPN's sign-in its own way, and only the website has Yahoo's.
 */
import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import type { AddTeamModel, Loaded } from "@cv/core/desks/account/model";
import { NO_OVERRIDE, loaded, ready, useDemoStore, wait } from "@cv/core/desks/account/settings";
import { useConnectEspnMutation, useConnectionsQuery, useEspnAccountTeamsQuery } from "@cv/core/hooks/useConnections";
import { useSeason } from "@cv/core/hooks/useSeason";
import { teamsKeys, useAddTeamMutation } from "@cv/core/hooks/useTeams";
import { seasonLabel } from "@cv/core/lib/account";
import { DEMO_CAPS, DEMO_TEAMS } from "@cv/core/lib/account-demo";
import { scoringLabel } from "@cv/core/lib/category-format";
import { sportOf } from "@cv/core/lib/sports";
import type { EspnAccountTeam, ProviderConnection } from "@cv/core/types/connections";
import type { LeagueInfoRequest, TeamResponseData } from "@cv/core/types/team";

export type Adding = Pick<AddTeamModel, "demo" | "connections" | "seasonKey" | "connectEspn" | "useAccountTeams" | "addTeam">;

interface Options {
  /** The screen says what came of it. */
  silent?: boolean;
}

const useLiveAccountTeams = (connectionId: number | null): Loaded<EspnAccountTeam[]> => loaded(useEspnAccountTeamsQuery(connectionId));

export function useLiveAdding({ silent = false }: Options = {}): Adding {
  const queryClient = useQueryClient();
  const connections = useConnectionsQuery();
  const season = useSeason();
  const { mutateAsync: connectAsync } = useConnectEspnMutation({ silent });
  const { mutateAsync: addAsync } = useAddTeamMutation({ silent: true });

  const connectEspn = useCallback(
    async (body: { espn_s2: string; swid: string }) => {
      const res = await connectAsync(body);
      if (!res.data) throw new Error(res.message || "ESPN did not answer");
      return { connection: res.data, message: res.message };
    },
    [connectAsync]
  );
  const addTeam = useCallback(
    async (body: LeagueInfoRequest) => {
      const res = await addAsync(body);
      if (res.status !== "success") throw new Error(res.message || "The team was not added");
      const teamId = res.team_id ?? res.data?.team_id;
      if (teamId == null) throw new Error("The team was not added");
      // The caller selects and opens the team: the list must hold it by then,
      // or the desks read the new id as a team that is gone.
      await queryClient.invalidateQueries({ queryKey: teamsKeys.lists() });
      const league = res.data?.league ?? null;
      if (silent) return { teamId };
      if (res.already_exists) toast.info(`${body.team_name} is already here.`);
      else if (res.moved_from_season != null) toast.success(`${body.team_name} rolled over to ${seasonLabel("espn", body.year, body.sport)}.`);
      else toast.success(league?.settings_synced ? `${body.team_name} added: ${scoringLabel(league)}.` : `${body.team_name} added.`);
      return { teamId };
    },
    [addAsync, queryClient, silent]
  );

  return useMemo(
    () => ({ demo: false, connections: connections.data ?? [], seasonKey: season.key, connectEspn, useAccountTeams: useLiveAccountTeams, addTeam }),
    [connections.data, season.key, connectEspn, addTeam]
  );
}

// ---------------------------------------------------------------------------
// The sample account
// ---------------------------------------------------------------------------

const useDemoAccountTeams = (connectionId: number | null): Loaded<EspnAccountTeam[]> => {
  const list = useDemoStore((s) => s.accountTeams);
  return useMemo(() => ready(connectionId === 1 ? list : []), [connectionId, list]);
};

/** The team a request names: ESPN numbers each sport's leagues apart, so the sport is part of it. */
const sameTeam = (body: LeagueInfoRequest, of: { sport?: string | null; league_id: number; team_name: string }): boolean =>
  of.league_id === body.league_id && of.team_name === body.team_name && sportOf(of.sport) === sportOf(body.sport);

/** A connected ESPN account's teams, with one of them now tracked. */
function trackOnAccount(list: EspnAccountTeam[], body: LeagueInfoRequest, teamId: number): EspnAccountTeam[] {
  return list.map((t) => (sameTeam(body, t) ? { ...t, tracked_team_id: teamId } : t));
}

function demoTeam(id: number, body: LeagueInfoRequest, connectionId: number | null): TeamResponseData {
  const yahoo = body.provider === "yahoo";
  return {
    team_id: id,
    league_info: {
      provider: yahoo ? "yahoo" : "espn",
      sport: body.sport ?? "nba",
      league_id: body.league_id,
      team_name: body.team_name,
      league_name: body.league_name ?? null,
      year: body.year,
      yahoo_team_key: body.yahoo_team_key ?? null,
      espn_team_id: null,
      scoring_preview: body.scoring_preview ?? null,
      has_espn_credentials: !yahoo && connectionId != null,
      has_yahoo_credentials: yahoo,
    },
    league: null,
    capabilities: yahoo ? DEMO_TEAMS[2].capabilities : DEMO_CAPS[sportOf(body.sport).key],
  };
}

export function useDemoAdding({ silent = false }: Options = {}): Adding {
  const connections = useDemoStore((s) => s.connections);
  const set = useDemoStore((s) => s.set);

  const connectEspn = useCallback(
    async (body: { espn_s2: string; swid: string }) => {
      await wait(700);
      if (body.swid.replace(/[{}\s]/g, "").toUpperCase().endsWith("BAD")) {
        throw new Error("ESPN rejected these cookies — copy espn_s2 and SWID again while logged in to ESPN (demo: a SWID ending in BAD is refused)");
      }
      const existing = connections.find((c) => c.provider === "espn");
      const now = new Date().toISOString();
      const connection: ProviderConnection = existing
        ? { ...existing, status: "ok", verified_at: now, auth_failed_at: null, updated_at: now }
        : { id: 3, provider: "espn", account_hint: `…${body.swid.replace(/[{}\s]/g, "").slice(-4).toUpperCase()}`, status: "ok", verified_at: now, auth_failed_at: null, created_at: now, updated_at: now, teams: [] };
      set((s) => ({ connections: existing ? s.connections.map((c) => (c.id === connection.id ? connection : c)) : [...s.connections, connection] }));
      return { connection, message: existing ? "ESPN cookies updated (demo)" : "ESPN account connected (demo)" };
    },
    [connections, set]
  );

  const addTeam = useCallback(async (body: LeagueInfoRequest) => {
    await wait(500);
    const s = useDemoStore.getState();
    const dup = s.teams.find((t) => sameTeam(body, t.league_info));
    if (dup) return { teamId: dup.team_id };
    if (body.provider !== "yahoo" && body.espn_connection_id == null && !body.espn_s2 && body.team_name.toLowerCase().includes("private")) {
      throw new Error("This ESPN league is private and no credentials were sent — connect the ESPN account first (demo)");
    }
    const connectionId = body.provider === "yahoo" ? (body.yahoo_connection_id ?? null) : (body.espn_connection_id ?? null);
    const team = demoTeam(s.nextTeamId, body, connectionId);
    const row = { team_id: team.team_id, team_name: body.team_name, league_name: body.league_name ?? null, league_id: body.league_id, year: body.year };
    s.set({
      teams: [...s.teams, team],
      nextTeamId: s.nextTeamId + 1,
      selectedTeamId: team.team_id,
      connections: s.connections.map((c) => (c.id === connectionId ? { ...c, teams: [...c.teams, row] } : c)),
      accountTeams: connectionId === 1 ? trackOnAccount(s.accountTeams, body, team.team_id) : s.accountTeams,
      teamPrefs: [...s.teamPrefs, { ...NO_OVERRIDE, team_id: team.team_id }],
    });
    if (!silent) toast.success(`${body.team_name} added (demo)`);
    return { teamId: team.team_id };
  }, [silent]);

  return useMemo(
    () => ({ demo: true, connections, seasonKey: "2026-27", connectEspn, useAccountTeams: useDemoAccountTeams, addTeam }),
    [connections, connectEspn, addTeam]
  );
}
