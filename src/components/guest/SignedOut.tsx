"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { GUEST_LEAGUE_PRIVATE, GUEST_TEAM_NOT_FOUND, toApiError, userMessage } from "@cv/core/lib/api-error";
import { readEspnLink } from "@cv/core/lib/espn-link";
import { lookAtLeague, startGuest } from "@cv/core/lib/generated/calls";
import { beGuest } from "@cv/core/lib/guest";
import type { GuestLeague } from "@cv/core/types/generated/api";
import dk from "@/components/desk/desk.module.css";
import s from "./guest.module.css";

/** What stopped the last try; `account` when an account is the way past it. */
interface Refusal {
  why: string;
  account: boolean;
}

/**
 * A desk that reads a team, with nobody signed in: paste a public ESPN league or team link and it opens
 * on that team, read only (packages/core/src/lib/guest.ts). A team's own link opens at once; a league's asks which
 * team is yours. The sign-in and the demo stay one step away.
 */
export function SignedOut({ title, sub, desk }: { title: string; sub: string; desk: string }) {
  const queryClient = useQueryClient();
  const field = useId();
  const [pasted, setPasted] = useState("");
  const [league, setLeague] = useState<GuestLeague | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const refused = (error: unknown) =>
    setRefusal({ why: userMessage(error, "That league couldn't be opened."), account: toApiError(error).code === GUEST_LEAGUE_PRIVATE });
  const look = useMutation({
    mutationKey: ["guest", "look"],
    mutationFn: (leagueId: number) => lookAtLeague({ path: { league_id: leagueId } }),
    meta: { toast: false },
    onSuccess: setLeague,
    onError: refused,
  });
  const start = useMutation({
    mutationKey: ["guest", "start"],
    mutationFn: (of: { leagueId: number; teamId: number }) => startGuest({ body: { league_id: of.leagueId, espn_team_id: of.teamId } }),
    meta: { toast: false },
    onSuccess: ({ token, team_id }) => beGuest(queryClient, { token, teamId: team_id }),
    onError: (error, { leagueId }) => {
      // The link's team has left the league: ask which one is theirs
      if (toApiError(error).code === GUEST_TEAM_NOT_FOUND && !league) look.mutate(leagueId);
      else refused(error);
    },
  });
  const busy = look.isPending || start.isPending;

  const open = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const link = readEspnLink(pasted);
    setRefusal(link.ok ? null : { why: link.why, account: link.account ?? false });
    if (!link.ok) return;
    if (link.teamId != null) start.mutate({ leagueId: link.leagueId, teamId: link.teamId });
    else look.mutate(link.leagueId);
  };
  const again = () => {
    setLeague(null);
    setRefusal(null);
    setPasted("");
  };

  const error = refusal ? (
    <span className={s.error} role="alert">
      {refusal.why}
    </span>
  ) : null;

  return (
    <div className={s.page}>
      {league ? (
        <div className={s.block}>
          <span className={s.title}>Which team is yours?</span>
          <span className={s.sub}>{league.name}</span>
          <div className={s.teams}>
            {league.teams.map((t) => (
              <button
                key={t.espn_team_id}
                type="button"
                className={`${dk.btn} ${s.team}`}
                disabled={busy}
                onClick={() => {
                  setRefusal(null);
                  start.mutate({ leagueId: league.league_id, teamId: t.espn_team_id });
                }}
              >
                {start.isPending && start.variables.teamId === t.espn_team_id ? <Loader2 size={13} className={dk.spin} /> : null}
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          {error}
          <div className={s.row}>
            <button type="button" className={dk.ghost} onClick={again} disabled={busy}>
              Another league
            </button>
          </div>
        </div>
      ) : (
        <div className={s.block}>
          <span className={s.title}>{title}</span>
          <span className={s.sub}>{sub}</span>
          <form className={s.form} onSubmit={open}>
            <input
              id={field}
              className={`${dk.input} ${s.link}`}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="Paste your ESPN team link"
              aria-label="Your ESPN league or team link"
              aria-describedby={`${field}-note`}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            <button type="submit" className={`${dk.btn} ${dk.btnPrimary}`} disabled={busy || !pasted.trim()}>
              {busy ? <Loader2 size={13} className={dk.spin} /> : null}
              Open
            </button>
          </form>
          {error}
          <span id={`${field}-note`} className={s.note}>
            No account needed for a public league. It&apos;s read only, and deleted 14 days after your last visit.
          </span>
          <div className={s.row}>
            {refusal?.account ? (
              <Link href="/sign-up" className={dk.btn}>
                Make an account
              </Link>
            ) : null}
            <Link href={`/sign-in?redirect_url=${encodeURIComponent(desk)}`} className={dk.btn}>
              Sign in
            </Link>
            <Link href={`${desk}?demo`} className={dk.btn}>
              See the demo
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
