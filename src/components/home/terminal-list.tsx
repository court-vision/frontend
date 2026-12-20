"use client";

/*
 * What `ls ~` prints on the Home desk: each team as a folder with where it stands (the Home row's
 * state word, this week's score, the chance to win it), then the desks.
 */

import { Acc, D, Dn, L, Up, Wn, Tbl } from "@/components/desk/terminal-pieces";
import { DESK_DIRS, type ShellTeam } from "@/lib/terminal";
import { STATE_WORD } from "@/lib/home";
import { pts } from "@/components/week/format";
import type { TeamOverview, TeamState } from "@/types/team-overview";

function stateWord(state: TeamState) {
  const word = STATE_WORD[state].toLowerCase();
  if (state === "needs_you") return <Wn>{word}</Wn>;
  if (state === "set") return <Up>{word}</Up>;
  if (state === "autopilot") return <Acc>{word}</Acc>;
  if (state === "cant_read") return <Dn>{word}</Dn>;
  return word;
}

export function HomeList({ teams, overview }: { teams: readonly ShellTeam[]; overview: readonly TeamOverview[] }) {
  const byId = new Map(overview.map((o) => [o.team_id, o]));
  return (
    <>
      {teams.length ? (
        <Tbl
          cols="max-content max-content 10ch max-content 5ch"
          head={["TEAM", "LEAGUE", "STATE", "THIS WEEK", ">WIN"]}
          rows={teams.map((tm) => {
            const o = byId.get(tm.id);
            const m = o?.matchup ?? null;
            const score = (n: number) => (m?.scoring_format === "categories" ? String(n) : pts(n));
            return [
              <Acc key="s">{tm.slug}/</Acc>,
              <D key="l">{o?.league_name ?? tm.note ?? ""}</D>,
              o ? stateWord(o.state) : "",
              m ? (
                <span key="m">
                  {score(m.your_score)} <D>v</D> {score(m.opponent_score)} <D>{m.opponent_name}</D>
                </span>
              ) : (
                <D key="m">no matchup</D>
              ),
              m?.win_chance != null ? `${Math.round(m.win_chance * 100)}%` : <D key="w">·</D>,
            ];
          })}
        />
      ) : (
        <L>
          <D>{"  "}no teams yet: add one on the Account desk</D>
        </L>
      )}
      <L>
        <D>{"  "}desks </D>
        <Acc>{DESK_DIRS.map((d) => `${d.name}/`).join("  ")}</Acc>
      </L>
    </>
  );
}
